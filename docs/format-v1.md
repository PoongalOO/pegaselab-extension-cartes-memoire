# Format v1 du contenu d'un paquet

Le contenu d'un projet Cartes mémoire est un document JSON de 1 Mio au plus (limite du Core), décrit par
`src/format/types.ts`. Il est **normalisé** à chaque lecture (`normaliser()`) : types et bornes respectés, champs
inconnus retirés, identifiants uniques. La normalisation ne lève jamais d'erreur, pour qu'un paquet abîmé puisse être
ouvert et réparé.

```json
{
  "format": 1,
  "reglages": {
    "consigne": "Révisez les capitales de l'Union européenne.",
    "type": "classique",
    "sens": "recto",
    "cartesParSeance": 20,
    "nouvellesParSeance": 10,
    "intervalles": [0, 2, 4, 8, 16],
    "modes": { "decouvrir": true, "reviser": true, "defi": true },
    "memoire": true,
    "pseudo": "facultatif",
    "couleur": "#047857",
    "chronoDefi": true
  },
  "themes": [{ "id": "t1", "nom": "Europe du Nord" }],
  "cartes": [
    {
      "id": "c1",
      "theme": "t1",
      "type": null,
      "recto": { "texte": "Capitale de la Suède", "image": null, "son": null },
      "verso": { "texte": "Stockholm", "image": null, "son": null },
      "acceptees": [],
      "propositions": [],
      "plus": null
    }
  ]
}
```

## Réglages

| Champ | Valeurs | Défaut |
|---|---|---|
| `consigne` | texte, 2 000 caractères | vide |
| `type` | type par défaut des cartes : `classique` (auto-évaluation), `saisie` (réponse tapée), `choix` (quatre propositions) | `classique` |
| `sens` | `recto` (recto vers verso), `verso`, `les-deux` | `recto` |
| `cartesParSeance` | 5 à 100 | 20 |
| `nouvellesParSeance` | 0 à 50, et au plus `cartesParSeance` | 10 |
| `intervalles` | jours avant le retour d'une carte, boîtes 1 à 5 : la boîte 1 vaut toujours 0 (chaque séance), les suivantes de 1 à 365, croissantes | `[0, 2, 4, 8, 16]` |
| `modes` | `decouvrir`, `reviser`, `defi` ; au moins un (sinon `reviser`) | tous |
| `memoire` | progression gardée sur l'appareil d'une séance à l'autre | `true` |
| `pseudo` | `demande`, `facultatif`, `aucun` | `facultatif` |
| `couleur` | `#rrggbb` | `#047857` |
| `chronoDefi` | chronomètre du défi (le joueur peut toujours le désactiver) | `true` |

## Thèmes et cartes

- **Identifiants** : une lettre minuscule puis 1 à 12 chiffres ou lettres minuscules (`t1`, `c2a`). Un doublon ou un
  identifiant invalide en reçoit un neuf. Les identifiants des cartes restent stables d'une publication à l'autre :
  les résultats et la progression des élèves suivent les cartes.
- **Thèmes** : 50 au plus, nom de 80 caractères (un thème sans nom est retiré). Une carte rangée dans un thème disparu
  passe « sans thème » (`theme: null`).
- **Cartes** : 500 au plus. `type: null` prend le type du paquet.
- **Faces** (`recto`, `verso`) :
  - `texte` de 1 000 caractères, avec une mise en forme légère : `**gras**`, `*italique*`, `^exposant^`, `~indice~`,
    lignes commençant par « - » pour une liste ; jamais de HTML ;
  - `image` : `{ fichier, alternative, decorative }`, fichier déposé dans Pégase (identifiant ULID), texte alternatif de
    500 caractères (vidé pour une image décorative) ;
  - `son` : `{ fichier, transcription }`, transcription de 5 000 caractères.
- `acceptees` (cartes à saisir) : 20 réponses de 200 caractères, distinctes sans différence de casse.
- `propositions` (cartes à choix) : 3 mauvaises réponses écrites par l'auteur ; sinon elles sont tirées des versos des
  autres cartes du même thème.
- `plus` : « pour aller plus loin », `{ texte, lien }` (500 caractères, adresse http ou https), `null` si vide.

## Vérifications avant publication

`verifier()` rend la liste des problèmes. Les **bloquants** empêchent de publier :

- moins de 5 cartes, ou contenu de plus de 1 Mio ;
- recto ou verso vide (ni texte, ni image, ni son) ;
- image non décorative sans texte alternatif ;
- carte à saisir sans réponse acceptée ;
- carte à choix avec moins de 4 réponses différentes possibles (son verso, ses mauvaises réponses, les versos du même
  thème).

Les **avertissements** sont signalés seulement : même recto qu'une carte précédente, verso de plus de 300 caractères
pour une carte à saisir.

Les réponses sont comparées sans majuscules, accents, ponctuation finale ni espaces en trop (`cleReponse()`), comme les
étapes du jeu de piste.
