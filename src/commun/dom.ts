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
  enregistrer: ['M5 4h11l3 3v13H5z', 'M8 4v5h7V4', 'M8 20v-6h8v6'],
  cartes: ['M4 8h12v12H4z', 'M8 4h12v12'],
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
