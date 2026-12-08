import type { FicheCatalogue, ListesCatalogue, Publication, ValeurCatalogue } from '@pegase/extension-sdk';
import { el, focaliser, noeuds } from '../commun/dom.js';
import { expliquer, p } from '../commun/pegase.js';
import type { Paquet } from '../format/index.js';

/** Licence « personnelle » : son texte est alors obligatoire (Pégase 1.58.0) */
export const LICENCE_PERSONNELLE = 7;
export const MAX_FICHE = { description: 5000, motCle: 250, auteur: 100, licencePersonnelle: 5000 };

/** Problème de la fiche : champ à corriger (identifiant de l'élément) et message */
export interface ProblemeFiche {
  champ: string;
  message: string;
}

/** Contrôle de la fiche avant l'envoi au Core, qui refait les mêmes contrôles (sans DOM) */
export function verifierFiche(fiche: FicheCatalogue): ProblemeFiche[] {
  const problemes: ProblemeFiche[] = [];
  if (!fiche.description.trim())
    problemes.push({ champ: 'catalogue-description', message: 'Décrivez le paquet pour les visiteurs du catalogue.' });
  if (fiche.categories.length === 0)
    problemes.push({ champ: 'catalogue-categories', message: 'Choisissez au moins une catégorie.' });
  if (fiche.niveaux.length === 0)
    problemes.push({ champ: 'catalogue-niveaux', message: 'Choisissez au moins un niveau.' });
  if (fiche.licence < 0)
    problemes.push({ champ: 'catalogue-licence', message: 'Choisissez une licence de diffusion.' });
  if (fiche.licence === LICENCE_PERSONNELLE && !fiche.licence_personnelle.trim())
    problemes.push({ champ: 'catalogue-licence-personnelle', message: 'Écrivez le texte de votre licence.' });
  if (!fiche.cgu)
    problemes.push({ champ: 'catalogue-cgu', message: 'Acceptez les conditions générales d’utilisation.' });
  if (!fiche.propriete_intellectuelle)
    problemes.push({
      champ: 'catalogue-droits',
      message: 'Confirmez que vous avez les droits sur les textes et les médias du paquet.',
    });
  return problemes;
}

