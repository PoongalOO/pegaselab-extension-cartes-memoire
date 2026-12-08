import { el } from './dom.js';

/**
 * Texte des faces (format v1) : mise en forme légère stockée en texte brut, jamais en HTML. Les élèves lisent ce que les
 * auteurs écrivent : le rendu construit des nœuds DOM (textContent), sans innerHTML.
 *
 *   **gras**  *italique*  ^exposant^  ~indice~
 *   - élément            liste à puces (lignes consécutives)
 *   retour à la ligne    conservé
 */

export type Style = 'gras' | 'italique' | 'exposant' | 'indice';
export interface Segment {
  texte: string;
  style: Style | null;
}
export type Bloc = { type: 'lignes'; lignes: Segment[][] } | { type: 'liste'; elements: Segment[][] };

const MOTIF = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\^([^^\n]+)\^|~([^~\n]+)~/g;
const STYLES: Style[] = ['gras', 'italique', 'exposant', 'indice'];

/** Segments d'une ligne */
export function segments(ligne: string): Segment[] {
  const resultat: Segment[] = [];
  let position = 0;
  for (const c of ligne.matchAll(MOTIF)) {
    const debut = c.index ?? 0;
    if (debut > position) resultat.push({ texte: ligne.slice(position, debut), style: null });
    const rang = [1, 2, 3, 4].find((i) => c[i] !== undefined) ?? 1;
    resultat.push({ texte: c[rang], style: STYLES[rang - 1] });
    position = debut + c[0].length;
  }
  if (position < ligne.length) resultat.push({ texte: ligne.slice(position), style: null });
  return resultat;
}

/** Blocs d'un texte : suites de lignes, ou listes (lignes commençant par « - ») */
export function analyser(texte: string): Bloc[] {
  const blocs: Bloc[] = [];
  for (const ligne of texte.replace(/\r\n?/g, '\n').split('\n')) {
    const puce = /^\s*-\s+(.*)$/.exec(ligne);
    const dernier = blocs.at(-1);
    if (puce) {
      if (dernier?.type === 'liste') dernier.elements.push(segments(puce[1]));
      else blocs.push({ type: 'liste', elements: [segments(puce[1])] });
    } else if (ligne.trim() !== '') {
      if (dernier?.type === 'lignes') dernier.lignes.push(segments(ligne));
      else blocs.push({ type: 'lignes', lignes: [segments(ligne)] });
    }
  }
  return blocs;
}

const BALISES = { gras: 'strong', italique: 'em', exposant: 'sup', indice: 'sub' } as const;

function ligneDom(ligne: Segment[]): Node[] {
  return ligne.map((s) => (s.style ? el(BALISES[s.style], { texte: s.texte }) : document.createTextNode(s.texte)));
}

/** Nœuds du texte, dans un conteneur de classe « texte » */
export function texteDom(texte: string, classe = 'texte'): HTMLDivElement {
  const conteneur = el('div', { class: classe });
  for (const bloc of analyser(texte)) {
    if (bloc.type === 'liste') {
      conteneur.append(el('ul', {}, ...bloc.elements.map((e) => el('li', {}, ...ligneDom(e)))));
    } else {
      const p = el('p');
      bloc.lignes.forEach((ligne, i) => {
        if (i > 0) p.append(el('br'));
        p.append(...ligneDom(ligne));
      });
      conteneur.append(p);
    }
  }
  return conteneur;
}

/** Texte brut, sans les marques de mise en forme (noms de cartes, lecteurs d'écran) */
export function texteBrut(texte: string): string {
  return analyser(texte)
    .flatMap((b) => (b.type === 'liste' ? b.elements : b.lignes))
    .map((l) => l.map((s) => s.texte).join(''))
    .join(' ');
}
