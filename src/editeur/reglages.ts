import { contraste } from '../commun/couleur.js';
import { el, focaliser } from '../commun/dom.js';
import { COULEUR_DEFAUT, LIMITES, normaliser, type Reglages, type Sens, type TypeCarte } from '../format/index.js';
import type { Atelier } from './atelier.js';
import { AIDE_TEXTE, caseACocher, champChoix, champNombre, champTexte, titreVue } from './champs.js';

/** Réglages : normalisés (bornes, au moins un mode) puis enregistrés */
function regler(atelier: Atelier, changement: Partial<Reglages>): void {
  Object.assign(
    atelier.paquet.reglages,
    normaliser({ reglages: { ...atelier.paquet.reglages, ...changement } }).reglages,
  );
  atelier.modifie();
}

/** Général : titre, consigne de l'accueil, couleur */
export function vueGeneral(atelier: Atelier, surTitre: (titre: string) => void): HTMLElement {
  const reglages = atelier.paquet.reglages;
  const couleur = el('input', { id: 'couleur', type: 'color', value: reglages.couleur });
  const avis = el('p', { id: 'couleur-aide', class: 'discret aide', 'aria-live': 'polite' });
  const majAvis = (): void => {
    avis.textContent =
      contraste(reglages.couleur, '#ffffff') >= 4.5
        ? 'Le texte blanc se lit bien sur cette couleur.'
        : `Couleur trop claire pour du texte blanc : le joueur utilisera la couleur par défaut (${COULEUR_DEFAUT}).`;
  };
  majAvis();
  couleur.setAttribute('aria-describedby', 'couleur-aide');
  couleur.addEventListener('change', () => {
    regler(atelier, { couleur: couleur.value });
    majAvis();
  });
  return el(
    'div',
    { class: 'vue' },
    titreVue('Général'),
    champTexte({
      libelle: 'Titre du paquet',
      valeur: atelier.projet.titre,
      max: LIMITES.titre,
      aide: 'Montré aux élèves et dans vos listes.',
      surSaisie: (v) => {
        const titre = v.replace(/\s+/g, ' ').trim();
        if (!titre) return;
        atelier.renommer(titre);
        surTitre(titre);
      },
    }),
    champTexte({
      libelle: 'Consigne de l’accueil',
      valeur: reglages.consigne,
      max: LIMITES.consigne,
      lignes: 4,
      aide: `Ce que les élèves lisent avant de commencer. ${AIDE_TEXTE}`,
      surSaisie: (v) => {
        reglages.consigne = v;
        atelier.modifie();
      },
    }),
    el('div', { class: 'champ' }, el('label', { for: 'couleur', texte: 'Couleur du paquet' }), avis, couleur),
  );
}

const TYPES: [TypeCarte, string][] = [
  ['classique', 'Classique : l’élève dit s’il savait'],
  ['saisie', 'À saisir : l’élève tape la réponse'],
  ['choix', 'À choix : quatre propositions'],
];
const SENS: [Sens, string][] = [
  ['recto', 'Recto, puis verso'],
  ['verso', 'Verso, puis recto'],
  ['les-deux', 'Dans les deux sens (chaque carte compte deux fois)'],
];
const PREREGLAGES: [string, string, Reglages['intervalles']][] = [
  ['court', 'Interrogation dans quelques jours', [0, 1, 2, 3, 5]],
  ['standard', 'Contrôle dans une ou deux semaines', [0, 2, 4, 8, 16]],
  ['long', 'Sur le trimestre', [0, 3, 7, 15, 30]],
];

