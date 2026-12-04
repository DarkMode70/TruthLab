/* =========================================================
   THE TRUTH LAB (version autonome) — tests
   The real standalone server, with a fake Gemini that answers in
   Gemini's real formats (test/fake-gemini.ts, copied from the museum).
   ========================================================= */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { request } from "node:http";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadKeys, loadLabConfig, startServer, startupFailure } from "../src/serveur.js";
import { GOOD_KEY, startFakeGemini } from "./fake-gemini.js";
const LAB_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
/* The three demonstration texts, read from the page's own data file */
const DATA = readFileSync(path.join(LAB_DIR, "site", "data", "laboratoire.js"), "utf8");
const EXAMPLES = new Function(`${DATA}; return LAB_EXAMPLES;`)();
const example = (id) => EXAMPLES.find((item) => item.id === id).texte;
let gemini;
let running;
let visitor = 1;
before(async () => {
    gemini = await startFakeGemini();
    running = await startServer(loadLabConfig({ PORT: "0", LLM_PROVIDER: "gemini", LLM_API_URL: gemini.url, LLM_API_KEY: GOOD_KEY, LLM_MODEL: "gemini-test", LLM_FALLBACK_MODEL: "gemini-lite-test", LLM_TIMEOUT: "5", LAB_RATE_LIMIT: "3", TRUST_PROXY: "1" }));
});
after(async () => {
    await running.close();
    gemini.server.closeAllConnections();
    await new Promise((resolve) => gemini.server.close(() => resolve()));
});
async function analyse(texte, headers = {}) {
    const response = await fetch(`${running.url}/api/verite/analyser`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": `10.1.0.${visitor++}`, ...headers },
        body: JSON.stringify({ texte })
    });
    const raw = await response.text();
    if (!(response.headers.get("content-type") ?? "").includes("ndjson"))
        return { status: response.status, error: JSON.parse(raw).erreur, steps: [] };
    const lines = raw.trim().split("\n").map((line) => JSON.parse(line));
    return {
        status: response.status,
        report: lines.find((line) => line.resultat)?.resultat,
        error: lines.find((line) => line.erreur)?.erreur,
        steps: lines.filter((line) => line.etape).map((line) => `${line.etape.id}:${line.etape.etat}`)
    };
}
/* A raw request, so that the path is sent exactly as written */
function rawGet(pathname, host) {
    const url = new URL(running.url);
    return new Promise((resolve, reject) => {
        const req = request({ host: url.hostname, port: url.port, path: pathname, method: "GET", headers: host ? { Host: host } : {} }, (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
        });
        req.on("error", reject);
        req.end();
    });
}
describe("THE TRUTH LAB autonome : le serveur", () => {
    test("le serveur annonce le laboratoire", async () => {
        const health = await (await fetch(`${running.url}/api/sante`)).json();
        assert.equal(health.nom, "truth-lab");
        assert.equal(health.laboratoire, true);
    });
    test("la page est servie, avec sa politique de sécurité et son propre en-tête", async () => {
        const response = await fetch(`${running.url}/`);
        const html = await response.text();
        assert.equal(response.status, 200);
        assert.match(response.headers.get("content-security-policy") ?? "", /script-src 'self'/);
        assert.match(html, /Bienvenue au <span lang="en">Truth Lab<\/span>/);
        assert.match(html, /Un laboratoire du/);
        assert.ok(!html.includes("js/layout.js") && !html.includes("js/guide.js"), "rien du musée qui chercherait d’autres pages");
        assert.match(html, /par le serveur du laboratoire/);
    });
    test("la page parle au serveur qui l’a envoyée", async () => {
        assert.equal(await (await fetch(`${running.url}/js/api-config.js`)).text(), 'window.MUSEUM_API_URL = ".";\n');
    });
    test("seuls les fichiers de la page sont servis : ni le code, ni les tests, ni la clé", async () => {
        for (const ok of ["/css/base.css", "/css/laboratoire.css", "/js/laboratoire.js", "/data/laboratoire.js", "/assets/fonts/archivo-variable.woff2", "/assets/icons/favicon.svg"]) {
            assert.equal(await rawGet(ok), 200, ok);
        }
        for (const refused of ["/src/serveur.ts", "/package.json", "/.env", "/dist/src/serveur.js", "/test/fake-gemini.ts", "/css/..%2fpackage.json", "/../mcp-server/.env", "/site/index.html"]) {
            assert.equal(await rawGet(refused), 404, refused);
        }
    });
    test("une autre adresse que celle du laboratoire est refusée", async () => {
        assert.equal(await rawGet("/", "site-pirate.example"), 421);
    });
    test("une page d’un autre site ne peut pas lancer d’analyse", async () => {
        const result = await analyse(example("fiable"), { Origin: "https://site-pirate.example" });
        assert.equal(result.status, 403);
    });
});
describe("THE TRUTH LAB autonome : les refus et les limites", () => {
    test("texte vide ou trop long refusé avant tout appel à Gemini", async () => {
        const before = gemini.calls.length;
        assert.equal((await analyse("")).status, 400);
        assert.equal((await analyse("mot ".repeat(1400))).status, 400);
        assert.equal(gemini.calls.length, before);
    });
    test("limite de débit par visiteur (ici 3 analyses)", async () => {
        const statuses = [];
        for (let i = 0; i < 4; i++)
            statuses.push((await analyse(example("fiable"), { "X-Forwarded-For": "10.9.9.9" })).status);
        assert.deepEqual(statuses, [200, 200, 200, 429]);
    });
    test("panne de Gemini : message clair, sans détail technique", async () => {
        const { error } = await analyse("Ce texte provoque une panne du service d’analyse.");
        assert.match(error, /ne répond pas/);
    });
    test("port déjà utilisé (un ancien Truth Lab tourne encore) : erreur claire, pas de plantage", async () => {
        const port = Number(new URL(running.url).port);
        await assert.rejects(startServer(loadLabConfig({ PORT: String(port) })), (error) => error.code === "EADDRINUSE");
        const message = startupFailure(Object.assign(new Error("listen EADDRINUSE"), { code: "EADDRINUSE" }), 3100);
        assert.match(message, /port 3100 est déjà utilisé/);
        assert.match(message, /ancien dossier museum-2046\\truthLab/);
        assert.equal((await fetch(`${running.url}/api/sante`)).status, 200, "le laboratoire déjà lancé continue de marcher");
    });
    test("Gemini surchargé (503) : nouvel essai après une courte pause, et l’analyse aboutit", async () => {
        const texte = "Un texte de test pendant une surcharge de Gemini : la tour Eiffel mesure 330 mètres.";
        const result = await analyse(texte);
        assert.equal(result.error, undefined);
        assert.ok(result.report, "le rapport arrive après le nouvel essai");
        const tries = gemini.calls.filter((call) => !call.search && JSON.stringify(call.body).includes("surcharge de Gemini"));
        assert.equal(tries.length, 3, "modèle principal, secours, puis un nouvel essai");
    });
    test("Gemini surchargé tout le temps : message clair, sans détail technique", async () => {
        const { error } = await analyse("Ce texte arrive pendant une toujours-surcharge du service.");
        assert.match(error, /très demandé en ce moment/);
        assert.doesNotMatch(error, /UNAVAILABLE|503|high demand/);
    });
    test("sans clé : la page marche, l’analyse se dit désactivée (503)", async () => {
        const offline = await startServer(loadLabConfig({ PORT: "0" }));
        try {
            assert.equal((await fetch(`${offline.url}/`)).status, 200);
            const response = await fetch(`${offline.url}/api/verite/analyser`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texte: example("fiable") }) });
            assert.equal(response.status, 503);
            assert.equal((await (await fetch(`${offline.url}/api/sante`)).json()).laboratoire, false);
        }
        finally {
            await offline.close();
        }
    });
});
/* The same Gemini key as the museum */
describe("THE TRUTH LAB : la même clé Gemini que le musée", () => {
    /* DarkMode/truthLab next to DarkMode/museum-2046 (the project's layout), or truthLab inside museum-2046 */
    function folders(labEnv, museumEnv, layout = "cote-a-cote") {
        const root = mkdtempSync(path.join(tmpdir(), "truthlab-cle-"));
        const museumServer = layout === "cote-a-cote" ? path.join(root, "museum-2046", "mcp-server") : path.join(root, "mcp-server");
        mkdirSync(path.join(root, "truthLab"));
        mkdirSync(museumServer, { recursive: true });
        if (labEnv !== null)
            writeFileSync(path.join(root, "truthLab", ".env"), labEnv);
        if (museumEnv !== null)
            writeFileSync(path.join(museumServer, ".env"), museumEnv);
        return path.join(root, "truthLab");
    }
    test("sans .env dans truthLab : la clé du musée (museum-2046/mcp-server/.env) est utilisée", () => {
        const env = {};
        const read = loadKeys(folders(null, "LLM_API_KEY=AQ.cle-du-musee\n"), env);
        assert.deepEqual(read, { fromLab: [], fromMuseum: ["LLM_API_KEY"], museumFile: "museum-2046/mcp-server/.env" });
        assert.equal(env.LLM_API_KEY, "AQ.cle-du-musee");
        assert.equal(loadLabConfig(env).ai?.provider, "gemini");
    });
    test("truthLab rangé dans le dossier du musée : la clé de mcp-server/.env est utilisée aussi", () => {
        const env = {};
        const read = loadKeys(folders(null, "LLM_API_KEY=AQ.cle-du-musee\n", "dedans"), env);
        assert.deepEqual(read, { fromLab: [], fromMuseum: ["LLM_API_KEY"], museumFile: "mcp-server/.env" });
        assert.equal(env.LLM_API_KEY, "AQ.cle-du-musee");
    });
    test("une clé dans truthLab/.env passe avant celle du musée", () => {
        const env = {};
        const read = loadKeys(folders("LLM_API_KEY=AQ.cle-du-labo\n", "LLM_API_KEY=AQ.cle-du-musee\n"), env);
        assert.deepEqual(read.fromMuseum, []);
        assert.equal(env.LLM_API_KEY, "AQ.cle-du-labo");
    });
    test("une clé tapée dans le terminal passe avant les fichiers", () => {
        const env = { LLM_API_KEY: "AQ.cle-du-terminal" };
        loadKeys(folders("LLM_API_KEY=AQ.cle-du-labo\n", "LLM_API_KEY=AQ.cle-du-musee\n"), env);
        assert.equal(env.LLM_API_KEY, "AQ.cle-du-terminal");
    });
    test("aucune clé nulle part : le serveur démarre sans analyse", () => {
        const env = {};
        loadKeys(folders(null, null), env);
        assert.equal(loadLabConfig(env).ai, null);
    });
    test("le laboratoire attend jusqu’à 60 s une réponse (LAB_TIMEOUT pour changer, LLM_TIMEOUT respecté)", () => {
        assert.equal(loadLabConfig({ LLM_API_KEY: "AQ.exemple" }).ai?.timeoutMs, 60_000);
        assert.equal(loadLabConfig({ LLM_API_KEY: "AQ.exemple", LAB_TIMEOUT: "90" }).ai?.timeoutMs, 90_000);
        assert.equal(loadLabConfig({ LLM_API_KEY: "AQ.exemple", LLM_TIMEOUT: "30" }).ai?.timeoutMs, 30_000);
    });
});
