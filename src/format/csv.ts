import { LIMITES } from './limites.js';
import { Identifiants } from './normaliser.js';
import type { Carte, Paquet, Theme } from './types.js';

/**
 * Import et export des cartes en tableau (concept, § 7.4) : fichier CSV, ou texte collé depuis un tableur (colonnes
 * séparées par des tabulations). Sans DOM.
 *
 * Colonnes : recto, verso, puis facultatives : thème, réponses acceptées (séparées par « | »), pour aller plus loin.
 * Une ligne d'en-tête est reconnue à ses noms de colonnes, dans n'importe quel ordre.
 */

export interface LectureCsv {
  lignes: string[][];
  separateur: string;
}

const SEPARATEURS = ['\t', ';', ','];

/** Séparateur le plus présent hors guillemets dans la première ligne non vide ; tabulation à défaut */
function detecterSeparateur(texte: string): string {
  const premiere = texte.split('\n').find((l) => l.trim() !== '') ?? '';
  let meilleur = '\t';
  let maximum = 0;
  for (const separateur of SEPARATEURS) {
    let n = 0;
    let entreGuillemets = false;
    for (const c of premiere) {
      if (c === '"') entreGuillemets = !entreGuillemets;
      else if (c === separateur && !entreGuillemets) n++;
    }
    if (n > maximum) {
      maximum = n;
      meilleur = separateur;
    }
  }
  return meilleur;
}

/** Lecture d'un CSV (RFC 4180 : guillemets doublés, retours à la ligne entre guillemets) ; lignes vides retirées */
export function lireCsv(source: string, separateurImpose?: string): LectureCsv {
  const texte = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const separateur = separateurImpose ?? detecterSeparateur(texte);
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = '';
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') {
        champ += '"';
        i++;
      } else if (c === '"') entreGuillemets = false;
      else champ += c;
    } else if (c === '"' && champ.trim() === '') {
      champ = '';
      entreGuillemets = true;
    } else if (c === separateur) {
      ligne.push(champ);
      champ = '';
    } else if (c === '\n') {
      ligne.push(champ);
      lignes.push(ligne);
      ligne = [];
      champ = '';
    } else champ += c;
  }
  ligne.push(champ);
  lignes.push(ligne);
  return { lignes: lignes.filter((l) => l.some((c) => c.trim() !== '')), separateur };
}

/** Contenu d'un fichier : UTF-8 (avec ou sans BOM), sinon Windows-1252 (exports des tableurs sous Windows) */
export function decoder(octets: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder('windows-1252').decode(octets);
  }
}

type Colonne = 'recto' | 'verso' | 'theme' | 'reponses' | 'plus';
const NOMS: Record<Colonne, string[]> = {
  recto: ['recto', 'question', 'terme', 'mot', 'front'],
  verso: ['verso', 'reponse', 'definition', 'traduction', 'back'],
  theme: ['theme', 'themes', 'categorie', 'chapitre', 'paquet'],
  reponses: ['reponses acceptees', 'reponses', 'acceptees', 'variantes'],
  plus: ['pour aller plus loin', 'plus loin', 'note', 'remarque', 'explication'],
};
const sansAccents = (t: string): string =>
  t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

function colonneDe(entete: string): Colonne | null {
  const nom = sansAccents(entete);
  for (const [colonne, noms] of Object.entries(NOMS) as [Colonne, string[]][]) {
    if (noms.includes(nom)) return colonne;
  }
  return null;
}

export interface LigneIgnoree {
  /** numéro de la ligne dans le tableau (1 pour la première) */
  ligne: number;
  raison: string;
}

export interface Import {
  separateur: string;
  entete: boolean;
  /** cartes prêtes à ajouter au paquet (identifiants libres dans le paquet) */
  cartes: Carte[];
  /** thèmes à créer, cités par les cartes */
  themes: Theme[];
  ignorees: LigneIgnoree[];
}

