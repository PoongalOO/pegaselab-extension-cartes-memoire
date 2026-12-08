import { LIMITES } from './limites.js';
import {
  FORMAT,
  PSEUDOS,
  SENS,
  TYPES_CARTE,
  type Carte,
  type Face,
  type Id,
  type Image,
  type Modes,
  type Paquet,
  type PlusLoin,
  type Reglages,
  type Son,
  type Theme,
  type TypeCarte,
} from './types.js';

/**
 * Normalisation d'un contenu venu du Core (ou d'une copie, ou d'un import) : types et bornes respectés, champs inconnus
 * retirés, identifiants uniques. Elle ne lève jamais d'erreur, ce qui permet d'ouvrir un paquet abîmé pour le réparer.
 * Une carte rangée dans un thème disparu passe « sans thème ».
 */

export const MOTIF_ID = /^[a-z][0-9a-z]{1,12}$/;
export const MOTIF_FICHIER = /^[0-9A-HJKMNP-TV-Z]{26}$/;
const MOTIF_COULEUR = /^#[0-9a-f]{6}$/;
export const COULEUR_DEFAUT = '#047857';
export const INTERVALLES_DEFAUT: Reglages['intervalles'] = [0, 2, 4, 8, 16];

type Brut = Record<string, unknown>;
const objet = (v: unknown): Brut => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Brut) : {});
const liste = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const booleen = (v: unknown, defaut: boolean): boolean => (typeof v === 'boolean' ? v : defaut);
const parmi = <T extends string>(v: unknown, valeurs: readonly T[], defaut: T): T =>
  valeurs.includes(v as T) ? (v as T) : defaut;

