/* =========================================================
   MUSEUM 2046 — Truth Lab : le barème et la formule
   Pure mathematics, no AI here.

   Gemini never gives a score. It only reports OBSERVATIONS about the
   text (each claim: is a source named? can it be checked? is it
   precise? which reasoning errors? which manipulative words?), and
   Google Search gives VERDICTS backed by links. This file turns these
   observations into a 0-5 rating per criterion with public rules,
   then computes the index, the coverage, the possible range and the
   uncertainty. Every rule is written below and shown to the visitor.
   ========================================================= */

export type CriterionId = "sources" | "preuves" | "logique" | "verifiabilite" | "contexte" | "langage";

export const CRITERIA: { id: CriterionId; nom: string; poids: number; question: string }[] = [
  { id: "sources", nom: "Qualité et traçabilité des sources", poids: 25, question: "Peut-on remonter à une source fiable ?" },
  { id: "preuves", nom: "Solidité des preuves", poids: 25, question: "Des sources trouvées confirment-elles les affirmations ?" },
  { id: "logique", nom: "Cohérence logique", poids: 20, question: "Le raisonnement tient-il debout ?" },
  { id: "verifiabilite", nom: "Vérifiabilité des affirmations", poids: 15, question: "Peut-on vérifier ce qui est affirmé ?" },
  { id: "contexte", nom: "Contexte et précision", poids: 10, question: "Dates, lieux, chiffres et acteurs sont-ils précis ?" },
  { id: "langage", nom: "Indices de manipulation du langage", poids: 5, question: "Le texte évite-t-il l’urgence, l’exagération, l’émotion ?" }
];

export const LABELS = ["Très faible", "Faible", "Insuffisant", "Moyen", "Bon", "Excellent"];

/** Below this coverage (in %), no conclusion is given.
    80 % means: without the outside evidence (25 % of the weight), the lab does not conclude. */
export const MIN_COVERAGE = 80;

/* ---------- What the rules read ---------- */

export type Verdict = "confirmee" | "contredite" | "nuancee" | "non_trouvee";
export type SourceKind = "institution" | "reconnu" | "autre";

export interface ClaimFacts {
  id: string;
  claimType: "fait" | "chiffre" | "opinion" | "prediction" | "temoignage";
  importance: "principale" | "secondaire";
  sourceInText: "primaire" | "secondaire" | "vague" | "aucune";
  verifiability: "verifiable" | "partielle" | "inverifiable";
  precision: "precise" | "partielle" | "imprecise";
  /** Google Search verdict, only when at least one source link backs it */
  verdict: Verdict | null;
  /** The best kind of site among the links that back the verdict */
  bestSource: SourceKind | null;
}

export interface TextFacts {
  claims: ClaimFacts[];
  logical: { severity: "majeure" | "mineure" }[];
  aiIndicators: { severity: "majeure" | "mineure" }[];
  missingContext: { severity: "importante" | "secondaire" }[];
  /** Families of manipulative wording measured by our own code (urgence, absolu...) */
  measuredFamilies: string[];
  /** Was Google Search used for this analysis? */
  searchUsed: boolean;
}

export interface CriterionResult {
  id: CriterionId;
  nom: string;
  poids: number;
  question: string;
  note: number | null; // null = not evaluable
  niveau: string | null;
  points: number | null; // poids × note / 5
  regle: string;
  details: string[];
  raisonNonEvaluable?: string;
}

/* ---------- The rules (one per criterion) ---------- */

const IMPORTANCE = { principale: 2, secondaire: 1 } as const;
const TEXT_SOURCE = { primaire: 5, secondaire: 3, vague: 1, aucune: 0 } as const;
const FOUND_SOURCE = { institution: 5, reconnu: 4, autre: 2 } as const;
const VERDICT = { confirmee: 5, nuancee: 3, contredite: 0 } as const;
const VERIFIABILITY = { verifiable: 5, partielle: 3, inverifiable: 0 } as const;
const PRECISION = { precise: 5, partielle: 3, imprecise: 1 } as const;

const VERDICT_WORDS: Record<Verdict, string> = { confirmee: "confirmée", contredite: "contredite", nuancee: "nuancée", non_trouvee: "non trouvée" };
const SOURCE_WORDS: Record<SourceKind, string> = { institution: "institution ou recherche", reconnu: "média ou encyclopédie reconnus", autre: "autre site" };

/** Rounds half up (2.5 -> 3), to a whole rating between 0 and 5 */
export function toRating(value: number): number {
  return Math.min(5, Math.max(0, Math.floor(value + 0.5)));
}

function weightedMean(items: { value: number; weight: number }[]): number {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  return items.reduce((sum, item) => sum + item.value * item.weight, 0) / total;
}

function decimal(value: number): string {
  return (Math.round(value * 10) / 10).toString().replace(".", ",");
}

const isFactual = (claim: ClaimFacts) => claim.claimType !== "opinion";

