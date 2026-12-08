import { cleReponse } from '../format/verifier.js';
import type { Carte, Face } from '../format/types.js';
import { melanger, type Alea } from './alea.js';
import type { SensQuestion } from './etat.js';

/** Faces montrée et attendue d'une question selon son sens */
export function faces(carte: Carte, sens: SensQuestion): { question: Face; reponse: Face } {
  return sens === 'r'
    ? { question: carte.recto, reponse: carte.verso }
    : { question: carte.verso, reponse: carte.recto };
}

/**
 * Réponses acceptées d'une carte à saisir : celles de l'auteur dans le sens recto vers verso, le texte du recto dans
 * l'autre sens
 */
export function acceptees(carte: Carte, sens: SensQuestion): string[] {
  if (sens === 'r') return carte.acceptees.length > 0 ? carte.acceptees : [carte.verso.texte].filter(Boolean);
  return [carte.recto.texte].filter(Boolean);
}

/** Réponse saisie juste : comparée sans majuscules, accents, ponctuation finale ni espaces en trop */
export function saisieJuste(saisie: string, attendues: readonly string[]): boolean {
  const cle = cleReponse(saisie);
  return cle !== '' && attendues.some((a) => cleReponse(a) === cle);
}

/**
 * Propositions d'une carte à choix : la bonne réponse et jusqu'à trois mauvaises, d'abord celles de l'auteur (sens
 * recto vers verso), puis les réponses des autres cartes du même thème, dans un ordre tiré au hasard
 */
export function propositions(
  carte: Carte,
  sens: SensQuestion,
  cartesDuTheme: readonly Carte[],
  hasard: Alea,
): { options: string[]; bonne: string } {
  const bonne = faces(carte, sens).reponse.texte;
  const vues = new Set([cleReponse(bonne)]);
  const mauvaises: string[] = [];
  const ajouter = (texte: string): void => {
    const cle = cleReponse(texte);
    if (cle && !vues.has(cle) && mauvaises.length < 3) {
      vues.add(cle);
      mauvaises.push(texte);
    }
  };
  if (sens === 'r') for (const p of melanger(carte.propositions, hasard)) ajouter(p);
  for (const autre of melanger(cartesDuTheme, hasard)) {
    if (autre.id !== carte.id) ajouter(faces(autre, sens).reponse.texte);
  }
  return { options: melanger([bonne, ...mauvaises], hasard), bonne };
}
