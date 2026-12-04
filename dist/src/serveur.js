/* =========================================================
   THE TRUTH LAB (version autonome) — le serveur
   A small web server that serves ONLY the lab:
   - the page (site/index.html, its css, js, data, fonts);
   - /api/sante and /api/verite/analyser (the analysis with Gemini).
   The Gemini connection (ai.ts, security.ts, config.ts) is the same
   code as the museum's server, so the lab uses the SAME key:
   LLM_API_KEY in truthLab/.env, or else the museum's key in
   ../museum-2046/mcp-server/.env. The key stays here, on the server.
   ========================================================= */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { adviceFor, AiModels, callAi, keyRefused, visitorMessage, AiError } from "./ai.js";
import { chatSettings, loadEnvFile, PACKAGE_DIR } from "./config.js";
import { RateLimiter } from "./security.js";
import { checkSubmittedText, TruthLab } from "./verite.js";
export function loadLabConfig(env = process.env) {
    const port = Number(env.PORT || 3100);
    const publicUrl = (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/+$/, "");
    const hosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    for (const host of [new URL(publicUrl).hostname, env.RENDER_EXTERNAL_HOSTNAME, ...(env.ALLOWED_HOSTS || "").split(",")]) {
        if (host && host.trim())
            hosts.add(host.trim().toLowerCase());
    }
    return {
        port,
        host: env.HOST || "127.0.0.1",
        publicUrl,
        siteDir: path.join(PACKAGE_DIR, "site"),
        trustProxy: env.TRUST_PROXY === "1" || env.TRUST_PROXY === "true",
        allowedHosts: [...hosts],
        ai: withLabTimeout(chatSettings(env), env)
    };
}
/** An analysis asks Gemini for a long, structured answer: the lab waits up to 60 s for one answer
    (LAB_TIMEOUT changes it; an LLM_TIMEOUT chosen by the team is kept as it is). */
