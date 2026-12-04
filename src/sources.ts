/* =========================================================
   MUSEUM 2046 — Truth Lab : les sources et les preuves
   - which kind of site is a source (our public list, not the AI);
   - reading the Google Search verdicts and the links that back them.
   A link is never written by the AI: every link comes from the
   "groundingMetadata" that Google returns with a searched answer.
   ========================================================= */

import type { SourceKind, Verdict } from "./score.js";

/* Institutions, public research, official data, scientific publishers */
const INSTITUTION_PATTERNS: RegExp[] = [
  /\.gouv\.[a-z]{2,3}$/,
  /(^|\.)gouv\.fr$/,
  /\.gov(\.[a-z]{2})?$/,
  /\.edu(\.[a-z]{2})?$/,
  /\.ac\.[a-z]{2}$/,
  /\.int$/,
  /(^|\.)europa\.eu$/,
  /(^|\.)un\.org$/,
  /(^|\.)(unep|unesco|oecd|worldbank|imf|fao|ilo|ipbes|ourworldindata)\.org$/,
  /(^|\.)ipcc\.ch$/,
  /(^|\.)(cnrs|inserm|inrae|inria|ird|cea|cnes|insee|pasteur|ademe|has-sante|ameli|meteofrance|ifremer|ined|banque-france|vie-publique|service-public|legifrance|data\.gouv|hal\.science|hal)\.fr$/,
  /(^|\.)univ-[a-z0-9-]+\.fr$/,
  /(^|\.)u-[a-z0-9-]+\.fr$/,
  /(^|\.)(sorbonne-universite|universite-paris-saclay|uca|ens|polytechnique|sciencespo)\.fr$/,
  /(^|\.)(nature|science|sciencedirect|thelancet|nejm|bmj|cell|pnas|springer|link\.springer|wiley|onlinelibrary\.wiley|plos|journals\.plos|arxiv|frontiersin|mdpi|cochrane|cochranelibrary|jamanetwork|royalsocietypublishing|agu|iop|aps|acs|tandfonline|academic\.oup|oup)\.(com|org)$/,
  /(^|\.)(nasa|noaa|nih|cdc|fda|epa|usgs|esa|eumetsat|ecmwf|copernicus)\.(gov|int|eu|org)$/,
  /(^|\.)ncbi\.nlm\.nih\.gov$/,
  /(^|\.)(eurostat|ecdc|eea|efsa|ema)\.europa\.eu$/
];

/* Recognised media, encyclopaedias and fact-checkers */
const RECOGNISED_DOMAINS = [
  "wikipedia.org", "britannica.com", "larousse.fr", "universalis.fr",
  "lemonde.fr", "lefigaro.fr", "liberation.fr", "francetvinfo.fr", "franceinfo.fr", "radiofrance.fr", "franceinter.fr",
  "afp.com", "reuters.com", "apnews.com", "bbc.com", "bbc.co.uk", "theguardian.com", "nytimes.com", "washingtonpost.com",
  "lesechos.fr", "la-croix.com", "ouest-france.fr", "20minutes.fr", "leparisien.fr", "lexpress.fr", "lepoint.fr", "nouvelobs.com",
  "france24.com", "rfi.fr", "tv5monde.com", "arte.tv", "euronews.com", "lci.fr", "tf1info.fr", "huffingtonpost.fr", "mediapart.fr",
  "nationalgeographic.com", "nationalgeographic.fr", "scientificamerican.com", "newscientist.com", "sciencesetavenir.fr",
  "futura-sciences.com", "pourlascience.fr", "larecherche.fr", "cieletespace.fr", "theconversation.com", "smithsonianmag.com",
  "snopes.com", "fullfact.org", "factcheck.org", "politifact.com", "space.com", "skyatnightmagazine.com", "universetoday.com"
];

export function domainOf(value: string): string {
  let text = String(value || "").trim().toLowerCase();
  try {
    if (/^https?:\/\//.test(text)) text = new URL(text).hostname;
  } catch {
    /* keep the text */
  }
  return text.replace(/^www\./, "").replace(/\/.*$/, "");
}

/** Which kind of site? Decided by our public list, never by the AI */
export function classifySource(titleOrDomain: string): SourceKind {
  const domain = domainOf(titleOrDomain);
  if (!domain || !domain.includes(".")) return "autre";
  if (INSTITUTION_PATTERNS.some((pattern) => pattern.test(domain))) return "institution";
  if (RECOGNISED_DOMAINS.some((known) => domain === known || domain.endsWith(`.${known}`))) return "reconnu";
  return "autre";
}

export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  institution: "Institution ou recherche (source primaire probable)",
  reconnu: "Média ou encyclopédie reconnus (source secondaire)",
  autre: "Autre site (à vérifier)"
};

