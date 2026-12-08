# Cartes mémoire : concept et plan de travail

Extension de Pégase `poongaloo/cartes-memoire`, dépôt `pegaselab-extension-cartes-memoire`.
Document de cadrage du 08/12/2026, mis à jour le même jour avec les décisions du § 11, puis avec le stockage du
joueur dans Pégase (lot 0 bis), le socle de l'extension (lot 1), le moteur de révision (lot 2), le joueur (lot 3), l'éditeur (lot 4), la publication avec les résultats (lot 5), l'aide de l'IA (lot 6) et la recette (lot 7). Les chemins `front/…`, `public/…` et `docs/…` du
§ 6.3 sont ceux du dépôt de Pégase.

## 1. En une phrase

**Cartes mémoire** est un espace de création de **paquets de cartes de révision** (recto : une question, un mot, une
image ; verso : la réponse). L'auteur rédige ou importe ses cartes, règle la façon de réviser, puis **publie** le
paquet. Celui-ci reçoit un code et des QR codes comme les autres parcours de PégaseLab. Les élèves révisent dans le
lecteur de Pégase et dans PégaseLab, même sans réseau, selon la **méthode des boîtes de Leitner** : une carte ratée
revient vite, une carte sue revient de plus en plus rarement. Leurs **résultats** remontent à l'auteur, qui voit les
cartes qui résistent.

## 2. Pourquoi cet espace

| Constat | Ce qu'apporte l'espace |
|---|---|
| Les espaces actuels font **découvrir** (jeu de piste, visite, musée) ou **éprouver** (escape game) ; aucun n'aide à **retenir** dans la durée | Révision courte et répétée, à faire en classe, en devoir ou dans les transports |
| La récupération active (« se tester ») et l'espacement des révisions sont deux des effets les mieux établis de la psychologie de l'apprentissage | Le moteur applique les deux sans que l'élève ait à s'organiser |
| Besoins quotidiens et transversaux : vocabulaire de langue, dates, définitions, formules, cartes, schémas, notions de formation | Un seul outil pour toutes les disciplines et tous les niveaux, de l'école à la formation d'adultes |
| Après une formation, les notions s'oublient vite | Un paquet de rappel publié par le formateur, à réviser dans les semaines qui suivent ; il complète le Conducteur de formation |
| Effort de développement faible : pas de dessin, pas de graphe, un moteur simple | Une extension livrable en deux à trois mois, qui sert aussi de deuxième exemple complet pour les développeurs d'extensions |

La méthode des boîtes est due à Sebastian Leitner (*So lernt man lernen*, 1972). Elle est choisie pour sa
**simplicité à expliquer** aux élèves (on voit ses cartes passer de boîte en boîte) et pour un moteur déterministe et
facile à tester. Des algorithmes plus fins (SM-2, FSRS) restent possibles plus tard, derrière la même interface du
moteur (§ 6.4).

## 3. Ce qui fait de l'extension un parcours au sens de PégaseLab

| Trait d'un parcours PégaseLab | Dans Cartes mémoire |
|---|---|
| Un auteur, des projets à lui | « Mes paquets » : création, liste, copie, suppression (`projets:*`) |
| Un éditeur avec aperçu | Éditeur de cartes, aperçu jouable d'une séance |
| Des étapes | Les **cartes**, regroupées au besoin par **thèmes** |
| Une note culturelle ou pédagogique | Champ « pour aller plus loin » facultatif au verso de chaque carte |
| Un code de parcours et des QR codes | `projets.publier` : code `ext-xxxxxxxx`, page des QR codes du Core |
| Jeu sans compte, sur téléphone, hors ligne | Joueur de l'extension, paquet hors ligne préparé par le Core |
| Score et temps envoyés à l'auteur | `resultats.enregistrer` à chaque fin de séance ; page Résultats de l'auteur |
| Retrait | `projets.depublier` et `projets.desinstaller` |

