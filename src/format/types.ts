/**
 * Format v1 du contenu d'un paquet de cartes mémoire (contenu du projet Pégase, docs/format-v1.md). Sans DOM : partagé
 * par l'éditeur, l'aperçu, le joueur et les tests.
 */

export const FORMAT = 1;

/** Identifiant court, propre au paquet : lettre minuscule puis 1 à 12 chiffres ou lettres minuscules */
export type Id = string;

/** Type de carte : auto-évaluation, réponse saisie, choix parmi quatre propositions (concept, § 5.1) */
export type TypeCarte = 'classique' | 'saisie' | 'choix';
export const TYPES_CARTE: readonly TypeCarte[] = ['classique', 'saisie', 'choix'];

/** Sens des questions : recto vers verso, verso vers recto, ou les deux */
export type Sens = 'recto' | 'verso' | 'les-deux';
export const SENS: readonly Sens[] = ['recto', 'verso', 'les-deux'];

/** Pseudo du joueur au départ d'une séance : demandé (obligatoire), facultatif, ou pas demandé */
export type Pseudo = 'demande' | 'facultatif' | 'aucun';
export const PSEUDOS: readonly Pseudo[] = ['demande', 'facultatif', 'aucun'];

/** Image d'une face : fichier déposé dans Pégase (identifiant ULID) */
export interface Image {
  fichier: string;
  /** texte alternatif, obligatoire sauf pour une image décorative */
  alternative: string;
  decorative: boolean;
}

/** Son d'une face : fichier déposé dans Pégase, transcription facultative */
export interface Son {
  fichier: string;
  transcription: string;
}

/**
 * Face d'une carte. Le texte accepte une mise en forme légère : **gras**, *italique*, ^exposant^, ~indice~, et les
 * lignes commençant par « - » forment une liste. Jamais de HTML.
 */
export interface Face {
  texte: string;
  image: Image | null;
  son: Son | null;
}

/** « Pour aller plus loin », au verso */
export interface PlusLoin {
  texte: string;
  /** adresse http(s), vide si aucune */
  lien: string;
}

export interface Carte {
  id: Id;
  /** thème de la carte, null : sans thème */
  theme: Id | null;
  /** null : type par défaut du paquet */
  type: TypeCarte | null;
  recto: Face;
  verso: Face;
  /** cartes à saisir : réponses acceptées, comparées sans majuscules, accents ni espaces */
  acceptees: string[];
  /** cartes à choix : mauvaises réponses écrites par l'auteur (sinon tirées des autres cartes du thème) */
  propositions: string[];
  plus: PlusLoin | null;
}

export interface Theme {
  id: Id;
  nom: string;
}

/** Modes proposés au joueur (concept, § 7.2) */
export interface Modes {
  decouvrir: boolean;
  reviser: boolean;
  defi: boolean;
}

export interface Reglages {
  /** consigne affichée à l'accueil du joueur */
  consigne: string;
  /** type par défaut des cartes */
  type: TypeCarte;
  sens: Sens;
  cartesParSeance: number;
  nouvellesParSeance: number;
  /**
   * Intervalles en jours des boîtes 1 à 5 (concept, § 6.1) : la boîte 1 revient à chaque séance (0), les suivantes
   * après le nombre de jours indiqué, croissant
   */
  intervalles: [number, number, number, number, number];
  modes: Modes;
  /** progression gardée sur l'appareil d'une séance à l'autre (état du joueur, Pégase 1.60.0) */
  memoire: boolean;
  pseudo: Pseudo;
  /** couleur principale, #rrggbb */
  couleur: string;
  /** chronomètre du défi, désactivable par le joueur (RGAA 13.1) */
  chronoDefi: boolean;
}

export interface Paquet {
  format: typeof FORMAT;
  reglages: Reglages;
  themes: Theme[];
  cartes: Carte[];
}
