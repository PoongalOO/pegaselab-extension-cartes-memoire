# Accessibilité : recette RGAA et déclaration

Objectif : **RGAA 4.1, niveau AA** (WCAG 2.1 AA), pour le joueur (élèves, souvent sur téléphone) comme pour l'éditeur.
Ce document distingue ce qui est déjà contrôlé automatiquement de l'audit manuel, **à faire avant la version 1.0.0
publiée**, et donne un projet de déclaration d'accessibilité.

## 1. Contrôlé automatiquement (à chaque modification)

**Essais Chromium** (`npm run test:navigateur`, faux Core, intégration continue) : axe-core (règles WCAG 2.0, 2.1 et
2.2 A et AA) sans violation, et parcours au clavier, sur :

| Écran | Essais |
|---|---|
| Mes paquets (vide, liste, création, démonstrations), sur ordinateur et téléphone | `paquets.test.mjs` |
| Éditeur : cartes et saisie rapide, fiche d'une carte, thèmes, import, général, révision, vérifier et publier, IA, téléphone | `editeur.test.mjs`, `publication.test.mjs`, `ia.test.mjs` |
| Aperçu, page Résultats | `editeur.test.mjs`, `publication.test.mjs` |
| Joueur : accueil, carte (classique, à saisir, à choix), bilan, « Tout recommencer », erreur du pseudo, téléphone, fenêtres Accueil et Progression de la barre d'actions | `joueur.test.mjs` |

Contrôles du clavier dans ces essais : séance entière au clavier (Espace retourne, touches 1, 2, 3 ; Entrée valide une
réponse saisie ou continue), focus placé sur l'action utile de chaque carte, saisie rapide des cartes au clavier,
onglets et listes dépliables (`aria-expanded`), erreur de saisie reliée à son champ (`aria-invalid`,
`aria-describedby`), pas de défilement horizontal à 390 px de large.

**Essai dans Pégase** (`portail/tests/navigateur/essai.sh cartes-memoire`, dépôt de Pégase) : axe-core dans l'iframe
de l'extension, sur l'éditeur, l'aperçu, la publication, le joueur en ligne sur téléphone et la page Résultats.

