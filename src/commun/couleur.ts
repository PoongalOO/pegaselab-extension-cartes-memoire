/** Contraste des couleurs (WCAG 2.x) : la couleur de l'auteur n'est gardée que si le texte blanc reste lisible dessus */

function luminance(hex: string): number {
  const canaux = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, v, b] = canaux.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (sombre + 0.05);
}

/** Couleur d'accent sûre : celle de l'auteur si le blanc s'y lit (4,5:1), sinon celle par défaut */
export function accentLisible(couleur: string, defaut: string): string {
  return /^#[0-9a-f]{6}$/i.test(couleur) && contraste(couleur, '#ffffff') >= 4.5 ? couleur : defaut;
}
