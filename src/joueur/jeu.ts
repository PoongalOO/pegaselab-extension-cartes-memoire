import { accentLisible } from '../commun/couleur.js';
import { bouton, el, focaliser, noeuds } from '../commun/dom.js';
import { texteBrut, texteDom } from '../commun/texte.js';
import { COULEUR_DEFAUT, type Face, type Paquet } from '../format/index.js';
import {
  demarrerSeance,
  type Correction,
  type Evaluation,
  type Mode,
  type Question,
  type Reponse,
  type ResultatSeance,
  type Seance,
} from '../moteur/index.js';

/**
 * Joueur d'un paquet publié : accueil (pseudo, thème, mode), cartes (retourner, s'évaluer, saisir, choisir), bilan.
 * Tout se fait au clavier : Espace ou Entrée sur le bouton qui a le focus, touches 1, 2 et 3 pour s'évaluer. La
 * progression est gardée sur l'appareil par l'hôte du joueur (joueur.etat), par pseudo ; rien ne part vers le site,
 * sauf le résultat de chaque séance pour l'auteur.
 */

export type Envoi = 'envoye' | 'garde' | 'echec' | 'apercu';

export interface Services {
  /** adresse d'un fichier déposé (image, son) */
  fichier: (id: string) => Promise<string>;
  /** résultat de la séance pour l'auteur */
  enregistrer: (resultat: ResultatSeance, pseudo: string | null) => Promise<Envoi>;
  /** état gardé sur l'appareil, par profil (pseudo) ; null si l'auteur ne garde pas la progression */
  etat: {
    lire: (profil: string) => Promise<unknown>;
    ecrire: (profil: string, valeur: unknown) => Promise<void>;
    effacer: (profil: string) => Promise<void>;
  } | null;
  /** lien « pour aller plus loin », ouvert par l'hôte après confirmation */
  lien: (adresse: string) => void;
  maintenant: () => Date;
}

const NOMS_MODES: Record<Mode, { titre: string; description: string }> = {
  reviser: { titre: 'Réviser', description: 'Les cartes à revoir aujourd’hui, puis des nouvelles.' },
  decouvrir: { titre: 'Découvrir les cartes', description: 'Feuilleter les cartes, sans répondre.' },
  defi: { titre: 'Défi', description: 'Toutes les cartes une fois, avec un score.' },
};
const EVALUATIONS: { valeur: Evaluation; texte: string; touche: string; classe: string }[] = [
  { valeur: 'pas-su', texte: 'Je ne savais pas', touche: '1', classe: 'pas-su' },
  { valeur: 'presque', texte: 'Presque', touche: '2', classe: 'presque' },
  { valeur: 'su', texte: 'Je savais', touche: '3', classe: 'su' },
];

const pluriel = (n: number, singulier: string, plurielTexte = `${singulier}s`): string =>
  `${n} ${n > 1 ? plurielTexte : singulier}`;

export function duree(secondes: number): string {
  const minutes = Math.floor(secondes / 60);
  const reste = secondes % 60;
  return minutes > 0 ? `${minutes} min ${String(reste).padStart(2, '0')} s` : `${reste} s`;
}

export class Jeu {
  private pseudo = '';
  private theme: string | null = null;
  private chrono: boolean;
  /** état de la progression par profil, lu une fois puis tenu à jour ; gardé en mémoire si l'appareil refuse */
  private readonly etats = new Map<string, unknown>();
  private memoireIndisponible = false;
  private seance: Seance | null = null;
  private debut = 0;
  private minuterie: number | null = null;
  /** raccourcis 1, 2, 3 de la carte en cours */
  private raccourcis: Map<string, () => void> = new Map();
  private readonly statut = el('p', { class: 'statut', role: 'status' });

  constructor(
    private readonly racine: HTMLElement,
    private readonly paquet: Paquet,
    private readonly titre: string,
    private readonly services: Services,
  ) {
    this.chrono = paquet.reglages.chronoDefi;
    racine.style.setProperty('--accent', accentLisible(paquet.reglages.couleur, COULEUR_DEFAUT));
    racine.ownerDocument.addEventListener('keydown', (evenement) => {
      const cible = evenement.target as HTMLElement | null;
      if (evenement.ctrlKey || evenement.metaKey || evenement.altKey || cible?.closest('input, textarea, select'))
        return;
      const action = this.raccourcis.get(evenement.key);
      if (action) {
        evenement.preventDefault();
        action();
      }
    });
  }

