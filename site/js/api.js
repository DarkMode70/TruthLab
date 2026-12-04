/* =========================================================
   MUSEUM 2046 — api.js
   Talks to the museum server (mcp-server/) when there is one:
   the same database as the AI assistants (MCP).
   Without a server, every function says "not available" and
   the pages keep their offline behaviour.
   ========================================================= */

const MuseumApi = (function () {
  const setting = typeof window.MUSEUM_API_URL === "string" ? window.MUSEUM_API_URL.trim() : "";
  /* "." means: the server that sent this page */
  const base = setting === "." ? "" : setting.replace(/\/+$/, "");
  const enabled = setting !== "";
  let health = null;

  /* What the server says about itself ({ ok, chat, ... }), or null without a server */
  function getHealth() {
    if (!enabled) return Promise.resolve(null);
    if (!health) {
      health = fetch(base + "/api/sante", { headers: { Accept: "application/json" }, cache: "no-store" })
        .then(function (response) { return response.ok ? response.json() : null; })
        .catch(function () { return null; });
    }
    return health;
  }

  function isAvailable() {
    return getHealth().then(function (data) { return Boolean(data && data.ok); });
  }

  /* Returns { status, data }; status 0 = the server could not be reached */
  function request(path, options) {
    return fetch(base + path, Object.assign({ headers: { Accept: "application/json" }, cache: "no-store" }, options))
      .then(function (response) {
        return response.json()
          .catch(function () { return {}; })
          .then(function (data) { return { status: response.status, data: data }; });
      })
      .catch(function () { return { status: 0, data: {} }; });
  }

  function post(path, body) {
    return request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body)
    });
  }

  /* THE TRUTH LAB: the server sends one line of JSON per real step, then the report.
     onStep receives each step while it happens. Returns { status, data: { resultat } or { erreur } }. */
  function analyse(texte, onStep) {
    if (!enabled) return Promise.resolve({ status: 0, data: {} });
    return fetch(base + "/api/verite/analyser", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/x-ndjson, application/json" },
      body: JSON.stringify({ texte: texte }),
      cache: "no-store"
    })
      .then(function (response) {
        const type = response.headers.get("content-type") || "";
        if (type.indexOf("ndjson") === -1 || !response.body) {
          return response.json()
            .catch(function () { return {}; })
            .then(function (data) { return { status: response.status, data: data }; });
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let result = null;
        function handle(line) {
          if (!line.trim()) return;
          let item;
          try { item = JSON.parse(line); } catch (error) { return; }
          if (item.etape && onStep) onStep(item.etape);
          if (item.resultat) result = { status: 200, data: { resultat: item.resultat } };
          if (item.erreur) result = { status: 502, data: { erreur: item.erreur } };
        }
        function pump() {
          return reader.read().then(function (chunk) {
            if (chunk.done) {
              handle(buffer + decoder.decode());
              return result || { status: 502, data: { erreur: "L’analyse a été interrompue avant la fin. Réessayez." } };
            }
            buffer += decoder.decode(chunk.value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();
            lines.forEach(handle);
            return pump();
          });
        }
        return pump();
      })
      .catch(function () { return { status: 0, data: {} }; });
  }

  return {
    getHealth: getHealth,
    analyse: analyse,
    isAvailable: isAvailable,
    /* The website's AI guide (see mcp-server/src/chat.ts) */
    chat: function (messages) { return post("/api/chat", { messages: messages }); },
    confirmIdea: function (args, code) { return post("/api/chat/confirmer", { arguments: args, code: code }); },
    getIdeas: function () { return request("/api/idees?limite=24"); },
    sendIdea: function (idea) { return post("/api/idees", idea); },
    getLeaderboard: function () { return request("/api/pingu/classement?limite=5"); },
    sendScore: function (pseudo, score) { return post("/api/pingu/scores", { pseudo: pseudo, score: score }); }
  };
})();
