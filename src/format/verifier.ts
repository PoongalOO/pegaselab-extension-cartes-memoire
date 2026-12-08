import { LIMITES } from './limites.js';
import { taille, typeDeCarte } from './normaliser.js';
import type { Carte, Face, Paquet } from './types.js';

/**
 * Vérifications avant publication (concept, § 7.1) : les problèmes bloquants empêchent de publier, les avertissements
 * sont seulement signalés. Sans DOM.
 */

export interface Probleme {
  gravite: 'bloquant' | 'avertissement';
  /** où : « Paquet », ou « Carte 3 (« Capitale de l'Italie ») » */
  ou: string;
  message: string;
  /** carte concernée, pour y conduire l'auteur */
  carte: string | null;
}

/** Réponse comparable : sans majuscules, accents, ponctuation finale ni espaces en trop (comme le jeu de piste) */
export function cleReponse(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('fr')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, '');
}

/** Début du texte d'une face, pour nommer une carte */
export function extrait(face: Face, max = 40): string {
  const t = face.texte.replace(/\s+/g, ' ').trim();
  if (t) return t.length > max ? `${t.slice(0, max - 1)}…` : t;
  if (face.image) return face.image.alternative || 'image';
  return face.son ? 'son' : '';
}

const vide = (face: Face): boolean => !face.texte.trim() && !face.image && !face.son;

export function verifier(paquet: Paquet): Probleme[] {
  const problemes: Probleme[] = [];
  const paquetEntier = (message: string, gravite: Probleme['gravite'] = 'bloquant'): void => {
    problemes.push({ gravite, ou: 'Paquet', message, carte: null });
  };

  if (paquet.cartes.length < LIMITES.cartesMinimum) {
    paquetEntier(
      `Il faut au moins ${LIMITES.cartesMinimum} cartes pour publier (${paquet.cartes.length} pour l'instant).`,
    );
  }
  const octets = taille(paquet);
  if (octets > LIMITES.contenu) {
    paquetEntier(`Le paquet dépasse 1 Mio (${Math.ceil(octets / 1024)} Kio) : découpez-le en plusieurs paquets.`);
  }

  // versos distincts par thème, pour les propositions des cartes à choix
  const versosParTheme = new Map<string | null, Set<string>>();
  for (const carte of paquet.cartes) {
    const cle = cleReponse(carte.verso.texte);
    if (!cle) continue;
    if (!versosParTheme.has(carte.theme)) versosParTheme.set(carte.theme, new Set());
    versosParTheme.get(carte.theme)?.add(cle);
  }

  const rectosVus = new Set<string>();
  paquet.cartes.forEach((carte, rang) => {
    const nom = extrait(carte.recto);
    const ou = `Carte ${rang + 1}${nom ? ` (« ${nom} »)` : ''}`;
    const ajouter = (message: string, gravite: Probleme['gravite'] = 'bloquant'): void => {
      problemes.push({ gravite, ou, message, carte: carte.id });
    };

    if (vide(carte.recto)) ajouter('Le recto est vide.');
    if (vide(carte.verso)) ajouter('Le verso est vide.');
    for (const [face, libelle] of [
      [carte.recto, 'du recto'],
      [carte.verso, 'du verso'],
    ] as const) {
      if (face.image && !face.image.decorative && !face.image.alternative) {
        ajouter(`L'image ${libelle} n'a pas de texte alternatif (ou indiquez qu'elle est décorative).`);
      }
    }

    switch (typeDeCarte(paquet, carte)) {
      case 'saisie':
        if (carte.acceptees.length === 0) ajouter('Carte à saisir sans réponse acceptée.');
        if (carte.verso.texte.length > LIMITES.versoSaisie) {
          ajouter(
            `Verso de plus de ${LIMITES.versoSaisie} caractères : long à taper pour une carte à saisir.`,
            'avertissement',
          );
        }
        break;
      case 'choix':
        if (propositionsPossibles(carte, versosParTheme.get(carte.theme)) < 4) {
          ajouter(
            'Carte à choix : il faut au moins 4 réponses différentes (versos des cartes du même thème, ou mauvaises réponses écrites pour la carte).',
          );
        }
        break;
      case 'classique':
        break;
    }

    const cleRecto = cleReponse(carte.recto.texte);
    if (cleRecto && rectosVus.has(cleRecto)) ajouter('Même recto qu’une carte précédente.', 'avertissement');
    if (cleRecto) rectosVus.add(cleRecto);
  });
  return problemes;
}

/** Nombre de réponses distinctes possibles pour une carte à choix : son verso, ses mauvaises réponses, les versos du thème */
function propositionsPossibles(carte: Carte, versosDuTheme: Set<string> | undefined): number {
  const possibles = new Set(versosDuTheme ?? []);
  const bonne = cleReponse(carte.verso.texte);
  if (bonne) possibles.add(bonne);
  for (const p of carte.propositions) possibles.add(cleReponse(p));
  return possibles.size;
}

/** Problèmes bloquants seulement : le paquet est publiable s'il n'y en a pas */
export const publiable = (paquet: Paquet): boolean => verifier(paquet).every((p) => p.gravite !== 'bloquant');
