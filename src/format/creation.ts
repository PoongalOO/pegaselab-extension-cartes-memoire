import { LIMITES } from './limites.js';
import { normaliser, typeDeCarte } from './normaliser.js';
import type { Paquet } from './types.js';

/** Paquet neuf : réglages par défaut, aucune carte (la saisie rapide de l'éditeur commence tout de suite) */
export function nouveauPaquet(consigne = ''): Paquet {
  return normaliser({ reglages: { consigne } });
}

/** Contenu d'une copie : mêmes identifiants (propres à chaque paquet), mêmes fichiers */
export function copierPaquet(contenu: unknown): Paquet {
  return normaliser(contenu);
}

export function titreDeCopie(titre: string): string {
  return `Copie de ${titre}`.slice(0, LIMITES.titre);
}

/** Chiffres d'un paquet pour les listes */
export function resume(paquet: Paquet): {
  cartes: number;
  themes: number;
  parType: Record<'classique' | 'saisie' | 'choix', number>;
} {
  const parType = { classique: 0, saisie: 0, choix: 0 };
  for (const carte of paquet.cartes) parType[typeDeCarte(paquet, carte)]++;
  return { cartes: paquet.cartes.length, themes: paquet.themes.length, parType };
}
