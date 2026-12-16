import type { Resultat } from '@pegase/extension-sdk';
import { extrait } from '../format/verifier.js';
import type { Paquet } from '../format/types.js';

/**
 * Statistiques des séances d'un paquet pour la page Résultats de l'auteur, sans DOM (concept, § 8). Le Core garde une
 * ligne par session de jeu, mise à jour à chaque séance terminée : la dernière séance d'une session la représente. Les
 * détails viennent du joueur (`Seance.resultat()`) ; une ligne sans détails lisibles compte seulement pour son score.
 * Aucun classement entre élèves : les séances sont rangées par date.
 */

export type ModeSeance = 'reviser' | 'decouvrir' | 'defi' | 'inconnu';

export interface LigneSeance {
  pseudo: string;
  date: string;
  mode: ModeSeance;
  /** secondes, ou null si inconnue */
  duree: number | null;
  vues: number;
  suesDuPremierCoup: number;
  score: number;
  termine: boolean;
}

export interface CarteQuiResiste {
  id: string;
  nom: string;
  theme: string;
  /** séances où la carte a été posée (une fois par sens) */
  posees: number;
  /** séances où elle n'a pas été sue du premier coup */
  echecs: number;
  /** échecs sur posées (0 à 1) */
  taux: number;
  /** passages au total (une carte ratée revient dans la séance) */
  passages: number;
}

export interface Statistiques {
  seances: number;
  terminees: number;
  /** pseudos distincts (sans différence de casse), et séances sans pseudo */
  eleves: number;
  sansPseudo: number;
  parMode: Record<ModeSeance, number>;
  dureeMediane: number | null;
  /** cartes posées au moins deux fois, de la plus ratée à la moins ratée */
  cartes: CarteQuiResiste[];
  /** dernière répartition dans les boîtes de chaque élève (pseudo), additionnée : [nouvelles, boîte 1, …, boîte 5] */
  boites: number[] | null;
  /** défis : score médian, sur le nombre de questions */
  defis: { nombre: number; scoreMedian: number | null; questions: number | null };
  lignes: LigneSeance[];
}

/** Minimum de séances où une carte a été posée pour figurer parmi les cartes qui résistent */
export const POSEES_MINIMUM = 2;

const mediane = (valeurs: number[]): number | null => {
  if (valeurs.length === 0) return null;
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 ? tri[milieu] : (tri[milieu - 1] + tri[milieu]) / 2;
};
const objet = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const entier = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null;

export function statistiques(paquet: Paquet, resultats: Resultat[]): Statistiques {
  const cartes = new Map(paquet.cartes.map((c) => [c.id, c]));
  const themes = new Map(paquet.themes.map((t) => [t.id, t.nom]));
  const suivi = new Map<string, { posees: number; echecs: number; passages: number }>();
  const dernieresBoites = new Map<string, { date: string; boites: number[] }>();
  const parMode: Record<ModeSeance, number> = { reviser: 0, decouvrir: 0, defi: 0, inconnu: 0 };
  const durees: number[] = [];
  const scoresDefi: number[] = [];
  const questionsDefi: number[] = [];
  const pseudos = new Set<string>();
  let sansPseudo = 0;

  const lignes: LigneSeance[] = resultats.map((r) => {
    const details = objet(r.details);
    const mode: ModeSeance = ['reviser', 'decouvrir', 'defi'].includes(details.mode as string)
      ? (details.mode as ModeSeance)
      : 'inconnu';
    parMode[mode]++;
    const pseudo = (r.pseudo ?? '').trim();
    if (pseudo) pseudos.add(pseudo.toLocaleLowerCase('fr'));
    else sansPseudo++;
    const duree = entier(details.duree);
    if (duree !== null && r.termine) durees.push(duree);

    const detailCartes = objet(details.cartes);
    let vues = 0;
    let sues = 0;
    for (const [cle, valeur] of Object.entries(detailCartes)) {
      const d = objet(valeur);
      vues++;
      if (d.su === true) sues++;
      // les questions découvertes sans réponse ne disent rien de la difficulté
      if (mode === 'decouvrir') continue;
      const id = cle.replace(/~v$/, '');
      if (!cartes.has(id)) continue;
      const s = suivi.get(id) ?? { posees: 0, echecs: 0, passages: 0 };
      s.posees++;
      if (d.su !== true) s.echecs++;
      s.passages += entier(d.vue) ?? 1;
      suivi.set(id, s);
    }
    const boites =
      Array.isArray(details.boites) && details.boites.length === 6 && details.boites.every((n) => entier(n) !== null)
        ? (details.boites as number[])
        : null;
    if (mode === 'reviser' && boites && pseudo) {
      const cle = pseudo.toLocaleLowerCase('fr');
      const avant = dernieresBoites.get(cle);
      if (!avant || avant.date < r.date) dernieresBoites.set(cle, { date: r.date, boites });
    }
    if (mode === 'defi' && r.termine) {
      scoresDefi.push(r.score);
      if (vues > 0) questionsDefi.push(vues);
    }
    return {
      pseudo,
      date: r.date,
      mode,
      duree,
      vues,
      suesDuPremierCoup: sues,
      score: r.score,
      termine: r.termine === true,
    };
  });

  const resistantes: CarteQuiResiste[] = [...suivi.entries()]
    .filter(([, s]) => s.posees >= POSEES_MINIMUM && s.echecs > 0)
    .map(([id, s]) => {
      const carte = cartes.get(id);
      return {
        id,
        nom: carte ? extrait(carte.recto, 60) || 'Carte sans texte' : id,
        theme: carte?.theme ? (themes.get(carte.theme) ?? '') : '',
        posees: s.posees,
        echecs: s.echecs,
        taux: s.echecs / s.posees,
        passages: s.passages,
      };
    })
    .sort((a, b) => b.taux - a.taux || b.echecs - a.echecs || b.passages - a.passages);

  let boites: number[] | null = null;
  for (const { boites: b } of dernieresBoites.values()) {
    boites = boites ? boites.map((n, i) => n + b[i]) : [...b];
  }

  return {
    seances: resultats.length,
    terminees: lignes.filter((l) => l.termine).length,
    eleves: pseudos.size,
    sansPseudo,
    parMode,
    dureeMediane: mediane(durees),
    cartes: resistantes,
    boites,
    defis: { nombre: scoresDefi.length, scoreMedian: mediane(scoresDefi), questions: mediane(questionsDefi) },
    lignes: lignes.sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export function dureeLisible(secondes: number | null): string {
  if (secondes === null) return '—';
  const minutes = Math.floor(secondes / 60);
  return minutes > 0
    ? `${minutes} min ${String(Math.round(secondes % 60)).padStart(2, '0')} s`
    : `${Math.round(secondes)} s`;
}

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** Mois lisible : « 2026-12 » donne « décembre 2026 » ; texte reçu tel quel s'il n'est pas au format AAAA-MM */
export function moisLisible(mois: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(mois);
  const rang = m ? Number(m[2]) - 1 : -1;
  return m && rang >= 0 && rang < 12 ? `${MOIS[rang]} ${m[1]}` : mois;
}