function withLabTimeout(ai, env) {
    if (!ai)
        return null;
    const seconds = Number(env.LAB_TIMEOUT);
    if (env.LAB_TIMEOUT && Number.isFinite(seconds) && seconds >= 0.1)
        return { ...ai, timeoutMs: Math.round(Math.min(seconds, 180) * 1000) };
    if (env.LLM_TIMEOUT)
        return ai;
    return { ...ai, timeoutMs: Math.max(ai.timeoutMs, 60_000) };
}
const MAX_BODY = 48 * 1024; // a text of 5 000 characters, with room to spare
const TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2"
};
/* Only the files of the page can be served: never the server code, the tests or the .env file */
const STATIC_FILES = /^\/(?:(?:css|js|data)\/[a-z0-9_-]+\.(?:css|js)|assets\/(?:fonts|icons)\/[a-z0-9_-]+\.(?:woff2|svg))$/i;
const CSP = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join("; ");
function setSecurityHeaders(res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
}
function sendJson(res, status, data) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(data));
}
function clientIp(req, config) {
    if (config.trustProxy) {
        const forwarded = req.headers["x-forwarded-for"];
        const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim();
        if (first)
            return first;
    }
    return req.socket.remoteAddress ?? "inconnu";
}
function hostName(value) {
    return (value || "").toLowerCase().replace(/:\d+$/, "");
}
/* Another website must not use this server (DNS rebinding, requests from another page) */
function hostAllowed(req, config) {
    return config.allowedHosts.includes(hostName(req.headers.host));
}
function originAllowed(req) {
    const origin = req.headers.origin;
    if (!origin)
        return true;
    try {
        return new URL(origin).host.toLowerCase() === String(req.headers.host || "").toLowerCase();
    }
    catch {
        return false;
    }
}
function readJson(req) {
    return new Promise((resolve, reject) => {
        if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
            reject(Object.assign(new Error("Le corps de la requête doit être du JSON."), { status: 415 }));
            return;
        }
        let size = 0;
        const chunks = [];
        req.on("data", (chunk) => {
            size += chunk.length;
            if (size <= MAX_BODY)
                chunks.push(chunk);
        });
        req.on("end", () => {
            if (size > MAX_BODY)
                return reject(Object.assign(new Error("Requête trop volumineuse."), { status: 413 }));
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
            }
            catch {
                reject(Object.assign(new Error("JSON invalide."), { status: 400 }));
            }
        });
        req.on("error", reject);
    });
}
export async function startServer(config = loadLabConfig()) {
    const ai = config.ai;
    /* The lab uses Gemini's own features (JSON schema, Google Search): a Gemini key is needed */
    const lab = ai && ai.provider === "gemini" ? new TruthLab(ai, new AiModels(ai, undefined, "[truth lab]")) : null;
    const limiter = new RateLimiter(ai?.labLimit ?? 6, 10 * 60 * 1000);
    const today = { date: "", calls: 0 };
    function spendAiCalls(calls) {
        const date = new Date().toISOString().slice(0, 10);
        if (today.date !== date)
            Object.assign(today, { date, calls: 0 });
        if (!ai || today.calls + calls > ai.dailyLimit)
            return false;
        today.calls += calls;
        return true;
    }
    function serveFile(req, res, pathname) {
        const relative = pathname === "/" ? "/index.html" : pathname;
        const file = path.join(config.siteDir, relative);
        const allowed = (relative === "/index.html" || STATIC_FILES.test(relative)) && file.startsWith(config.siteDir + path.sep);
        let size = -1;
        if (allowed) {
            try {
                const info = statSync(file);
                if (info.isFile())
                    size = info.size;
            }
            catch {
                size = -1;
            }
        }
        if (size < 0) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end('<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>Page introuvable</title><p>Cette page n’existe pas. <a href="/">Retour au laboratoire</a>.</p></html>');
            return;
        }
        const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
        res.statusCode = 200;
        res.setHeader("Content-Type", type);
        res.setHeader("Content-Length", String(size));
        res.setHeader("Cache-Control", type.startsWith("text/html") ? "no-cache" : "public, max-age=300");
        if (type.startsWith("text/html"))
            res.setHeader("Content-Security-Policy", CSP);
        if (req.method === "HEAD") {
            res.end();
            return;
        }
        createReadStream(file).pipe(res);
    }
    async function analyse(req, res, ip) {
        if (!lab || !ai) {
            sendJson(res, 503, {
                erreur: ai
                    ? "Le Truth Lab a besoin de Google Gemini (clé Google AI Studio) : le service d’IA configuré ne le permet pas."
                    : "Le Truth Lab n’est pas activé sur ce serveur : la clé Gemini (LLM_API_KEY) est absente."
            });
            return;
        }
        const body = (await readJson(req));
        const checked = checkSubmittedText(body?.texte);
        if (!checked.ok)
            return sendJson(res, 400, { erreur: checked.erreur });
        if (!limiter.allow(ip))
            return sendJson(res, 429, { erreur: "Vous avez lancé beaucoup d’analyses : faites une pause de quelques minutes." });
        if (!spendAiCalls(2))
            return sendJson(res, 429, { erreur: "Le laboratoire a fait beaucoup d’analyses aujourd’hui. Revenez demain !" });
        /* The real steps are sent while they happen: one JSON object per line */
        res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
        const send = (data) => {
            if (!res.writableEnded && !res.destroyed)
                res.write(`${JSON.stringify(data)}\n`);
        };
        try {
            const report = await lab.analyze(checked.texte, (step) => send({ etape: step }));
            send({ resultat: report });
        }
        catch (error) {
            const failure = error;
            console.error("[truth lab] analyse :", failure.message, shortDetail(failure.detail));
            const advice = adviceFor(error, ai);
            if (advice)
                console.error("[truth lab] conseil :", advice);
            send({ erreur: visitorMessage(error, "Le laboratoire").erreur });
        }
        res.end();
    }
    const server = createServer((req, res) => {
        setSecurityHeaders(res);
        const url = new URL(req.url ?? "/", "http://serveur.local");
        const route = `${req.method} ${url.pathname}`;
        if (!hostAllowed(req, config) && route !== "GET /api/sante") {
            sendJson(res, 421, { erreur: "Adresse du serveur non autorisée." });
            return;
        }
        (async () => {
            if (route === "GET /api/sante")
                return sendJson(res, 200, { ok: true, nom: "truth-lab", laboratoire: Boolean(lab), chat: false });
            if (route === "GET /js/api-config.js") {
                /* The page talks to the server that sent it */
                res.setHeader("Content-Type", "text/javascript; charset=utf-8");
                res.setHeader("Cache-Control", "no-cache");
                res.end('window.MUSEUM_API_URL = ".";\n');
                return;
            }
            if (route === "POST /api/verite/analyser") {
                if (!originAllowed(req))
                    return sendJson(res, 403, { erreur: "Origine non autorisée." });
                return analyse(req, res, clientIp(req, config));
            }
            if (url.pathname.startsWith("/api/"))
                return sendJson(res, 404, { erreur: "Adresse inconnue." });
            if (req.method !== "GET" && req.method !== "HEAD") {
                res.setHeader("Allow", "GET, HEAD");
                return sendJson(res, 405, { erreur: "Méthode non autorisée." });
            }
            serveFile(req, res, url.pathname);
        })().catch((error) => {
            const status = error.status ?? 500;
            if (status === 500)
                console.error("[truth lab] erreur :", error);
            if (res.headersSent)
                return res.end();
            sendJson(res, status, { erreur: status === 500 ? "Erreur interne du serveur." : error.message });
        });
    });
    await new Promise((resolve, reject) => {
        server.once("error", reject); // port already in use: an error for the caller, not a crash
        server.listen(config.port, config.host, () => {
            server.off("error", reject);
            resolve();
        });
    });
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : config.port;
    return {
        server,
        lab,
        url: `http://${config.host.includes(":") ? `[${config.host}]` : config.host}:${port}`,
        close: async () => {
            const closed = new Promise((resolve) => server.close(() => resolve()));
            server.closeAllConnections();
            await closed;
        }
    };
}
/** Startup check: can the server reach Gemini, and is the key accepted? (a model list: no tokens used) */
export async function checkGemini(ai, log = (line) => console.error(line)) {
    const host = new URL(ai.apiUrl).host;
    const started = Date.now();
    try {
        await callAi(`${ai.apiUrl}/models?pageSize=1`, { "x-goog-api-key": ai.apiKey }, undefined, 15_000);
        log(`[truth lab]   OK : ${host} est joignable et la clé est acceptée (${((Date.now() - started) / 1000).toFixed(1).replace(".", ",")} s).`);
        return true;
    }
    catch (error) {
        if (!(error instanceof AiError))
            throw error;
        log(`[truth lab]   PROBLÈME : ${keyRefused(error) ? "la clé d’API est refusée par le service d’IA." : error.message}`);
        const advice = adviceFor(error, ai);
        if (advice)
            log(`[truth lab]   Conseil : ${advice}`);
        return false;
    }
}
/** What the team reads when the lab cannot start */
export function startupFailure(error, port) {
    if (error.code === "EADDRINUSE") {
        return `le port ${port} est déjà utilisé. Un autre Truth Lab tourne sans doute encore (par exemple celui de l’ancien dossier museum-2046\\truthLab) : fermez sa fenêtre, ou faites Ctrl+C dedans, puis relancez « npm start ». Pour trouver ce programme : « netstat -ano | findstr :${port} », puis « taskkill /PID numéro /F ». Ou choisissez un autre port : « set PORT=3101 ».`;
    }
    return error.message;
}
/** Google's own sentence from an error answer (not the whole JSON), for the terminal */
export function shortDetail(detail) {
    if (!detail)
        return "";
    const message = /"message"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(detail)?.[1];
    return message ? `(${message})` : detail.replace(/\s+/g, " ").trim().slice(0, 200);
}
/** Where the museum's settings file can be, seen from the truthLab folder:
    next to it (DarkMode/museum-2046/mcp-server/.env), or one level up (truthLab inside museum-2046). */