## 4. Vocabulaire

| Terme | Définition |
|---|---|
| **Paquet** | Un parcours Cartes mémoire (un projet Pégase) |
| **Carte** | Un recto et un verso ; chaque face porte du texte, et au besoin une image et un son |
| **Thème** | Groupe de cartes d'un paquet (« Les verbes irréguliers », « Chapitre 2 ») ; l'élève peut réviser un thème seul |
| **Sens** | Recto vers verso, verso vers recto, ou les deux (une carte inversable compte alors pour deux) |
| **Boîte** | Niveau de maîtrise d'une carte, de 1 (à revoir) à 5 (maîtrisée) ; une carte jamais vue est **nouvelle** |
| **Séance** | Une révision, de l'ouverture du paquet à l'écran de bilan |
| **Mode** | Découvrir, Réviser ou Défi (§ 7.2) |
| **Réponse** | Auto-évaluation (« Je savais », « Presque », « Je ne savais pas ») ou réponse saisie, selon le réglage de l'auteur |

## 5. Les cartes

### 5.1 Types de cartes (v1)

| Type | Recto | Verso | Réponse de l'élève |
|---|---|---|---|
| **Classique** | question, mot, image ou son | réponse | auto-évaluation |
| **À saisir** | question | une ou plusieurs réponses acceptées | réponse tapée, comparée sans tenir compte des majuscules, des accents ni des espaces, comme les étapes du jeu de piste |
| **Choix** | question | réponse | choix parmi 4 propositions ; les mauvaises sont tirées des versos des autres cartes du même thème, ou écrites par l'auteur |

Le type est un réglage du paquet, qu'une carte peut changer. Après la v1 : **texte à trous** (une phrase dont un ou
plusieurs mots sont masqués) et **image à légender** (zones masquées sur un schéma).

### 5.2 Contenu d'une face

- texte avec mise en forme légère : gras, italique, exposant, indice, liste ; pas de HTML libre ;
- image (texte alternatif **obligatoire**, sauf image décorative déclarée), son (transcription facultative au verso) ;
- « pour aller plus loin » au verso : une ou deux phrases, et un lien.

Formules mathématiques et chimiques : à trancher (§ 11, Q4).

### 5.3 Taille

Le contenu d'un projet tient en 1 Mio. Une carte de texte occupe environ 300 octets : la limite est fixée à
**500 cartes par paquet**, ce qui laisse une marge large. Au-delà, on conseille de faire plusieurs paquets.

## 6. Le moteur de révision

### 6.1 Boîtes

| Boîte | Revient… (révision sur plusieurs jours, § 6.3) |
|---|---|
| Nouvelle | à la première séance, dans la limite des nouvelles cartes par séance |
| 1 | à chaque séance |
| 2 | après 2 jours |
| 3 | après 4 jours |
| 4 | après 8 jours |
| 5 (maîtrisée) | après 16 jours |

Intervalles réglables par l'auteur (préréglages « interrogation demain », « contrôle dans une semaine »,
« sur le trimestre »).

### 6.2 Dans une séance

- « Je savais » ou bonne réponse : la carte monte d'une boîte.
- « Presque » : la carte reste dans sa boîte et revient une fois en fin de séance.
- « Je ne savais pas » ou mauvaise réponse : la carte retombe en boîte 1 et **revient dans la même séance**, après
  quelques autres cartes (3 à 5), jusqu'à être sue une fois.
- Une séance compte **20 cartes** par défaut, dont 10 nouvelles au plus (réglable). L'élève peut s'arrêter à tout
  moment : le bilan porte sur ce qui a été fait.
- Ordre : cartes en retard d'abord, puis nouvelles cartes mêlées aux autres ; tirage aléatoire reproductible par une
  graine, pour les tests.

### 6.3 D'une séance à l'autre : stockage sur l'appareil du joueur (décidé le 08/12/2026)

