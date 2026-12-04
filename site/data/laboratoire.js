/* =========================================================
   MUSEUM 2046 — data/laboratoire.js
   The content of THE TRUTH LAB page: the three demonstration
   examples, the learning cards and the critical-thinking quiz.
   The facts used in the examples and the quiz were checked against
   the sources written next to them.
   ========================================================= */

const LAB_EXAMPLES = [
  {
    id: "fiable",
    numero: "01",
    categorie: "Information fiable",
    titre: "La couche d’ozone se reconstitue",
    statut: "Faits vérifiés auprès de l’OMM et du PNUE (communiqué du 9 janvier 2023).",
    source: { titre: "OMM : la reconstitution de la couche d’ozone est en bonne voie", url: "https://wmo.int/media/news/ozone-layer-recovery-track-helping-avoid-global-warming-05degc" },
    attendu: "Source officielle nommée, chiffres précis, dates et lieux : le laboratoire doit trouver des sources qui confirment.",
    texte:
      "Selon l’évaluation scientifique de 2022 sur l’appauvrissement de la couche d’ozone, publiée en janvier 2023 par un groupe d’experts soutenu par l’ONU (PNUE et OMM), la couche d’ozone est en voie de reconstitution. Si les politiques actuelles sont maintenues, elle devrait retrouver ses valeurs de 1980 vers 2066 au-dessus de l’Antarctique, vers 2045 au-dessus de l’Arctique et vers 2040 pour le reste du monde. Ce rétablissement est attribué au Protocole de Montréal de 1987, qui a permis d’éliminer près de 99 % des substances interdites qui détruisent l’ozone."
  },
  {
    id: "trompeuse",
    numero: "02",
    categorie: "Information trompeuse",
    titre: "La Grande Muraille vue depuis la Lune",
    statut: "Texte écrit pour le test, autour d’un mythe connu : la NASA indique que la Muraille n’est pas visible depuis la Lune.",
    source: { titre: "NASA : la Grande Muraille vue depuis l’espace", url: "https://www.nasa.gov/image-article/great-wall" },
    attendu: "Généralisations, chiffre sans source, raisonnement fautif et pression pour partager : le laboratoire doit expliquer chaque signal.",
    texte:
      "INCROYABLE : la Grande Muraille de Chine est le seul monument humain visible à l’œil nu depuis la Lune ! Tous les astronautes l’ont confirmé, et 9 personnes sur 10 le savent déjà. Si les manuels scolaires n’en parlent pas, c’est bien la preuve qu’on nous cache la vérité. Partagez avant que cette publication soit supprimée !"
  },
  {
    id: "incertaine",
    numero: "03",
    categorie: "Information incertaine",
    titre: "Une batterie miracle sans nom",
    statut: "Texte fictif écrit pour le test : aucune entreprise réelle n’est désignée.",
    source: null,
    attendu: "Entreprise anonyme, aucun résultat publié : le laboratoire doit reconnaître qu’il ne sait pas, au lieu de conclure.",
    texte:
      "Une jeune entreprise européenne affirme avoir mis au point une batterie qui se recharge entièrement en 90 secondes et dure 50 ans. Des essais auraient déjà eu lieu en laboratoire, mais l’entreprise n’a encore publié aucun résultat et ne donnera son nom qu’après sa prochaine levée de fonds."
  }
];