export const MUSEUM_ENV_FILES = ["museum-2046/mcp-server/.env", "mcp-server/.env"];
/** The settings: truthLab/.env first; if it gives no key, the museum's key.
    A value typed in the terminal (set NAME=...) always wins. Returns the names read (never the values). */
export function loadKeys(labDir = PACKAGE_DIR, env = process.env) {
    const fromLab = loadEnvFile(path.join(labDir, ".env"), env);
    if (env.LLM_API_KEY)
        return { fromLab, fromMuseum: [], museumFile: null };
    for (const file of MUSEUM_ENV_FILES) {
        const fullPath = path.join(labDir, "..", ...file.split("/"));
        if (existsSync(fullPath))
            return { fromLab, fromMuseum: loadEnvFile(fullPath, env), museumFile: file };
    }
    return { fromLab, fromMuseum: [], museumFile: null };
}
/* Started directly: npm start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
    const { fromLab, fromMuseum, museumFile } = loadKeys();
    const config = loadLabConfig();
    startServer(config)
        .then(({ url, lab }) => {
        console.error(`[truth lab] THE TRUTH LAB est démarré (${url}). Ouvrez : ${config.publicUrl}/`);
        if (fromLab.length)
            console.error(`[truth lab] Réglages lus dans truthLab/.env : ${fromLab.join(", ")} (valeurs jamais affichées)`);
        if (fromMuseum.length)
            console.error(`[truth lab] Réglages lus dans le .env du musée (${museumFile}) : ${fromMuseum.join(", ")} (valeurs jamais affichées)`);
        if (!config.ai) {
            console.error("[truth lab] Analyse : désactivée (LLM_API_KEY absent, ni dans truthLab/.env ni dans museum-2046/mcp-server/.env). La page, les exemples, les fiches et le quiz marchent quand même.");
            return;
        }
        if (!lab) {
            console.error("[truth lab] Analyse : désactivée (le Truth Lab a besoin d’une clé Google Gemini).");
            return;
        }
        console.error(`[truth lab] Analyse : activée (Google Gemini, modèle ${config.ai.model}${config.ai.fallbackModel ? `, secours ${config.ai.fallbackModel}` : ""}, attente maximale ${Math.round((config.ai.timeoutMs ?? 40_000) / 1000)} s)`);
        console.error("[truth lab] Vérification de Gemini…");
        void checkGemini(config.ai).catch((error) => console.error("[truth lab] vérification impossible :", error.message));
    })
        .catch((error) => {
        console.error("[truth lab] Impossible de démarrer :", startupFailure(error, config.port));
        process.exit(1);
    });
}