  get memoire(): boolean {
    return this.services.etat !== null;
  }

  /* Accueil */

  /** Accueil ; au premier affichage, le focus reste où il est (pas de focus sans geste de la personne) */
  async accueil(premier = false): Promise<void> {
    this.arreterChrono();
    this.raccourcis.clear();
    const modes = (['reviser', 'decouvrir', 'defi'] as Mode[]).filter((m) => this.paquet.reglages.modes[m]);
    const reglagePseudo = this.paquet.reglages.pseudo;
    const aReviser = el('p', { class: 'a-reviser', 'aria-live': 'polite' });
    const erreurPseudo = el('p', { id: 'erreur-pseudo', class: 'alerte', hidden: true });

    const champPseudo =
      reglagePseudo === 'aucun'
        ? null
        : el('input', {
            id: 'pseudo',
            type: 'text',
            maxlength: '40',
            autocomplete: 'off',
            spellcheck: 'false',
            'aria-describedby': this.memoire ? 'aide-pseudo' : undefined,
            required: reglagePseudo === 'demande',
          });
    if (champPseudo) {
      champPseudo.value = this.pseudo;
      let attente: number | undefined;
      champPseudo.addEventListener('input', () => {
        erreurPseudo.hidden = true;
        champPseudo.removeAttribute('aria-invalid');
        window.clearTimeout(attente);
        attente = window.setTimeout(() => {
          this.pseudo = champPseudo.value.replace(/\s+/g, ' ').trim();
          void this.resumer(aReviser);
        }, 300);
      });
    }

    const choixTheme =
      this.paquet.themes.length === 0
        ? null
        : el(
            'select',
            { id: 'theme' },
            el('option', { value: '', texte: `Tout le paquet (${pluriel(this.paquet.cartes.length, 'carte')})` }),
            ...this.paquet.themes.map((t) => {
              const n = this.paquet.cartes.filter((c) => c.theme === t.id).length;
              return el('option', {
                value: t.id,
                texte: `${t.nom} (${pluriel(n, 'carte')})`,
                selected: t.id === this.theme,
              });
            }),
          );
    choixTheme?.addEventListener('change', () => {
      this.theme = choixTheme.value || null;
      void this.resumer(aReviser);
    });

    const caseChrono = el('input', { id: 'chrono', type: 'checkbox', checked: this.chrono });
    caseChrono.addEventListener('change', () => (this.chrono = caseChrono.checked));

    const lancer = (mode: Mode): void => {
      if (champPseudo) this.pseudo = champPseudo.value.replace(/\s+/g, ' ').trim();
      if (reglagePseudo === 'demande' && !this.pseudo && champPseudo) {
        erreurPseudo.textContent = 'Saisissez votre pseudo pour commencer.';
        erreurPseudo.hidden = false;
        champPseudo.setAttribute('aria-invalid', 'true');
        champPseudo.setAttribute(
          'aria-describedby',
          ['erreur-pseudo', this.memoire ? 'aide-pseudo' : ''].join(' ').trim(),
        );
        focaliser(champPseudo);
        return;
      }
      void this.commencer(mode);
    };

    const recommencer = this.memoire ? this.zoneRecommencer(aReviser) : null;

    this.afficher(
      el(
        'div',
        { class: 'accueil' },
        el('h1', { texte: this.titre, tabindex: '-1' }),
        this.paquet.reglages.consigne ? texteDom(this.paquet.reglages.consigne, 'texte consigne') : null,
        el('p', { class: 'discret', texte: `${pluriel(this.paquet.cartes.length, 'carte')} à réviser.` }),
        champPseudo
          ? el(
              'div',
              { class: 'champ' },
              el('label', {
                for: 'pseudo',
                texte: reglagePseudo === 'demande' ? 'Votre pseudo' : 'Votre pseudo (facultatif)',
              }),
              this.memoire
                ? el('p', {
                    id: 'aide-pseudo',
                    class: 'discret',
                    texte: 'Il distingue votre progression de celle des autres élèves qui utilisent cet appareil.',
                  })
                : null,
              erreurPseudo,
              champPseudo,
            )
          : null,
        choixTheme
          ? el('div', { class: 'champ' }, el('label', { for: 'theme', texte: 'Cartes à réviser' }), choixTheme)
          : null,
        modes.includes('defi') && this.paquet.reglages.chronoDefi
          ? el(
              'div',
              { class: 'champ case' },
              caseChrono,
              el('label', { for: 'chrono', texte: 'Chronomètre pendant le défi' }),
            )
          : null,
        el(
          'div',
          { class: 'modes', role: 'group', 'aria-labelledby': 'titre-modes' },
          el('h2', { id: 'titre-modes', texte: 'Que voulez-vous faire ?' }),
          ...modes.map((mode) =>
            el(
              'div',
              { class: 'mode' },
              bouton(NOMS_MODES[mode].titre, () => lancer(mode), {
                classe: mode === modes[0] ? 'principal' : undefined,
              }),
              el('p', { class: 'discret', texte: NOMS_MODES[mode].description }),
              mode === 'reviser' ? aReviser : null,
            ),
          ),
        ),
        recommencer,
        this.statut,
      ),
      !premier,
    );
    await this.resumer(aReviser);
  }