/** Texte sur une ligne : espaces resserrés, longueur bornée */
export function ligne(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Texte sur plusieurs lignes : fins de ligne unifiées, longueur bornée */
export function texte(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '';
}

/** Nombre entier borné */
export function entier(v: unknown, min: number, max: number, defaut: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return defaut;
  return Math.min(max, Math.max(min, Math.round(v)));
}

const fichier = (v: unknown): string | null => (typeof v === 'string' && MOTIF_FICHIER.test(v) ? v : null);

/** Adresse http(s) d'un autre site, vide sinon */
export function lien(v: unknown): string {
  if (typeof v !== 'string' || v.length > LIMITES.lien) return '';
  try {
    const url = new URL(v.trim());
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

/** Distribution des identifiants : le premier garde le sien, un doublon ou un identifiant invalide en reçoit un neuf */
export class Identifiants {
  private pris = new Set<string>();
  private suivant = 0;

  constructor(private reserves: Set<string> = new Set()) {}

  garder(v: unknown, prefixe: string): Id {
    if (typeof v === 'string' && MOTIF_ID.test(v) && !this.pris.has(v)) {
      this.pris.add(v);
      return v;
    }
    return this.nouveau(prefixe);
  }

  nouveau(prefixe: string): Id {
    let id: string;
    do id = `${prefixe}${(++this.suivant).toString(36)}`;
    while (this.pris.has(id) || this.reserves.has(id));
    this.pris.add(id);
    return id;
  }
}

/** Identifiants valides cités dans le document brut, pour que les nouveaux ne les reprennent pas */
function identifiantsCites(brut: Brut): Set<string> {
  const trouves = new Set<string>();
  for (const cle of ['themes', 'cartes']) {
    for (const element of liste(brut[cle], 10_000)) {
      const id = objet(element).id;
      if (typeof id === 'string' && MOTIF_ID.test(id)) trouves.add(id);
    }
  }
  return trouves;
}

function image(v: unknown): Image | null {
  const b = objet(v);
  const f = fichier(b.fichier);
  if (!f) return null;
  const decorative = booleen(b.decorative, false);
  return { fichier: f, alternative: decorative ? '' : ligne(b.alternative, LIMITES.alternative), decorative };
}

function son(v: unknown): Son | null {
  const b = objet(v);
  const f = fichier(b.fichier);
  return f ? { fichier: f, transcription: texte(b.transcription, LIMITES.transcription) } : null;
}

function face(v: unknown): Face {
  const b = objet(v);
  return { texte: texte(b.texte, LIMITES.face), image: image(b.image), son: son(b.son) };
}

function plusLoin(v: unknown): PlusLoin | null {
  const b = objet(v);
  const resultat = { texte: texte(b.texte, LIMITES.plusLoin), lien: lien(b.lien) };
  return resultat.texte || resultat.lien ? resultat : null;
}

/** Réponses distinctes (sans différence de casse ni d'espaces), non vides, en nombre borné */
function reponses(v: unknown, max: number): string[] {
  const vues = new Set<string>();
  const resultat: string[] = [];
  for (const element of liste(v, 100)) {
    const r = ligne(element, LIMITES.reponse);
    const cle = r.toLocaleLowerCase('fr');
    if (r && !vues.has(cle) && resultat.length < max) {
      vues.add(cle);
      resultat.push(r);
    }
  }
  return resultat;
}

function modes(v: unknown): Modes {
  const b = objet(v);
  const m = { decouvrir: booleen(b.decouvrir, true), reviser: booleen(b.reviser, true), defi: booleen(b.defi, true) };
  // au moins un mode : sinon le joueur n'aurait rien à faire
  return m.decouvrir || m.reviser || m.defi ? m : { ...m, reviser: true };
}

function intervalles(v: unknown): Reglages['intervalles'] {
  const brut = Array.isArray(v) && v.length === 5 ? v : INTERVALLES_DEFAUT;
  const resultat = [0, 0, 0, 0, 0] as Reglages['intervalles'];
  // boîte 1 : à chaque séance ; puis des intervalles croissants
  for (let i = 1; i < 5; i++) {
    resultat[i] = Math.max(resultat[i - 1], entier(brut[i], 1, LIMITES.intervalle, INTERVALLES_DEFAUT[i]));
  }
  return resultat;
}

function reglages(v: unknown): Reglages {
  const b = objet(v);
  const { cartesParSeance: cps, nouvellesParSeance: nps } = LIMITES;
  const cartesParSeance = entier(b.cartesParSeance, cps.min, cps.max, cps.defaut);
  const couleur = typeof b.couleur === 'string' ? b.couleur.toLowerCase() : '';
  return {
    consigne: texte(b.consigne, LIMITES.consigne),
    type: parmi(b.type, TYPES_CARTE, 'classique'),
    sens: parmi(b.sens, SENS, 'recto'),
    cartesParSeance,
    nouvellesParSeance: Math.min(cartesParSeance, entier(b.nouvellesParSeance, nps.min, nps.max, nps.defaut)),
    intervalles: intervalles(b.intervalles),
    modes: modes(b.modes),
    memoire: booleen(b.memoire, true),
    pseudo: parmi(b.pseudo, PSEUDOS, 'facultatif'),
    couleur: MOTIF_COULEUR.test(couleur) ? couleur : COULEUR_DEFAUT,
    chronoDefi: booleen(b.chronoDefi, true),
  };
}

export function normaliser(contenu: unknown): Paquet {
  const brut = objet(contenu);
  const ids = new Identifiants(identifiantsCites(brut));

  const themes: Theme[] = [];
  for (const element of liste(brut.themes, LIMITES.themes)) {
    const b = objet(element);
    const nom = ligne(b.nom, LIMITES.nomTheme);
    if (nom) themes.push({ id: ids.garder(b.id, 't'), nom });
  }
  const idsThemes = new Set(themes.map((t) => t.id));

  const cartes: Carte[] = liste(brut.cartes, LIMITES.cartes).map((element) => {
    const b = objet(element);
    return {
      id: ids.garder(b.id, 'c'),
      theme: typeof b.theme === 'string' && idsThemes.has(b.theme) ? b.theme : null,
      type: b.type === null || b.type === undefined ? null : parmi(b.type, TYPES_CARTE, 'classique'),
      recto: face(b.recto),
      verso: face(b.verso),
      acceptees: reponses(b.acceptees, LIMITES.acceptees),
      propositions: reponses(b.propositions, LIMITES.propositions),
      plus: plusLoin(b.plus),
    };
  });

  return { format: FORMAT, reglages: reglages(brut.reglages), themes, cartes };
}

/** Taille du contenu en octets (UTF-8), comparée à la limite du Core */
export function taille(paquet: Paquet): number {
  return new TextEncoder().encode(JSON.stringify(paquet)).length;
}

/** Type effectif d'une carte : le sien, sinon celui du paquet */
export function typeDeCarte(paquet: Paquet, carte: Carte): TypeCarte {
  return carte.type ?? paquet.reglages.type;
}