/** Texte brut d'un texte enrichi (titres, gras, italique, listes) : description proposée par défaut */
export function texteBrut(texte: string): string {
  return texte
    .split('\n')
    .map((ligne) =>
      ligne
        .replace(/^#+\s*/, '')
        .replace(/^- /, '')
        .replace(/\*\*|\*/g, '')
        .trim(),
    )
    .filter(Boolean)
    .join('\n')
    .slice(0, MAX_FICHE.description);
}

/** Fiche de départ : celle déjà enregistrée, sinon la consigne du paquet */
export function ficheInitiale(paquet: Paquet, publication: Publication | null | undefined): FicheCatalogue {
  const enregistree = publication?.fiche_catalogue;
  if (enregistree) return { ...enregistree };
  return {
    description: texteBrut(paquet.reglages.consigne),
    mot_cle: 'cartes mémoire',
    auteur: '',
    categories: [],
    niveaux: [],
    classes: [],
    licence: -1,
    licence_personnelle: '',
    cgu: false,
    propriete_intellectuelle: false,
  };
}

/** Fiches en cours de saisie, gardées d'un affichage à l'autre de l'onglet (par projet) */
const brouillons = new Map<string, FicheCatalogue>();
let listes: Promise<ListesCatalogue> | null = null;

export interface OptionsCatalogue {
  projet: string;
  paquet: Paquet;
  publication: Publication | null | undefined;
  /** enregistrement du paquet avant l'appel au Core ; faux s'il n'a pas pu se faire */
  enregistrer(): Promise<boolean>;
  /** publication à jour, après le choix de l'auteur */
  changer(publication: Publication): void;
}

/**
 * Catalogue public (Pégase 1.58.0, SDK 0.11.0) : le paquet publié est proposé au catalogue du portail et de PégaseLab
 * avec sa fiche (description, mots-clés, auteur affiché, catégories, niveaux, classes, licence, conditions acceptées),
 * sa fiche est mise à jour, ou il est retiré. Le Core demande confirmation. Rien à faire tant que le paquet n'est pas
 * publié, ou s'il est retiré.
 */
export function blocCatalogue(o: OptionsCatalogue): HTMLElement {
  const bloc = el('section', { class: 'catalogue', 'aria-labelledby': 'titre-catalogue' });
  const titre = el('h3', { id: 'titre-catalogue', texte: 'Catalogue public' });
  const pub = o.publication;
  if (!pub || pub.retrait) {
    bloc.append(
      titre,
      el('p', {
        class: 'discret',
        texte: pub
          ? 'Le paquet est retiré : publiez-le de nouveau pour le proposer au catalogue.'
          : 'Publiez le paquet pour pouvoir le proposer au catalogue de Pégase et de PégaseLab.',
      }),
    );
    return bloc;
  }
  const auCatalogue = pub.au_catalogue === true;
  const fiche = brouillons.get(o.projet) ?? ficheInitiale(o.paquet, pub);
  brouillons.set(o.projet, fiche);
  const statut = el('p', { class: 'statut', role: 'status' });
  const annoncer = (message: string, erreur = false) => {
    statut.textContent = message;
    statut.classList.toggle('alerte', erreur);
  };
  const formulaire = el('form', { class: 'fiche-catalogue', novalidate: true, 'aria-labelledby': 'titre-fiche' });
  const resume = el('div', { class: 'erreurs-fiche', tabindex: '-1', hidden: true });

  bloc.append(
    titre,
    el('p', {
      class: auCatalogue ? 'succes' : 'discret',
      texte: auCatalogue
        ? 'Le paquet est au catalogue : tout le monde peut le trouver, le réviser et le télécharger dans PégaseLab.'
        : 'Au catalogue, le paquet peut être trouvé, révisé et téléchargé par tout le monde, sur le portail et dans PégaseLab. Il devient aussi intégrable dans d’autres sites.',
    }),
    statut,
    formulaire,
  );

  // champs : texte, cases d'une liste, licence ; chaque modification est gardée dans le brouillon
  const zoneTexte = (
    id: string,
    libelle: string,
    cle: 'description' | 'mot_cle' | 'auteur' | 'licence_personnelle',
    max: number,
    aide?: string,
    lignes?: number,
  ) => {
    const champ = lignes
      ? el('textarea', { id, rows: String(lignes), maxlength: String(max) })
      : el('input', { id, type: 'text', maxlength: String(max), autocomplete: 'off' });
    champ.value = fiche[cle];
    if (aide) champ.setAttribute('aria-describedby', `${id}-aide`);
    champ.addEventListener('input', () => (fiche[cle] = champ.value));
    return el(
      'div',
      { class: 'champ' },
      el('label', { for: id, texte: libelle }),
      ...noeuds(aide && el('p', { id: `${id}-aide`, class: 'aide', texte: aide })),
      champ,
    );
  };
  const cases = (id: string, legende: string, valeurs: ValeurCatalogue[], cle: 'categories' | 'niveaux' | 'classes') =>
    el(
      'fieldset',
      { id, class: 'groupe cases-catalogue', tabindex: '-1' },
      el('legend', { texte: legende }),
      el(
        'div',
        { class: 'cases' },
        ...valeurs.map((v) => {
          const c = el('input', { type: 'checkbox', id: `${id}-${v.valeur}` });
          c.checked = fiche[cle].includes(v.valeur);
          c.addEventListener('change', () => {
            fiche[cle] = c.checked
              ? [...fiche[cle], v.valeur].sort((a, b) => a - b)
              : fiche[cle].filter((x) => x !== v.valeur);
          });
          return el('div', { class: 'case' }, c, el('label', { for: `${id}-${v.valeur}`, texte: v.libelle }));
        }),
      ),
    );
  const accord = (id: string, texte: string, cle: 'cgu' | 'propriete_intellectuelle') => {
    const c = el('input', { type: 'checkbox', id });
    c.checked = fiche[cle];
    c.addEventListener('change', () => (fiche[cle] = c.checked));
    return el('div', { class: 'champ champ-case' }, c, el('label', { for: id, texte }));
  };

  const envoyer = async (catalogue: boolean) => {
    if (catalogue) {
      const problemes = verifierFiche(fiche);
      for (const e of formulaire.querySelectorAll('[aria-invalid]')) e.removeAttribute('aria-invalid');
      if (problemes.length) {
        resume.hidden = false;
        resume.replaceChildren(
          el('p', { class: 'alerte', texte: `La fiche est incomplète (${problemes.length}) :` }),
          el(
            'ul',
            {},
            ...problemes.map((x) => {
              document.getElementById(x.champ)?.setAttribute('aria-invalid', 'true');
              const lien = el('a', { href: `#${x.champ}`, texte: x.message });
              lien.addEventListener('click', (ev) => {
                ev.preventDefault();
                const cible = document.getElementById(x.champ);
                focaliser(cible?.matches('fieldset') ? cible.querySelector<HTMLElement>('input') : cible);
              });
              return el('li', {}, lien);
            }),
          ),
        );
        focaliser(resume);
        return;
      }
    }
    resume.hidden = true;
    if (!(await o.enregistrer())) {
      annoncer("Le paquet n'est pas enregistré : réessayez dans un instant.", true);
      return;
    }
    try {
      const nouvelle = catalogue
        ? await p.projets.cataloguer(o.projet, true, {
            ...fiche,
            description: fiche.description.trim(),
            mot_cle: fiche.mot_cle.trim(),
            auteur: fiche.auteur.trim(),
            licence_personnelle: fiche.licence === LICENCE_PERSONNELLE ? fiche.licence_personnelle.trim() : '',
          })
        : await p.projets.cataloguer(o.projet, false);
      brouillons.delete(o.projet);
      o.changer(nouvelle);
      // le bloc est reconstruit par changer() : message dans le nouveau bloc
      const nouveau = document.querySelector<HTMLElement>('.catalogue .statut');
      if (nouveau)
        nouveau.textContent = catalogue
          ? auCatalogue
            ? 'Fiche du catalogue mise à jour.'
            : 'Paquet proposé au catalogue : il est visible sur le portail et dans PégaseLab.'
          : 'Paquet retiré du catalogue.';
    } catch (erreur) {
      annoncer(expliquer(erreur), true);
    }
  };

  formulaire.addEventListener('submit', (ev) => {
    ev.preventDefault();
    void envoyer(true);
  });

  formulaire.append(el('p', { class: 'discret', texte: 'Chargement de la fiche du catalogue…' }));
  listes ??= p.catalogue.listes();
  listes.catch(() => (listes = null));
  listes.then(
    (l) => {
      const licence = el('select', { id: 'catalogue-licence' });
      licence.append(
        el('option', { value: '-1', texte: 'Choisissez une licence' }),
        ...l.licences.map((v) => el('option', { value: String(v.valeur), texte: v.libelle })),
      );
      licence.value = String(fiche.licence);
      const personnelle = zoneTexte(
        'catalogue-licence-personnelle',
        'Texte de votre licence',
        'licence_personnelle',
        MAX_FICHE.licencePersonnelle,
        undefined,
        3,
      );
      personnelle.hidden = fiche.licence !== LICENCE_PERSONNELLE;
      licence.addEventListener('change', () => {
        fiche.licence = Number(licence.value);
        personnelle.hidden = fiche.licence !== LICENCE_PERSONNELLE;
      });
      const boutons = el(
        'div',
        { class: 'actions' },
        el('button', {
          type: 'submit',
          class: 'principal',
          texte: auCatalogue ? 'Mettre à jour la fiche' : 'Proposer au catalogue',
        }),
      );
      if (auCatalogue) {
        const retirer = el('button', { type: 'button', class: 'danger', texte: 'Retirer du catalogue' });
        retirer.addEventListener('click', () => void envoyer(false));
        boutons.append(retirer);
      }
      formulaire.replaceChildren(
        el('h4', { id: 'titre-fiche', texte: 'Fiche du catalogue' }),
        resume,
        zoneTexte(
          'catalogue-description',
          'Description (obligatoire)',
          'description',
          MAX_FICHE.description,
          'Ce que les élèves vont réviser, le niveau, le nombre de cartes, le public visé.',
          5,
        ),
        zoneTexte('catalogue-mots-cles', 'Mots-clés', 'mot_cle', MAX_FICHE.motCle, 'Séparés par des virgules.'),
        zoneTexte(
          'catalogue-auteur',
          'Auteur affiché',
          'auteur',
          MAX_FICHE.auteur,
          'Votre nom, celui de votre classe ou de votre établissement ; vide, aucun auteur n’est affiché.',
        ),
        cases('catalogue-categories', 'Catégories (au moins une)', l.categories, 'categories'),
        cases('catalogue-niveaux', 'Niveaux (au moins un)', l.niveaux, 'niveaux'),
        cases('catalogue-classes', 'Classes', l.classes, 'classes'),
        el(
          'div',
          { class: 'champ' },
          el('label', { for: 'catalogue-licence', texte: 'Licence de diffusion (obligatoire)' }),
          licence,
        ),
        personnelle,
        accord('catalogue-cgu', 'J’accepte les conditions générales d’utilisation de Pégase.', 'cgu'),
        accord(
          'catalogue-droits',
          'J’ai les droits sur les textes, les images et les sons de ce paquet.',
          'propriete_intellectuelle',
        ),
        boutons,
      );
    },
    (erreur: unknown) => {
      formulaire.replaceChildren(
        el('p', {
          class: 'alerte',
          texte: `La fiche du catalogue n’a pas pu être chargée (${expliquer(erreur)}). Le catalogue demande Pégase 1.58.0 ou suivant.`,
        }),
      );
    },
  );
  return bloc;
}
