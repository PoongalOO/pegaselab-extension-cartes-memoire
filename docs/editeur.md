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
| Révision | type par défaut, sens, cartes et nouvelles cartes par séance, intervalles des boîtes (trois préréglages ou personnalisés), modes (au moins un), progression gardée, pseudo, chronomètre du défi |
| Vérifier | problèmes bloquants et avertissements (`verifier()`), chacun avec « Modifier » vers sa carte ; le nombre à corriger est dans le menu |

**Aperçu** (`apercu/{paquet}`, `src/pages/apercu.ts`) : le joueur avec le contenu enregistré, comme un élève qui
commence ou qui a déjà révisé (progression simulée par `etatSimule()` : cartes réparties dans les boîtes, une sur deux
à revoir). Rien n'est envoyé ni gardé.

Format des tableaux importés et exportés : `src/format/csv.ts` (colonnes recto, verso, thème, réponses acceptées
séparées par « | », pour aller plus loin ; en-tête reconnu à ses noms, dans n'importe quel ordre).