export function rateCriteria(facts: TextFacts): CriterionResult[] {
  const factual = facts.claims.filter(isFactual);
  const results: Record<CriterionId, Omit<CriterionResult, "id" | "nom" | "poids" | "question" | "niveau" | "points">> = {
    sources: rateSources(factual),
    preuves: rateEvidence(factual, facts.searchUsed),
    logique: rateLogic(facts),
    verifiabilite: rateVerifiability(factual),
    contexte: rateContext(factual, facts),
    langage: rateLanguage(facts)
  };
  return CRITERIA.map((criterion) => {
    const result = results[criterion.id];
    return {
      ...criterion,
      ...result,
      niveau: result.note === null ? null : LABELS[result.note]!,
      points: result.note === null ? null : (criterion.poids * result.note) / 5
    };
  });
}

function rateSources(factual: ClaimFacts[]) {
  const regle =
    "Pour chaque affirmation factuelle : la meilleure des deux traces. Source citée dans le texte : primaire 5, secondaire 3, vague 1, aucune 0. " +
    "Source trouvée par Google qui confirme ou nuance : institution ou recherche 5, média reconnu 4, autre site 2. " +
    "Puis moyenne pondérée (affirmation principale ×2, secondaire ×1), arrondie.";
  if (!factual.length) return { note: null, regle, details: [], raisonNonEvaluable: "Le texte ne contient pas d’affirmation factuelle (seulement des opinions)." };
  const details: string[] = [];
  const items = factual.map((claim) => {
    const text = TEXT_SOURCE[claim.sourceInText];
    const backed = claim.verdict === "confirmee" || claim.verdict === "nuancee";
    const found = backed && claim.bestSource ? FOUND_SOURCE[claim.bestSource] : 0;
    const value = Math.max(text, found);
    details.push(
      `${claim.id} (${claim.importance}) : source dans le texte « ${claim.sourceInText} » = ${text}` +
        (backed && claim.bestSource ? `, source trouvée « ${SOURCE_WORDS[claim.bestSource]} » = ${found}` : ", aucune source trouvée qui la confirme") +
        ` → ${value}`
    );
    return { value, weight: IMPORTANCE[claim.importance] };
  });
  const mean = weightedMean(items);
  details.push(`Moyenne pondérée : ${decimal(mean)} → note ${toRating(mean)}/5`);
  return { note: toRating(mean), regle, details };
}

function rateEvidence(factual: ClaimFacts[], searchUsed: boolean) {
  const regle =
    "Seules comptent les affirmations qu’une recherche Google a confrontées à des sources, avec au moins un lien : confirmée 5, nuancée 3, contredite 0. " +
    "Une affirmation « non trouvée » n’est pas comptée comme fausse : l’absence de preuve n’est pas une preuve du contraire. Moyenne pondérée, arrondie.";
  if (!searchUsed) return { note: null, regle, details: [], raisonNonEvaluable: "La recherche Google n’a pas pu être utilisée : aucune preuve extérieure n’a été examinée." };
  const checked = factual.filter((claim) => claim.verdict && claim.verdict !== "non_trouvee");
  if (!checked.length) return { note: null, regle, details: factual.map((claim) => `${claim.id} : ${claim.verdict ? VERDICT_WORDS[claim.verdict] : "pas de verdict appuyé par une source"}`), raisonNonEvaluable: "Aucune source trouvée ne confirme ni ne contredit les affirmations." };
  const details: string[] = [];
  const items = checked.map((claim) => {
    const value = VERDICT[claim.verdict as Exclude<Verdict, "non_trouvee">];
    details.push(`${claim.id} (${claim.importance}) : ${VERDICT_WORDS[claim.verdict!]} = ${value}`);
    return { value, weight: IMPORTANCE[claim.importance] };
  });
  for (const claim of factual) if (!checked.includes(claim)) details.push(`${claim.id} : non comptée (${claim.verdict ? VERDICT_WORDS[claim.verdict] : "pas de verdict appuyé par une source"})`);
  const mean = weightedMean(items);
  details.push(`Moyenne pondérée : ${decimal(mean)} → note ${toRating(mean)}/5`);
  return { note: toRating(mean), regle, details };
}

function rateLogic(facts: TextFacts) {
  const regle = "On part de 5 et on retire 2 points par erreur de raisonnement majeure, 1 point par erreur mineure (minimum 0).";
  if (!facts.claims.length) return { note: null, regle, details: [], raisonNonEvaluable: "Aucune affirmation n’a été trouvée dans le texte." };
  const major = facts.logical.filter((item) => item.severity === "majeure").length;
  const minor = facts.logical.length - major;
  const note = Math.max(0, 5 - 2 * major - minor);
  return { note, regle, details: [`${major} erreur(s) majeure(s), ${minor} mineure(s) : 5 − ${2 * major} − ${minor} = ${note}`] };
}