/** Cartes lues dans un tableau, à ajouter au paquet ; rien n'est modifié */
export function importer(texte: string, paquet: Paquet): Import {
  const { lignes, separateur } = lireCsv(texte);
  const premiere = (lignes[0] ?? []).map(colonneDe);
  const entete =
    premiere.filter((c) => c !== null).length >= 2 && premiere.includes('recto') && premiere.includes('verso');
  const positions: Record<Colonne, number> = entete
    ? { recto: -1, verso: -1, theme: -1, reponses: -1, plus: -1 }
    : { recto: 0, verso: 1, theme: 2, reponses: 3, plus: 4 };
  if (entete) premiere.forEach((c, i) => c && positions[c] < 0 && (positions[c] = i));

  const ids = new Identifiants(new Set([...paquet.cartes.map((c) => c.id), ...paquet.themes.map((t) => t.id)]));
  const themesExistants = new Map(paquet.themes.map((t) => [sansAccents(t.nom), t.id]));
  const themes: Theme[] = [];
  const cartes: Carte[] = [];
  const ignorees: LigneIgnoree[] = [];
  const place = LIMITES.cartes - paquet.cartes.length;

  lignes.forEach((ligne, i) => {
    if (entete && i === 0) return;
    const numero = i + 1;
    const lire = (c: Colonne): string => (positions[c] >= 0 ? (ligne[positions[c]] ?? '').trim() : '');
    const recto = lire('recto');
    const verso = lire('verso');
    if (!recto || !verso) {
      ignorees.push({
        ligne: numero,
        raison: !recto && !verso ? 'recto et verso vides' : !recto ? 'recto vide' : 'verso vide',
      });
      return;
    }
    if (cartes.length >= place) {
      ignorees.push({ ligne: numero, raison: `limite de ${LIMITES.cartes} cartes par paquet atteinte` });
      return;
    }
    let theme: string | null = null;
    const nomTheme = lire('theme').replace(/\s+/g, ' ').slice(0, LIMITES.nomTheme);
    if (nomTheme) {
      const cle = sansAccents(nomTheme);
      theme = themesExistants.get(cle) ?? null;
      if (!theme && paquet.themes.length + themes.length < LIMITES.themes) {
        theme = ids.nouveau('t');
        themes.push({ id: theme, nom: nomTheme });
        themesExistants.set(cle, theme);
      }
    }
    const acceptees = lire('reponses')
      .split('|')
      .map((r) => r.trim())
      .filter(Boolean)
      .slice(0, LIMITES.acceptees);
    const plus = lire('plus');
    cartes.push({
      id: ids.nouveau('c'),
      theme,
      type: acceptees.length > 0 && paquet.reglages.type !== 'saisie' ? 'saisie' : null,
      recto: { texte: recto.slice(0, LIMITES.face), image: null, son: null },
      verso: { texte: verso.slice(0, LIMITES.face), image: null, son: null },
      acceptees,
      propositions: [],
      plus: plus ? { texte: plus.slice(0, LIMITES.plusLoin), lien: '' } : null,
    });
  });
  return { separateur, entete, cartes, themes, ignorees };
}

const champCsv = (valeur: string, separateur: string): string =>
  /["\n\r]/.test(valeur) || valeur.includes(separateur) || /^\s|\s$/.test(valeur)
    ? `"${valeur.replace(/"/g, '""')}"`
    : valeur;

/**
 * Cartes en CSV, séparées par des points-virgules, avec un BOM : le fichier s'ouvre tel quel dans les tableurs
 * français, et se réimporte. Images et sons ne sont pas exportés.
 */
export function exporterCsv(paquet: Paquet): string {
  const noms = new Map(paquet.themes.map((t) => [t.id, t.nom]));
  const lignes = [
    ['Recto', 'Verso', 'Thème', 'Réponses acceptées', 'Pour aller plus loin'],
    ...paquet.cartes.map((c) => [
      c.recto.texte,
      c.verso.texte,
      c.theme ? (noms.get(c.theme) ?? '') : '',
      c.acceptees.join(' | '),
      c.plus?.texte ?? '',
    ]),
  ];
  return '\uFEFF' + lignes.map((l) => l.map((v) => champCsv(v, ';')).join(';')).join('\r\n') + '\r\n';
}