  /** « Tout recommencer » : effacement confirmé dans la page (pas de boîte de dialogue dans l'iframe isolée) */
  private zoneRecommencer(aReviser: HTMLElement): HTMLElement {
    const confirmation = el('div', { class: 'confirmation', hidden: true });
    const demander = bouton('Tout recommencer', () => {
      confirmation.hidden = false;
      focaliser(oui);
    });
    const oui = bouton(
      'Oui, effacer ma progression',
      async () => {
        const profil = this.pseudo;
        try {
          await this.services.etat?.effacer(profil);
        } catch {
          // stockage refusé : la progression en mémoire est effacée quand même
        }
        this.etats.set(profil, null);
        confirmation.hidden = true;
        this.annoncer('Progression effacée : toutes les cartes sont de nouveau nouvelles.');
        focaliser(demander);
        await this.resumer(aReviser);
      },
      { classe: 'danger' },
    );
    confirmation.append(
      el('p', { texte: 'Toutes vos cartes redeviendront nouvelles. Effacer votre progression sur cet appareil ?' }),
      el(
        'div',
        { class: 'actions' },
        oui,
        bouton('Annuler', () => {
          confirmation.hidden = true;
          focaliser(demander);
        }),
      ),
    );
    return el(
      'div',
      { class: 'memoire' },
      el('p', {
        class: 'discret',
        texte: 'Votre progression est gardée sur cet appareil, pas sur le site.',
      }),
      demander,
      confirmation,
    );
  }

  /** Cartes à revoir aujourd'hui et nouvelles, pour le profil et le thème choisis */
  private async resumer(zone: HTMLElement): Promise<void> {
    if (!this.paquet.reglages.modes.reviser) return;
    const etat = await this.lireEtat();
    const { dues, nouvelles } = demarrerSeance(this.paquet, etat, {
      mode: 'reviser',
      theme: this.theme,
      maintenant: this.services.maintenant(),
    }).aReviser();
    zone.textContent =
      dues === 0 && nouvelles === 0
        ? 'Rien à revoir aujourd’hui : vous pourrez anticiper.'
        : `Aujourd’hui : ${pluriel(dues, 'carte')} à revoir, ${pluriel(nouvelles, 'nouvelle', 'nouvelles')}.`;
  }

  private async lireEtat(): Promise<unknown> {
    const profil = this.pseudo;
    if (this.etats.has(profil)) return this.etats.get(profil);
    let etat: unknown = null;
    if (this.services.etat && !this.memoireIndisponible) {
      try {
        etat = await this.services.etat.lire(profil);
      } catch (e) {
        this.memoireIndisponible = true;
        // stockage_indisponible : l'appareil refuse (navigation privée, stockage plein) ; toute autre erreur vient d'un
        // hôte antérieur à Pégase 1.60.0 (application PégaseLab avant la 2.24.0), qui ne connaît pas joueur.etat
        this.annoncer(
          (e as { code?: unknown } | null)?.code === 'stockage_indisponible'
            ? 'Cet appareil ne permet pas de garder votre progression : elle sera perdue à la fermeture.'
            : 'Mettez à jour l’application pour garder votre progression ; d’ici là, elle sera perdue à la fermeture.',
        );
      }
    }
    this.etats.set(profil, etat);
    return etat;
  }

