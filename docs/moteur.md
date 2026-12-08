# Moteur de révision

`src/moteur/`, sans DOM : partagé par le joueur et l'aperçu de l'éditeur, testé par `tests/moteur.test.mjs`.

```ts
import { demarrerSeance } from './moteur/index.js';

const seance = demarrerSeance(paquet, etatRelu /* null : premier passage */, {
  mode: 'reviser',            // 'decouvrir' | 'reviser' | 'defi'
  theme: null,                // ou l'identifiant d'un thème
  maintenant: new Date(),     // jour de la séance (date locale de l'appareil)
  graine: 42,                 // tirage reproductible (aperçu, tests) ; par défaut l'heure
  anticiper: false,           // réviser des cartes qui ne sont pas encore à revoir
});
seance.aReviser();                          // { dues, nouvelles } : à montrer à l'accueil
for (let q = seance.question(); q; q = seance.question()) {
  // q.type : 'classique' | 'saisie' | 'choix' ; q.question, q.reponse : faces ; q.options (choix)
  const correction = seance.repondre('su');   // ou 'presque', 'pas-su', { saisie: '…' }, { choix: '…' }
  // correction : juste, evaluation, attendue, plus (« pour aller plus loin »), boite, revient
}
seance.bilan();     // vues, réponses, sues du premier coup, presque, ratées, montées, descendues, à revoir, boîtes
seance.resultat();  // { score, termine, details } pour resultats.enregistrer (16 Kio au plus)
seance.etat();      // à écrire par joueur.etat.ecrire (64 Kio au plus)
```

## Questions

Une **question** est une carte posée dans un sens : recto vers verso (clé `c12`) ou verso vers recto (clé `c12~v`),
selon le réglage `sens` du paquet ; « les deux » pose chaque carte deux fois. Le type de la question est celui de la
carte, ramené à « classique » quand la carte ne permet pas mieux : carte à saisir sans réponse en texte, carte à choix
avec moins de deux propositions.

- **Saisie** : dans le sens recto vers verso, les réponses acceptées de l'auteur (à défaut, le texte du verso) ; dans
  l'autre sens, le texte du recto. Comparaison sans majuscules, accents, ponctuation finale ni espaces en trop.
- **Choix** : la bonne réponse et jusqu'à trois mauvaises, celles de l'auteur d'abord (sens recto vers verso), puis
  les réponses des autres cartes du même thème ; sans doublon, dans un ordre tiré au hasard.

## Modes

| Mode | Questions | Réponses | État |
|---|---|---|---|
| Découvrir | toutes celles du thème, dans l'ordre du paquet | aucune : `passer()` | inchangé |
| Réviser | celles à revoir aujourd'hui, puis des nouvelles (ci-dessous), dans un ordre tiré au hasard | une carte ratée revient | boîtes mises à jour |
| Défi | toutes celles du thème, une fois, dans un ordre tiré au hasard | pas de retour ; score des bonnes réponses | inchangé |

## Réviser : boîtes de Leitner

**Choix des questions.** Une question suivie est **due** quand les jours écoulés depuis sa dernière révision atteignent
l'intervalle de sa boîte (`reglages.intervalles`, `[0, 2, 4, 8, 16]` par défaut : la boîte 1 revient à chaque séance).
La séance prend les questions dues, les plus en retard d'abord (puis la boîte la plus basse), dans la limite de
`cartesParSeance`, puis complète avec des nouvelles, dans l'ordre du paquet et dans la limite de
`nouvellesParSeance`. Avec `anticiper`, elle complète encore avec des questions pas encore dues, de la boîte la plus
basse. Les cartes à revoir passent donc avant les nouvelles : un élève en difficulté découvre moins de cartes.

**Première réponse de la séance** : elle seule range la question.

| Réponse | Boîte | Dans la séance |
|---|---|---|
| Su | boîte suivante (une nouvelle va en boîte 2), 5 au plus | — |
| Presque | inchangée (une nouvelle va en boîte 1) | revient une fois, en fin de séance |
| Pas su | boîte 1 | revient après 3 à 5 autres cartes, ou à la fin s'il en reste moins |

Une question qui revient ne change plus de boîte ; « pas su » la fait revenir encore, jusqu'à ce qu'elle soit sue, et
au plus 5 passages (`PASSAGES_MAX`). Le jour de la révision est noté pour chaque question vue.

`arreter()` termine la séance tout de suite : le bilan, le résultat (`termine: false`) et l'état portent sur ce qui a
été fait.

## État gardé sur l'appareil

```json
{ "format": 1, "seances": 12, "q": { "c1": { "b": 3, "j": "2026-12-08" }, "c1~v": { "b": 1, "j": "2026-12-08" } } }
```

Environ 30 caractères par question : 500 cartes posées dans les deux sens tiennent dans les 64 Kio de `joueur.etat`.
À la lecture (`normaliserEtat`), un état illisible repart de zéro et les questions des cartes retirées du paquet sont
oubliées ; une carte ajoutée arrive comme nouvelle. Les jours sont ceux de l'appareil (AAAA-MM-JJ, sans heure) : une
séance du soir et une du lendemain matin sont bien deux jours.

## Résultat pour le Core

```json
{ "score": 16, "termine": true,
  "details": { "format": 1, "mode": "reviser", "theme": null,
               "cartes": { "c12": { "vue": 2, "su": false, "boite": 1 } }, "boites": [380, 12, 40, 30, 20, 18] } }
```

Score : sues du premier coup (Réviser), bonnes réponses (Défi), 0 (Découvrir). `boites` compte les questions du thème
par boîte après la séance : `[nouvelles, boîte 1, …, boîte 5]`. 200 questions détaillées au plus. La durée est
ajoutée par le joueur.
