import { typeDeCarte } from '../format/normaliser.js';
import type { Carte, Face, Id, Paquet, PlusLoin, TypeCarte } from '../format/types.js';
import { alea, entre, melanger, type Alea } from './alea.js';
import {
  BOITE_MAX,
  cleQuestion,
  etatVide,
  jour,
  joursEntre,
  normaliserEtat,
  type EtatRevision,
  type SensQuestion,
} from './etat.js';
import { acceptees, faces, propositions, saisieJuste } from './reponses.js';

/**
 * Séance de révision (concept, § 6) : choix des questions, ordre, corrections, boîtes de Leitner, bilan, résultat pour
 * le Core et état à garder sur l'appareil. Sans DOM : partagé par le joueur et l'aperçu de l'éditeur.
 *
 * Une question est une carte posée dans un sens (recto vers verso, ou l'inverse si le paquet le demande).
 */

export type Mode = 'decouvrir' | 'reviser' | 'defi';
export type Evaluation = 'su' | 'presque' | 'pas-su';
/** Réponse du joueur : auto-évaluation (carte classique), texte saisi, ou proposition choisie */
export type Reponse = Evaluation | { saisie: string } | { choix: string };

export interface OptionsSeance {
  mode: Mode;
  /** thème seul, ou tout le paquet (null) */
  theme?: Id | null;
  /** date de la séance (jour local de l'appareil) */
  maintenant?: Date;
  /** graine du tirage : même graine, même séance */
  graine?: number;
  /** réviser des cartes qui ne sont pas encore à revoir (rien n'est dû aujourd'hui) */
  anticiper?: boolean;
}

export interface Question {
  cle: string;
  carte: Carte;
  sens: SensQuestion;
  /** type effectif : celui de la carte, ramené à « classique » si la carte ne permet pas mieux */
  type: TypeCarte;
  question: Face;
  reponse: Face;
  /** cartes à choix : propositions dans l'ordre à montrer */
  options: string[] | null;
  /** boîte avant la séance, null pour une carte nouvelle */
  boite: number | null;
  /** 1 la première fois dans la séance, puis 2, 3… quand la carte revient */
  passage: number;
  /** rang dans la séance (1, 2…) et questions encore prévues après celle-ci */
  rang: number;
  restantes: number;
}

export interface Correction {
  juste: boolean;
  evaluation: Evaluation;
  /** réponse attendue, en texte (vide si la face attendue n'a qu'une image ou un son) */
  attendue: string;
  plus: PlusLoin | null;
  /** boîte après la réponse (mode Réviser), null sinon */
  boite: number | null;
  /** la carte revient plus tard dans la séance */
  revient: boolean;
}

export interface Bilan {
  mode: Mode;
  /** questions vues au moins une fois, réponses données en tout */
  vues: number;
  reponses: number;
  /** première réponse de la séance : sue, presque, pas sue */
  suesDuPremierCoup: number;
  presque: number;
  ratees: number;
  montees: number;
  descendues: number;
  /** questions dont la première réponse n'était pas « su », dans l'ordre de la séance */
  aRevoir: string[];
  /** questions du paquet (ou du thème) par boîte après la séance : [nouvelles, boîte 1, …, boîte 5] */
  boites: number[];
  score: number;
  scoreMax: number;
  termine: boolean;
}

/** Résultat envoyé au Core (resultats.enregistrer), 16 Kio au plus */
export interface ResultatSeance {
  score: number;
  termine: boolean;
  details: {
    format: 1;
    mode: Mode;
    theme: Id | null;
    cartes: Record<string, { vue: number; su: boolean; boite: number | null }>;
    boites: number[];
    /** durée de la séance en secondes, ajoutée par le joueur */
    duree?: number;
  };
}

/** Nombre de passages d'une question dans une séance : une carte vraiment pas sue finit par laisser la place */
export const PASSAGES_MAX = 5;
/** Résultat : questions détaillées au plus */
const DETAILS_MAX = 200;

