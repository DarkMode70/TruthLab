# THE TRUTH LAB

Le laboratoire de l’esprit critique du MUSEUM 2046, pour le défi A2TS « Info ou intox ? Les maths et l’IA à l’épreuve » (La Nuit de l’Info 2026).

> Ne croyez pas tout. Comprenez, vérifiez, réfléchissez.

C’est un **projet à part** : il n’est pas dans le site du musée. Il a sa propre page, son propre serveur et ses propres tests, dans ce dossier du dépôt `DarkMode`, à côté du dossier `museum-2046`. Il utilise **la même clé Google Gemini que le musée**.

La méthode complète (critères, formules, usage de l’IA, limites, exemples, démonstration) est dans [`../docs/TRUTH-LAB.md`](../docs/TRUTH-LAB.md).

## Lancer le laboratoire

Il faut Node.js 22.13 ou plus récent. Dans le dossier `truthLab` :

```
npm install
npm run build
npm start
```

Ouvrez ensuite `http://localhost:3100`. Le musée utilise le port 3000 : les deux peuvent tourner en même temps.

**La clé Gemini** est la même que celle du musée, sans rien recopier : s’il n’y a pas de fichier `truthLab/.env`, le serveur lit automatiquement celui du musée (`../museum-2046/mcp-server/.env`). Si vous préférez, mettez `LLM_API_KEY=...` dans `truthLab/.env` (modèle : `.env.example`) : il passe alors avant celui du musée. Une clé tapée dans le terminal (`set LLM_API_KEY=...`) passe avant les deux. Le terminal dit d’où viennent les réglages, sans jamais afficher la clé, et vérifie au démarrage que Gemini répond.

**Si Gemini est surchargé** (erreur 503 « high demand » dans le terminal), cela vient de Google, pas de la clé ni du code. Le serveur essaie le modèle de secours, puis refait un essai après 2 secondes. Si Google reste surchargé, la page dit « très demandé en ce moment » : il suffit de relancer l’analyse une minute plus tard. Une analyse attend jusqu’à 60 secondes chaque réponse de Gemini (`LAB_TIMEOUT` pour changer).

**Sans serveur** : en ouvrant directement `site/index.html` (double-clic), la page s’affiche avec les exemples, les fiches, le quiz et la méthode. Pour analyser un texte, elle explique qu’il faut lancer `npm start` : la clé ne doit jamais être dans le navigateur.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `site/index.html` | la page du laboratoire |
| `site/css/base.css` | la charte du MUSEUM 2046 (couleurs, polices, boutons) |
| `site/css/laboratoire.css`, `site/css/truthlab.css` | les styles du laboratoire, de son en-tête et de son pied de page |
| `site/js/laboratoire.js` | la page : saisie, étapes, rapport, historique, fiches, quiz |
| `site/js/api.js`, `site/js/api-config.js` | les appels au serveur |
| `site/js/truthlab-config.js` | les messages quand le serveur ou la clé manquent |
| `site/data/laboratoire.js` | les trois exemples, les six fiches et le quiz |
| `src/serveur.ts` | le serveur : la page, `/api/sante`, `/api/verite/analyser`, et la lecture de la clé |
| `src/verite.ts` | les étapes de l’analyse, les consignes et le schéma JSON donnés à Gemini, le contrôle de sa réponse, la recherche Google |
| `src/score.ts` | le barème et les formules (sans IA) |
| `src/indices.ts` | les mesures du texte faites par notre code (sans IA) |
| `src/sources.ts` | le type de chaque site (notre liste) et les verdicts de la recherche Google |
| `src/ai.ts`, `src/config.ts`, `src/security.ts` | la connexion à Gemini et les réglages : le même code que le serveur du musée |
| `test/` | les tests et un faux Gemini qui répond dans les vrais formats de Gemini |

## Sécurité

- La clé reste sur le serveur, dans un fichier `.env` exclu de GitHub (`.gitignore`).
- Le serveur ne sert que les fichiers de la page : ni le code, ni les tests, ni le `.env`.
- Il refuse les autres adresses et les pages d’autres sites.
- Il applique une politique de sécurité du contenu qui interdit les scripts externes.
- Il limite le nombre d’analyses : 6 par visiteur toutes les 10 minutes (`LAB_RATE_LIMIT`), plus une limite par jour.
- Le texte analysé n’est pas enregistré sur le serveur. Les réglages possibles sont dans `.env.example`.

## Les tests

`npm test` lance 57 tests, avec un Gemini simulé au format réel. Ils vérifient :

- les formules recalculées à la main et chaque règle du barème ;
- les mesures sans IA, les sources et le contrôle du JSON de Gemini ;
- les trois exemples analysés par le serveur (100, 19, pas de conclusion) ;
- la recherche Google refusée, le modèle de secours, Gemini surchargé (503), la panne et les ordres à l’IA ignorés ;
- les limites, les fichiers interdits, les adresses refusées, le serveur sans clé et le port déjà pris ;
- la lecture de la même clé que le musée, dossier à côté ou dans celui du musée.

## Mise en ligne

`render.yaml`, à la racine du dépôt (`DarkMode`), crée un service `truth-lab` à côté du musée. Render demande `LLM_API_KEY` : collez la même clé Gemini que pour le musée.