Les joueurs sont **anonymes** et l'iframe du joueur n'a ni `localStorage` ni droit d'écriture dans le stockage des
extensions (réservé aux comptes connectés). L'extension ne peut donc rien garder seule : c'est l'**hôte du joueur**
qui garde l'état pour elle, sur l'appareil, à sa demande.

**Décision** : un stockage **sur le téléphone, la tablette ou l'ordinateur du joueur seulement**, rien sur le serveur.
C'est la solution la plus simple :

| | Sur l'appareil (retenu) | Sur le serveur |
|---|---|---|
| Identité du joueur | inutile : l'appareil suffit | il faudrait un compte élève ou un identifiant à retenir |
| Hors ligne | naturel | file d'attente et conflits à gérer au retour du réseau |
| Données personnelles | rien ne quitte l'appareil | traitement à déclarer, durée de conservation, élèves mineurs |
| Travail dans le Core | une méthode du pont et deux hôtes à compléter | api, table, quotas, purge |
| Limite | l'état reste sur cet appareil et dans ce navigateur | suit l'élève partout |

Le lecteur le fait déjà pour ses propres parcours : `PartiesService` (`front/lecteur/src/app/services/parties.service.ts`)
garde dans le `localStorage` du lecteur la partie en cours de chaque parcours, et l'escape game fait de même. Il
suffit d'ouvrir ce mécanisme aux extensions.

**Ce qu'il faut ajouter au Core** (dépendance de la v1, § 12) :
- méthodes du pont en mode joueur `joueur.etat.lire`, `joueur.etat.ecrire` et `joueur.etat.effacer` : un document
  JSON de **64 Kio au plus** par parcours, rangé sous la clé `pegase-joueur-etat:{extension}:{code}:{profil}` (profil : le pseudo) ;