interface Element {
  cle: string;
  carte: Carte;
  sens: SensQuestion;
}

interface Suivi {
  passages: number;
  premiere: Evaluation | null;
  /** « presque » : la carte revient une fois en fin de séance */
  repris: boolean;
}

export class Seance {
  readonly mode: Mode;
  readonly theme: Id | null;
  private readonly paquet: Paquet;
  private readonly hasard: Alea;
  private readonly aujourdhui: string;
  private readonly elements: Element[];
  private readonly avant: EtatRevision;
  private readonly apres: EtatRevision;
  private file: Element[];
  private readonly suivis = new Map<string, Suivi>();
  private readonly ordre: string[] = [];
  private actuelle: Question | null = null;
  private reponsesDonnees = 0;
  private bonnes = 0;
  private montees = 0;
  private descendues = 0;
  private arretee = false;
  private readonly prevues: number;

  constructor(paquet: Paquet, etat: unknown, options: OptionsSeance) {
    this.paquet = paquet;
    this.mode = options.mode;
    this.theme = options.theme ?? null;
    this.hasard = alea(options.graine ?? Date.now());
    this.aujourdhui = jour(options.maintenant ?? new Date());
    this.avant = normaliserEtat(etat, new Set(paquet.cartes.map((c) => c.id)));
    this.apres = structuredClone(this.avant);

    const sens: SensQuestion[] = { recto: ['r'], verso: ['v'], 'les-deux': ['r', 'v'] }[
      paquet.reglages.sens
    ] as SensQuestion[];
    this.elements = paquet.cartes
      .filter((c) => this.theme === null || c.theme === this.theme)
      .flatMap((carte) => sens.map((s) => ({ cle: cleQuestion(carte.id, s), carte, sens: s })));

    if (this.mode === 'decouvrir') this.file = [...this.elements];
    else if (this.mode === 'defi') this.file = melanger(this.elements, this.hasard);
    else this.file = melanger(this.selection(options.anticiper === true), this.hasard);
    this.prevues = this.file.length;
  }

  /** Questions à revoir aujourd'hui, les plus en retard d'abord, puis des nouvelles (concept, § 6.2) */
  private selection(anticiper: boolean): Element[] {
    const { cartesParSeance, nouvellesParSeance, intervalles } = this.paquet.reglages;
    const dues: { element: Element; retard: number; boite: number }[] = [];
    const enAvance: { element: Element; retard: number; boite: number }[] = [];
    const nouvelles: Element[] = [];
    for (const element of this.elements) {
      const suivi = this.avant.q[element.cle];
      if (!suivi) {
        nouvelles.push(element);
        continue;
      }
      const retard = joursEntre(suivi.j, this.aujourdhui) - intervalles[suivi.b - 1];
      (retard >= 0 ? dues : enAvance).push({ element, retard, boite: suivi.b });
    }
    const parUrgence = (a: { retard: number; boite: number }, b: { retard: number; boite: number }): number =>
      b.retard - a.retard || a.boite - b.boite;
    const choisies = dues
      .sort(parUrgence)
      .slice(0, cartesParSeance)
      .map((d) => d.element);
    choisies.push(...nouvelles.slice(0, Math.min(nouvellesParSeance, cartesParSeance - choisies.length)));
    if (anticiper) {
      choisies.push(
        ...enAvance
          .sort((a, b) => a.boite - b.boite || b.retard - a.retard)
          .slice(0, cartesParSeance - choisies.length)
          .map((d) => d.element),
      );
    }
    return choisies;
  }

  /** Questions qui seraient posées en mode Réviser : à revoir aujourd'hui, et nouvelles */
  aReviser(): { dues: number; nouvelles: number } {
    let dues = 0;
    let nouvelles = 0;
    for (const element of this.elements) {
      const suivi = this.avant.q[element.cle];
      if (!suivi) nouvelles++;
      else if (joursEntre(suivi.j, this.aujourdhui) >= this.paquet.reglages.intervalles[suivi.b - 1]) dues++;
    }
    return { dues, nouvelles };
  }