**Choix de conception** : construction du DOM sans `innerHTML` ; textes des auteurs rendus en nœuds (gras, italique,
exposant, indice, listes) ; régions `role="status"` pour les annonces ; tableaux avec légende et en-têtes ; animation
de retournement supprimée si l'appareil demande moins d'animations ; chronomètre du défi désactivable (critère 13.1) ;
couleur de l'auteur remplacée par celle par défaut si le texte blanc ne s'y lit pas (contraste 4,5:1) ; focus jamais
donné sans geste de la personne (politique de l'iframe isolée).

## 2. Grille de l'audit manuel (à remplir)

Pour chaque ligne : conforme (C), non conforme (NC, avec le défaut), non applicable (NA). Paquet d'essai : « Capitales
européennes » (démonstration), avec une image ajoutée à une carte et une carte à saisir.

### Joueur

| Contrôle | NVDA + Firefox | VoiceOver iOS | TalkBack Android | Notes |
|---|---|---|---|---|
| Accueil : titre, consigne, pseudo, thème, modes lus et utilisables | | | | |
| Carte : la question est lue en arrivant sur « Retourner la carte » | | | | |
| Retourner : la réponse est lue (région « Réponse ») | | | | |
| « Je ne savais pas », « Presque », « Je savais » : nom et touche annoncés | | | | |
| Carte à saisir : champ étiqueté, question lue, correction annoncée | | | | |
| Carte à choix : groupe nommé, propositions, correction annoncée | | | | |
| Image d'une carte : texte alternatif lu ; image décorative ignorée | | | | |
| Son : lecteur audio utilisable, transcription accessible | | | | |
| « Carte rangée en boîte N » et retours annoncés | | | | |
| Bilan : tableau des boîtes lisible, cartes à revoir | | | | |
| « Tout recommencer » : confirmation dans la page, retour du focus | | | | |
| Barre d'actions (Accueil, Progression) : fenêtre annoncée (titre), reste de la page inerte, Échap et « Fermer » | | | | |
| Défi : chronomètre non bloquant, désactivable | | | | |

| Contrôle | Résultat | Notes |
|---|---|---|
| Zoom à 200 % (ordinateur) sans perte d'information ni de fonction | | |
| Affichage à 320 px de large (critère 10.11) | | |
| Contraste des textes, des boutons et des états (vert, orange, rouge) | | |
| Mode « moins d'animations » du système respecté | | |
| Orientation portrait et paysage sur téléphone | | |
| Couleur du paquet très claire choisie par l'auteur : couleur par défaut utilisée | | |

### Éditeur (NVDA + Firefox, et clavier seul)

| Contrôle | Résultat | Notes |
|---|---|---|
| Bandeau, menu des vues (`aria-current`), état de l'enregistrement annoncé seulement en cas de problème | | |
| Saisie rapide au clavier : Entrée, Maj+Entrée, annonce de la carte ajoutée, focus revenu au recto | | |
| Tableau des cartes : en-têtes, boutons nommés avec la carte (« Supprimer « … » ») | | |
| Supprimer puis « Annuler » : focus sur « Annuler », annonce | | |
| Fiche d'une carte : champs étiquetés, aide reliée, dépôt d'une image au clavier, texte alternatif | | |
| Import : aperçu annoncé (titre focalisé), lignes ignorées, ajout | | |
| Révision : boutons radio des rythmes, cases des modes, erreur « au moins un mode » | | |
| Vérifier et publier : problèmes liés à leur carte, bouton désactivé expliqué, confirmation du Core | | |
| Proposer avec l'IA : attente annoncée (`aria-busy`), cases « Garder cette carte », bouton d'ajout | | |
| Page Résultats : chiffres, tableaux lisibles | | |

## 3. Limites connues

- La confirmation de la publication, du retrait et de la suppression d'un paquet est une boîte de dialogue du
  navigateur, ouverte par Pégase (hors de l'extension).
- Les lecteurs d'écran annoncent la question en arrivant sur « Retourner la carte » par `aria-describedby` : à
  confirmer sur VoiceOver iOS et TalkBack.
- Les sons n'ont pas de sous-titres (le Core n'accepte pas les fichiers WebVTT) : la transcription est conseillée à
  l'auteur, pas exigée.

## 4. Projet de déclaration d'accessibilité

> **Déclaration d'accessibilité de l'extension Cartes mémoire pour Pégase**
>
> PoongalOO s'engage à rendre l'extension Cartes mémoire accessible conformément au référentiel général
> d'amélioration de l'accessibilité (RGAA), version 4.1.
>
> **État de conformité** : l'extension Cartes mémoire, version [version], est **[non conforme / partiellement
> conforme / totalement conforme]** au RGAA 4.1, en raison [des non-conformités énumérées ci-dessous / de l'absence
> d'audit]. *(À compléter après l'audit manuel du § 2.)*
>
> **Résultats des tests** : l'audit réalisé le [date] par [auditeur] révèle que [taux] % des critères du RGAA 4.1 sont
> respectés.
>
> **Contenus non accessibles** : [liste des non-conformités relevées par l'audit]. Contenus non soumis à l'obligation :
> les textes, images et sons ajoutés par les auteurs des paquets, dont l'accessibilité dépend d'eux (texte alternatif
> et transcription leur sont demandés).
>
> **Établissement de cette déclaration** : le [date], sur Firefox avec NVDA, Safari avec VoiceOver (iOS) et Chrome avec
> TalkBack (Android), et par des essais automatisés (axe-core) à chaque modification.
>
> **Retour d'information et contact** : pour signaler un défaut d'accessibilité ou obtenir un contenu sous une autre
> forme, ouvrez une demande sur https://github.com/PoongalOO/pegaselab-extension-cartes-memoire/issues, ou contactez
> l'administrateur du portail Pégase que vous utilisez.
>
> **Voies de recours** : si vous constatez un défaut d'accessibilité qui vous empêche d'accéder à un contenu ou à une
> fonction, que vous nous l'avez signalé et que vous n'avez pas obtenu de réponse satisfaisante, vous pouvez écrire au
> Défenseur des droits (https://www.defenseurdesdroits.fr) ou contacter son délégué dans votre région.
