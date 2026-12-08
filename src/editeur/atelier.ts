import { ErreurPegase, type Fichier, type Projet } from '@pegase/extension-sdk';
import { expliquer, p } from '../commun/pegase.js';
import { Identifiants, LIMITES, taille, type Carte, type Paquet } from '../format/index.js';

/**
 * État de l'éditeur d'un paquet : projet, contenu, enregistrement automatique (délai, conflit, espace plein), fichiers
 * déposés. Les vues modifient `paquet` puis appellent modifie().
 */

export type EtatEnregistrement = 'enregistre' | 'attente' | 'encours' | 'erreur' | 'conflit' | 'tropGros' | 'plein';
export type NatureMedia = 'image' | 'audio';

export class Atelier {
  readonly ids: Identifiants;
  private minuterie: ReturnType<typeof setTimeout> | null = null;
  private enCours: Promise<void> | null = null;
  private aRefaire = false;
  private etat: EtatEnregistrement = 'enregistre';
  private message = '';
  private readonly ecouteurs = new Set<(etat: EtatEnregistrement, message: string) => void>();
  private fichiers: Fichier[] | null = null;
  private chargementFichiers: Promise<Fichier[]> | null = null;
  private readonly adresses = new Map<string, Promise<string>>();

  constructor(
    public projet: Projet<Paquet>,
    readonly paquet: Paquet,
    private readonly delai = 800,
  ) {
    this.ids = new Identifiants(new Set([...paquet.cartes.map((c) => c.id), ...paquet.themes.map((t) => t.id)]));
  }

  /* Enregistrement */

  get etatEnregistrement(): EtatEnregistrement {
    return this.etat;
  }

  surEnregistrement(ecouteur: (etat: EtatEnregistrement, message: string) => void): void {
    this.ecouteurs.add(ecouteur);
    ecouteur(this.etat, this.message);
  }

  private changer(etat: EtatEnregistrement, message = ''): void {
    this.etat = etat;
    this.message = message;
    for (const ecouteur of this.ecouteurs) ecouteur(etat, message);
  }

  /** Contenu modifié : enregistrement après le délai, repoussé à chaque nouvelle modification */
  modifie(): void {
    if (this.etat === 'conflit') return;
    if (this.minuterie !== null) clearTimeout(this.minuterie);
    this.changer('attente');
    this.minuterie = setTimeout(() => void this.enregistrer(), this.delai);
  }

  /** Enregistrement immédiat de ce qui attend (avant de quitter la page ou d'ouvrir l'aperçu) */
  async enregistrer(): Promise<boolean> {
    if (this.minuterie !== null) {
      clearTimeout(this.minuterie);
      this.minuterie = null;
    }
    if (this.etat === 'conflit') return false;
    if (this.enCours) {
      this.aRefaire = true;
      await this.enCours;
      return this.etat === 'enregistre';
    }
    if (this.etat === 'enregistre') return true;
    this.enCours = this.ecrire();
    await this.enCours;
    this.enCours = null;
    const apres = this.etat as EtatEnregistrement;
    if (this.aRefaire && apres !== 'conflit') {
      this.aRefaire = false;
      this.changer('attente');
      return this.enregistrer();
    }
    return apres === 'enregistre';
  }

  private async ecrire(): Promise<void> {
    if (taille(this.paquet) > LIMITES.contenu) {
      this.changer('tropGros', 'Le paquet dépasse 1 Mio : découpez-le en plusieurs paquets.');
      return;
    }
    this.changer('encours');
    try {
      const { publication } = this.projet;
      this.projet = await p.projets.modifier<Paquet>(this.projet.id, {
        titre: this.projet.titre,
        contenu: this.paquet,
        version: this.projet.version,
      });
      // le Core ne renvoie pas toujours la publication avec le projet modifié
      this.projet.publication ??= publication;
      this.changer('enregistre');
    } catch (erreur) {
      if (erreur instanceof ErreurPegase && erreur.code === 'conflit') this.changer('conflit', expliquer(erreur));
      else if (erreur instanceof ErreurPegase && erreur.code === 'quota_depasse')
        this.changer('plein', expliquer(erreur));
      else this.changer('erreur', expliquer(erreur));
    }
  }

  renommer(titre: string): void {
    this.projet.titre = titre;
    this.modifie();
  }

  /* Cartes */

  nouvelleCarte(recto = '', verso = '', theme: string | null = null): Carte {
    return {
      id: this.ids.nouveau('c'),
      theme,
      type: null,
      recto: { texte: recto, image: null, son: null },
      verso: { texte: verso, image: null, son: null },
      acceptees: [],
      propositions: [],
      plus: null,
    };
  }

  /* Fichiers */

  /** Fichiers déposés par l'auteur (chargés une fois, puis tenus à jour) */
  async listerFichiers(): Promise<Fichier[]> {
    if (this.fichiers) return this.fichiers;
    this.chargementFichiers ??= p.fichiers.lister().then(
      (liste) => (this.fichiers = liste),
      (erreur: unknown) => {
        this.chargementFichiers = null;
        throw erreur;
      },
    );
    return this.chargementFichiers;
  }

  async deposer(fichier: Blob, progression?: (envoye: number, total: number) => void): Promise<Fichier> {
    const depose = await p.fichiers.deposer(fichier, { progression });
    const liste = await this.listerFichiers().catch(() => [] as Fichier[]);
    this.fichiers = [depose, ...liste.filter((f) => f.id !== depose.id)];
    return depose;
  }

  adresse(id: string): Promise<string> {
    if (!this.adresses.has(id)) {
      const promesse = p.fichiers.adresse(id);
      promesse.catch(() => this.adresses.delete(id));
      this.adresses.set(id, promesse);
    }
    return this.adresses.get(id) as Promise<string>;
  }
}

/** Nature d'un fichier déposé (image ou son), null pour une vidéo ou une police */
export function natureDe(f: Fichier): NatureMedia | null {
  const nature = f.nature ?? (f.type.startsWith('audio/') ? 'audio' : f.type.startsWith('image/') ? 'image' : null);
  return nature === 'image' || nature === 'audio' ? nature : null;
}

/** Description courte d'un fichier pour les listes : nom ou dimensions, taille */
export function decrireFichier(f: Fichier): string {
  const poids =
    f.taille >= 1024 * 1024
      ? `${(f.taille / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
      : `${Math.max(1, Math.round(f.taille / 1024))} Ko`;
  const quoi =
    natureDe(f) === 'audio'
      ? `Son${f.nom ? ` « ${f.nom} »` : ''}`
      : `Image ${f.largeur ?? '?'} × ${f.hauteur ?? '?'}${f.nom ? ` « ${f.nom} »` : ''}`;
  return `${quoi} (${poids})`;
}