  /** Question en cours, null quand la séance est finie */
  question(): Question | null {
    if (this.arretee) return null;
    if (this.actuelle) return this.actuelle;
    const element = this.file[0];
    if (!element) return null;
    const suivi = this.suivi(element.cle);
    const { question, reponse } = faces(element.carte, element.sens);
    let type = typeDeCarte(this.paquet, element.carte);
    let options: string[] | null = null;
    if (type === 'saisie' && acceptees(element.carte, element.sens).length === 0) type = 'classique';
    if (type === 'choix') {
      const memeTheme = this.paquet.cartes.filter((c) => c.theme === element.carte.theme);
      const tirage = propositions(element.carte, element.sens, memeTheme, this.hasard);
      if (tirage.bonne && tirage.options.length >= 2) options = tirage.options;
      else type = 'classique';
    }
    this.actuelle = {
      cle: element.cle,
      carte: element.carte,
      sens: element.sens,
      type,
      question,
      reponse,
      options,
      boite: this.avant.q[element.cle]?.b ?? null,
      passage: suivi.passages + 1,
      rang: this.reponsesDonnees + 1,
      restantes: this.file.length - 1,
    };
    return this.actuelle;
  }

  /** Réponse à la question en cours ; la séance passe à la suivante */
  repondre(reponse: Reponse): Correction {
    const q = this.question();
    if (!q) throw new Error('Aucune question en cours.');
    if (this.mode === 'decouvrir') throw new Error('Le mode Découvrir se feuillette : utilisez passer().');
    const evaluation = this.evaluer(q, reponse);
    const juste = evaluation === 'su';
    const suivi = this.suivi(q.cle);
    suivi.passages++;
    if (suivi.passages === 1) {
      suivi.premiere = evaluation;
      this.ordre.push(q.cle);
    }
    this.reponsesDonnees++;
    if (juste) this.bonnes++;

    let boite: number | null = null;
    if (this.mode === 'reviser') {
      if (suivi.passages === 1) boite = this.ranger(q.cle, evaluation);
      else boite = this.apres.q[q.cle]?.b ?? null;
    }

    this.file.shift();
    this.actuelle = null;
    let revient = false;
    if (this.mode === 'reviser' && suivi.passages < PASSAGES_MAX) {
      if (evaluation === 'pas-su') {
        // revient après 3 à 5 autres cartes, ou à la fin s'il en reste moins
        this.file.splice(Math.min(this.file.length, entre(this.hasard, 3, 5)), 0, this.element(q));
        revient = true;
      } else if (evaluation === 'presque' && !suivi.repris) {
        suivi.repris = true;
        this.file.push(this.element(q));
        revient = true;
      }
    }
    return { juste, evaluation, attendue: q.reponse.texte, plus: q.carte.plus, boite, revient };
  }

  /** Mode Découvrir : carte suivante */
  passer(): void {
    const q = this.question();
    if (!q) return;
    const suivi = this.suivi(q.cle);
    if (suivi.passages++ === 0) this.ordre.push(q.cle);
    this.file.shift();
    this.actuelle = null;
  }

  /** Fin de séance demandée par le joueur : le bilan porte sur ce qui a été fait */
  arreter(): void {
    this.arretee = true;
    this.actuelle = null;
  }

  get terminee(): boolean {
    return this.arretee || this.file.length === 0;
  }