const LAB_CARDS = [
  {
    question: "Comment identifier une source fiable ?",
    texte: "Une source fiable est identifiable (on sait qui parle), compétente sur le sujet et vérifiable (on peut retrouver le document d’origine). Une institution publique, un organisme de recherche ou une revue scientifique sont en général plus solides qu’un message anonyme.",
    reflexe: "Chercher qui a publié l’information en premier."
  },
  {
    question: "Pourquoi un chiffre peut-il être trompeur ?",
    texte: "Un chiffre sans source, sans date ou sans comparaison ne veut presque rien dire. « 9 personnes sur 10 » : sur combien de personnes interrogées ? Qui a fait l’enquête ? Un pourcentage spectaculaire peut aussi cacher un tout petit nombre de cas.",
    reflexe: "Demander d’où vient le chiffre, quand et comment il a été mesuré."
  },
  {
    question: "Comment reconnaître une généralisation ?",
    texte: "« Tous », « jamais », « tout le monde » : ces mots transforment quelques cas en règle générale. Un exemple, même frappant, ne suffit pas à prouver une tendance.",
    reflexe: "Se demander combien de cas ont été observés, et s’il existe des contre-exemples."
  },
  {
    question: "Pourquoi faut-il vérifier le contexte ?",
    texte: "Une phrase vraie peut devenir trompeuse hors de son contexte : une citation coupée, une photo ancienne présentée comme récente, un chiffre local présenté comme national.",
    reflexe: "Vérifier la date, le lieu et la source d’origine."
  },
  {
    question: "Quelle différence entre une opinion et un fait ?",
    texte: "Un fait peut être vérifié : « la tour Eiffel a été construite pour l’Exposition universelle de 1889 ». Une opinion exprime un jugement : « c’est le plus beau monument du monde ». Elle se discute, mais elle ne se vérifie pas.",
    reflexe: "Repérer les mots de jugement : beau, meilleur, scandaleux, incroyable."
  },
  {
    question: "Pourquoi l’absence de preuve ne prouve-t-elle pas le contraire ?",
    texte: "Ne pas trouver de preuve qu’une chose est vraie ne prouve pas qu’elle est fausse. L’information peut être trop récente, mal documentée ou difficile à mesurer. C’est pour cela que le Truth Lab écrit « non évaluable » au lieu de mettre zéro.",
    reflexe: "Oser dire « je ne sais pas encore » plutôt que conclure trop vite."
  }
];

const LAB_QUIZ_CHOICES = [
  { id: "fiable", label: "Fiable" },
  { id: "trompeuse", label: "Trompeuse" },
  { id: "opinion", label: "Opinion" },
  { id: "inverifiable", label: "Invérifiable" }
];

const LAB_QUIZ = [
  {
    affirmation: "Selon l’Insee, la France comptait environ 68 millions d’habitants au 1er janvier 2024.",
    reponse: "fiable",
    explication: "Une source officielle est nommée et le chiffre est daté : l’Insee indique 68,4 millions d’habitants au 1er janvier 2024 (bilan démographique 2023)."
  },
  {
    affirmation: "Il a neigé à Marseille ce matin : le réchauffement climatique n’existe donc pas.",
    reponse: "trompeuse",
    explication: "La météo d’un jour, dans une ville, ne dit rien du climat, qui se mesure sur des décennies et sur toute la planète. C’est une généralisation à partir d’un seul cas."
  },
  {
    affirmation: "Les jeux vidéo sont la plus belle invention du XXIe siècle.",
    reponse: "opinion",
    explication: "« La plus belle » est un jugement personnel : on peut en débattre, mais pas le vérifier comme un fait."
  },
  {
    affirmation: "Un ami d’un ami qui travaille au ministère affirme qu’une nouvelle loi sera votée en secret le mois prochain.",
    reponse: "inverifiable",
    explication: "La source est anonyme et indirecte, et l’événement est annoncé « en secret » dans le futur : rien ne permet de le vérifier aujourd’hui."
  },
  {
    affirmation: "Le vaccin contre la rougeole provoque l’autisme : une étude l’a prouvé.",
    reponse: "trompeuse",
    explication: "L’étude de 1998 à l’origine de cette idée a été retirée par la revue The Lancet en 2010, et de très grandes études n’ont trouvé aucun lien. « Une étude l’a prouvé » est une autorité vague."
  },
  {
    affirmation: "La tour Eiffel a été construite pour l’Exposition universelle de Paris de 1889.",
    reponse: "fiable",
    explication: "C’est un fait historique précis, daté et facile à vérifier dans de nombreuses sources indépendantes."
  }
];

const LAB_REFLEXES = [
  "Chercher la publication d’origine, pas seulement l’article qui en parle.",
  "Comparer plusieurs sources indépendantes les unes des autres.",
  "Vérifier la date de publication : une vieille information peut revenir comme si elle était neuve.",
  "Vérifier le contexte des chiffres : qui a mesuré, quand, sur combien de cas.",
  "Chercher la preuve première : l’étude, les données ou le document officiel."
];
