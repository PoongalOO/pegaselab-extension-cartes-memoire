import type { Paquet } from '../format/types.js';
import { cleQuestion, etatVide, jour, type EtatRevision, type SensQuestion } from './etat.js';

/**
 * Progression simulée pour l'aperçu de l'auteur (« un élève qui a déjà révisé ») : une question sur six reste
 * nouvelle, les autres sont réparties dans les boîtes 1 à 5 ; une sur deux est à revoir aujourd'hui.
 */
export function etatSimule(paquet: Paquet, maintenant: Date): EtatRevision {
  const etat = etatVide();
  etat.seances = 3;
  const sens: SensQuestion[] =
    paquet.reglages.sens === 'les-deux' ? ['r', 'v'] : [paquet.reglages.sens === 'verso' ? 'v' : 'r'];
  let i = 0;
  for (const carte of paquet.cartes) {
    for (const s of sens) {
      i++;
      if (i % 6 === 0) continue;
      const b = 1 + (i % 5);
      const ecart = i % 2 === 0 ? paquet.reglages.intervalles[b - 1] + 1 : 0;
      const date = new Date(maintenant);
      date.setDate(date.getDate() - ecart);
      etat.q[cleQuestion(carte.id, s)] = { b, j: jour(date) };
    }
  }
  return etat;
}