const KIND_RANK: Record<SourceKind, number> = { institution: 3, reconnu: 2, autre: 1 };

export function bestKind(kinds: SourceKind[]): SourceKind | null {
  return kinds.reduce<SourceKind | null>((best, kind) => (!best || KIND_RANK[kind] > KIND_RANK[best] ? kind : best), null);
}

/* ---------- Google Search answer ---------- */

export interface FoundSource {
  id: string; // S1, S2...
  titre: string;
  url: string;
  type: SourceKind;
}

export interface ClaimCheck {
  claimId: string;
  verdict: Verdict;
  explication: string;
  sources: string[]; // ids of FoundSource
}

export interface SearchReport {
  texte: string; // the searched answer, shown to the visitor without any change
  requetes: string[];
  suggestionsHtml: string; // Google's "Search Suggestions" (must be shown with the answer)
  sources: FoundSource[];
  verifications: ClaimCheck[];
}

const VERDICT_LINE = /\[\s*A(\d{1,2})\s*\][\s*_]*VERDICT[\s*_]*:[\s*_]*(confirm[ée]e|contredite|nuanc[ée]e|non\s+trouv[ée]e)/gi;

function normaliseVerdict(word: string): Verdict {
  const text = word.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (text.startsWith("confirm")) return "confirmee";
  if (text.startsWith("contredit")) return "contredite";
  if (text.startsWith("nuanc")) return "nuancee";
  return "non_trouvee";
}

/** Reads a Google Search answer: verdict per claim, and the links that back each verdict.
    A link backs a verdict when Google says it supports a piece of that claim's paragraph. */
export function readSearchAnswer(text: string, metadata: any, knownClaims: string[]): SearchReport {
  const chunks: any[] = Array.isArray(metadata?.groundingChunks) ? metadata.groundingChunks : [];
  const sources: FoundSource[] = [];
  const chunkToSource = new Map<number, string>();
  chunks.forEach((chunk, index) => {
    const url = String(chunk?.web?.uri ?? "");
    if (!/^https:\/\/[^\s"'<>]+$/.test(url)) return;
    const titre = String(chunk?.web?.title ?? domainOf(url)).slice(0, 120) || domainOf(url);
    const id = `S${sources.length + 1}`;
    sources.push({ id, titre, url, type: classifySource(titre.includes(".") ? titre : url) });
    chunkToSource.set(index, id);
  });

  /* The paragraphs: from one "[An] VERDICT" to the next */
  const marks: { claimId: string; verdict: Verdict; start: number; afterVerdict: number }[] = [];
  for (const match of text.matchAll(VERDICT_LINE)) {
    const claimId = `A${Number(match[1])}`;
    if (!knownClaims.includes(claimId) || marks.some((mark) => mark.claimId === claimId)) continue;
    marks.push({ claimId, verdict: normaliseVerdict(match[2]!), start: match.index!, afterVerdict: match.index! + match[0].length });
  }
  const blocks = marks.map((mark, index) => ({ ...mark, end: index + 1 < marks.length ? marks[index + 1]!.start : text.length, sources: new Set<string>() }));

  const supports: any[] = Array.isArray(metadata?.groundingSupports) ? metadata.groundingSupports : [];
  for (const support of supports) {
    const segmentText = String(support?.segment?.text ?? "");
    let position = segmentText ? text.indexOf(segmentText) : -1;
    if (position < 0 && Number.isInteger(support?.segment?.startIndex)) position = support.segment.startIndex;
    if (position < 0) continue;
    const block = blocks.find((item) => position >= item.start && position < item.end);
    if (!block) continue;
    for (const index of Array.isArray(support?.groundingChunkIndices) ? support.groundingChunkIndices : []) {
      const id = chunkToSource.get(Number(index));
      if (id) block.sources.add(id);
    }
  }

  return {
    texte: text,
    requetes: (Array.isArray(metadata?.webSearchQueries) ? metadata.webSearchQueries : []).map(String).slice(0, 8),
    suggestionsHtml: String(metadata?.searchEntryPoint?.renderedContent ?? "").slice(0, 30000),
    sources,
    verifications: blocks.map((block) => ({
      claimId: block.claimId,
      verdict: block.verdict,
      explication: text
        .slice(block.afterVerdict, block.end)
        .replace(/^[\s—–:*-]+/, "")
        .replace(/\*\*/g, "")
        .trim()
        .slice(0, 600),
      sources: [...block.sources]
    }))
  };
}
