/* =========================================================
   MUSEUM 2046 — Serveur MCP : réglages
   Every setting comes from an environment variable, so no secret
   is ever written in the code. See .env.example.
   ========================================================= */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import path from "node:path";
/* truthLab/ (this file is compiled to truthLab/dist/src/config.js) */
export const PACKAGE_DIR = fileURLToPath(new URL("../..", import.meta.url));
/** Local settings file: truthLab/.env (on your own computer only, never sent to GitHub: see .gitignore) */
export const ENV_FILE = path.join(PACKAGE_DIR, ".env");
/** Reads the .env file. A value already set in the terminal (set NAME=...) wins over the file.
    Returns the names that came from the file (never the values). */
export function loadEnvFile(file = ENV_FILE, env = process.env) {
    if (!existsSync(file))
        return [];
    const values = parseEnv(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    const loaded = [];
    for (const [name, value] of Object.entries(values)) {
        if (value === undefined || value === "" || (env[name] !== undefined && env[name] !== ""))
            continue;
        env[name] = value;
        loaded.push(name);
    }
    return loaded;
}
/* Which AI service? Chosen from LLM_PROVIDER, LLM_API_URL, or the shape of the key:
   Google AI Studio keys (AQ. or AIza) -> Gemini; anything else -> an "OpenAI-compatible" API (Groq by default). */
export function chatSettings(env) {
    const apiKey = (env.LLM_API_KEY || "").trim();
    if (!apiKey)
        return null;
    const url = env.LLM_API_URL || "";
    const looksGoogle = apiKey.startsWith("AQ.") || apiKey.startsWith("AIza");
    const provider = env.LLM_PROVIDER === "gemini" || env.LLM_PROVIDER === "openai"
        ? env.LLM_PROVIDER
        : url
            ? url.includes("generativelanguage.googleapis.com") && !url.includes("/openai")
                ? "gemini"
                : "openai"
            : looksGoogle
                ? "gemini"
                : "openai";
    const gemini = provider === "gemini";
    const model = (env.LLM_MODEL || "").trim() || (gemini ? "gemini-flash-latest" : "openai/gpt-oss-120b");
    const fallback = (env.LLM_FALLBACK_MODEL ?? (gemini ? "gemini-flash-lite-latest" : "")).trim();
    const thinking = (env.LLM_THINKING || (gemini ? "low" : "")).trim().toLowerCase();
    const seconds = Number(env.LLM_TIMEOUT || 40);
    return {
        provider,
        apiUrl: (url || (gemini ? "https://generativelanguage.googleapis.com/v1beta" : "https://api.groq.com/openai/v1")).replace(/\/+$/, ""),
        apiKey,
        model,
        fallbackModel: fallback && !["aucun", "none", model].includes(fallback) ? fallback : null,
        thinking: ["minimal", "low", "medium", "high"].includes(thinking) ? thinking : null,
        timeoutMs: Math.round((Number.isFinite(seconds) && seconds >= 0.1 ? Math.min(seconds, 120) : 40) * 1000),
        dailyLimit: Number(env.CHAT_DAILY_LIMIT || 500),
        labLimit: Math.max(1, Number(env.LAB_RATE_LIMIT || 6) || 6)
    };
}
function readList(value) {
    return (value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
}
export function loadConfig(env = process.env) {
    const port = Number(env.PORT || 3000);
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
        throw new Error("PORT doit être un nombre entre 0 et 65535.");
    }
    const host = env.HOST || "127.0.0.1";
    /* On Render, RENDER_EXTERNAL_URL is given automatically (https://xxx.onrender.com) */
    const publicUrl = (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/+$/, "");
    const publicHost = new URL(publicUrl).hostname;
    /* The curator token must be long enough to be impossible to guess */
    const readToken = (name) => {
        const value = env[name] || null;
        if (value && value.length < 24) {
            console.error(`[musee] ${name} est trop court (24 caractères minimum) : ce jeton est désactivé.`);
            return null;
        }
        return value;
    };
    const adminToken = readToken("MUSEUM_ADMIN_TOKEN");
    const juryToken = readToken("MUSEUM_JURY_TOKEN");
    const confirmSecret = env.MUSEUM_CONFIRM_SECRET
        ? Buffer.from(env.MUSEUM_CONFIRM_SECRET, "utf8")
        : randomBytes(32);
    const localHosts = ["localhost", "127.0.0.1", "[::1]", "::1"];
    const renderHost = env.RENDER_EXTERNAL_HOSTNAME ? [env.RENDER_EXTERNAL_HOSTNAME] : [];
    const allowedHosts = Array.from(new Set([...localHosts, publicHost, ...renderHost, ...readList(env.ALLOWED_HOSTS)]));
    const allowedOrigins = Array.from(new Set([new URL(publicUrl).origin, ...readList(env.ALLOWED_ORIGINS)]));
    return {
        port,
        host,
        publicUrl,
        siteDir: path.resolve(env.MUSEUM_SITE_DIR || path.join(PACKAGE_DIR, "..")),
        dbPath: env.MUSEUM_DB || path.join(PACKAGE_DIR, "donnees", "musee.db"),
        adminToken,
        juryToken,
        confirmSecret,
        allowedOrigins,
        allowedHosts,
        trustProxy: env.TRUST_PROXY === "1",
        serveSite: env.SERVE_SITE !== "0",
        stdioRole: env.MUSEUM_STDIO_ROLE === "conservateur" ? "conservateur" : "visiteur",
        chat: chatSettings(env)
    };
}