function rateVerifiability(factual: ClaimFacts[]) {
  const regle = "Pour chaque affirmation factuelle : vérifiable 5, partiellement vérifiable 3, invérifiable 0. Moyenne pondérée, arrondie.";
  if (!factual.length) return { note: null, regle, details: [], raisonNonEvaluable: "Les opinions ne se vérifient pas comme des faits." };
  const details = factual.map((claim) => `${claim.id} (${claim.importance}) : ${claim.verifiability} = ${VERIFIABILITY[claim.verifiability]}`);
  const mean = weightedMean(factual.map((claim) => ({ value: VERIFIABILITY[claim.verifiability], weight: IMPORTANCE[claim.importance] })));
  details.push(`Moyenne pondérée : ${decimal(mean)} → note ${toRating(mean)}/5`);
  return { note: toRating(mean), regle, details };
}

function rateContext(factual: ClaimFacts[], facts: TextFacts) {
  const regle = "Pour chaque affirmation factuelle : précise 5, partielle 3, imprécise 1. Moyenne pondérée, puis −1 par élément de contexte important qui manque (au plus −2), arrondie.";
  if (!factual.length) return { note: null, regle, details: [], raisonNonEvaluable: "Aucune affirmation factuelle à situer dans son contexte." };
  const details = factual.map((claim) => `${claim.id} (${claim.importance}) : ${claim.precision} = ${PRECISION[claim.precision]}`);
  const mean = weightedMean(factual.map((claim) => ({ value: PRECISION[claim.precision], weight: IMPORTANCE[claim.importance] })));
  const missing = Math.min(2, facts.missingContext.filter((item) => item.severity === "importante").length);
  const note = toRating(mean - missing);
  details.push(`Moyenne pondérée ${decimal(mean)} − ${missing} (contexte manquant) → note ${note}/5`);
  return { note, regle, details };
}

function rateLanguage(facts: TextFacts) {
  const regle =
    "On part de 5 (aucun indice) et on retire le plus grand de deux comptes : les indices relevés par l’IA (majeur 2, mineur 1) " +
    "et les familles de mots mesurées par notre code (urgence, absolu, complot, émotion, ponctuation, majuscules, autorité vague : 1 par famille). Minimum 0.";
  const ai = Math.min(5, facts.aiIndicators.reduce((sum, item) => sum + (item.severity === "majeure" ? 2 : 1), 0));
  const measured = Math.min(5, facts.measuredFamilies.length);
  const note = Math.max(0, 5 - Math.max(ai, measured));
  return {
    note,
    regle,
    details: [
      `Indices relevés par l’IA : ${ai} point(s)`,
      `Familles mesurées par notre code : ${measured}${facts.measuredFamilies.length ? ` (${facts.measuredFamilies.join(", ")})` : ""}`,
      `5 − max(${ai}, ${measured}) = ${note}`
    ]
  };
}

/* ---------- The index ---------- */

export const CATEGORIES: { min: number; nom: string }[] = [
  { min: 80, nom: "Indices de fiabilité élevés" },
  { min: 60, nom: "Plutôt crédible" },
  { min: 40, nom: "Incertain — preuves insuffisantes" },
  { min: 20, nom: "Plusieurs signaux d’alerte" },
  { min: 0, nom: "Indices de fiabilité très faibles" }
];

export interface IndexResult {
  /** Index of the examined elements, 0-100 (null when nothing could be evaluated) */
  valeur: number | null;
  categorie: string | null;
  /** Is the coverage enough to give a conclusion? */
  suffisant: boolean;
  /** Total weight of the evaluated criteria, in % */
  couverture: number;
  /** Points earned and points possible (evaluated criteria only) */
  points: number;
  pointsPossibles: number;
  /** What the index could be if the missing criteria were known (0 to 5 each) */
  fourchette: { min: number; max: number };
  incertitude: { valeur: number; niveau: "faible" | "moyenne" | "élevée"; partVerifiee: number };
}

export function computeIndex(criteria: CriterionResult[], facts: TextFacts): IndexResult {
  const evaluated = criteria.filter((criterion) => criterion.note !== null);
  const points = evaluated.reduce((sum, criterion) => sum + (criterion.points ?? 0), 0);
  const possible = evaluated.reduce((sum, criterion) => sum + criterion.poids, 0);
  const missing = 100 - possible;
  const valeur = possible > 0 ? Math.round((points / possible) * 100) : null;
  const couverture = possible; // the weights add up to 100
  const factual = facts.claims.filter(isFactual);
  const verified = factual.filter((claim) => claim.verdict && claim.verdict !== "non_trouvee").length;
  const partVerifiee = factual.length ? verified / factual.length : 0;
  /* Never 100 % certain: an automatic analysis always keeps a margin of error */
  const certitude = (couverture / 100) * (0.5 + 0.4 * partVerifiee);
  const incertitude = Math.round(100 - certitude * 100);
  return {
    valeur,
    categorie: valeur === null ? null : CATEGORIES.find((category) => valeur >= category.min)!.nom,
    suffisant: couverture >= MIN_COVERAGE && valeur !== null,
    couverture,
    points,
    pointsPossibles: possible,
    fourchette: { min: Math.round(points), max: Math.round(points + missing) },
    incertitude: { valeur: incertitude, niveau: incertitude <= 30 ? "faible" : incertitude <= 55 ? "moyenne" : "élevée", partVerifiee: Math.round(partVerifiee * 100) }
  };
}