  private async ecrireEtat(valeur: unknown): Promise<void> {
    this.etats.set(this.pseudo, valeur);
    if (!this.services.etat || this.memoireIndisponible) return;
    try {
      await this.services.etat.ecrire(this.pseudo, valeur);
    } catch {
      this.memoireIndisponible = true;
      this.annoncer('Votre progression n’a pas pu être gardée sur cet appareil.');
    }
  }

  /* Séance */

  private async commencer(mode: Mode): Promise<void> {
    const etat = await this.lireEtat();
    const maintenant = this.services.maintenant();
    let seance = demarrerSeance(this.paquet, etat, { mode, theme: this.theme, maintenant });
    let message = '';
    if (mode === 'reviser' && !seance.question()) {
      // rien à revoir aujourd'hui : des cartes en avance, les boîtes les plus basses d'abord
      seance = demarrerSeance(this.paquet, etat, { mode, theme: this.theme, maintenant, anticiper: true });
      message = 'Rien à revoir aujourd’hui : voici des cartes en avance.';
    }
    if (!seance.question()) {
      this.annoncer('Aucune carte dans ce choix.');
      return;
    }
    this.seance = seance;
    this.debut = maintenant.getTime();
    if (mode === 'defi' && this.chrono) this.lancerChrono();
    this.carte(message ? { texte: message } : undefined);
  }

  private carte(correction?: { texte: string }): void {
    const seance = this.seance;
    if (!seance) return;
    const q = seance.question();
    if (!q) {
      void this.terminer();
      return;
    }
    this.raccourcis.clear();
    const total = q.rang + q.restantes;
    const titreCarte = el('h2', { class: 'progression', tabindex: '-1' }, `Carte ${q.rang} sur ${total}`);
    const etiquette = q.passage > 1 ? 'Elle revient' : q.boite === null ? 'Nouvelle' : `Boîte ${q.boite}`;
    const actions = el('div', { class: 'actions reponses' });
    const verso = el('div', { class: 'face verso', hidden: true, tabindex: '-1', 'aria-label': 'Réponse' });
    const correctionZone = el('div', { class: 'correction', role: 'status' });
    const annonce = el('p', { class: 'statut', role: 'status' });

    const terminer = bouton(
      'Terminer la séance',
      () => {
        seance.arreter();
        void this.terminer();
      },
      { classe: 'clair' },
    );

    this.afficher(
      el(
        'div',
        { class: `seance mode-${seance.mode}` },
        el(
          'div',
          { class: 'barre' },
          titreCarte,
          seance.mode !== 'decouvrir' ? el('span', { class: 'etiquette', texte: etiquette }) : null,
          el('span', { class: 'chrono', role: 'timer', hidden: !(seance.mode === 'defi' && this.chrono) }),
          terminer,
        ),
        el('div', { class: 'carte' }, this.face(q.question, 'recto', 'Question', 'question'), verso),
        q.type === 'saisie' && seance.mode !== 'decouvrir'
          ? this.formulaireSaisie(q, verso, correctionZone, actions)
          : null,
        q.type === 'choix' && seance.mode !== 'decouvrir' ? this.choix(q, verso, correctionZone, actions) : null,
        correctionZone,
        actions,
        annonce,
      ),
    );
    // annonce posée après l'affichage, pour être lue par les lecteurs d'écran
    if (correction?.texte) window.setTimeout(() => (annonce.textContent = correction.texte), 50);
    this.majChrono();

    if (q.type === 'classique' || seance.mode === 'decouvrir') {
      const retourner = bouton(
        'Retourner la carte',
        () => {
          this.montrerVerso(q, verso);
          if (seance.mode === 'decouvrir') {
            const suivante = bouton(
              q.restantes > 0 ? 'Carte suivante' : 'Fin',
              () => {
                seance.passer();
                this.carte();
              },
              { classe: 'principal' },
            );
            actions.replaceChildren(suivante);
            focaliser(verso);
            return;
          }
          actions.replaceChildren(
            el('p', { class: 'consigne-eval', texte: 'Le saviez-vous ? (touches 1, 2 ou 3)' }),
            ...EVALUATIONS.map((e) => {
              const b = bouton(e.texte, () => this.evaluer(e.valeur), { classe: `eval ${e.classe}` });
              b.setAttribute('aria-keyshortcuts', e.touche);
              this.raccourcis.set(e.touche, () => this.evaluer(e.valeur));
              return b;
            }),
          );
          // la réponse est lue d'abord ; les touches 1, 2 et 3 (ou Tab) mènent aux boutons
          focaliser(verso);
        },
        { classe: 'principal' },
      );
      retourner.setAttribute('aria-describedby', 'question');
      actions.replaceChildren(retourner);
      focaliser(retourner);
    } else if (q.type === 'choix') {
      focaliser(this.racine.querySelector('.options button') as HTMLButtonElement | null);
    }
  }

