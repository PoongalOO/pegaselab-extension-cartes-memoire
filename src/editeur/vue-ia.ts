import { bouton, el, focaliser, remplacer } from '../commun/dom.js';
import { expliquer, p } from '../commun/pegase.js';
import { LIMITES, type TypeCarte } from '../format/index.js';
import type { Atelier } from './atelier.js';
import type { Navigation } from './cartes.js';
import { champChoix, champNombre, champTexte, titreVue } from './champs.js';
import { demande, lirePropositions, NOMBRE, TEXTE_MAXIMUM, type Proposition } from './ia.js';

/**
 * Proposer avec l'IA : l'auteur colle un texte de cours, l'IA réglée dans Mon compte propose des cartes, l'auteur les
 * relit, les corrige et coche celles à garder ; rien n'entre dans le paquet sans être coché. Vue montrée seulement si
 * la permission ia:completer est accordée et qu'une IA est réglée.
 */

/** Saisie de la vue, gardée quand l'auteur passe à une autre vue de l'éditeur */
const brouillon = { texte: '', nombre: NOMBRE.defaut as number, type: 'classique' as TypeCarte, public: '', theme: '' };

export function vueIA(atelier: Atelier, nav: Navigation, fournisseur: string): HTMLElement {
  const paquet = atelier.paquet;
  const statut = el('p', { class: 'statut', role: 'status' });
  const resultat = el('div', { class: 'propositions-ia' });
  let enCours = false;

  const proposer = bouton('Proposer des cartes', () => void lancer(), { classe: 'principal' });
  proposer.id = 'ia-proposer';

  async function lancer(): Promise<void> {
    if (enCours) return;
    const texte = brouillon.texte.trim();
    if (texte.length < 40) {
      statut.textContent = 'Collez d’abord un texte de cours (quelques phrases au moins).';
      focaliser(document.getElementById('ia-texte'));
      return;
    }
    enCours = true;
    proposer.disabled = true;
    vue.setAttribute('aria-busy', 'true');
    statut.textContent = `L’IA prépare les cartes (${fournisseur}) : cela peut prendre une ou deux minutes…`;
    remplacer(resultat);
    try {
      const reponse = await p.ia.completer(demande({ ...brouillon, texte }));
      const { propositions, ecartees } = lirePropositions(
        reponse,
        paquet,
        Math.min(brouillon.nombre, LIMITES.cartes - paquet.cartes.length),
      );
      if (propositions.length === 0) {
        statut.textContent =
          'L’IA n’a proposé aucune carte utilisable : essayez avec un autre texte, ou plus de cartes.';
      } else {
        statut.textContent = `${propositions.length} carte(s) proposée(s)${ecartees ? ` (${ecartees} écartée(s), incomplètes)` : ''} : relisez-les et cochez celles à garder.`;
        afficher(propositions);
      }
    } catch (erreur) {
      statut.textContent =
        erreur instanceof Error && erreur.message === 'format'
          ? 'L’IA a répondu dans un format inattendu : réessayez, ou raccourcissez le texte.'
          : `Aucune carte proposée : ${expliquer(erreur)}`;
    } finally {
      enCours = false;
      proposer.disabled = false;
      vue.removeAttribute('aria-busy');
    }
  }

  function afficher(propositions: Proposition[]): void {
    const cochees = new Set<number>();
    const ajouter = bouton(
      'Ajouter les cartes cochées',
      () => {
        const choisies = propositions.filter((_, i) => cochees.has(i));
        if (choisies.length === 0) return;
        const place = LIMITES.cartes - paquet.cartes.length;
        const theme = brouillon.theme && paquet.themes.some((t) => t.id === brouillon.theme) ? brouillon.theme : null;
        for (const x of choisies.slice(0, place)) {
          const carte = atelier.nouvelleCarte(x.recto, x.verso, theme);
          if (brouillon.type !== paquet.reglages.type) carte.type = brouillon.type;
          if (brouillon.type === 'saisie')
            carte.acceptees = x.acceptees.length ? x.acceptees : [x.verso.slice(0, LIMITES.reponse)];
          paquet.cartes.push(carte);
        }
        atelier.modifie();
        nav.maj();
        remplacer(resultat);
        statut.textContent = `${Math.min(choisies.length, place)} carte(s) ajoutée(s) au paquet, qui en compte ${paquet.cartes.length}.`;
        focaliser(document.getElementById('ia-proposer'));
      },
      { classe: 'principal' },
    );
    const majAjouter = (): void => {
      ajouter.disabled = cochees.size === 0;
      ajouter.replaceChildren(
        cochees.size ? `Ajouter les ${cochees.size} carte(s) cochée(s)` : 'Ajouter les cartes cochées',
      );
    };
    const cases: HTMLInputElement[] = [];
    const lignes = propositions.map((x, i) => {
      const caseGarder = el('input', { type: 'checkbox', id: `ia-garder-${i}` });
      caseGarder.addEventListener('change', () => {
        if (caseGarder.checked) cochees.add(i);
        else cochees.delete(i);
        majAjouter();
      });
      cases.push(caseGarder);
      const champ = (cote: 'recto' | 'verso'): HTMLElement => {
        const id = `ia-${cote}-${i}`;
        const zone = el('textarea', { id, rows: '2', maxlength: String(LIMITES.face) });
        zone.value = x[cote];
        zone.addEventListener('input', () => (x[cote] = zone.value.trim()));
        return el(
          'div',
          { class: 'champ' },
          el('label', { for: id, texte: cote === 'recto' ? 'Recto' : 'Verso' }),
          zone,
        );
      };
      return el(
        'fieldset',
        { class: 'proposition-ia' },
        el('legend', { texte: `Carte proposée ${i + 1}` }),
        el(
          'div',
          { class: 'champ case' },
          caseGarder,
          el('label', { for: caseGarder.id, texte: 'Garder cette carte' }),
          x.doublon ? el('span', { class: 'badge alerte', texte: 'recto déjà dans le paquet' }) : null,
        ),
        el('div', { class: 'grille-deux' }, champ('recto'), champ('verso')),
        brouillon.type === 'saisie' && x.acceptees.length
          ? el('p', { class: 'discret', texte: `Réponses acceptées : ${x.acceptees.join(' | ')}` })
          : null,
      );
    });
    const tout = (oui: boolean): void => {
      cases.forEach((c, i) => {
        c.checked = oui;
        if (oui) cochees.add(i);
        else cochees.delete(i);
      });
      majAjouter();
    };
    majAjouter();
    const titre = el('h3', { id: 'titre-propositions', tabindex: '-1', texte: 'Cartes proposées' });
    remplacer(
      resultat,
      titre,
      el('p', {
        class: 'aide discret',
        texte:
          'Vérifiez chaque carte : l’IA peut se tromper. Corrigez le recto ou le verso si besoin, puis cochez les cartes à garder.',
      }),
      el(
        'div',
        { class: 'actions' },
        bouton('Tout cocher', () => tout(true)),
        bouton('Tout décocher', () => tout(false)),
      ),
      ...lignes,
      el('div', { class: 'actions' }, ajouter),
    );
    focaliser(titre);
  }

  const vue = el(
    'div',
    { class: 'vue' },
    titreVue('Proposer avec l’IA'),
    el('p', {
      class: 'explication',
      texte:
        'Collez un texte de cours : l’IA propose des cartes, que vous relisez avant de les ajouter. Aucune carte n’entre dans le paquet sans être cochée.',
    }),
    el('p', {
      id: 'ia-mention',
      class: 'information',
      texte: `Votre texte est envoyé à ${fournisseur}, réglé dans Mon compte. N’y mettez pas de données personnelles d’élèves.`,
    }),
    champTexte({
      libelle: 'Texte de cours',
      id: 'ia-texte',
      valeur: brouillon.texte,
      max: TEXTE_MAXIMUM,
      lignes: 10,
      aide: 'Une leçon, un résumé, un extrait de manuel dont vous avez les droits.',
      surSaisie: (v) => (brouillon.texte = v),
    }),
    el(
      'div',
      { class: 'grille-deux' },
      champNombre({
        libelle: 'Nombre de cartes, au plus',
        valeur: brouillon.nombre,
        min: NOMBRE.min,
        max: NOMBRE.max,
        surChange: (n) => (brouillon.nombre = n),
      }),
      champChoix({
        libelle: 'Type des cartes',
        valeur: brouillon.type,
        options: [
          ['classique', 'Classique : l’élève dit s’il savait'],
          ['saisie', 'À saisir : réponses courtes'],
          ['choix', 'À choix : réponses de même nature'],
        ],
        surChange: (v) => (brouillon.type = v),
      }),
      champTexte({
        libelle: 'Niveau ou public (facultatif)',
        valeur: brouillon.public,
        max: 200,
        aide: 'Par exemple « élèves de 4e » ou « formation d’adultes ».',
        surSaisie: (v) => (brouillon.public = v),
      }),
      paquet.themes.length
        ? champChoix({
            libelle: 'Thème des cartes ajoutées',
            valeur: brouillon.theme,
            options: [['', 'Sans thème'], ...paquet.themes.map((t): [string, string] => [t.id, t.nom])],
            surChange: (v) => (brouillon.theme = v),
          })
        : el('span', { hidden: true }),
    ),
    el('div', { class: 'actions' }, proposer),
    statut,
    resultat,
  );
  return vue;
}