- implémentées par les **deux hôtes** du joueur : le composant `extension` du lecteur (lecteur web et application
  PégaseLab, qui embarque le lecteur) et `public/js/extensions/pont-hote.js` (joueur ouvert dans le portail par un QR
  code scanné avec l'appareil photo) ;
- `stockage_indisponible` si le navigateur refuse (navigation privée, stockage plein) : l'extension continue en
  séance seule ;
- dans le SDK : `pegase.joueur.etat`, avec ses types ; aucune nouvelle permission (l'état ne sort pas de l'appareil).

**Conséquences pour l'extension :**
- l'état garde, pour chaque carte, sa boîte et la date de sa dernière révision : environ 20 octets par carte, soit
  10 Kio pour 500 cartes ;
- **tablettes partagées** en classe : la clé contient le pseudo, chaque élève retrouve donc ses boîtes en saisissant
  le même pseudo ; l'auteur peut aussi désactiver la mémoire entre séances ;
- le joueur affiche « Votre progression est gardée sur cet appareil » et propose « Tout recommencer » (effacer) ;
- si l'auteur republie le paquet, l'état suit les cartes par leur identifiant stable : les cartes supprimées sont
  oubliées, les nouvelles arrivent comme nouvelles ;
- changer d'appareil, vider les données du navigateur ou naviguer en privé fait repartir de zéro. C'est dit dans le
  guide de l'élève.

Le code de reprise à recopier (envisagé d'abord) est abandonné.

### 6.4 Interface du moteur

Le moteur est sans DOM, partagé par le joueur et l'aperçu de l'éditeur ; il est décrit dans [moteur.md](moteur.md)
(fait le 08/12/2026, lot 2) :

```ts
const seance = demarrerSeance(paquet, etat /* null : tout nouveau */, { mode, theme, maintenant, graine, anticiper });
seance.question();               // question en cours : carte, sens, type, faces, propositions (type « choix »)
seance.repondre(reponse);        // 'su' | 'presque' | 'pas-su', { saisie }, { choix } : correction
seance.bilan();                  // cartes vues, réussies, montées, descendues, à revoir, boîtes
seance.resultat();               // pour resultats.enregistrer
seance.etat();                   // état sérialisable : boîte et jour de dernière révision par question
```

## 7. L'éditeur et le joueur

### 7.1 Éditeur

Pages du manifeste : `paquets` (carte « Cartes mémoire » du tableau de bord, « Mes paquets ») et
`edition/{paquet}`. L'organisation est celle de l'éditeur de parcours du jeu de piste : bandeau (titre, code et
version, Mes paquets, Enregistrer, Aperçu, Publier, Aide), menu de création à gauche, partie de droite.

| Menu | Contenu |
|---|---|
| Général | titre, consigne d'accueil, discipline et niveau (fiche du catalogue, `projets.cataloguer`) |
| Apparence | couleur, image d'accueil, police lisible (dont une police adaptée aux lecteurs dyslexiques, à vérifier) |
| Cartes | liste des cartes en tableau, **saisie rapide au clavier** (Tab entre recto et verso, Entrée pour une nouvelle carte), thèmes, glisser-déposer, recherche, doublons signalés |
| Importer | fichier **CSV** ou texte collé depuis un tableur (§ 7.4) ; aperçu avant import |
| Générer avec l'IA | à partir d'un texte de cours collé par l'auteur, proposition de cartes (`ia:completer`, facultative) ; **chaque carte proposée est relue et cochée** avant d'entrer dans le paquet |
| Révision | types de cartes, sens, cartes par séance, nouvelles cartes par séance, intervalles, modes permis au joueur, pseudo demandé ou non |
| Aperçu | séance jouable, avec un état choisi (tout nouveau, ou cartes réparties dans les boîtes) |
| Publication et QR codes | publier, republier (même code), retirer ; QR codes du Core |
| Résultats | § 8 |
| Exporter | CSV des cartes (téléchargement permis aux pages des auteurs depuis Pégase 1.57.0) |

**Vérifications avant publication.** Bloquantes :
- au moins 5 cartes ;
- recto et verso non vides ;
- texte alternatif des images non décoratives ;
- au moins une réponse acceptée pour les cartes à saisir ;
- au moins 4 réponses distinctes dans un thème pour les cartes à choix ;
- média manquant.

Simples avertissements : doublons, verso très long (plus de 300 caractères) pour une carte à saisir.

### 7.2 Joueur

- **Accueil** : titre, consigne, nombre de cartes, durée estimée, choix du thème et du mode.
- **Modes** :
  - **Découvrir** : feuilleter les cartes dans l'ordre, sans évaluation ;
  - **Réviser** : la séance du § 6.2 ;
  - **Défi** : un tour de toutes les cartes du thème, score et temps, sans retour des cartes ratées.
- **Carte** : recto, bouton « Retourner » (touche Espace), verso, puis réponse (boutons, ou touches 1, 2, 3).
  L'animation de retournement est supprimée si l'appareil demande moins d'animations.
- **Bilan** : cartes sues du premier coup, cartes revues, répartition dans les boîtes, liste des cartes à revoir.
  Le bouton « Encore une séance » reprend les cartes en boîte 1.

### 7.3 QR codes de cartes (après la v1)

Un point d'entrée par carte ou par thème (300 au plus par parcours) : le QR code collé sur un objet de la classe,
sur une carte murale ou sur une page de cahier ouvre directement cette carte ou ce thème. L'auteur imprime une
planche d'étiquettes depuis la page des QR codes.

### 7.4 Import (décidé le 08/12/2026)

L'import ajoute des cartes à un paquet existant ou en crée un nouveau. Un **aperçu** montre les cartes lues, les
thèmes, les médias et ce qui est écarté, avant de confirmer. L'auteur atteste avoir les droits sur le contenu importé,
comme pour l'Import Genially.

**CSV et texte collé**
- Colonnes : recto, verso, puis facultatives : thème, réponses acceptées (séparées par `|`), pour aller plus loin.
- Séparateur détecté (virgule, point-virgule, tabulation), guillemets à la norme RFC 4180, encodage UTF-8 ou
  Windows-1252 détecté, ligne d'en-tête reconnue.
- Couvre l'export texte des outils de cartes courants et les tableurs.

**Paquets Anki `.apkg` : reporté après la v1** (décidé le 08/12/2026). Notes pour plus tard :
- un `.apkg` est une archive zip qui contient une base SQLite et les médias ; le format récent (Anki 2.1.50 et
  suivants) est en plus compressé en zstd, avec un fichier des médias en protobuf ;
- la politique de sécurité des fichiers d'extension bloque WebAssembly : il faudra un lecteur SQLite en lecture seule
  écrit en JavaScript, avec fflate et fzstd (licences MIT) ;
- correspondance prévue : sous-paquets en thèmes, notes « Basique » en cartes classiques, notes inversées en cartes
  inversables, notes « saisir la réponse » en cartes à saisir, une carte par trou pour les notes à trous ; images et
  sons déposés dans l'espace de l'auteur ; progression de révision non importée ;
- charge estimée : 2 à 3 semaines.

## 8. Résultats

`resultats.enregistrer` est appelé à la fin de chaque séance et de chaque défi (le Core garde une ligne par session de
jeu). Hors ligne, le lecteur garde le résultat sur l'appareil et l'envoie au retour du réseau.

```json
{ "score": 16, "termine": true, "pseudo": "Lina",
  "details": { "format": 1, "mode": "reviser", "theme": "t2", "duree": 412,
               "cartes": { "c12": { "vue": 2, "su": false, "boite": 1 }, "c13": { "vue": 1, "su": true, "boite": 2 } },
               "boites": [0, 3, 9, 6, 2, 0] } }
```

La page Résultats de l'auteur montre :
- les séances et les défis, avec leur durée médiane ;
- le **palmarès des cartes qui résistent** : taux d'échec et nombre de passages, par thème. C'est l'information la
  plus utile à l'enseignant pour reprendre une notion en classe ;
- la répartition dans les boîtes en fin de séance ;
- les défis : score médian sur le score maximal ;
- le tableau des séances (pseudo, mode, durée, cartes sues), en tableau HTML accessible.

Aucun classement public entre joueurs. Le pseudo est libre et facultatif : aucune donnée personnelle n'est demandée,
les joueurs étant souvent mineurs.

## 9. Accessibilité (RGAA, niveau AA)

- Tout se fait au clavier : retourner, répondre, passer, quitter ; ordre de tabulation cohérent.
- Le verso affiché est annoncé aux lecteurs d'écran (région `aria-live`) ; les boutons de réponse ont un nom explicite.
- Images avec alternative, sons avec transcription, contrastes AA, zoom à 200 % sans perte.
- Aucune limite de temps en Découvrir et Réviser. En Défi, le chronomètre n'est pas essentiel : il se désactive
  (« sans chrono »), comme le demande le critère 13.1.
- Animation de retournement supprimée si `prefers-reduced-motion`.
- Éditeur : tableau des cartes navigable au clavier, erreurs de vérification reliées à leur champ.
- Contrôles : axe-core dans les essais navigateur, puis audit manuel (NVDA, VoiceOver, téléphone) avant la 1.0.0.

## 10. Technique

- **Structure** : celle de Musée et d'Escape Place, plus `src/import/` (CSV), sans DOM.
  - `extension/pegase-extension.json` ;
  - `pages/` (éditeur) et `pages-joueur/` ;
  - `src/moteur/` sans DOM (séance, boîtes, comparaison des réponses, tirage des propositions) ;
  - `src/editeur/`, `src/joueur/`, `src/commun/` ;
  - `scripts/construire.mjs` (esbuild, un module par page) ;
  - `tests/`.
- **Contraintes du SDK** :
  - pas de script ni de style en ligne, `textContent` plutôt que `innerHTML` ;
  - médias lus par `fichiers.adresse` ;
  - pas de `localStorage` ;
  - `ajusterHauteur()`.
- **Format du contenu** `cartes-memoire/1`, décrit dans `docs/format-v1.md` et validé par un schéma : réglages,
  thèmes, cartes (identifiant stable, type, faces, réponses acceptées, propositions). Les identifiants restent
  stables d'une publication à l'autre, pour que les résultats et l'état des boîtes (§ 6.3, option C) suivent les
  cartes.
- **Manifeste** :
  - Pégase ≥ 1.58.0, API 1, `capacites.serveur: false`, catégorie `espace-de-creation`, tarif gratuit, licence MIT ;
  - permissions :
    - `projets:lire`, `projets:creer`, `projets:modifier`, `projets:supprimer` ;
    - `fichiers:deposer`, `fichiers:medias` ;
    - `parcours:publier` ;
    - `stockage:prive` (préférences de l'éditeur) ;
    - `resultats:lire` (facultative) ;
    - `ia:completer` (facultative : le menu « Générer avec l'IA » n'apparaît que si elle est accordée et qu'une IA est
      réglée dans Mon compte).
- **Tests** :
  - `node --test` pour le moteur : montée et descente des boîtes, retour des cartes ratées, intervalles, comparaison
    des réponses, tirage reproductible ;
  - validation du format et de l'import CSV (séparateurs, guillemets, encodages) ;
  - essais navigateur (Playwright et axe-core) pour l'éditeur, le joueur en ligne et le joueur hors ligne ;
  - `pegase-extension valider` en intégration continue.

## 11. Décisions (08/12/2026)

| # | Question | Décision |
|---|---|---|
| Q1 | Persistance d'une séance à l'autre | **Stockage sur l'appareil du joueur**, gardé par l'hôte du joueur à la demande de l'extension ; rien sur le serveur ; dépendance du Core pour la v1 (§ 6.3) |
| Q2 | Auto-évaluation ou réponse saisie par défaut ? | Auto-évaluation : la plus rapide, et la seule qui convienne aux réponses longues ; saisie conseillée pour le vocabulaire |
| Q3 | Import des paquets d'autres outils | **CSV et texte collé en v1** ; import `.apkg` (Anki) reporté après la v1 (§ 7.4) |
| Q4 | Formules mathématiques | Non en v1 (exposant et indice suffisent pour les cas simples) ; KaTeX embarqué plus tard si la demande est là |
| Q5 | Paquets de démonstration livrés avec l'extension | Oui, deux ou trois, avec un contenu original : vocabulaire d'anglais, capitales européennes, et un paquet sur Pégase lui-même pour les formateurs |
| Q6 | Plusieurs auteurs sur un paquet ? | Non en v1 (un projet a un propriétaire), comme les autres extensions |
| Q7 | Mode « en classe » projeté (l'enseignant fait défiler, la classe répond à l'oral) | Après la v1 ; le mode Découvrir en plein écran en donne déjà l'essentiel |

## 12. Plan de travail

Charges indicatives pour une personne. Chaque lot se termine par une version utilisable, des tests qui passent et le
contrôle `pegase-extension valider`.

| Lot | Contenu | Livrable et critères d'acceptation | Charge |
|---|---|---|---|
| **0. Cadrage** | Maquettes basse fidélité (liste des cartes, carte au joueur, bilan, aperçu de l'import) | Ce document validé, maquettes relues | 3 jours |
| **0 bis. Core : stockage du joueur** (dans Pégase ; fait le 08/12/2026 : PoongalOO/pegaselab#218 et SDK 0.12.0, PoongalOO/pegaselab-extension-sdk#12, fusionnées, release v0.12.0 publiée) | `joueur.etat.*` dans le pont, le composant `extension` du lecteur et `pont-hote.js` ; SDK 0.12.0 ; documentation de l'API | État écrit, relu après fermeture et effacé, dans le lecteur web, PégaseLab et le joueur du portail, réseau coupé compris ; navigation privée sans erreur | 1 semaine |
| **1. Socle** (fait le 08/12/2026, version 0.1.0 ; SDK 0.12.0 depuis le lot 2) | Dépôt, manifeste, construction esbuild, SDK 0.11.0 (0.12.0 après le lot 0 bis), intégration continue, « Mes paquets » (créer, lister, copier, supprimer), schéma du format v1 | Extension installable sur un Pégase local ; carte du tableau de bord ; tests du format | 1 semaine |
| **2. Moteur** (fait le 08/12/2026, [moteur.md](moteur.md)) | Séance, boîtes, retour des cartes ratées, intervalles, comparaison des réponses, propositions des cartes à choix, état sérialisable, bilan | Couverture complète par des tests unitaires, dont une séance jouée de bout en bout | 1 à 2 semaines |
| **3. Joueur** (fait le 08/12/2026, version 0.2.0 ; essai dans Pégase : joueur en ligne, lecteur web réseau coupé, deux jours plus tard, PégaseLab) | Accueil, trois modes, carte, retournement, réponses au clavier, bilan, `resultats.enregistrer`, hors ligne, progression gardée sur l'appareil (par pseudo), « Tout recommencer » | Paquet joué dans le lecteur web et dans PégaseLab, réseau coupé ; boîtes retrouvées le lendemain ; aucune erreur axe-core | 2 semaines |
| **4. Éditeur** (fait le 08/12/2026, version 0.3.0, [editeur.md](editeur.md) ; 30 cartes saisies au clavier dans les essais) | Cartes (saisie rapide, thèmes, médias), import texte et CSV, export CSV, réglages de révision, aperçu, vérifications | Un auteur crée un paquet de 30 cartes en moins de 10 minutes, sans aide | 2 à 3 semaines |
| **5. Publication et résultats** (fait le 08/12/2026, version 0.4.0 ; catalogue public et intégration web en plus) | Publication, QR codes, retrait, page Résultats (cartes qui résistent) | Paquet publié et joué par code ; résultats d'une séance hors ligne reçus au retour du réseau | 1 semaine |
| **6. IA** (fait le 08/12/2026, version 0.5.0 ; essayée avec une IA simulée, pas encore avec un vrai fournisseur) | Génération de cartes depuis un texte, relecture et sélection | Cartes proposées conformes au schéma ou erreur claire ; aucune carte ajoutée sans validation de l'auteur | 3 à 5 jours |
| **7. Recette et diffusion** (08/12/2026 : guide de l'auteur, paquets de démonstration, grille de recette et projet de déclaration ([accessibilite.md](accessibilite.md)), README pour le Store et version 1.0.0 faits ; restent l'audit manuel et la proposition au Store) | Audit RGAA manuel, guide de l'auteur, paquets de démonstration, version 1.0.0, proposition au Store | Grille RGAA sans non-conformité bloquante ; version publiée | 1 à 2 semaines |

**Total indicatif : 10 à 13 semaines** (environ trois mois). Le moteur (lot 2) et le stockage du joueur (lot 0 bis)
sont sur le chemin critique du joueur ; l'éditeur (lot 4) peut avancer en parallèle dès que le moteur est stable.

### Dépendances envers le Core de Pégase

- **Stockage du joueur sur l'appareil** (§ 6.3) : **nécessaire à la v1**, traité par le lot 0 bis. Il sert aussi à
  Escape Place pour reprendre une partie (sa question Q5).
- Après la v1 : un point d'entrée par carte (§ 7.3), déjà permis par l'API actuelle (300 au plus).
- Aucune pour l'import `.apkg` reporté : il se fera entièrement dans l'extension.