  bilan(): Bilan {
    let presque = 0;
    let ratees = 0;
    let suesDuPremierCoup = 0;
    const aRevoir: string[] = [];
    for (const cle of this.ordre) {
      const premiere = this.suivis.get(cle)?.premiere;
      if (premiere === 'su') suesDuPremierCoup++;
      else if (premiere) aRevoir.push(cle);
      if (premiere === 'presque') presque++;
      if (premiere === 'pas-su') ratees++;
    }
    const boites = [0, 0, 0, 0, 0, 0];
    for (const element of this.elements) boites[this.apres.q[element.cle]?.b ?? 0]++;
    const score = this.mode === 'defi' ? this.bonnes : this.mode === 'reviser' ? suesDuPremierCoup : 0;
    const scoreMax = this.mode === 'decouvrir' ? 0 : this.prevues;
    return {
      mode: this.mode,
      vues: this.ordre.length,
      reponses: this.reponsesDonnees,
      suesDuPremierCoup,
      presque,
      ratees,
      montees: this.montees,
      descendues: this.descendues,
      aRevoir,
      boites,
      score,
      scoreMax,
      termine: this.file.length === 0,
    };
  }

  /** Résultat pour le Core : score, séance terminée, détail des questions vues */
  resultat(): ResultatSeance {
    const bilan = this.bilan();
    const cartes: ResultatSeance['details']['cartes'] = {};
    for (const cle of this.ordre.slice(0, DETAILS_MAX)) {
      const suivi = this.suivi(cle);
      cartes[cle] = { vue: suivi.passages, su: suivi.premiere === 'su', boite: this.apres.q[cle]?.b ?? null };
    }
    return {
      score: bilan.score,
      termine: bilan.termine,
      details: { format: 1, mode: this.mode, theme: this.theme, cartes, boites: bilan.boites },
    };
  }

  /** État à garder sur l'appareil : changé par le mode Réviser seulement */
  etat(): EtatRevision {
    const etat = structuredClone(this.mode === 'reviser' ? this.apres : this.avant);
    if (this.mode === 'reviser' && this.reponsesDonnees > 0) etat.seances = this.avant.seances + 1;
    return etat;
  }

  private evaluer(q: Question, reponse: Reponse): Evaluation {
    if (q.type === 'saisie' && typeof reponse === 'object' && 'saisie' in reponse) {
      return saisieJuste(reponse.saisie, acceptees(q.carte, q.sens)) ? 'su' : 'pas-su';
    }
    if (q.type === 'choix' && typeof reponse === 'object' && 'choix' in reponse) {
      return reponse.choix === q.reponse.texte ? 'su' : 'pas-su';
    }
    if (q.type === 'classique' && (reponse === 'su' || reponse === 'presque' || reponse === 'pas-su')) return reponse;
    throw new Error(`Réponse inattendue pour une carte « ${q.type} ».`);
  }

  /** Boîte après la première réponse de la séance (Leitner) */
  private ranger(cle: string, evaluation: Evaluation): number {
    const ancienne = this.avant.q[cle]?.b ?? 0;
    const nouvelle =
      evaluation === 'su'
        ? Math.min(BOITE_MAX, Math.max(1, ancienne) + 1)
        : evaluation === 'presque'
          ? Math.max(1, ancienne)
          : 1;
    if (evaluation === 'su' && nouvelle > ancienne) this.montees++;
    if (evaluation === 'pas-su' && ancienne > 1) this.descendues++;
    this.apres.q[cle] = { b: nouvelle, j: this.aujourdhui };
    return nouvelle;
  }

  private suivi(cle: string): Suivi {
    let suivi = this.suivis.get(cle);
    if (!suivi) {
      suivi = { passages: 0, premiere: null, repris: false };
      this.suivis.set(cle, suivi);
    }
    return suivi;
  }

  private element(q: Question): Element {
    return { cle: q.cle, carte: q.carte, sens: q.sens };
  }
}

/** Séance sur un paquet normalisé et l'état relu sur l'appareil (null : premier passage) */
export function demarrerSeance(paquet: Paquet, etat: unknown, options: OptionsSeance): Seance {
  return new Seance(paquet, etat ?? etatVide(), options);
}
