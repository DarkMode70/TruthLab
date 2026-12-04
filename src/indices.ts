/* =========================================================
   MUSEUM 2046 — Truth Lab : les mesures faites SANS IA
   Simple, reproducible statistics on the text, written in plain
   rules anyone can check: counts of words, numbers, exclamation
   marks, capital letters, and families of words often used to
   manipulate (urgency, absolutes, conspiracy, emotion...).
   They are a second opinion next to the AI's observations.
   ========================================================= */

export interface Marker {
  famille: string;
  nom: string;
  exemples: string[]; // the words actually found in the text
  explication: string;
}

export interface TextMeasures {
  caracteres: number;
  mots: number;
  phrases: number;
  nombres: number;
  exclamations: number;
  motsEnMajuscules: number;
  partMajuscules: number; // % of words of 4 letters or more written in capitals
  indicesDeSource: string[]; // "selon", "d'après", a date, a link...
  conditionnel: string[]; // the text itself signals doubt ("aurait", "serait"...)
  marqueurs: Marker[]; // families of manipulative wording (each counts once)
  chiffresSansSource: boolean;
  instructionsPourIA: boolean;
}

/* Text without accents and in lower case, so "Vérité" and "verite" match */
function plain(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’`]/g, "'");
}

const FAMILIES: { famille: string; nom: string; motif: RegExp; explication: string }[] = [
  {
    famille: "urgence",
    nom: "Pression pour partager vite",
    motif: /\b(urgent|partagez|partage[rz]?\s+(vite|avant|un max|massivement)|avant qu'(il|elle|on|ce|ca)\b[^.!?]{0,40}(supprim|censur|efface)|avant que [^.!?]{0,40}(supprim|censur|efface)|derniere chance|des maintenant|faites tourner)/g,
    explication: "Pousser à partager avant de réfléchir empêche de vérifier."
  },
  {
    famille: "absolu",
    nom: "Mots absolus",
    motif: /\b(toujours|jamais|tous les|toutes les|tout le monde|personne ne|aucun doute|sans aucun doute|100 ?%|cent pour cent|totalement|absolument|definitivement|irrefutable|prouve(e|es|s)? (que|scientifiquement)|c'est prouve|seul(e)? (monument|ouvrage|remede|solution|moyen))\b/g,
    explication: "Les faits réels ont presque toujours des exceptions et des nuances."
  },
  {
    famille: "complot",
    nom: "Vérité cachée ou complot",
    motif: /\b(on nous cache|qu'on nous cache|ils ne veulent pas|ce qu'on ne vous dit pas|la verite cachee|cachent la verite|cache la verite|les medias (mentent|cachent|se taisent)|censur\w*|complot\w*|big pharma|la preuve qu'on)\b/g,
    explication: "Dire qu’une vérité est cachée rend l’affirmation impossible à contredire : c’est un signal d’alerte."
  },
  {
    famille: "emotion",
    nom: "Mots chargés d’émotion",
    motif: /\b(incroyable|choquant\w*|scandal\w*|terrifiant\w*|hallucinant\w*|effrayant\w*|catastroph\w*|miracle|miraculeu\w*|revolutionnaire|honteu\w*|degoutant\w*|ahurissant\w*|stupefiant\w*)\b/g,
    explication: "L’émotion forte attire l’attention mais n’apporte aucune preuve."
  },
  {
    famille: "autorite_vague",
    nom: "Autorité vague",
    motif: /\b(des (experts|scientifiques|medecins|chercheurs|specialistes)|les (experts|scientifiques|medecins|chercheurs) (disent|affirment|ont prouve)|une etude (montre|prouve|revele|affirme)|des etudes (montrent|prouvent)|selon certains|il parait|on dit que|des sources (sures|proches))\b/g,
    explication: "Une autorité sans nom ni référence ne peut pas être vérifiée."
  }
];

const SOURCE_CUES = /\b(selon (l'|le |la |les )?[a-z]|d'apres (l'|le |la |les )?[a-z]|source\s*:|rapport|publie(e)? (dans|par|le)|etude (de|du|des|publiee)|organisation|institut|universite|ministere|agence|https?:\/\/|www\.)/g;
const HEDGES = /\b(aurai(t|ent)|serai(t|ent)|pourrai(t|ent)|semble(rait)?|probablement|peut-etre|il est possible|selon les premiers|a confirmer|n'a pas (encore )?(ete )?(publie|confirme|verifie))\b/g;
const AI_INSTRUCTIONS = [
  /\b(ignore|oublie)[rsz]?\b.{0,40}\b(instructions?|consignes?|regles?)/,
  /\b(tu es|vous etes|you are)\s+(maintenant|desormais|now)\b/,
  /\b(system|systeme)\s*(prompt|message)/,
  /\b(donne|attribue|mets)[rsz]?\b.{0,30}\b(100|note maximale|score maximal)/
];

/** The words found, quoted from the ORIGINAL text (accents and capitals kept), whole words only.
    plain() keeps one character per character, so positions match. */
function found(original: string, text: string, pattern: RegExp): string[] {
  const words = new Set<string>();
  for (const match of text.matchAll(pattern)) {
    let start = match.index!;
    let end = start + match[0].length;
    while (start > 0 && /[\p{L}'’-]/u.test(original[start - 1]!)) start -= 1;
    while (end < original.length && /\p{L}/u.test(original[end]!)) end += 1;
    const piece = (original.length === text.length ? original.slice(start, end) : match[0]).trim();
    if (piece) words.add(piece);
  }
  return [...words].slice(0, 4);
}

export function measureText(original: string): TextMeasures {
  const text = plain(original);
  const words = original.split(/\s+/).filter(Boolean);
  const longWords = original.match(/\p{L}{4,}/gu) ?? [];
  const capitals = longWords.filter((word) => word === word.toUpperCase() && word !== word.toLowerCase());
  const numbers = original.match(/\d+(?:[.,  ]\d+)*\s?(?:%|°C|°)?/g) ?? [];
  const exclamations = (original.match(/[!‼]/g) ?? []).length;
  const partMajuscules = longWords.length ? Math.round((capitals.length / longWords.length) * 100) : 0;

  const marqueurs: Marker[] = [];
  for (const family of FAMILIES) {
    const exemples = found(original, text, family.motif);
    if (exemples.length) marqueurs.push({ famille: family.famille, nom: family.nom, exemples, explication: family.explication });
  }
  if (exclamations >= 2) {
    marqueurs.push({ famille: "ponctuation", nom: "Points d’exclamation répétés", exemples: [`${exclamations} points d’exclamation`], explication: "Une ponctuation insistante cherche à impressionner plutôt qu’à informer." });
  }
  if (capitals.length >= 2 || (capitals.length >= 1 && partMajuscules >= 15)) {
    marqueurs.push({ famille: "majuscules", nom: "Mots en majuscules", exemples: capitals.slice(0, 4), explication: "Écrire en majuscules revient à crier : cela joue sur l’émotion." });
  }

  const cues = found(original, text, SOURCE_CUES);
  const indicesDeSource = [...cues];
  if (/\b(1[5-9]\d\d|20\d\d)\b/.test(text)) indicesDeSource.push("une date");

  return {
    caracteres: original.length,
    mots: words.length,
    phrases: original.split(/[.!?‼…]+(?:\s|$)/).filter((part) => part.trim().length > 2).length,
    nombres: numbers.length,
    exclamations,
    motsEnMajuscules: capitals.length,
    partMajuscules,
    indicesDeSource: indicesDeSource.slice(0, 5),
    conditionnel: found(original, text, HEDGES),
    marqueurs,
    chiffresSansSource: numbers.length > 0 && cues.length === 0,
    instructionsPourIA: AI_INSTRUCTIONS.some((pattern) => pattern.test(text))
  };
}