  /** Face d'une carte : image, son, texte */
  private face(face: Face, classe: string, libelle: string, id?: string): HTMLElement {
    const conteneur = el('div', { class: `face ${classe}`, 'aria-label': libelle, role: 'group', id });
    if (face.image) {
      const image = el('img', { alt: face.image.decorative ? '' : face.image.alternative });
      conteneur.append(image);
      void this.services.fichier(face.image.fichier).then(
        (adresse) => (image.src = adresse),
        () => image.remove(),
      );
    }
    if (face.texte) conteneur.append(texteDom(face.texte));
    if (face.son) {
      const audio = el('audio', { controls: true, preload: 'none' });
      conteneur.append(audio);
      void this.services.fichier(face.son.fichier).then(
        (adresse) => (audio.src = adresse),
        () => audio.remove(),
      );
      if (face.son.transcription) {
        conteneur.append(
          el('details', {}, el('summary', { texte: 'Transcription' }), texteDom(face.son.transcription)),
        );
      }
    }
    return conteneur;
  }

  private montrerVerso(q: Question, verso: HTMLElement): void {
    verso.replaceChildren(...this.face(q.reponse, 'contenu', 'Réponse').childNodes);
    if (q.carte.plus) {
      const plus = q.carte.plus;
      verso.append(
        el(
          'div',
          { class: 'plus' },
          el('h3', { texte: 'Pour aller plus loin' }),
          plus.texte ? texteDom(plus.texte) : null,
          plus.lien ? bouton('Ouvrir le lien', () => this.services.lien(plus.lien), { classe: 'clair' }) : null,
        ),
      );
    }
    verso.hidden = false;
  }

