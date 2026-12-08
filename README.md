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

Version 0.5.0 : **socle** (lot 1), **moteur** (lot 2), **joueur** (lot 3), **éditeur** (lot 4), **publication et
résultats** (lot 5), **aide de l'IA** (lot 6).

- page « Mes paquets » : créer un paquet, lister, copier, supprimer ;
- format v1 du contenu, sa normalisation et ses vérifications ;
- **moteur de révision** (lot 2, sans DOM, [docs/moteur.md](docs/moteur.md)) : modes Découvrir, Réviser et Défi,
  boîtes de Leitner, cartes ratées qui reviennent dans la séance, cartes à saisir et à choix, bilan, résultat pour le
  Core et état gardé sur l'appareil ;
- **joueur** (lot 3) : accueil (consigne, pseudo, thème, mode, cartes à revoir aujourd'hui), cartes au clavier
  (Espace pour retourner, touches 1, 2 et 3 pour s'évaluer, réponse saisie, choix parmi quatre propositions), texte mis
  en forme, images et sons, « pour aller plus loin », chronomètre du défi désactivable, bilan avec les boîtes et les
  cartes à revoir ; progression gardée sur l'appareil par pseudo (`joueur.etat`), « Tout recommencer » ; résultat de
  chaque séance envoyé à l'auteur (gardé hors ligne puis envoyé au retour du réseau).

- **éditeur** (lot 4, [docs/editeur.md](docs/editeur.md)) : saisie rapide des cartes au clavier, liste (recherche,
  ordre, suppression avec annulation), fiche d'une carte (types, images, sons, réponses acceptées, mauvaises réponses,
  pour aller plus loin), thèmes, import d'un tableau collé ou d'un fichier CSV avec aperçu, export CSV, réglages de
  révision, vérifications avant publication, enregistrement automatique, aperçu comme un élève.

- **publication et résultats** (lot 5) : « Vérifier et publier » (code, QR codes, nouvelle version, catalogue public,
  intégration web, retrait) ; page Résultats de l'auteur (cartes qui résistent, boîtes des élèves, défis, séances).

- **aide de l'IA** (lot 6) : « Proposer avec l'IA » propose des cartes à partir d'un texte de cours, avec l'IA réglée
  dans Mon compte (permission facultative `ia:completer`) ; l'auteur les relit, les corrige et les coche avant de les
  ajouter.

La recette d'accessibilité et la diffusion suivent (lot 7).

Essai dans un vrai Pégase (dépôt de Pégase) : `CARTES_MEMOIRE_ARCHIVE=…/dist/poongaloo-cartes-memoire-<version>.pegext
portail/tests/navigateur/essai.sh cartes-memoire` (joueur en ligne, lecteur web réseau coupé, progression retrouvée
deux jours plus tard, PégaseLab s'il est compilé ; le paquet d'essai est construit dans l'éditeur).

## Pages

| Page | Accès | Rôle |
|---|---|---|
| `paquets` (carte « Cartes mémoire » du tableau de bord) | compte validé | Mes paquets : créer, lister, copier, supprimer |
| `edition/{paquet}` | compte validé | Éditeur d'un paquet |
| `apercu/{paquet}` | compte validé | Aperçu du paquet comme un élève (rien n'est envoyé ni gardé) |
| `resultats/{paquet}` | compte validé | Résultats des élèves (permission facultative `resultats:lire`) |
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
npm test                  # types, ESLint, Prettier, construction et validation, tests du format, du CSV, du moteur et de l'archive
npm run test:navigateur   # pages dans Chromium avec un faux Core : clavier et axe-core
npm run construire        # build/extension et dist/poongaloo-cartes-memoire-<version>.pegext
```

Les essais dans le navigateur utilisent le Chromium de Playwright (`npx playwright install chromium`), ou celui du
système désigné par la variable `CHROMIUM`.

Structure :

- `extension/pegase-extension.json` : manifeste ;
- `pages/` et `src/pages/` : pages de l'auteur ; `src/editeur/` : vues de l'éditeur ; `pages-joueur/` et `src/joueur/` :
  joueur ;
- `src/format/` : format v1 du contenu, sans DOM ; `src/moteur/` : moteur de révision, sans DOM ;
- `src/commun/` : DOM sans `innerHTML`, accès au SDK ;
- `scripts/construire.mjs` : construction (esbuild) puis validation et archive par le SDK ;
- `tests/` : tests `node --test` ; `tests/navigateur/` : essais Playwright et axe-core.

Une version se publie en poussant l'étiquette `vX.Y.Z`, identique à la version du manifeste : l'intégration continue
attache l'archive `.pegext` et son empreinte SHA-256 à la release GitHub.

## Licence

MIT.
