# Cartes mémoire — extension de Pégase

Créer des **paquets de cartes de révision** (une question au recto, la réponse au verso), révisés dans le lecteur de
[Pégase](https://github.com/PoongalOO/pegaselab) et dans PégaseLab, **même sans réseau**, selon la **méthode des
boîtes de Leitner** : une carte ratée revient vite, une carte sue revient de plus en plus rarement.

L'auteur rédige ou importe ses cartes, règle la façon de réviser, puis publie le paquet : il reçoit un code `ext-…` et
des QR codes comme les autres parcours de PégaseLab. Les résultats des élèves remontent à l'auteur, qui voit les cartes
qui résistent.

**Pour les auteurs** : [guide de l'auteur](docs/guide-auteur.md). **Accessibilité** : [recette RGAA et
déclaration](docs/accessibilite.md). Le concept, les décisions et le plan de travail sont dans
[docs/concept-et-plan.md](docs/concept-et-plan.md) ; le format du contenu dans [docs/format-v1.md](docs/format-v1.md),
le moteur dans [docs/moteur.md](docs/moteur.md), l'éditeur dans [docs/editeur.md](docs/editeur.md).

## Fonctions

- **Mes paquets**, comme « Mes parcours » du jeu de piste : vue cartes ou vue liste (préférence gardée), recherche par
  titre, état de publication et du catalogue, code et version ; créer, modifier, voir les résultats, copier,
  supprimer ; trois **paquets de démonstration** au contenu original (capitales européennes, vocabulaire d'anglais, prise en main pour les
  formateurs).
- **Éditeur** : saisie rapide des cartes au clavier, fiche d'une carte (thème, type classique, à saisir ou à choix,
  texte mis en forme, image avec texte alternatif, son avec transcription, réponses acceptées, mauvaises réponses,
  pour aller plus loin), thèmes, import d'un tableau collé ou d'un fichier CSV avec aperçu, export CSV, réglages de
  révision, enregistrement automatique, aperçu comme un élève.
- **Proposer avec l'IA** (facultatif) : cartes proposées à partir d'un texte de cours par l'IA réglée dans Mon compte,
  relues, corrigées et cochées par l'auteur avant d'entrer dans le paquet.
- **Vérifier et publier** : vérifications menant à leur carte, publication (code `ext-…`, QR codes, nouvelle version
  avec le même code), catalogue public, intégration web, retrait.
- **Joueur** (élèves, sans compte, sur téléphone, même sans réseau) : Réviser (boîtes de Leitner, cartes ratées qui
  reviennent dans la séance), Découvrir, Défi ; au clavier (Espace, touches 1, 2, 3) ; bilan avec les boîtes et les
  cartes à revoir ; progression gardée sur l'appareil, par pseudo.
- **Résultats** pour l'auteur : fréquentation du paquet publié (téléchargements, lancements, parties depuis d'autres
  sites, par mois), séances, élèves, cartes qui résistent, boîtes des élèves, défis ; sans classement.

## État

Version 1.4.0 (**fréquentation** en tête de la page Résultats, avec Pégase 1.71.0 et le SDK 0.18.0 : téléchargements
dans PégaseLab, lancements et parties depuis d'autres sites, au total et par mois ; affichée aussi sans la permission
« résultats » ; Pégase plus ancien : la page l'explique et montre les résultats) ; la 1.3.0 a apporté le QR code
« Télécharger dans PégaseLab » dans « Vérifier et publier », avec Pégase 1.65.0 ; la 1.2.1 a
expliqué le bloc Intégration web avant la publication ou après un retrait, au lieu de le cacher ; la 1.2.0
a apporté la barre d'actions de Pégase 1.61.0 (Accueil et Progression, carte en cours et temps du défi) ; la
1.1.1 invite à mettre à jour une application PégaseLab antérieure à la 2.24.0, et la 1.1.0 a présenté « Mes paquets »
en cartes et en liste, comme le jeu de piste. Depuis la 1.0.0, les
sept lots du [plan](docs/concept-et-plan.md) sont faits, sauf l'**audit d'accessibilité manuel**
([grille à remplir](docs/accessibilite.md)) ; l'extension est proposée au Store de PégaseLab.

Essai dans un vrai Pégase (dépôt de Pégase) : `CARTES_MEMOIRE_ARCHIVE=…/dist/poongaloo-cartes-memoire-<version>.pegext
portail/tests/navigateur/essai.sh cartes-memoire` (paquet construit et publié dans l'éditeur, joueur en ligne, lecteur
web réseau coupé, progression retrouvée deux jours plus tard, PégaseLab s'il est compilé, page Résultats).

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
  (`joueur.etat`, SDK 0.12.0). Avec Pégase 1.65.0, « Vérifier et publier » affiche aussi le QR code « Télécharger dans
  PégaseLab » ; avec Pégase 1.71.0, la page Résultats affiche la fréquentation du paquet publié.
- Permissions : projets, `fichiers:deposer`, `fichiers:medias`, `parcours:publier`, `stockage:prive` ;
  `ia:completer` et `resultats:lire` facultatives.

## Permissions demandées

| Permission | Pourquoi |
|---|---|
| `projets:lire`, `projets:creer`, `projets:modifier`, `projets:supprimer` | lister, créer (dont copie, démonstration, import), enregistrer et supprimer les paquets de l'auteur |
| `fichiers:deposer` | images des cartes |
| `fichiers:medias` | sons des cartes |
| `parcours:publier` | publier le paquet (code, QR codes), le proposer au catalogue public, l'intégrer dans d'autres sites, le retirer ; fréquentation de la page Résultats |
| `stockage:prive` | préférences de l'éditeur de chaque personne |
| `ia:completer` (facultative) | proposer des cartes à partir d'un texte de cours avec l'IA réglée dans Mon compte |
| `resultats:lire` (facultative) | page Résultats de l'auteur |

L'extension fonctionne sans ses permissions facultatives : la vue de l'IA reste cachée, la page Résultats explique
comment obtenir la permission.

## Données enregistrées

- **Paquets** (projets Pégase de l'auteur) : textes des cartes, thèmes, réglages ; **fichiers** déposés par l'auteur
  (images, sons) dans son espace.
- **Résultats des séances**, envoyés à l'auteur : pseudo facultatif (40 caractères, aucune autre donnée sur l'élève),
  mode, durée, score, et pour chaque carte vue : passages, sue du premier coup ou non, boîte. Aucun classement.
- **Progression de l'élève** : gardée **sur son appareil** seulement (stockage du joueur de Pégase, 64 Kio par paquet
  et par pseudo), jamais envoyée au site ; l'élève l'efface avec « Tout recommencer ».
- **IA** : le texte de cours collé par l'auteur est envoyé au fournisseur d'IA qu'il a réglé dans Mon compte, par
  Pégase (l'extension ne voit pas la clé) ; l'auteur en est averti dans la vue.

## Contact

Questions, défauts, défauts d'accessibilité : https://github.com/PoongalOO/pegaselab-extension-cartes-memoire/issues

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
