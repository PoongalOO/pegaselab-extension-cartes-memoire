# Cartes mémoire — extension de Pégase

Créer des **paquets de cartes de révision** (une question au recto, la réponse au verso), révisés dans le lecteur de
[Pégase](https://github.com/PoongalOO/pegaselab) et dans PégaseLab, **même sans réseau**, selon la **méthode des
boîtes de Leitner** : une carte ratée revient vite, une carte sue revient de plus en plus rarement.

L'auteur rédige ou importe ses cartes, règle la façon de réviser, puis publie le paquet : il reçoit un code `ext-…` et
des QR codes comme les autres parcours de PégaseLab. Les résultats des élèves remontent à l'auteur, qui voit les cartes
qui résistent.

Le concept, les décisions et le plan de travail sont décrits dans [docs/concept-et-plan.md](docs/concept-et-plan.md),
le format du contenu dans [docs/format-v1.md](docs/format-v1.md).

## État

Version 0.1.0, **socle** (lot 1) :

- page « Mes paquets » : créer un paquet, lister, copier, supprimer ;
- page d'édition provisoire : titre, chiffres du paquet, vérifications avant publication ;
- format v1 du contenu, sa normalisation et ses vérifications ;
- joueur provisoire, qui lit le paquet publié ;
- **moteur de révision** (lot 2, sans DOM, [docs/moteur.md](docs/moteur.md)) : modes Découvrir, Réviser et Défi,
  boîtes de Leitner, cartes ratées qui reviennent dans la séance, cartes à saisir et à choix, bilan, résultat pour le
  Core et état gardé sur l'appareil.

Le joueur, l'éditeur des cartes et l'import CSV, la publication et les résultats, puis l'aide de l'IA suivent (lots 3
à 7).

## Pages

| Page | Accès | Rôle |
|---|---|---|
| `paquets` (carte « Cartes mémoire » du tableau de bord) | compte validé | Mes paquets : créer, lister, copier, supprimer |
| `edition/{paquet}` | compte validé | Édition d'un paquet |
| joueur | joueurs, sans compte | Paquet publié (lecteur, PégaseLab, hors ligne) |

## Exigences

- Pégase 1.60.0 ou plus récent : la progression des élèves est gardée sur leur appareil par l'hôte du joueur
  (`joueur.etat`, SDK 0.12.0).
- Permissions : projets, `fichiers:deposer`, `fichiers:medias`, `parcours:publier`, `stockage:prive` ;
  `ia:completer` et `resultats:lire` facultatives.

## Développement

Node.js 24 et npm. Le SDK est installé depuis l'archive de sa release GitHub (`.npmrc`).

```sh
npm ci
npm test                  # types, ESLint, Prettier, construction et validation, tests du format, du moteur et de l'archive
npm run test:navigateur   # pages dans Chromium avec un faux Core : clavier et axe-core
npm run construire        # build/extension et dist/poongaloo-cartes-memoire-<version>.pegext
```

Les essais dans le navigateur utilisent le Chromium de Playwright (`npx playwright install chromium`), ou celui du
système désigné par la variable `CHROMIUM`.

Structure :

- `extension/pegase-extension.json` : manifeste ;
- `pages/` et `src/pages/` : pages de l'éditeur ; `pages-joueur/` et `src/joueur/` : joueur ;
- `src/format/` : format v1 du contenu, sans DOM ; `src/moteur/` : moteur de révision, sans DOM ;
- `src/commun/` : DOM sans `innerHTML`, accès au SDK ;
- `scripts/construire.mjs` : construction (esbuild) puis validation et archive par le SDK ;
- `tests/` : tests `node --test` ; `tests/navigateur/` : essais Playwright et axe-core.

Une version se publie en poussant l'étiquette `vX.Y.Z`, identique à la version du manifeste : l'intégration continue
attache l'archive `.pegext` et son empreinte SHA-256 à la release GitHub.

## Licence

MIT.
