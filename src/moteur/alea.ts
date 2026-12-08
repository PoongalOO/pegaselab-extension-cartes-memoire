/** Tirage pseudo-aléatoire reproductible (mulberry32) : même graine, même séance, pour les tests et l'aperçu */
export type Alea = () => number;

export function alea(graine: number): Alea {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Entier de min à max inclus */
export const entre = (hasard: Alea, min: number, max: number): number => min + Math.floor(hasard() * (max - min + 1));

/** Copie mélangée (Fisher-Yates) */
export function melanger<T>(elements: readonly T[], hasard: Alea): T[] {
  const copie = [...elements];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}
