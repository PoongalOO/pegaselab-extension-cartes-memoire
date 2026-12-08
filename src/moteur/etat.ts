/**
 * État de révision d'un joueur : la boîte et le jour de la dernière révision de chaque question. Il est gardé sur
 * l'appareil par l'hôte du joueur (joueur.etat, 64 Kio au plus) : clés courtes, jours sans heure.
 */

export const FORMAT_ETAT = 1;
export const BOITE_MAX = 5;

/** Suivi d'une question : boîte (1 à 5) et jour de la dernière révision (AAAA-MM-JJ, date locale de l'appareil) */
export interface Suivi {
  b: number;
  j: string;
}

export interface EtatRevision {
  format: typeof FORMAT_ETAT;
  /** clé de question (voir cleQuestion) → suivi */
  q: Record<string, Suivi>;
  /** séances de révision terminées ou commencées */
  seances: number;
}

/** Sens d'une question posée : recto vers verso (« r »), ou verso vers recto (« v ») */
export type SensQuestion = 'r' | 'v';

/** Clé d'une question : la carte pour le sens recto vers verso, la carte suivie de « ~v » pour l'autre sens */
export const cleQuestion = (carte: string, sens: SensQuestion): string => (sens === 'r' ? carte : `${carte}~v`);
export const carteDeCle = (cle: string): string => cle.replace(/~v$/, '');

const MOTIF_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const MOTIF_CLE = /^[a-z][0-9a-z]{1,12}(~v)?$/;

export const etatVide = (): EtatRevision => ({ format: FORMAT_ETAT, q: {}, seances: 0 });

/** Jour local de l'appareil, AAAA-MM-JJ */
export function jour(date: Date): string {
  const deux = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

/** Jours écoulés entre deux jours AAAA-MM-JJ (négatif si `apres` est avant `avant`) */
export function joursEntre(avant: string, apres: string): number {
  const valeur = (j: string): number => {
    const [a, m, d] = j.split('-').map(Number);
    return Date.UTC(a, m - 1, d) / 86_400_000;
  };
  return Math.round(valeur(apres) - valeur(avant));
}

/**
 * État relu sur l'appareil : forme vérifiée, questions des cartes disparues oubliées (republication du paquet).
 * Ne lève jamais d'erreur : un état illisible repart de zéro.
 */
export function normaliserEtat(brut: unknown, cartes: ReadonlySet<string>): EtatRevision {
  const etat = etatVide();
  if (brut === null || typeof brut !== 'object' || Array.isArray(brut)) return etat;
  const b = brut as Record<string, unknown>;
  if (b.format !== FORMAT_ETAT) return etat;
  if (typeof b.seances === 'number' && Number.isInteger(b.seances) && b.seances > 0) etat.seances = b.seances;
  const q = b.q !== null && typeof b.q === 'object' ? (b.q as Record<string, unknown>) : {};
  for (const [cle, valeur] of Object.entries(q)) {
    if (!MOTIF_CLE.test(cle) || !cartes.has(carteDeCle(cle))) continue;
    const suivi = valeur as Partial<Suivi> | null;
    if (
      suivi &&
      typeof suivi.b === 'number' &&
      Number.isInteger(suivi.b) &&
      suivi.b >= 1 &&
      suivi.b <= BOITE_MAX &&
      typeof suivi.j === 'string' &&
      MOTIF_JOUR.test(suivi.j)
    ) {
      etat.q[cle] = { b: suivi.b, j: suivi.j };
    }
  }
  return etat;
}
