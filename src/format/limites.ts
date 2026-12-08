/** Limites du format : longueurs des textes, nombres d'éléments, bornes des valeurs */
export const LIMITES = {
  /** contenu d'un projet, imposé par le Core */
  contenu: 1024 * 1024,
  titre: 120,
  consigne: 2000,
  cartes: 500,
  themes: 50,
  nomTheme: 80,
  /** texte d'une face */
  face: 1000,
  alternative: 500,
  transcription: 5000,
  plusLoin: 500,
  lien: 2000,
  acceptees: 20,
  reponse: 200,
  /** mauvaises réponses écrites par l'auteur (cartes à choix de quatre propositions) */
  propositions: 3,
  cartesParSeance: { min: 5, max: 100, defaut: 20 },
  nouvellesParSeance: { min: 0, max: 50, defaut: 10 },
  /** intervalle d'une boîte, en jours */
  intervalle: 365,
  /** verso au-delà duquel une carte à saisir est signalée (réponse trop longue à taper) */
  versoSaisie: 300,
  /** cartes nécessaires pour publier */
  cartesMinimum: 5,
} as const;
