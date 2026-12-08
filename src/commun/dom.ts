/** Construction du DOM sans innerHTML (éditeur, joueur) : les textes passent toujours par textContent */

export type Enfant = Node | string | null | undefined | false;

/** Élément HTML ; l'attribut « texte » remplit textContent, false et undefined omettent l'attribut */
export function el<K extends keyof HTMLElementTagNameMap>(
  balise: K,
  attributs: Record<string, string | boolean | undefined> = {},
  ...enfants: Enfant[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur === undefined || valeur === false) continue;
    if (nom === 'texte') element.textContent = String(valeur);
    else element.setAttribute(nom, valeur === true ? '' : valeur);
  }
  for (const enfant of enfants) {
    if (enfant !== null && enfant !== undefined && enfant !== false) element.append(enfant);
  }
  return element;
}

/** Nœuds présents seulement (pour replaceChildren) */
export function noeuds(...elements: Enfant[]): (Node | string)[] {
  return elements.filter((n): n is Node | string => n !== null && n !== undefined && n !== false);
}

/** Texte lu par les lecteurs d'écran seulement */
export const cache = (texte: string): HTMLSpanElement => el('span', { class: 'visuellement-cache', texte });

const SVG = 'http://www.w3.org/2000/svg';
/** Tracés des icônes (24 × 24, trait), dessinés pour l'extension, sans police ni fichier externe */
const ICONES: Record<string, string[]> = {
  ajouter: ['M12 5v14', 'M5 12h14'],
  copier: ['M8 8h12v12H8z', 'M4 16V4h12'],
  supprimer: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
  retour: ['M15 5l-7 7 7 7'],
  cartes: ['M4 8h12v12H4z', 'M8 4h12v12'],
  enregistrer: ['M5 4h11l3 3v13H5z', 'M8 4v5h7V4', 'M8 20v-6h8v6'],
  apercu: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  general: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
  themes: ['M4 5h7v6H4z', 'M13 5h7v6h-7z', 'M4 13h7v6H4z', 'M13 13h7v6h-7z'],
  importer: ['M12 4v11', 'M7 10l5 5 5-5', 'M5 20h14'],
  revision: ['M4 12a8 8 0 1 0 3-6.2', 'M4 4v4h4', 'M12 8v4l3 2'],
  verifier: ['M5 12l4 4 10-10'],
  grille: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  liste: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
  rechercher: ['M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12z', 'M15 15l5 5'],
  resultats: ['M4 20h16', 'M7 16v-5', 'M12 16V7', 'M17 16v-8'],
  ia: [
    'M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z',
    'M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z',
  ],
  monter: ['M12 19V5', 'M6 11l6-6 6 6'],
  descendre: ['M12 5v14', 'M6 13l6 6 6-6'],
  modifier: ['M4 20h4L19 9l-4-4L4 16z', 'M14 6l4 4'],
};

/** Icône SVG décorative */
export function icone(nom: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [cle, valeur] of Object.entries({
    viewBox: '0 0 24 24',
    width: '18',
    height: '18',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
    class: 'icone',
  })) {
    svg.setAttribute(cle, valeur);
  }
  for (const d of ICONES[nom] ?? []) {
    const trace = document.createElementNS(SVG, 'path');
    trace.setAttribute('d', d);
    svg.append(trace);
  }
  return svg;
}

/** Bouton : texte visible, précision éventuelle pour les lecteurs d'écran (« Copier » + « « titre » ») */
export function bouton(
  texte: string,
  action: () => void,
  options: { classe?: string; icone?: string; precision?: string } = {},
): HTMLButtonElement {
  const b = el('button', { type: 'button', class: options.classe }, options.icone ? icone(options.icone) : null, texte);
  if (options.precision) b.append(cache(` ${options.precision}`));
  b.addEventListener('click', action);
  return b;
}

interface PolitiqueDocument {
  featurePolicy?: { allowsFeature(nom: string): boolean };
}

/**
 * Focus donné à un élément, sauf quand le navigateur le refuserait : dans l'iframe isolée de Pégase, la politique
 * « focus-without-user-activation » n'est pas accordée, et Chromium refuse (en le signalant dans la console) un focus
 * sans geste récent de la personne, par exemple au chargement de la page.
 */
export function focaliser(element: HTMLElement | null | undefined): void {
  if (!element) return;
  const politique = (document as Document & PolitiqueDocument).featurePolicy;
  const refuse =
    politique?.allowsFeature('focus-without-user-activation') === false && navigator.userActivation?.isActive === false;
  // eslint-disable-next-line no-restricted-properties -- seul appel direct, gardé par la politique du document
  if (!refuse) element.focus();
}

/** Enfants remplacés, en ignorant les absents (null, undefined, false) */
export function remplacer(parent: Element, ...enfants: Enfant[]): void {
  parent.replaceChildren(...noeuds(...enfants));
}
