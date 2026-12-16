# Éditeur d'un paquet

Page `edition/{paquet}` (`src/pages/edition.ts`, vues dans `src/editeur/`), organisée comme l'éditeur du jeu de piste :
bandeau (titre, code du parcours ou « Brouillon », état de l'enregistrement, Mes paquets, Aperçu), menu à gauche, vue
à droite. Chaque modification est enregistrée automatiquement après un court délai (`Atelier`) ; un conflit (paquet
modifié dans un autre onglet) affiche « Recharger », un espace plein affiche une alerte et « Réessayer ».

| Vue | Contenu |
|---|---|
| Cartes | **saisie rapide** : recto, puis verso (Entrée passe au verso, puis ajoute la carte ; Maj+Entrée va à la ligne), thème des nouvelles cartes ; recherche ; tableau des cartes (monter, descendre, supprimer avec « Annuler », recto en double signalé) ; un clic ouvre la **fiche** de la carte |
| Fiche d'une carte | thème, type (comme le paquet, classique, à saisir, à choix), recto et verso (texte mis en forme, image avec texte alternatif ou « décorative », son avec transcription), réponses acceptées (carte à saisir), mauvaises réponses (carte à choix), pour aller plus loin (texte et lien), carte précédente et suivante, suppression |
| Général | titre, consigne de l'accueil, couleur (avertissement si le texte blanc ne s'y lit pas) |
| Thèmes | ajout, renommage, ordre, suppression avec « Annuler » (les cartes passent sans thème) |
| Importer et exporter | lignes collées depuis un tableur ou fichier CSV (UTF-8 ou Windows-1252), aperçu (en-tête reconnu, thèmes créés, lignes ignorées) puis ajout à la fin du paquet ; export CSV (point-virgule, BOM) |
| Proposer avec l'IA | seulement si la permission facultative `ia:completer` est accordée et qu'une IA est réglée dans Mon compte : texte de cours collé, nombre de cartes, type, public, thème ; mention du fournisseur à qui le texte est envoyé ; les cartes proposées (`src/editeur/ia.ts` : consigne, schéma, réponse lue comme une saisie, doublons signalés) sont relues, corrigées et **cochées** par l'auteur avant d'entrer dans le paquet |
| Révision | type par défaut, sens, cartes et nouvelles cartes par séance, intervalles des boîtes (trois préréglages ou personnalisés), modes (au moins un), progression gardée, pseudo, chronomètre du défi |
| Vérifier et publier | problèmes bloquants et avertissements (`verifier()`), chacun avec « Modifier » vers sa carte (le nombre à corriger est dans le menu) ; publication (code `ext-…`, nouvelle version avec le même code, joueur, QR code « Télécharger dans PégaseLab » avec Pégase 1.65.0, page des QR codes à imprimer), catalogue public avec sa fiche, intégration web, retrait (dépublier, désinstaller des appareils), lien vers les résultats ; le Core confirme chaque publication et chaque retrait. Le bouton « Publier » du bandeau ouvre cette vue |

**Aperçu** (`apercu/{paquet}`, `src/pages/apercu.ts`) : le joueur avec le contenu enregistré, comme un élève qui
commence ou qui a déjà révisé (progression simulée par `etatSimule()` : cartes réparties dans les boîtes, une sur deux
à revoir). Rien n'est envoyé ni gardé.

Format des tableaux importés et exportés : `src/format/csv.ts` (colonnes recto, verso, thème, réponses acceptées
séparées par « | », pour aller plus loin ; en-tête reconnu à ses noms, dans n'importe quel ordre).

**Résultats** (`resultats/{paquet}`, `src/pages/resultats.ts`, calculs dans `src/editeur/statistiques.ts`) :
séances, élèves (pseudos), durée médiane, séances par mode ; **cartes qui résistent** (posées dans au moins deux
séances et pas sues du premier coup au moins une fois, de la plus ratée à la moins ratée) ; boîtes des élèves
(dernière séance de révision de chaque pseudo, additionnées) ; défis (score médian) ; tableau des séances par date.
Aucun classement entre élèves. Sans la permission facultative `resultats:lire`, la page l'explique.

En tête de la page, la **fréquentation** du paquet publié (`projets.statistiques`, Pégase 1.71.0, SDK 0.18.0,
permission `parcours:publier`) : téléchargements dans PégaseLab, lancements (lecteur de Pégase, PégaseLab) et parties
lancées depuis d'autres sites, au total puis dans un tableau par mois, du plus récent au plus ancien. Elle est lue à
part des résultats : elle s'affiche sans la permission `resultats:lire`. Avec un Pégase plus ancien (méthode
inconnue, erreur `invalide`), la page l'explique et montre les résultats.

Limite connue : le Core garde une ligne de résultat par session de jeu (une ouverture du joueur) et la met à jour ;
quand un élève enchaîne plusieurs séances sans fermer le joueur, seule la dernière est gardée.