  private formulaireSaisie(
    q: Question,
    verso: HTMLElement,
    correction: HTMLElement,
    actions: HTMLElement,
  ): HTMLElement {
    const champ = el('input', {
      id: 'saisie',
      type: 'text',
      autocomplete: 'off',
      spellcheck: 'false',
      maxlength: '200',
      'aria-describedby': 'question',
    });
    const formulaire = el(
      'form',
      { class: 'saisie', novalidate: true },
      el('label', { for: 'saisie', texte: 'Votre réponse' }),
      el('div', { class: 'actions' }, champ, el('button', { type: 'submit', class: 'principal', texte: 'Valider' })),
    );
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      if (!champ.value.trim()) {
        focaliser(champ);
        return;
      }
      champ.readOnly = true;
      (formulaire.querySelector('button') as HTMLButtonElement).disabled = true;
      this.corriger(q, { saisie: champ.value }, verso, correction, actions);
    });
    window.setTimeout(() => focaliser(champ), 0);
    return formulaire;
  }

  private choix(q: Question, verso: HTMLElement, correction: HTMLElement, actions: HTMLElement): HTMLElement {
    const groupe = el('div', {
      class: 'options',
      role: 'group',
      'aria-label': 'Choisissez la bonne réponse',
      'aria-describedby': 'question',
    });
    const boutons = (q.options ?? []).map((option, i) => {
      const b = bouton(
        option,
        () => {
          for (const autre of boutons) autre.disabled = true;
          b.setAttribute('aria-pressed', 'true');
          if (option === q.reponse.texte) b.classList.add('juste');
          else {
            b.classList.add('faux');
            boutons.find((x) => x.textContent === q.reponse.texte)?.classList.add('juste');
          }
          this.corriger(q, { choix: option }, verso, correction, actions);
        },
        { classe: 'option' },
      );
      b.setAttribute('aria-keyshortcuts', String(i + 1));
      this.raccourcis.set(String(i + 1), () => b.click());
      return b;
    });
    groupe.append(...boutons);
    return groupe;
  }

  /** Carte à saisir ou à choix : correction, réponse montrée, puis « Continuer » */
  private corriger(q: Question, reponse: Reponse, verso: HTMLElement, zone: HTMLElement, actions: HTMLElement): void {
    const seance = this.seance;
    if (!seance) return;
    this.raccourcis.clear();
    const correction = seance.repondre(reponse);
    void this.apresReponse();
    zone.replaceChildren(
      el('p', {
        class: correction.juste ? 'juste' : 'faux',
        texte: correction.juste
          ? 'Bonne réponse !'
          : `Ce n’était pas ça. Réponse attendue : ${texteBrut(correction.attendue) || 'voir la carte'}.`,
      }),
      ...noeuds(this.suite(correction) ? el('p', { class: 'discret', texte: this.suite(correction) }) : null),
    );
    this.montrerVerso(q, verso);
    const continuer = bouton('Continuer', () => this.carte(), { classe: 'principal' });
    actions.replaceChildren(continuer);
    focaliser(continuer);
  }

  private evaluer(evaluation: Evaluation): void {
    const seance = this.seance;
    if (!seance) return;
    this.raccourcis.clear();
    const correction = seance.repondre(evaluation);
    void this.apresReponse();
    this.carte({ texte: this.suite(correction) });
  }

  /** Ce que devient la carte, annoncé après la réponse */
  private suite(c: Correction): string {
    if (c.revient)
      return c.evaluation === 'presque' ? 'Elle reviendra en fin de séance.' : 'Elle reviendra un peu plus loin.';
    if (c.boite !== null) return `Carte rangée en boîte ${c.boite}.`;
    return '';
  }

  /** Réviser : l'état est gardé après chaque réponse, pour ne rien perdre si l'élève ferme l'application */
  private async apresReponse(): Promise<void> {
    if (this.seance?.mode === 'reviser') await this.ecrireEtat(this.seance.etat());
  }

  private async terminer(): Promise<void> {
    const seance = this.seance;
    if (!seance) return;
    this.arreterChrono();
    this.raccourcis.clear();
    const bilan = seance.bilan();
    const secondes = Math.max(0, Math.round((this.services.maintenant().getTime() - this.debut) / 1000));
    if (seance.mode === 'reviser' && bilan.reponses > 0) await this.ecrireEtat(seance.etat());
    const envoi =
      bilan.reponses > 0 || seance.mode === 'decouvrir'
        ? await this.services.enregistrer(
            { ...seance.resultat(), details: { ...seance.resultat().details, duree: secondes } },
            this.pseudo || null,
          )
        : null;

    const aRevoir = bilan.aRevoir.slice(0, 50).map((cle) => {
      const carte = this.paquet.cartes.find((c) => c.id === cle.replace(/~v$/, ''));
      const face = cle.endsWith('~v') ? carte?.verso : carte?.recto;
      return el('li', { texte: face ? texteBrut(face.texte) || face.image?.alternative || 'Carte sans texte' : cle });
    });
    const titreBilan = el('h1', { tabindex: '-1', texte: bilan.termine ? 'Séance terminée' : 'Séance arrêtée' });
    const lignes: string[] = [];
    if (seance.mode === 'decouvrir') lignes.push(`${pluriel(bilan.vues, 'carte vue', 'cartes vues')}.`);
    else {
      lignes.push(`${pluriel(bilan.vues, 'carte')} en ${duree(secondes)}.`);
      if (seance.mode === 'defi') lignes.push(`Score : ${bilan.score} sur ${bilan.scoreMax}.`);
      lignes.push(
        `${pluriel(bilan.suesDuPremierCoup, 'carte sue', 'cartes sues')} du premier coup, ${pluriel(bilan.presque, 'presque', 'presque')}, ${pluriel(bilan.ratees, 'ratée', 'ratées')}.`,
      );
      if (seance.mode === 'reviser' && (bilan.montees > 0 || bilan.descendues > 0)) {
        lignes.push(
          `${pluriel(bilan.montees, 'carte montée', 'cartes montées')} d’une boîte, ${pluriel(bilan.descendues, 'redescendue', 'redescendues')} en boîte 1.`,
        );
      }
    }
    const envoiTexte =
      envoi === 'envoye'
        ? 'Résultat envoyé à votre enseignant.'
        : envoi === 'garde'
          ? 'Résultat gardé sur l’appareil : il sera envoyé au retour du réseau.'
          : envoi === 'echec'
            ? 'Le résultat n’a pas pu être envoyé.'
            : envoi === 'apercu'
              ? 'Aperçu : le résultat n’est pas envoyé.'
              : '';

    this.afficher(
      el(
        'div',
        { class: 'bilan' },
        titreBilan,
        el('ul', { class: 'chiffres' }, ...lignes.map((l) => el('li', { texte: l }))),
        seance.mode === 'reviser' ? this.boites(bilan.boites) : null,
        aRevoir.length > 0
          ? el('div', {}, el('h2', { texte: 'Cartes à revoir' }), el('ul', { class: 'a-revoir' }, ...aRevoir))
          : null,
        el(
          'div',
          { class: 'actions' },
          seance.mode === 'reviser' && this.paquet.reglages.modes.reviser
            ? bouton('Encore une séance', () => void this.commencer('reviser'), { classe: 'principal' })
            : null,
          seance.mode === 'defi'
            ? bouton('Rejouer le défi', () => void this.commencer('defi'), { classe: 'principal' })
            : null,
          bouton('Retour à l’accueil', () => void this.accueil()),
        ),
        envoiTexte ? el('p', { class: 'discret', texte: envoiTexte }) : null,
        this.statut,
      ),
    );
    focaliser(titreBilan);
  }

  /** Répartition des cartes dans les boîtes, en tableau (lisible au lecteur d'écran) avec des barres */
  private boites(boites: number[]): HTMLElement {
    const total = Math.max(
      1,
      boites.reduce((a, b) => a + b, 0),
    );
    const noms = ['Nouvelles', 'Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4', 'Boîte 5'];
    return el(
      'div',
      { class: 'boites' },
      el('h2', { texte: 'Vos boîtes' }),
      el('p', { class: 'discret', texte: 'Plus une carte est dans une boîte haute, plus elle revient rarement.' }),
      el(
        'table',
        {},
        el('caption', { class: 'visuellement-cache', texte: 'Cartes par boîte' }),
        el(
          'thead',
          {},
          el('tr', {}, el('th', { scope: 'col', texte: 'Boîte' }), el('th', { scope: 'col', texte: 'Cartes' })),
        ),
        el(
          'tbody',
          {},
          ...boites.map((n, i) => {
            const barre = el('span', { class: 'barre-boite', 'aria-hidden': 'true' });
            barre.style.setProperty('width', `${Math.round((n / total) * 100)}%`);
            return el(
              'tr',
              {},
              el('th', { scope: 'row', texte: noms[i] }),
              el('td', {}, el('span', { texte: String(n) }), barre),
            );
          }),
        ),
      ),
    );
  }

  /* Chronomètre du défi : affiché seulement, jamais une limite ; désactivable à l'accueil */

  private lancerChrono(): void {
    this.arreterChrono();
    this.minuterie = window.setInterval(() => this.majChrono(), 1000);
  }

  private majChrono(): void {
    const zone = this.racine.querySelector('.chrono');
    if (!zone || this.minuterie === null) return;
    zone.textContent = `Temps : ${duree(Math.round((this.services.maintenant().getTime() - this.debut) / 1000))}`;
  }

  private arreterChrono(): void {
    if (this.minuterie !== null) window.clearInterval(this.minuterie);
    this.minuterie = null;
  }

  /* Affichage */

  private afficher(contenu: HTMLElement, focus = true): void {
    this.racine.replaceChildren(contenu);
    if (focus) focaliser(contenu.querySelector<HTMLElement>('h1'));
  }

  private annoncer(message: string): void {
    this.statut.textContent = message;
  }
}
