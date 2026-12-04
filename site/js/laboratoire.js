/* =========================================================
   MUSEUM 2046 — laboratoire.js (THE TRUTH LAB)
   The page of the information reliability lab:
   1. the text, its counter and the three examples;
   2. the analysis: each REAL step shown while the server does it;
   3. the investigation report (index, criteria, claims, sources...);
   4. the history, only if the visitor asks for it;
   5. the learning cards and the quiz.
   Everything coming from the server or the AI is shown as text:
   it is never run as HTML (except Google's search suggestions,
   cleaned and isolated in a shadow DOM, as Google requires).
   ========================================================= */

(function () {
  "use strict";

  const LIMITS = { min: 20, max: 5000 };
  const KEYS = { keep: "museum2046-lab-garder", history: "museum2046-lab-historique", last: "museum2046-lab-dernier" };
  const STEPS = [
    { id: "lecture", label: "Lecture du texte et mesures", who: "par notre code, sans IA" },
    { id: "affirmations", label: "Identification des affirmations et du raisonnement", who: "par Gemini" },
    { id: "sources", label: "Recherche de sources", who: "par Gemini et la recherche Google" },
    { id: "calcul", label: "Calcul de l’indice de fiabilité", who: "par notre barème" },
    { id: "rapport", label: "Préparation du rapport", who: "dans votre navigateur" }
  ];
  const STATE_WORDS = { attente: "en attente", en_cours: "en cours", fait: "terminée", impossible: "impossible", ignore: "sans objet" };
  const WORDS = {
    claimType: { fait: "Fait", chiffre: "Chiffre", opinion: "Opinion", prediction: "Prédiction", temoignage: "Témoignage" },
    importance: { principale: "Principale", secondaire: "Secondaire" },
    sourceInText: { primaire: "Source d’origine nommée", secondaire: "Média ou organisme qui rapporte l’information", vague: "Source vague (« des experts », « une étude »)", aucune: "Aucune source" },
    verifiability: { verifiable: "Vérifiable", partielle: "En partie vérifiable", inverifiable: "Invérifiable" },
    precision: { precise: "Précise", partielle: "En partie précise", imprecise: "Floue" },
    evidenceQuality: { forte: "solides", moyenne: "moyens", faible: "faibles", aucune: "aucun" },
    aiKnowledge: { coherent: "cohérente avec ce que l’IA sait", contraire: "contraire à ce que l’IA sait", incertain: "l’IA ne sait pas" },
    confidence: { elevee: "élevée", moyenne: "moyenne", faible: "faible" }
  };
  const SENSITIVE = {
    sante: "Ce texte parle de santé. Le laboratoire ne remplace pas un professionnel de santé : vérifiez auprès de sources officielles, par exemple la Haute Autorité de santé ou le ministère de la Santé.",
    finance: "Ce texte parle d’argent. Le laboratoire ne remplace pas un conseiller : vérifiez auprès de sources officielles, par exemple l’Autorité des marchés financiers ou la Banque de France.",
    droit: "Ce texte parle de droit. Le laboratoire ne remplace pas un professionnel du droit : vérifiez auprès de sources officielles, par exemple service-public.fr ou Légifrance."
  };

  /* What to say when the server is missing. The standalone Truth Lab (truthLab/) gives its own texts
     in window.LAB_SERVER_HINTS; the museum keeps these ones. */
  const HINTS = Object.assign({
    sansServeur: "Le laboratoire a besoin du serveur du musée : lancez « npm start » dans le dossier mcp-server, puis ouvrez http://localhost:3000/laboratoire.html. Les exemples, les fiches, le quiz et la méthode marchent sans lui.",
    sansCle: "Le serveur fonctionne, mais le laboratoire n’est pas activé : il faut la clé Google Gemini du musée (LLM_API_KEY dans mcp-server/.env).",
    injoignable: "Le serveur du musée ne répond pas. Vérifiez qu’il est lancé (npm start)."
  }, window.LAB_SERVER_HINTS || {});

  const form = document.querySelector("[data-lab-form]");
  if (!form) return;
  const ui = {
    text: form.querySelector("#lab-text"),
    count: form.querySelector("[data-lab-count]"),
    error: form.querySelector("[data-lab-error]"),
    submit: form.querySelector("[data-lab-submit]"),
    clear: form.querySelector("[data-lab-clear]"),
    keep: form.querySelector("[data-lab-keep]"),
    status: form.querySelector("[data-lab-status]"),
    examples: document.querySelector("[data-lab-examples]"),
    toExamples: form.querySelector("[data-lab-to-examples]"),
    run: document.querySelector("[data-lab-run]"),
    progress: document.querySelector("[data-lab-progress]"),
    report: document.querySelector("[data-lab-report]"),
    reportBody: document.querySelector("[data-lab-report-body]"),
    history: document.querySelector("[data-lab-history]"),
    historyList: document.querySelector("[data-lab-history-list]"),
    historyClear: document.querySelector("[data-lab-history-clear]"),
    cards: document.querySelector("[data-lab-cards]"),
    quiz: document.querySelector("[data-lab-quiz]")
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let busy = false;
  let serverReady = false;
  let timer = 0;

  /* ---------- Small helpers ---------- */
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function seconds(ms) {
    return (Math.round((ms || 0) / 100) / 10).toLocaleString("fr-FR") + " s";
  }

  function store(kind) {
    try { return kind === "session" ? window.sessionStorage : window.localStorage; } catch (error) { return null; }
  }
  function read(kind, key) {
    try { const value = store(kind) && store(kind).getItem(key); return value ? JSON.parse(value) : null; } catch (error) { return null; }
  }
  function write(kind, key, value) {
    try { if (store(kind)) store(kind).setItem(key, JSON.stringify(value)); } catch (error) { /* storage full or blocked */ }
  }
  function remove(kind, key) {
    try { if (store(kind)) store(kind).removeItem(key); } catch (error) { /* blocked */ }
  }

  function scrollTo(element) {
    element.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  /* Plain text from the server: paragraphs and **bold**, nothing else */
  function paragraphs(text) {
    return String(text || "")
      .split(/\n{2,}/)
      .map(function (part) { return part.trim(); })
      .filter(Boolean)
      .map(function (part) {
        return "<p>" + escapeHtml(part).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>") + "</p>";
      })
      .join("");
  }

  function list(items, empty) {
    if (!items || !items.length) return '<p class="report-empty">' + escapeHtml(empty) + "</p>";
    return '<ul class="lab-list" role="list">' + items.map(function (item) { return "<li>" + escapeHtml(item) + "</li>"; }).join("") + "</ul>";
  }

  /* ---------- 1. The text and the examples ---------- */
  function updateCount() {
    const length = ui.text.value.length;
    ui.count.textContent = length.toLocaleString("fr-FR") + " / 5 000 caractères";
    ui.count.classList.toggle("is-near-limit", length > LIMITS.max * 0.9);
  }

  function showError(message) {
    ui.error.textContent = message;
    ui.error.hidden = !message;
    ui.text.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function checkText(text) {
    const clean = text.trim();
    if (!clean) return "Collez d’abord une information à examiner.";
    if (clean.length < LIMITS.min) return "Le texte est trop court : écrivez au moins une phrase complète (20 caractères).";
    if (clean.length > LIMITS.max) return "Le texte est trop long (5 000 caractères au maximum) : gardez le passage principal.";
    if (!/\p{L}{2,}/u.test(clean)) return "Le texte doit contenir des mots.";
    return "";
  }

  function renderExamples() {
    if (typeof LAB_EXAMPLES === "undefined") return;
    ui.examples.innerHTML = LAB_EXAMPLES.map(function (example) {
      const source = example.source
        ? ' <a class="text-link" href="' + escapeHtml(example.source.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(example.source.titre) + '<span class="visually-hidden"> (s’ouvre dans un nouvel onglet)</span></a>'
        : "";
      return (
        '<li class="sample sample--' + escapeHtml(example.id) + '">' +
        '<p class="sample__label"><span class="sample__number">Exemple ' + escapeHtml(example.numero) + "</span>" + escapeHtml(example.categorie) + "</p>" +
        '<h3 class="sample__title">' + escapeHtml(example.titre) + "</h3>" +
        '<p class="sample__expected">' + escapeHtml(example.attendu) + "</p>" +
        '<p class="sample__status">' + escapeHtml(example.statut) + source + "</p>" +
        '<button class="btn btn--ghost sample__use" type="button" data-example="' + escapeHtml(example.id) + '">Utiliser cet exemple<span class="visually-hidden"> : ' + escapeHtml(example.titre) + "</span></button>" +
        "</li>"
      );
    }).join("");
  }

  ui.examples.addEventListener("click", function (event) {
    const button = event.target.closest("[data-example]");
    if (!button) return;
    const example = LAB_EXAMPLES.find(function (item) { return item.id === button.dataset.example; });
    if (!example) return;
    ui.text.value = example.texte;
    updateCount();
    showError("");
    ui.status.textContent = "Exemple " + example.numero + " chargé (" + example.categorie.toLowerCase() + ") : lancez l’analyse.";
    scrollTo(form);
    ui.text.focus({ preventScroll: true });
  });

  ui.toExamples.addEventListener("click", function (event) {
    event.preventDefault();
    const aside = document.getElementById("exemples");
    scrollTo(aside);
    const first = aside.querySelector("[data-example]");
    (first || aside).focus({ preventScroll: true });
  });

  ui.text.addEventListener("input", function () {
    updateCount();
    if (!ui.error.hidden) showError("");
  });

  ui.clear.addEventListener("click", function () {
    ui.text.value = "";
    updateCount();
    showError("");
    ui.status.textContent = "Le texte a été effacé.";
    ui.text.focus();
  });

  /* ---------- 2. The analysis, step by step ---------- */
  function renderProgress() {
    ui.progress.innerHTML = STEPS.map(function (step, index) {
      return (
        '<li class="step" data-step="' + step.id + '" data-state="attente">' +
        '<span class="step__mark" aria-hidden="true">' + (index + 1) + "</span>" +
        '<div class="step__body"><p class="step__label">' + escapeHtml(step.label) + ' <span class="step__who">' + escapeHtml(step.who) + "</span></p>" +
        '<p class="step__state"><span class="visually-hidden">État : </span><span data-step-state>' + STATE_WORDS.attente + '</span> <span class="step__time" data-step-time></span></p>' +
        '<p class="step__detail" data-step-detail></p></div></li>'
      );
    }).join("");
  }

  function setStep(id, state, detail, duration) {
    const item = ui.progress.querySelector('[data-step="' + id + '"]');
    if (!item) return;
    item.dataset.state = state;
    item.querySelector("[data-step-state]").textContent = STATE_WORDS[state] || state;
    item.querySelector("[data-step-detail]").textContent = detail || "";
    const time = item.querySelector("[data-step-time]");
    window.clearInterval(timer);
    if (state === "en_cours") {
      const started = Date.now();
      time.textContent = "";
      /* The real time spent, second by second: no invented percentage */
      timer = window.setInterval(function () { time.textContent = "(" + Math.floor((Date.now() - started) / 1000) + " s)"; }, 1000);
    } else {
      time.textContent = typeof duration === "number" ? "(" + seconds(duration) + ")" : "";
    }
  }

  function setBusy(value) {
    busy = value;
    ui.submit.disabled = value || !serverReady;
    ui.submit.textContent = value ? "Analyse en cours…" : "Analyser l’information";
    form.setAttribute("aria-busy", value ? "true" : "false");
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (busy) return;
    const message = checkText(ui.text.value);
    showError(message);
    if (message) {
      ui.text.focus();
      return;
    }
    if (!serverReady) {
      showError("Le laboratoire n’est pas disponible : " + ui.status.textContent);
      return;
    }
    const texte = ui.text.value.trim();
    renderProgress();
    ui.run.hidden = false;
    ui.report.hidden = true;
    const oldError = ui.run.querySelector(".lab-run__error");
    if (oldError) oldError.remove();
    setBusy(true);
    ui.status.textContent = "Analyse lancée : suivez les étapes ci-dessous.";
    scrollTo(ui.run);
    let current = "";

    MuseumApi.analyse(texte, function (step) {
      current = step.id;
      setStep(step.id, step.etat, step.detail, step.duree);
    }).then(function (response) {
      window.clearInterval(timer);
      setBusy(false);
      if (response.status !== 200 || !response.data.resultat) {
        const text = response.data.erreur || (response.status === 0 ? HINTS.injoignable : "L’analyse n’a pas pu aboutir. Réessayez dans un instant.");
        if (current) setStep(current, "impossible", text);
        const box = document.createElement("div");
        box.className = "lab-run__error";
        box.setAttribute("role", "alert");
        box.innerHTML = "<p>" + escapeHtml(text) + '</p><button class="btn btn--ghost" type="button">Réessayer</button>';
        box.querySelector("button").addEventListener("click", function () { form.requestSubmit(); });
        ui.run.querySelector(".container").appendChild(box);
        ui.status.textContent = text;
        return;
      }
      const started = Date.now();
      setStep("rapport", "en_cours");
      showReport(response.data.resultat, texte, true);
      setStep("rapport", "fait", "Rapport affiché", Date.now() - started);
      ui.status.textContent = "Analyse terminée : le rapport est affiché.";
      write("session", KEYS.last, { report: response.data.resultat, texte: texte });
      if (ui.keep.checked) saveHistory(response.data.resultat, texte);
    });
  });

  /* ---------- 3. The report ---------- */
  function dial(index) {
    const value = index.valeur;
    const radius = 52;
    const length = 2 * Math.PI * radius;
    const arc = value === null ? 0 : (value / 100) * length;
    const label = value === null
      ? "Indice de fiabilité des éléments examinés : non calculable"
      : "Indice de fiabilité des éléments examinés : " + value + " sur 100" + (index.suffisant ? "" : ", provisoire");
    return (
      '<div class="dial' + (index.suffisant ? "" : " dial--provisional") + '" role="img" aria-label="' + escapeHtml(label) + '">' +
      '<svg class="dial__svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<circle class="dial__track" cx="60" cy="60" r="' + radius + '"></circle>' +
      (arc > 0 ? '<circle class="dial__value" cx="60" cy="60" r="' + radius + '" stroke-dasharray="' + arc.toFixed(2) + " " + length.toFixed(2) + '"></circle>' : "") +
      "</svg>" +
      '<p class="dial__number" aria-hidden="true"><span class="dial__figure">' + (value === null ? "—" : value) + '<span class="dial__max">/100</span></span></p>' +
      "</div>"
    );
  }

  function meter(name, value, text, extraClass) {
    return (
      '<div class="gauge ' + (extraClass || "") + '">' +
      '<p class="gauge__head"><span class="gauge__name">' + escapeHtml(name) + '</span><span class="gauge__value">' + value + " %</span></p>" +
      '<div class="gauge__track" aria-hidden="true"><span class="gauge__fill" style="width:' + Math.max(0, Math.min(100, value)) + '%"></span></div>' +
      '<p class="gauge__text">' + text + "</p></div>"
    );
  }

  function range(index) {
    const min = index.fourchette.min;
    const max = index.fourchette.max;
    const marker = index.valeur === null ? "" : '<span class="range__marker" style="left:' + index.valeur + '%"></span>';
    const text = min === max
      ? "Tous les critères ont été évalués : l’indice ne dépend d’aucune inconnue."
      : "Si les critères non évaluables étaient connus, l’indice serait entre <strong>" + min + "</strong> et <strong>" + max + "</strong>.";
    return (
      '<div class="gauge gauge--range">' +
      '<p class="gauge__head"><span class="gauge__name">Fourchette possible</span><span class="gauge__value">' + min + " à " + max + "</span></p>" +
      '<div class="range" aria-hidden="true"><span class="range__band" style="left:' + min + "%;width:" + Math.max(1, max - min) + '%"></span>' + marker + "</div>" +
      '<p class="range__scale" aria-hidden="true"><span>0</span><span>50</span><span>100</span></p>' +
      '<p class="gauge__text">' + text + "</p></div>"
    );
  }

  function criteriaBlock(report) {
    const items = report.criteres.map(function (criterion) {
      const evaluated = criterion.note !== null;
      const cells = [1, 2, 3, 4, 5].map(function (step) {
        return '<span class="criterion__cell' + (evaluated && step <= criterion.note ? " is-on" : "") + '"></span>';
      }).join("");
      return (
        '<li class="criterion' + (evaluated ? "" : " criterion--na") + '">' +
        '<div class="criterion__head"><h4 class="criterion__name">' + escapeHtml(criterion.nom) + '</h4><span class="criterion__weight">' + criterion.poids + " %</span>" +
        '<span class="criterion__score">' + (evaluated ? criterion.note + "/5, " + escapeHtml(criterion.niveau).toLowerCase() : "Non évaluable") + "</span></div>" +
        '<div class="criterion__bar" aria-hidden="true">' + cells + "</div>" +
        '<p class="criterion__question">' + escapeHtml(criterion.question) + "</p>" +
        (evaluated ? "" : '<p class="criterion__na">' + escapeHtml(criterion.raisonNonEvaluable || "Information insuffisante.") + " Ce critère ne compte ni pour ni contre.</p>") +
        '<details class="criterion__details"><summary>Comment cette note est calculée</summary>' +
        "<p>" + escapeHtml(criterion.regle) + "</p>" + list(criterion.details, "Aucun détail.") +
        (evaluated ? '<p class="criterion__points">Points : ' + criterion.poids + " × " + criterion.note + " ÷ 5 = <strong>" + formatNumber(criterion.points) + "</strong></p>" : "") +
        "</details></li>"
      );
    }).join("");

    const evaluated = report.criteres.filter(function (criterion) { return criterion.note !== null; });
    const missing = report.criteres.filter(function (criterion) { return criterion.note === null; });
    const terms = evaluated.map(function (criterion) {
      return "<li>" + escapeHtml(criterion.nom) + " : " + criterion.poids + " × " + criterion.note + " ÷ 5 = <strong>" + formatNumber(criterion.points) + "</strong></li>";
    }).join("");
    const index = report.indice;
    const formula = index.valeur === null
      ? "<p>Aucun critère n’a pu être évalué : l’indice ne peut pas être calculé.</p>"
      : '<p class="lab-formula">Indice = ' + formatNumber(index.points) + " ÷ " + index.pointsPossibles + " × 100 = <strong>" + index.valeur + "</strong></p>";
    return (
      '<ol class="criteria" role="list">' + items + "</ol>" +
      '<div class="report-formula"><h4 class="report-subtitle">Le calcul complet, avec vos chiffres</h4>' +
      '<ul class="lab-list" role="list">' + terms + "</ul>" +
      (missing.length
        ? '<p class="report-formula__missing">Non évaluable : ' + missing.map(function (criterion) { return escapeHtml(criterion.nom) + " (" + criterion.poids + " %)"; }).join(", ") + ". Ces points ne sont ni gagnés ni perdus : ils réduisent la couverture.</p>"
        : "") +
      "<p>Points obtenus : <strong>" + formatNumber(index.points) + "</strong> sur " + index.pointsPossibles + " possibles.</p>" + formula +
      "</div>"
    );
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  }

  function verdictClass(claim) {
    if (!claim.verification) return "none";
    if (!claim.verification.compte) return "none";
    return claim.verification.code;
  }

  function claimTabs(report) {
    if (!report.affirmations.length) return '<p class="report-empty">Gemini n’a trouvé aucune affirmation dans ce texte.</p>';
    const tabs = report.affirmations.map(function (claim, index) {
      const verdict = claim.verification ? (claim.verification.compte ? claim.verification.verdict : "Pas confirmée par un lien") : (claim.claimType === "opinion" ? "Opinion, non vérifiée" : "Pas vérifiée");
      return (
        '<li><button class="claim-tab claim-tab--' + verdictClass(claim) + '" type="button" data-claim="' + index + '" aria-pressed="' + (index === 0) + '">' +
        '<span class="claim-tab__top"><span class="claim-tab__id">' + escapeHtml(claim.id) + "</span>" + escapeHtml(WORDS.importance[claim.importance]) + ", " + escapeHtml(WORDS.claimType[claim.claimType]).toLowerCase() + "</span>" +
        '<span class="claim-tab__text">' + escapeHtml(claim.claimText) + "</span>" +
        '<span class="claim-tab__verdict">' + escapeHtml(verdict) + "</span></button></li>"
      );
    }).join("");
    return '<div class="claims"><ul class="claims__list" role="list">' + tabs + '</ul><div class="claim-detail" data-claim-detail aria-live="polite">' + claimDetail(report.affirmations[0]) + "</div></div>";
  }

  function sourceLinks(sources) {
    return '<ul class="source-links" role="list">' + sources.map(function (source) {
      return '<li><a class="text-link" href="' + escapeHtml(source.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(source.titre) + '<span class="visually-hidden"> (s’ouvre dans un nouvel onglet)</span></a></li>';
    }).join("") + "</ul>";
  }

  function claimDetail(claim) {
    if (!claim) return "";
    let check;
    if (claim.claimType === "opinion") {
      check = "<p>C’est une opinion : elle se discute, mais elle ne se vérifie pas comme un fait.</p>";
    } else if (!claim.verification) {
      check = "<p>Cette affirmation n’a pas été confrontée à des sources.</p>";
    } else {
      check =
        '<p><strong>' + escapeHtml(claim.verification.verdict) + ".</strong> " + escapeHtml(claim.verification.explication) + "</p>" +
        (claim.verification.sources.length
          ? sourceLinks(claim.verification.sources)
          : "<p>Aucun lien fourni par Google n’appuie ce verdict : il n’est pas compté dans le calcul.</p>");
    }
    const sourceText = WORDS.sourceInText[claim.sourceInText] + (claim.sourceDescription ? " : " + claim.sourceDescription : "");
    const evidence = claim.availableEvidence ? claim.availableEvidence + " (éléments " + WORDS.evidenceQuality[claim.evidenceQuality] + ")" : "Aucun élément de preuve dans le texte.";
    return (
      '<h4 class="claim-detail__title">Affirmation ' + escapeHtml(claim.id) + "</h4>" +
      '<blockquote class="claim-detail__quote">' + escapeHtml(claim.claimText) + "</blockquote>" +
      '<dl class="facts">' +
      "<dt>Type</dt><dd>" + escapeHtml(WORDS.claimType[claim.claimType]) + ", " + escapeHtml(WORDS.importance[claim.importance]).toLowerCase() + "</dd>" +
      "<dt>Source dans le texte</dt><dd>" + escapeHtml(sourceText) + "</dd>" +
      "<dt>Preuves dans le texte</dt><dd>" + escapeHtml(evidence) + "</dd>" +
      "<dt>Vérifiabilité</dt><dd>" + escapeHtml(WORDS.verifiability[claim.verifiability]) + "</dd>" +
      "<dt>Précision</dt><dd>" + escapeHtml(WORDS.precision[claim.precision]) + "</dd>" +
      "<dt>Vérification par la recherche</dt><dd>" + check + "</dd>" +
      "<dt>Avis de l’IA, non vérifié</dt><dd>Affirmation " + escapeHtml(WORDS.aiKnowledge[claim.aiKnowledge]) + (claim.aiKnowledgeNote ? ". " + escapeHtml(claim.aiKnowledgeNote) : ".") + " Cet avis ne compte pas dans le calcul.</dd>" +
      "<dt>Confiance de l’analyse</dt><dd>" + escapeHtml(WORDS.confidence[claim.confidenceInAnalysis]) + "</dd>" +
      (claim.uncertainty ? "<dt>Ce qui reste incertain</dt><dd>" + escapeHtml(claim.uncertainty) + "</dd>" : "") +
      (claim.explanation ? "<dt>Explication</dt><dd>" + escapeHtml(claim.explanation) + "</dd>" : "") +
      "</dl>"
    );
  }

  function indicatorsBlock(report) {
    const origin = function (value) { return '<p class="indicator__origin">' + (value === "mesure" ? "Mesuré par notre code" : "Relevé par Gemini") + "</p>"; };
    const positives = report.indicateurs.positifs.map(function (item) {
      return '<li class="indicator indicator--ok"><p class="indicator__title">' + escapeHtml(item.description) + "</p><p>" + escapeHtml(item.explication) + "</p>" + origin(item.origine) + "</li>";
    }).join("");
    const alerts = report.indicateurs.alertes.map(function (item) {
      return (
        '<li class="indicator indicator--alert"><p class="indicator__title">' + escapeHtml(item.titre) +
        (item.gravite === "majeure" ? ' <span class="indicator__severity">majeur</span>' : "") + "</p>" +
        (item.extrait ? '<p class="indicator__excerpt">« ' + escapeHtml(item.extrait) + " »</p>" : "") +
        "<p>" + escapeHtml(item.explication) + "</p>" + origin(item.origine) + "</li>"
      );
    }).join("");
    const logic = report.indicateurs.logiques.map(function (item) {
      return "<li><strong>" + escapeHtml(item.description) + "</strong> (" + (item.severity === "majeure" ? "erreur majeure" : "erreur mineure") + "). " + escapeHtml(item.explanation) + "</li>";
    }).join("");
    const context = report.indicateurs.contexteManquant.map(function (item) {
      return "<li>" + escapeHtml(item.description) + (item.severity === "importante" ? " <em>(important)</em>" : "") + "</li>";
    }).join("");
    const numbers = report.indicateurs.chiffres.map(function (item) {
      return "<li><strong>" + escapeHtml(item.value) + "</strong> : " + escapeHtml(item.context) + " — " + (item.sourced ? "source indiquée" : "sans source") + "</li>";
    }).join("");
    const m = report.mesures;
    return (
      '<div class="indicators">' +
      '<div class="indicators__col"><h4 class="report-subtitle">Ce qui rassure</h4>' + (positives ? '<ul class="indicator-list" role="list">' + positives + "</ul>" : '<p class="report-empty">Aucun point rassurant n’a été relevé.</p>') + "</div>" +
      '<div class="indicators__col"><h4 class="report-subtitle">Signaux d’alerte</h4>' + (alerts ? '<ul class="indicator-list" role="list">' + alerts + "</ul>" : '<p class="report-empty">Aucun signal d’alerte n’a été relevé.</p>') + "</div>" +
      "</div>" +
      '<div class="report-columns">' +
      '<div><h4 class="report-subtitle">Le raisonnement</h4>' + (logic ? '<ul class="lab-list" role="list">' + logic + "</ul>" : '<p class="report-empty">Aucune erreur de raisonnement relevée.</p>') + "</div>" +
      '<div><h4 class="report-subtitle">Le contexte qui manque</h4>' + (context ? '<ul class="lab-list" role="list">' + context + "</ul>" : '<p class="report-empty">Aucun manque important relevé.</p>') + "</div>" +
      '<div><h4 class="report-subtitle">Les chiffres du texte</h4>' + (numbers ? '<ul class="lab-list" role="list">' + numbers + "</ul>" : '<p class="report-empty">Gemini n’a relevé aucun chiffre à vérifier.</p>') + "</div>" +
      "</div>" +
      '<div class="measures"><h4 class="report-subtitle">Les mesures de notre code, sans IA</h4><ul class="measures__list" role="list">' +
      "<li><strong>" + m.mots + "</strong> mots</li><li><strong>" + m.phrases + "</strong> phrases</li><li><strong>" + m.nombres + "</strong> nombres</li>" +
      "<li><strong>" + m.exclamations + "</strong> points d’exclamation</li><li><strong>" + m.partMajuscules + " %</strong> de mots en majuscules</li>" +
      "<li><strong>" + m.marqueurs.length + "</strong> famille(s) de mots à surveiller</li></ul></div>"
    );
  }

  function sourcesBlock(report) {
    const search = report.recherche;
    if (!search.utilisee) {
      return (
        '<p class="notice notice--warning">Cette analyse repose principalement sur les caractéristiques du texte. Les faits présentés n’ont pas été vérifiés auprès de sources externes.</p>' +
        (search.raison ? "<p>Raison : " + escapeHtml(search.raison) + "</p>" : "")
      );
    }
    const backs = {};
    report.affirmations.forEach(function (claim) {
      if (!claim.verification) return;
      claim.verification.sources.forEach(function (source) {
        (backs[source.id] = backs[source.id] || []).push(claim.id + " (" + claim.verification.verdict.toLowerCase() + ")");
      });
    });
    const sources = search.sources.map(function (source) {
      return (
        '<li class="source"><a class="text-link source__link" href="' + escapeHtml(source.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(source.titre) +
        '<span class="visually-hidden"> (s’ouvre dans un nouvel onglet)</span></a>' +
        '<p class="source__type">' + escapeHtml(source.typeLibelle) + "</p>" +
        "<p>" + (backs[source.id] ? "Appuie : " + escapeHtml(backs[source.id].join(", ")) + "." : "Consultée par la recherche, sans lien direct avec une affirmation précise.") + "</p></li>"
      );
    }).join("");
    return (
      '<div class="search-result"><h4 class="report-subtitle">La réponse de la recherche Google</h4>' +
      '<p class="search-result__note">Réponse écrite par Gemini à partir de la recherche Google, affichée sans modification, avec les suggestions de recherche de Google.</p>' +
      '<div class="search-result__text">' + paragraphs(search.texte) + "</div>" +
      '<div class="search-suggestions" data-search-suggestions></div></div>' +
      '<h4 class="report-subtitle">Les sources trouvées (' + search.sources.length + ")</h4>" +
      (sources ? '<ul class="sources" role="list">' + sources + "</ul>" : '<p class="report-empty">La recherche n’a renvoyé aucun lien.</p>') +
      '<p class="report-small">Le type de chaque site vient d’une liste écrite par notre équipe, pas de l’IA. Les liens sont ceux fournis par Google : ils passent par une adresse de redirection de Google.</p>'
    );
  }

  /* Google requires its "Search Suggestions" to be shown with the searched answer.
     They are cleaned (no script, no event) and isolated in a shadow DOM so their styles stay inside. */
  function showSuggestions(host, html) {
    if (!host || !html || !host.attachShadow || host.shadowRoot) return;
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("script, iframe, object, embed, base, meta, link").forEach(function (node) { node.remove(); });
    doc.querySelectorAll("*").forEach(function (node) {
      Array.prototype.slice.call(node.attributes).forEach(function (attribute) {
        if (/^on/i.test(attribute.name) || /^\s*javascript:/i.test(attribute.value)) node.removeAttribute(attribute.name);
      });
    });
    host.attachShadow({ mode: "open" }).innerHTML = doc.head.innerHTML + doc.body.innerHTML;
  }

  function notices(report) {
    const items = [];
    if (report.domaineSensible && SENSITIVE[report.domaineSensible]) items.push('<p class="notice notice--warning">' + escapeHtml(SENSITIVE[report.domaineSensible]) + "</p>");
    if (report.indicateurs.alertes.some(function (alert) { return alert.titre === "Instructions adressées à une IA"; })) {
      items.push('<p class="notice">Ce texte contenait des ordres adressés à une intelligence artificielle. Ils ont été ignorés : le laboratoire analyse un texte, il ne lui obéit jamais.</p>');
    }
    return items.join("");
  }

  function showReport(report, texte, focus) {
    const index = report.indice;
    const date = new Date(report.date);
    const verdict = index.suffisant ? index.categorie : "Évaluation insuffisante pour établir une conclusion fiable.";
    const evaluatedCount = report.criteres.filter(function (criterion) { return criterion.note !== null; }).length;
    const models = "Gemini (" + escapeHtml(report.modeles.analyse) + ")" + (report.modeles.recherche ? ", recherche Google (" + escapeHtml(report.modeles.recherche) + ")" : "");

    ui.reportBody.innerHTML =
      '<header class="report-header"><h2 class="section-title" id="report-title">Le rapport d’enquête</h2>' +
      '<p class="report-meta">Analyse du ' + escapeHtml(date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })) + " à " + escapeHtml(date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })) + ", avec " + models + ".</p></header>" +

      '<details class="report-text"' + (texte.length <= 700 ? " open" : "") + '><summary>Le texte examiné (' + texte.length.toLocaleString("fr-FR") + " caractères)</summary>" +
      '<div class="report-text__body">' + paragraphs(texte) + "</div></details>" +

      '<div class="report-main">' + dial(index) +
      '<div class="report-verdict"><p class="report-verdict__label">Indice de fiabilité des éléments examinés</p>' +
      '<p class="report-verdict__category">' + escapeHtml(verdict) + "</p>" +
      (!index.suffisant && index.valeur !== null ? '<p class="report-verdict__provisional">Indice provisoire : ' + index.valeur + "/100 (" + escapeHtml(index.categorie).toLowerCase() + "). Il repose sur trop peu d’éléments pour être une conclusion.</p>" : "") +
      '<p class="report-verdict__summary">' + escapeHtml(report.resume) + "</p>" +
      '<p class="report-verdict__note">Cet indice n’est pas la probabilité que l’information soit vraie : il résume la qualité des éléments que le laboratoire a pu examiner.</p></div></div>' +

      '<div class="report-gauges">' +
      meter("Couverture de l’analyse", index.couverture, evaluatedCount + " critère(s) sur 6 évalués. Sous 80 %, le laboratoire ne conclut pas.") +
      range(index) +
      meter("Incertitude", index.incertitude.valeur, "Niveau <strong>" + escapeHtml(index.incertitude.niveau) + "</strong>. Part des affirmations confrontées à des sources : " + index.incertitude.partVerifiee + " %.", "gauge--uncertainty") +
      "</div>" + notices(report) +

      reportSection("criteres", "Le calcul, critère par critère", "Chaque note vient d’une règle publique appliquée aux observations. Ouvrez un critère pour voir le calcul.", criteriaBlock(report)) +
      reportSection("affirmations", "Le détecteur d’affirmations", "Le texte découpé en affirmations. Choisissez-en une pour voir son analyse.", claimTabs(report)) +
      reportSection("indices", "Ce que notre analyse a détecté", "", indicatorsBlock(report)) +
      reportSection("pour-contre", "Les deux côtés de l’information", "Une information peut avoir plusieurs dimensions : voici ce qui plaide pour elle, et ce qui la questionne.",
        '<div class="report-columns report-columns--two"><div><h4 class="report-subtitle">Ce qui la soutient</h4>' + list(report.pourContre.pour, "Aucun argument relevé.") + "</div>" +
        '<div><h4 class="report-subtitle">Ce qui la questionne</h4>' + list(report.pourContre.contre, "Aucun argument relevé.") + "</div></div>") +
      reportSection("incertain", "Ce que nous ne pouvons pas encore confirmer", "Une analyse honnête dit aussi ce qu’elle ne sait pas.",
        '<div class="report-columns report-columns--two">' +
        '<div><h4 class="report-subtitle">À vérifier ailleurs</h4>' + list(report.incertain.aVerifier, "Toutes les affirmations factuelles ont été confrontées à des sources.") + "</div>" +
        '<div><h4 class="report-subtitle">Les preuves qui manquent</h4>' + list(report.incertain.preuvesManquantes, "Gemini n’a pas signalé de preuve manquante.") + "</div>" +
        '<div><h4 class="report-subtitle">Pourquoi c’est incertain</h4>' + list(report.incertain.raisons, "Aucune raison particulière signalée.") + "</div>" +
        '<div><h4 class="report-subtitle">Les limites de cette analyse</h4>' + list(report.incertain.limites, "") + "</div></div>") +
      reportSection("sources", "Sources et preuves", "", sourcesBlock(report)) +
      reportSection("verifier", "Ce que vous pouvez vérifier vous-même", "",
        '<div class="report-columns report-columns--two"><div><h4 class="report-subtitle">Pour ce texte</h4>' + list(report.verifications, "Pas de suggestion particulière.") + "</div>" +
        '<div><h4 class="report-subtitle">Les bons réflexes</h4>' + list(typeof LAB_REFLEXES === "undefined" ? [] : LAB_REFLEXES, "") + "</div></div>") +
      reportSection("parcours", "Le parcours de votre analyse", "Les étapes réellement exécutées, avec leur durée.",
        '<ol class="journey" role="list">' + report.parcours.map(function (step) {
          return '<li class="journey__step"><p class="journey__name">' + escapeHtml(step.etape) + '</p><p class="journey__detail">' + escapeHtml(step.detail) + " (" + seconds(step.duree) + ")</p></li>";
        }).join("") + '<li class="journey__step"><p class="journey__name">Rapport affiché dans votre navigateur</p><p class="journey__detail">Rien n’a été enregistré sur le serveur.</p></li></ol>') +

      '<div class="report-actions"><button class="btn btn--primary" type="button" data-lab-print>Imprimer ou enregistrer en PDF</button>' +
      '<button class="btn btn--ghost" type="button" data-lab-again>Analyser un autre texte</button></div>';

    showSuggestions(ui.reportBody.querySelector("[data-search-suggestions]"), report.recherche.suggestionsHtml);

    ui.reportBody.querySelectorAll("[data-claim]").forEach(function (button) {
      button.addEventListener("click", function () {
        ui.reportBody.querySelectorAll("[data-claim]").forEach(function (other) { other.setAttribute("aria-pressed", String(other === button)); });
        ui.reportBody.querySelector("[data-claim-detail]").innerHTML = claimDetail(report.affirmations[Number(button.dataset.claim)]);
      });
    });
    ui.reportBody.querySelector("[data-lab-print]").addEventListener("click", function () { window.print(); });
    ui.reportBody.querySelector("[data-lab-again]").addEventListener("click", function () {
      scrollTo(form);
      ui.text.focus({ preventScroll: true });
      ui.text.select();
    });

    ui.report.hidden = false;
    if (focus) {
      ui.report.focus({ preventScroll: true });
      scrollTo(ui.report);
    }
  }

  function reportSection(id, title, intro, body) {
    return (
      '<section class="report-section" aria-labelledby="rapport-' + id + '"><h3 class="report-section__title" id="rapport-' + id + '">' + escapeHtml(title) + "</h3>" +
      (intro ? '<p class="report-section__intro">' + escapeHtml(intro) + "</p>" : "") + body + "</section>"
    );
  }

  /* ---------- 4. History, only when the visitor asks for it ---------- */
  function history() {
    const items = read("local", KEYS.history);
    return Array.isArray(items) ? items : [];
  }

  function saveHistory(report, texte) {
    const items = history().filter(function (item) { return item.texte !== texte; });
    items.unshift({ date: report.date, texte: texte, report: report });
    write("local", KEYS.history, items.slice(0, 5));
    renderHistory();
  }

  function renderHistory() {
    const items = history();
    ui.history.hidden = !items.length;
    ui.historyList.innerHTML = items.map(function (item, index) {
      const index100 = item.report && item.report.indice ? item.report.indice.valeur : null;
      return (
        '<li class="lab-history__item"><button class="lab-history__open" type="button" data-history="' + index + '">' +
        '<span class="lab-history__date">' + escapeHtml(new Date(item.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })) + "</span>" +
        '<span class="lab-history__extract">' + escapeHtml(item.texte.slice(0, 90)) + (item.texte.length > 90 ? "…" : "") + "</span>" +
        '<span class="lab-history__score">' + (index100 === null ? "—" : index100 + "/100") + "</span></button></li>"
      );
    }).join("");
  }

  ui.historyList.addEventListener("click", function (event) {
    const button = event.target.closest("[data-history]");
    if (!button) return;
    const item = history()[Number(button.dataset.history)];
    if (!item) return;
    ui.text.value = item.texte;
    updateCount();
    ui.run.hidden = true;
    showReport(item.report, item.texte, true);
  });

  ui.historyClear.addEventListener("click", function () {
    remove("local", KEYS.history);
    renderHistory();
    ui.status.textContent = "L’historique a été effacé de cet appareil.";
  });

  ui.keep.addEventListener("change", function () {
    write("local", KEYS.keep, ui.keep.checked);
    ui.status.textContent = ui.keep.checked
      ? "Vos prochaines analyses seront gardées sur cet appareil (5 au plus)."
      : "Vos prochaines analyses ne seront plus gardées. Pour effacer les anciennes, utilisez « Effacer l’historique ».";
  });

  /* ---------- 5. Learning cards and quiz ---------- */
  function renderCards() {
    if (typeof LAB_CARDS === "undefined") return;
    ui.cards.innerHTML = LAB_CARDS.map(function (card) {
      return (
        '<details class="learn-card"><summary class="learn-card__question">' + escapeHtml(card.question) + "</summary>" +
        '<div class="learn-card__body"><p>' + escapeHtml(card.texte) + '</p><p class="learn-card__reflex"><strong>Le bon réflexe :</strong> ' + escapeHtml(card.reflexe) + "</p></div></details>"
      );
    }).join("");
  }

  const quiz = { index: 0, score: 0 };

  function renderQuestion() {
    const total = LAB_QUIZ.length;
    if (quiz.index >= total) {
      const message = quiz.score === total
        ? "Parfait : vous avez l’œil d’un enquêteur."
        : quiz.score >= total - 2
          ? "Très bien : relisez les explications des questions manquées."
          : "Les cartes ci-dessus donnent les réflexes pour faire mieux.";
      ui.quiz.innerHTML =
        '<p class="quiz__result" role="status">Votre score : <strong>' + quiz.score + " sur " + total + "</strong>. " + escapeHtml(message) + "</p>" +
        '<button class="btn btn--primary" type="button" data-quiz-restart>Recommencer le défi</button>';
      ui.quiz.querySelector("[data-quiz-restart]").addEventListener("click", function () {
        quiz.index = 0;
        quiz.score = 0;
        renderQuestion();
        ui.quiz.querySelector(".quiz__choice").focus();
      });
      return;
    }
    const question = LAB_QUIZ[quiz.index];
    ui.quiz.innerHTML =
      '<p class="quiz__progress">Question ' + (quiz.index + 1) + " sur " + total + "</p>" +
      '<fieldset class="quiz__question"><legend class="quiz__statement">« ' + escapeHtml(question.affirmation) + " »</legend>" +
      '<div class="quiz__choices">' + LAB_QUIZ_CHOICES.map(function (choice) {
        return '<button class="quiz__choice" type="button" data-choice="' + choice.id + '">' + escapeHtml(choice.label) + "</button>";
      }).join("") + "</div></fieldset>" +
      '<div class="quiz__feedback" data-quiz-feedback role="status"></div>' +
      '<button class="btn btn--primary quiz__next" type="button" data-quiz-next hidden>' + (quiz.index + 1 < total ? "Question suivante" : "Voir mon score") + "</button>";

    ui.quiz.querySelectorAll("[data-choice]").forEach(function (button) {
      button.addEventListener("click", function () {
        const right = button.dataset.choice === question.reponse;
        if (right) quiz.score += 1;
        const answer = LAB_QUIZ_CHOICES.find(function (choice) { return choice.id === question.reponse; });
        ui.quiz.querySelectorAll("[data-choice]").forEach(function (other) {
          other.disabled = true;
          if (other.dataset.choice === question.reponse) other.classList.add("is-answer");
          if (other === button && !right) other.classList.add("is-wrong");
        });
        button.setAttribute("aria-pressed", "true");
        ui.quiz.querySelector("[data-quiz-feedback]").innerHTML =
          '<p class="quiz__verdict quiz__verdict--' + (right ? "right" : "wrong") + '">' + (right ? "Bonne réponse." : "Pas tout à fait : la bonne réponse était « " + escapeHtml(answer.label) + " ».") + "</p>" +
          "<p>" + escapeHtml(question.explication) + "</p>";
        const next = ui.quiz.querySelector("[data-quiz-next]");
        next.hidden = false;
        next.focus();
      });
    });
    ui.quiz.querySelector("[data-quiz-next]").addEventListener("click", function () {
      quiz.index += 1;
      renderQuestion();
      const first = ui.quiz.querySelector(".quiz__choice, [data-quiz-restart]");
      if (first) first.focus();
    });
  }

  /* Printing: every detail of the report is opened, then closed again */
  let openedForPrint = [];
  window.addEventListener("beforeprint", function () {
    openedForPrint = Array.prototype.filter.call(ui.reportBody.querySelectorAll("details"), function (item) { return !item.open; });
    openedForPrint.forEach(function (item) { item.open = true; });
  });
  window.addEventListener("afterprint", function () {
    openedForPrint.forEach(function (item) { item.open = false; });
    openedForPrint = [];
  });

  /* ---------- Start ---------- */
  renderExamples();
  renderCards();
  if (typeof LAB_QUIZ !== "undefined") renderQuestion();
  updateCount();
  ui.keep.checked = read("local", KEYS.keep) === true;
  renderHistory();
  setBusy(false);

  /* The last report of this tab comes back after a visit to a source (cleared when the tab closes) */
  const last = read("session", KEYS.last);
  if (last && last.report && last.texte) {
    ui.text.value = last.texte;
    updateCount();
    showReport(last.report, last.texte, false);
  }

  MuseumApi.getHealth().then(function (health) {
    if (!health) {
      ui.status.textContent = HINTS.sansServeur;
    } else if (!health.laboratoire) {
      ui.status.textContent = HINTS.sansCle;
    } else {
      serverReady = true;
      ui.status.textContent = "";
    }
    setBusy(false);
  });
})();
