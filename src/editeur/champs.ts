import { el } from '../commun/dom.js';

/**
 * Champs de formulaire de l'éditeur : étiquette visible, aide reliée par aria-describedby, valeur rendue à chaque
 * saisie. Les vues modifient le paquet dans le rappel puis appellent atelier.modifie().
 */

let suivant = 0;
const nouvelId = (prefixe: string): string => `${prefixe}-${++suivant}`;

function bloc(id: string, libelle: string, aide: string | undefined, controle: HTMLElement): HTMLElement {
  const aideId = aide ? `${id}-aide` : undefined;
  if (aideId) controle.setAttribute('aria-describedby', aideId);
  return el(
    'div',
    { class: 'champ' },
    el('label', { for: id, texte: libelle }),
    aide ? el('p', { id: aideId, class: 'discret aide', texte: aide }) : null,
    controle,
  );
}

export function champTexte(o: {
  libelle: string;
  valeur: string;
  max: number;
  surSaisie: (valeur: string) => void;
  aide?: string;
  lignes?: number;
  id?: string;
}): HTMLElement {
  const id = o.id ?? nouvelId('champ');
  const controle = o.lignes
    ? el('textarea', { id, rows: String(o.lignes), maxlength: String(o.max) })
    : el('input', { id, type: 'text', maxlength: String(o.max), autocomplete: 'off' });
  controle.value = o.valeur;
  controle.addEventListener('input', () => o.surSaisie(controle.value));
  return bloc(id, o.libelle, o.aide, controle);
}

export function champNombre(o: {
  libelle: string;
  valeur: number;
  min: number;
  max: number;
  surChange: (valeur: number) => void;
  aide?: string;
}): HTMLElement {
  const id = nouvelId('nombre');
  const controle = el('input', {
    id,
    type: 'number',
    min: String(o.min),
    max: String(o.max),
    step: '1',
    inputmode: 'numeric',
  });
  controle.value = String(o.valeur);
  controle.addEventListener('change', () => {
    const n = Math.min(o.max, Math.max(o.min, Math.round(Number(controle.value) || o.min)));
    controle.value = String(n);
    o.surChange(n);
  });
  return bloc(id, o.libelle, o.aide, controle);
}

export function champChoix<T extends string>(o: {
  libelle: string;
  valeur: T;
  options: [T, string][];
  surChange: (valeur: T) => void;
  aide?: string;
}): HTMLElement {
  const id = nouvelId('choix');
  const controle = el(
    'select',
    { id },
    ...o.options.map(([valeur, texte]) => el('option', { value: valeur, texte, selected: valeur === o.valeur })),
  );
  controle.addEventListener('change', () => o.surChange(controle.value as T));
  return bloc(id, o.libelle, o.aide, controle);
}

export function caseACocher(o: {
  libelle: string;
  valeur: boolean;
  surChange: (valeur: boolean, element: HTMLInputElement) => void;
  aide?: string;
}): HTMLElement {
  const id = nouvelId('case');
  const controle = el('input', { id, type: 'checkbox', checked: o.valeur });
  controle.addEventListener('change', () => o.surChange(controle.checked, controle));
  const aideId = o.aide ? `${id}-aide` : undefined;
  if (aideId) controle.setAttribute('aria-describedby', aideId);
  return el(
    'div',
    { class: 'champ case' },
    controle,
    el('label', { for: id, texte: o.libelle }),
    o.aide ? el('p', { id: aideId, class: 'discret aide', texte: o.aide }) : null,
  );
}

/** Titre d'une vue (cible du focus à l'ouverture) */
export const titreVue = (texte: string): HTMLHeadingElement => el('h2', { id: 'titre-vue', tabindex: '-1', texte });

export const AIDE_TEXTE =
  'Mise en forme : **gras**, *italique*, ^exposant^, ~indice~ ; une ligne qui commence par « - » fait une liste.';
