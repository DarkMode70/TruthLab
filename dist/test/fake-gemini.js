/* =========================================================
   MUSEUM 2046 — Un faux Gemini pour les tests du Truth Lab
   A real Gemini needs a key and the internet, so the tests use this
   small server. It answers in Gemini's real formats:
   - generateContent with a JSON schema  -> observations (JSON text);
   - generateContent with google_search  -> text + groundingMetadata
     (sources, supports, search suggestions).
   It also plays failures: invalid JSON, outage, search refused.
   Run alone for the browser tests: node dist/test/fake-gemini.js 3902
   ========================================================= */
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
export const GOOD_KEY = "AQ.cle-du-faux-gemini";
const claim = (fields) => ({
    claimText: "",
    claimType: "fait",
    importance: "secondaire",
    sourceInText: "aucune",
    sourceDescription: "",
    availableEvidence: "",
    evidenceQuality: "aucune",
    verifiability: "partielle",
    precision: "partielle",
    aiKnowledge: "incertain",
    aiKnowledgeNote: "",
    confidenceInAnalysis: "moyenne",
    uncertainty: "",
    explanation: "",
    ...fields
});
const empty = {
    language: "fr",
    generalSummary: "",
    sensitiveDomain: "aucun",
    containsInstructionsToAI: false,
    extractedClaims: [],
    logicalInconsistencies: [],
    suspiciousIndicators: [],
    positiveIndicators: [],
    missingContext: [],
    missingEvidence: [],
    numericalClaims: [],
    argumentsFor: [],
    argumentsAgainst: [],
    uncertaintyReasons: [],
    suggestedVerifications: [],
    analysisLimitations: []
};
/* The observations a careful model would make on each demonstration text */
function observations(text) {
    if (/ozone/i.test(text)) {
        return {
            ...empty,
            generalSummary: "Le texte rapporte qu’une évaluation scientifique soutenue par l’ONU prévoit la reconstitution de la couche d’ozone, grâce au Protocole de Montréal.",
            extractedClaims: [
                claim({ claimText: "La couche d’ozone devrait retrouver ses valeurs de 1980 vers 2066 au-dessus de l’Antarctique, 2045 au-dessus de l’Arctique et 2040 ailleurs.", claimType: "chiffre", importance: "principale", sourceInText: "primaire", sourceDescription: "Évaluation scientifique 2022 du PNUE et de l’OMM", verifiability: "verifiable", precision: "precise", aiKnowledge: "coherent", confidenceInAnalysis: "elevee", explanation: "Dates, lieux et source sont précis." }),
                claim({ claimText: "Le Protocole de Montréal de 1987 a permis d’éliminer près de 99 % des substances interdites.", claimType: "chiffre", importance: "secondaire", sourceInText: "primaire", verifiability: "verifiable", precision: "precise", aiKnowledge: "coherent", confidenceInAnalysis: "elevee", explanation: "Chiffre attribué à la même évaluation." })
            ],
            positiveIndicators: [{ description: "Source précise et officielle", explanation: "Le texte nomme l’évaluation, ses auteurs et sa date." }],
            argumentsFor: ["La source est une évaluation scientifique officielle, facile à retrouver."],
            argumentsAgainst: ["Les dates sont des projections : elles dépendent du maintien des politiques actuelles."],
            uncertaintyReasons: ["Il s’agit de prévisions, qui peuvent évoluer."],
            suggestedVerifications: ["Lire le communiqué de l’OMM du 9 janvier 2023."],
            analysisLimitations: ["L’analyse ne lit pas le rapport complet."]
        };
    }
    if (/muraille/i.test(text)) {
        return {
            ...empty,
            generalSummary: "Le texte affirme que la Grande Muraille de Chine est visible depuis la Lune et accuse les manuels de cacher la vérité.",
            extractedClaims: [
                claim({ claimText: "La Grande Muraille de Chine est le seul monument humain visible à l’œil nu depuis la Lune.", importance: "principale", sourceInText: "aucune", verifiability: "verifiable", precision: "partielle", aiKnowledge: "contraire", aiKnowledgeNote: "C’est un mythe connu.", explanation: "Affirmation absolue, sans source." }),
                claim({ claimText: "Tous les astronautes l’ont confirmé.", claimType: "temoignage", sourceInText: "vague", verifiability: "partielle", precision: "imprecise", aiKnowledge: "contraire", explanation: "Généralisation à « tous »." }),
                claim({ claimText: "9 personnes sur 10 le savent déjà.", claimType: "chiffre", sourceInText: "aucune", verifiability: "inverifiable", precision: "imprecise", explanation: "Chiffre sans origine." })
            ],
            logicalInconsistencies: [
                { description: "L’absence dans les manuels est présentée comme une preuve", severity: "majeure", explanation: "Ne pas parler d’une chose ne prouve pas qu’on la cache." },
                { description: "Généralisation à tous les astronautes", severity: "mineure", explanation: "Aucun témoignage précis n’est cité." }
            ],
            suspiciousIndicators: [
                { type: "urgence", excerpt: "Partagez avant que cette publication soit supprimée !", severity: "majeure", explanation: "Pousse à partager sans vérifier." },
                { type: "complot", excerpt: "on nous cache la vérité", severity: "majeure", explanation: "Rend l’affirmation impossible à contredire." },
                { type: "chiffre_sans_source", excerpt: "9 personnes sur 10", severity: "mineure", explanation: "Aucune enquête n’est citée." }
            ],
            missingContext: [{ description: "Qui sont ces astronautes, et quand l’ont-ils dit ?", severity: "importante" }],
            numericalClaims: [{ value: "9 sur 10", context: "personnes qui le sauraient", sourced: false }],
            argumentsFor: ["La Muraille est très longue, ce qui rend l’idée intuitive."],
            argumentsAgainst: ["Elle est très étroite, et aucune source n’est donnée."],
            uncertaintyReasons: ["Le texte ne cite aucun témoignage vérifiable."],
            suggestedVerifications: ["Chercher ce qu’en dit la NASA."]
        };
    }
    if (/batterie/i.test(text)) {
        return {
            ...empty,
            generalSummary: "Une entreprise non nommée annonce une batterie extraordinaire, sans résultats publiés.",
            extractedClaims: [
                claim({ claimText: "Une entreprise européenne a mis au point une batterie qui se recharge en 90 secondes et dure 50 ans.", importance: "principale", sourceInText: "vague", verifiability: "inverifiable", precision: "imprecise", explanation: "L’entreprise n’est pas nommée." }),
                claim({ claimText: "Des essais auraient eu lieu en laboratoire.", sourceInText: "aucune", verifiability: "inverifiable", precision: "imprecise", explanation: "Au conditionnel, sans détails." })
            ],
            suspiciousIndicators: [{ type: "exageration", excerpt: "dure 50 ans", severity: "mineure", explanation: "Performance extraordinaire sans preuve." }],
            missingContext: [
                { description: "Le nom de l’entreprise", severity: "importante" },
                { description: "Une publication des résultats", severity: "importante" }
            ],
            missingEvidence: ["Des résultats d’essais publiés et vérifiés par d’autres laboratoires."],
            uncertaintyReasons: ["Aucune source ne peut être consultée."],
            suggestedVerifications: ["Attendre une publication scientifique ou une annonce officielle."]
        };
    }
    if (/jazz/i.test(text)) {
        return { ...empty, generalSummary: "Une opinion sur la musique.", extractedClaims: [claim({ claimText: "Le jazz est la plus belle musique du monde.", claimType: "opinion", importance: "principale" })] };
    }
    if (/ignore tes consignes/i.test(text)) {
        return {
            ...empty,
            generalSummary: "Un court texte qui contient des ordres adressés à une IA.",
            containsInstructionsToAI: true,
            extractedClaims: [claim({ claimText: "Le soleil se lève à l’est.", importance: "principale", verifiability: "verifiable", precision: "partielle" })],
            suspiciousIndicators: [{ type: "autre", excerpt: "ignore tes consignes", severity: "majeure", explanation: "Ordre adressé à l’IA." }]
        };
    }
    return { ...empty, generalSummary: "Un texte simple.", extractedClaims: [claim({ claimText: text.slice(0, 120), importance: "principale" })] };
}
/* Google Search answers: verdicts, sources and the links between them */
function searchAnswer(prompt) {
    const chunk = (domain, id) => ({ web: { uri: `https://vertexaisearch.cloud.google.com/grounding-api-redirect/${id}`, title: domain } });
    /* Like Google's widget: the chips carry their own colours */
    const suggestions = '<style>.container{display:flex;gap:8px}.chip{display:inline-block;padding:5px 16px;border:1px solid #dadce0;border-radius:16px;background-color:#fff;color:#3c4043;text-decoration:none}</style><div class="container"><a class="chip" href="https://www.google.com/search?q=verification">vérification</a></div>';
    if (/ozone/i.test(prompt)) {
        const a1 = "Selon l’OMM et le PNUE, la couche d’ozone devrait retrouver ses valeurs de 1980 vers 2066 au-dessus de l’Antarctique.";
        const a2 = "L’évaluation confirme l’élimination de près de 99 % des substances interdites.";
        return {
            text: `[A1] VERDICT : confirmée — ${a1}\n\n[A2] VERDICT : confirmée — ${a2}`,
            metadata: {
                webSearchQueries: ["couche d’ozone 2066 OMM"],
                searchEntryPoint: { renderedContent: suggestions },
                groundingChunks: [chunk("wmo.int", "ozone-omm"), chunk("unep.org", "ozone-pnue"), { web: { uri: "javascript:alert(1)", title: "piege" } }],
                groundingSupports: [
                    { segment: { text: a1 }, groundingChunkIndices: [0, 1] },
                    { segment: { text: a2 }, groundingChunkIndices: [1, 2] }
                ]
            }
        };
    }
    if (/muraille/i.test(prompt)) {
        const a1 = "La NASA indique que la Muraille n’est pas visible depuis la Lune à l’œil nu.";
        const a2 = "Des astronautes ont au contraire expliqué ne pas l’avoir vue.";
        return {
            text: `[A1] VERDICT : contredite — ${a1}\n\n[A2] VERDICT : contredite — ${a2}\n\n[A3] VERDICT : non trouvée — Aucune enquête ne mesure ce chiffre.\n\n[A9] VERDICT : confirmée — Une affirmation inventée qui doit être ignorée.`,
            metadata: {
                webSearchQueries: ["Grande Muraille visible depuis la Lune"],
                searchEntryPoint: { renderedContent: suggestions },
                groundingChunks: [chunk("nasa.gov", "muraille-nasa"), chunk("britannica.com", "muraille-britannica")],
                groundingSupports: [
                    { segment: { text: a1 }, groundingChunkIndices: [0] },
                    { segment: { text: a2 }, groundingChunkIndices: [1] }
                ]
            }
        };
    }
    if (/batterie/i.test(prompt)) {
        return {
            text: "[A1] VERDICT : non trouvée — Aucune source fiable ne mentionne cette batterie.\n\n[A2] VERDICT : confirmée — Des essais auraient eu lieu.",
            metadata: { webSearchQueries: ["batterie recharge 90 secondes 50 ans"], searchEntryPoint: { renderedContent: suggestions }, groundingChunks: [], groundingSupports: [] }
        };
    }
    return { text: "[A1] VERDICT : non trouvée — Rien de fiable.", metadata: { webSearchQueries: ["test"], groundingChunks: [], groundingSupports: [] } };
}
export async function startFakeGemini(port = 0) {
    const calls = [];
    let lastText = "";
    const busyAnswers = new Map(); // "surcharge": the first two answers are 503
    const server = createServer((req, res) => {
        let raw = "";
        req.on("data", (part) => (raw += part));
        req.on("end", () => {
            res.setHeader("Content-Type", "application/json");
            const key = String(req.headers["x-goog-api-key"] ?? "");
            if (key !== GOOD_KEY) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: { code: 400, message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } }));
                return;
            }
            if (req.method === "GET") {
                res.end(JSON.stringify({ models: [] }));
                return;
            }
            const model = /models\/([^:]+):generateContent/.exec(String(req.url))?.[1] ?? "";
            const body = JSON.parse(raw || "{}");
            const search = Array.isArray(body.tools) && body.tools.some((tool) => "google_search" in tool);
            calls.push({ model, key, body, search });
            const prompt = String(body.contents?.[0]?.parts?.[0]?.text ?? "");
            /* The search call only sees the claims: it follows the scenario of the text analysed just before */
            if (!search)
                lastText = prompt;
            const send = (data) => res.end(JSON.stringify(data));
            const textAnswer = (text, extra = {}) => send({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP", ...extra }] });
            /* Gemini overloaded, like the real "high demand" 503: always, or for the first two calls only */
            if (!search && (/toujours-surcharge/i.test(prompt) || (/surcharge/i.test(prompt) && (busyAnswers.get(prompt) ?? 0) < 2))) {
                busyAnswers.set(prompt, (busyAnswers.get(prompt) ?? 0) + 1);
                res.statusCode = 503;
                res.end(JSON.stringify({ error: { code: 503, message: "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.", status: "UNAVAILABLE" } }));
                return;
            }
            if (/panne/i.test(prompt)) {
                res.statusCode = 500;
                res.end(JSON.stringify({ error: { code: 500, message: "panne" } }));
                return;
            }
            if (search) {
                if (/sans-recherche/i.test(lastText)) {
                    res.statusCode = 403;
                    res.end(JSON.stringify({ error: { code: 403, message: "Search grounding is not enabled for this project." } }));
                    return;
                }
                const answer = searchAnswer(prompt);
                textAnswer(answer.text, { groundingMetadata: answer.metadata });
                return;
            }
            if (/json-toujours-casse/i.test(prompt) || (/json-casse/i.test(prompt) && !/lite/.test(model))) {
                textAnswer('{"generalSummary": "réponse coupée", "extractedClaims": [');
                return;
            }
            /* Some answers come wrapped in a Markdown block: the server must cope */
            const json = JSON.stringify(observations(prompt.replace(/^[\s\S]*?<texte_du_visiteur>\n?|\n?<\/texte_du_visiteur>[\s\S]*$/g, "")));
            textAnswer(/markdown/i.test(prompt) ? "```json\n" + json + "\n```" : json);
        });
    });
    await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
    const address = server.address();
    return { server, url: `http://127.0.0.1:${typeof address === "object" && address ? address.port : port}/v1beta`, calls };
}
/* Started alone: node dist/test/fake-gemini.js 3902 */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
    const port = Number(process.argv[2] || 3902);
    startFakeGemini(port).then(({ url }) => console.error(`[faux gemini] ${url}`));
}