/** Révision : type par défaut, sens, taille des séances, intervalles des boîtes, modes, mémoire, pseudo, chronomètre */
export function vueRevision(atelier: Atelier): HTMLElement {
  const r = atelier.paquet.reglages;
  const intervalles = el('div', { class: 'intervalles' });
  let choix = PREREGLAGES.find(([, , v]) => v.join() === r.intervalles.join())?.[0] ?? 'perso';
  const dessinerIntervalles = (): void => {
    const options: [string, string][] = [
      ...PREREGLAGES.map(([id, texte, v]): [string, string] => [id, `${texte} (${v.slice(1).join(', ')} jours)`]),
      ['perso', 'Personnalisé'],
    ];
    const radios = options.map(([id, texte]) => {
      const radio = el('input', {
        type: 'radio',
        name: 'intervalles',
        id: `intervalles-${id}`,
        value: id,
        checked: id === choix,
      });
      radio.addEventListener('change', () => {
        choix = id;
        const preset = PREREGLAGES.find(([x]) => x === id);
        if (preset) regler(atelier, { intervalles: [...preset[2]] as Reglages['intervalles'] });
        dessinerIntervalles();
        focaliser(intervalles.querySelector<HTMLElement>(`#intervalles-${id}`));
      });
      return el('div', { class: 'champ case' }, radio, el('label', { for: `intervalles-${id}`, texte }));
    });
    const perso =
      choix === 'perso'
        ? el(
            'div',
            { class: 'grille-intervalles' },
            ...[1, 2, 3, 4].map((i) =>
              champNombre({
                libelle: `Boîte ${i + 1} : revient après (jours)`,
                valeur: r.intervalles[i],
                min: 1,
                max: LIMITES.intervalle,
                surChange: (n) => {
                  const v = [...r.intervalles] as Reglages['intervalles'];
                  v[i] = n;
                  regler(atelier, { intervalles: v });
                },
              }),
            ),
          )
        : null;
    intervalles.replaceChildren(
      el(
        'fieldset',
        {},
        el('legend', { texte: 'Quand les cartes reviennent-elles ?' }),
        el('p', {
          class: 'discret aide',
          texte:
            'Une carte ratée retourne en boîte 1 et revient à chaque séance ; une carte sue monte d’une boîte et revient de plus en plus tard.',
        }),
        ...radios,
        perso,
      ),
    );
  };
  dessinerIntervalles();

  const modes = (['reviser', 'decouvrir', 'defi'] as const).map((mode) =>
    caseACocher({
      libelle: { reviser: 'Réviser (boîtes de Leitner)', decouvrir: 'Découvrir les cartes', defi: 'Défi avec score' }[
        mode
      ],
      valeur: r.modes[mode],
      surChange: (v, element) => {
        const suivants = { ...r.modes, [mode]: v };
        if (!suivants.reviser && !suivants.decouvrir && !suivants.defi) {
          element.checked = true;
          annonce.textContent = 'Il faut au moins un mode.';
          return;
        }
        annonce.textContent = '';
        regler(atelier, { modes: suivants });
      },
    }),
  );
  const annonce = el('p', { class: 'alerte', role: 'status' });

  return el(
    'div',
    { class: 'vue' },
    titreVue('Révision'),
    champChoix({
      libelle: 'Type des cartes par défaut',
      valeur: r.type,
      options: TYPES,
      surChange: (v) => regler(atelier, { type: v }),
      aide: 'Chaque carte peut le changer.',
    }),
    champChoix({
      libelle: 'Sens des questions',
      valeur: r.sens,
      options: SENS,
      surChange: (v) => regler(atelier, { sens: v }),
    }),
    champNombre({
      libelle: 'Cartes par séance',
      valeur: r.cartesParSeance,
      min: LIMITES.cartesParSeance.min,
      max: LIMITES.cartesParSeance.max,
      surChange: (n) => regler(atelier, { cartesParSeance: n }),
    }),
    champNombre({
      libelle: 'Nouvelles cartes par séance, au plus',
      valeur: r.nouvellesParSeance,
      min: LIMITES.nouvellesParSeance.min,
      max: LIMITES.nouvellesParSeance.max,
      aide: 'Les cartes à revoir passent avant les nouvelles.',
      surChange: (n) => regler(atelier, { nouvellesParSeance: n }),
    }),
    intervalles,
    el('fieldset', {}, el('legend', { texte: 'Ce que l’élève peut faire' }), ...modes, annonce),
    caseACocher({
      libelle: 'Garder la progression de chaque élève sur son appareil',
      valeur: r.memoire,
      aide: 'Sans cela, chaque ouverture repart de zéro.',
      surChange: (v) => regler(atelier, { memoire: v }),
    }),
    champChoix({
      libelle: 'Pseudo de l’élève',
      valeur: r.pseudo,
      options: [
        ['facultatif', 'Facultatif'],
        ['demande', 'Demandé (obligatoire)'],
        ['aucun', 'Pas demandé'],
      ],
      aide: 'Sur une tablette partagée, le pseudo sépare la progression de chaque élève.',
      surChange: (v) => regler(atelier, { pseudo: v }),
    }),
    caseACocher({
      libelle: 'Chronomètre pendant le défi',
      valeur: r.chronoDefi,
      aide: 'Affiché seulement, jamais une limite ; l’élève peut le désactiver.',
      surChange: (v) => regler(atelier, { chronoDefi: v }),
    }),
  );
}
