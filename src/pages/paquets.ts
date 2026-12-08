import type { Projet } from '@pegase/extension-sdk';
import { accentLisible } from '../commun/couleur.js';
import { bouton, cache, el, focaliser, icone } from '../commun/dom.js';
import { date, demarrer, expliquer, p, principal } from '../commun/pegase.js';
import { etatPublication } from '../commun/publication.js';
import { demonstrations as demonstrationsDisponibles } from '../demo/paquets.js';
import {
  COULEUR_DEFAUT,
  copierPaquet,
  LIMITES,
  normaliser,
  nouveauPaquet,
  resume,
  titreDeCopie,
  type Paquet,
} from '../format/index.js';

/**
 * Mes paquets (carte « Cartes mémoire » du tableau de bord), comme « Mes parcours » du jeu de piste : création d'un
 * paquet, paquets de démonstration, recherche par titre, vue cartes ou vue liste (préférence gardée), état de
 * publication et du catalogue, actions (modifier, résultats, copier, supprimer). La suppression est confirmée par la
 * page hôte du Core.
 */
await demarrer();
p.titre('Cartes mémoire : mes paquets');

let projets: Projet<Paquet>[] = [];
const statut = el('p', { class: 'statut', role: 'status' });
const resultats = el('div', { class: 'paquets-resultats' });
const titre = el('h1', { tabindex: '-1', texte: 'Mes paquets' });

function annoncer(message: string, erreur = false): void {
  statut.textContent = message;
  statut.classList.toggle('alerte', erreur);
}

async function charger(): Promise<void> {
  try {
    projets = await p.projets.lister<Paquet>();
    projets.sort((a, b) => b.modifie.localeCompare(a.modifie));
  } catch (erreur) {
    annoncer(expliquer(erreur), true);
  }
  afficher();
}

async function copier(projet: Projet<Paquet>): Promise<void> {
  try {
    const copie = await p.projets.creer<Paquet>({
      titre: titreDeCopie(projet.titre),
      contenu: copierPaquet(projet.contenu),
    });
    annoncer(`Paquet copié : « ${copie.titre} ».`);
    await charger();
  } catch (erreur) {
    annoncer(expliquer(erreur), true);
  }
}

async function supprimer(projet: Projet<Paquet>): Promise<void> {
  try {
    await p.projets.supprimer(projet.id); // le Core demande confirmation
    annoncer(`Paquet « ${projet.titre} » supprimé. Ses images et ses sons restent dans votre médiathèque.`);
    await charger();
    focaliser(titre);
  } catch (erreur) {
    annoncer(expliquer(erreur), true);
  }
}

/* Liste : vue cartes (grille) ou vue liste (fil de pastilles reliées), recherche par titre, comme « Mes parcours » du
   jeu de piste */

type Vue = 'cartes' | 'liste';
let vue: Vue = 'cartes';
let recherche = '';

/** Préférence de l'auteur, gardée dans son stockage privé (cartes si le stockage ne répond pas) */
async function lireVue(): Promise<Vue> {
  try {
    const { documents } = await p.stockage.collection<{ vue?: Vue }>('preferences').lister();
    return documents.find((d) => d.cle === 'paquets')?.valeur.vue === 'liste' ? 'liste' : 'cartes';
  } catch {
    return 'cartes';
  }
}
function ecrireVue(valeur: Vue): void {
  p.stockage
    .collection<{ vue: Vue }>('preferences')
    .ecrire('paquets', { vue: valeur })
    .catch(() => undefined);
}

/** Texte comparé sans casse ni accents */
const simplifier = (texte: string): string => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Couverture aux couleurs du paquet, décorative : le titre suit */
function couverture(contenu: Paquet, cartes: number, classe: string): HTMLElement {
  const cadre = el(
    'div',
    { class: classe, 'aria-hidden': 'true' },
    icone('cartes'),
    classe === 'couverture'
      ? el('span', { class: 'nombre-couverture', texte: `${cartes} carte${cartes > 1 ? 's' : ''}` })
      : null,
  );
  cadre.style.setProperty('--couleur-paquet', accentLisible(contenu.reglages.couleur, COULEUR_DEFAUT));
  return cadre;
}

function actions(projet: Projet<Paquet>): HTMLElement {
  const titrePaquet = projet.titre || 'Paquet sans titre';
  const action = (texte: string, nom: string, faire: () => void, classe = ''): HTMLButtonElement => {
    const b = el(
      'button',
      { type: 'button', class: `action ${classe}`.trim(), title: texte },
      icone(nom),
      cache(`${texte} « ${titrePaquet} »`),
    );
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      faire();
    });
    return b;
  };
  return el(
    'div',
    { class: 'actions-paquet' },
    action('Modifier', 'modifier', () => p.naviguer('edition', projet.id)),
    projet.publication ? action('Résultats', 'resultats', () => p.naviguer('resultats', projet.id)) : null,
    action('Copier', 'copier', () => void copier(projet)),
    action('Supprimer', 'supprimer', () => void supprimer(projet), 'danger'),
  );
}

/** Carte ou ligne d'un paquet : même contenu, présenté par la vue */
function element(projet: Projet<Paquet>): HTMLLIElement {
  const contenu = normaliser(projet.contenu);
  const titrePaquet = projet.titre || 'Paquet sans titre';
  const ouvrir = el('button', { type: 'button', class: 'lien nom-paquet', texte: titrePaquet });
  ouvrir.addEventListener('click', () => p.naviguer('edition', projet.id));
  const pub = projet.publication;
  const enLigne = Boolean(pub && !pub.retrait);
  const etat = etatPublication(pub, projet.modifie);
  const { cartes, themes } = resume(contenu);
  const pastilles = el(
    'div',
    { class: 'pastilles-etat' },
    el('span', {
      class: `pastille-etat ${pub ? (enLigne ? 'publie' : 'retire') : 'brouillon'}`,
      texte: pub ? (enLigne ? 'Publié' : 'Retiré') : 'Brouillon',
    }),
    enLigne && pub?.au_catalogue
      ? el('span', { class: 'pastille-etat pastille-catalogue', texte: 'Au catalogue' })
      : null,
  );
  const ligne = el(
    'li',
    { class: 'paquet' },
    couverture(contenu, cartes, vue === 'cartes' ? 'couverture' : 'pastille'),
    el(
      'div',
      { class: 'corps-paquet' },
      pub ? el('p', { class: 'code-paquet', texte: `${pub.code} · v${pub.version}` }) : null,
      el('h3', { class: 'titre-paquet' }, ouvrir),
      el('p', {
        class: 'meta-paquet',
        texte: `${cartes} carte${cartes > 1 ? 's' : ''}${themes ? ` · ${themes} thème${themes > 1 ? 's' : ''}` : ''} · modifié le ${date(projet.modifie)}`,
      }),
      enLigne && etat.detail === 'modifié depuis : à republier'
        ? el('p', { class: 'etat-paquet', texte: 'Modifié depuis la publication : à republier' })
        : null,
      vue === 'liste' ? pastilles : null,
    ),
    vue === 'cartes' ? pastilles : null,
    actions(projet),
  );
  // souris : toute la carte ouvre le paquet ; clavier : le titre, qui est un bouton
  ligne.addEventListener('click', (ev) => {
    if (!(ev.target as HTMLElement).closest('button')) p.naviguer('edition', projet.id);
  });
  return ligne;
}

const champRecherche = el('input', {
  id: 'recherche-paquets',
  type: 'search',
  autocomplete: 'off',
  placeholder: 'Titre du paquet',
});
champRecherche.addEventListener('input', () => {
  recherche = champRecherche.value;
  afficher();
});
const boutonsVue = (['cartes', 'liste'] as Vue[]).map((v) => {
  const b = el(
    'button',
    { type: 'button', class: 'bouton-vue' },
    icone(v === 'cartes' ? 'grille' : 'liste'),
    v === 'cartes' ? 'Cartes' : 'Liste',
  );
  b.addEventListener('click', () => {
    if (vue === v) return;
    vue = v;
    ecrireVue(v);
    afficher();
  });
  return b;
});
const barrePaquets = el(
  'div',
  { class: 'barre-paquets' },
  el(
    'div',
    { class: 'recherche-paquets' },
    el('label', { for: 'recherche-paquets' }, icone('rechercher'), 'Rechercher'),
    champRecherche,
  ),
  el('div', { class: 'vues', role: 'group', 'aria-label': 'Affichage des paquets' }, ...boutonsVue),
);
const titreListe = el('h2', { id: 'titre-liste', texte: 'Vos paquets' });

function afficher(): void {
  barrePaquets.hidden = projets.length === 0;
  boutonsVue.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0 ? 'cartes' : 'liste') === vue)));
  titreListe.textContent = projets.length ? `Vos paquets (${projets.length})` : 'Vos paquets';
  const cherche = simplifier(recherche.trim());
  const affiches = cherche ? projets.filter((x) => simplifier(x.titre).includes(cherche)) : projets;
  resultats.replaceChildren(
    projets.length === 0
      ? el(
          'div',
          { class: 'vide' },
          icone('cartes'),
          el('p', {
            texte:
              "Aucun paquet pour l'instant. Créez le premier avec « Nouveau paquet », ou partez d'un paquet de démonstration.",
          }),
        )
      : affiches.length === 0
        ? el('p', { class: 'aucun-resultat', texte: `Aucun paquet ne correspond à « ${recherche.trim()} ».` })
        : el(
            'ul',
            { class: vue === 'cartes' ? 'grille-paquets' : 'fil-paquets', 'aria-labelledby': 'titre-liste' },
            ...affiches.map(element),
          ),
  );
}

/* Création */

const champTitre = el('input', {
  id: 'titre-nouveau',
  type: 'text',
  maxlength: String(LIMITES.titre),
  required: true,
  autocomplete: 'off',
  'aria-describedby': 'aide-titre',
});
const erreurTitre = el('p', { id: 'erreur-titre', class: 'alerte', hidden: true });
const creation = el(
  'form',
  { class: 'creation', hidden: true, 'aria-labelledby': 'titre-creation', novalidate: true },
  el('h2', { id: 'titre-creation', texte: 'Nouveau paquet' }),
  el('label', { for: 'titre-nouveau', texte: 'Titre du paquet' }),
  el('p', {
    id: 'aide-titre',
    class: 'discret',
    texte:
      'Le titre est montré aux joueurs, par exemple « Verbes irréguliers anglais ». Vous ajouterez ensuite les cartes.',
  }),
  erreurTitre,
  el(
    'div',
    { class: 'actions' },
    champTitre,
    el('button', { type: 'submit', class: 'principal', texte: 'Créer' }),
    bouton('Annuler', () => basculerCreation(false)),
  ),
);

function basculerCreation(ouverte: boolean): void {
  creation.hidden = !ouverte;
  boutonNouveau.setAttribute('aria-expanded', String(ouverte));
  if (ouverte) focaliser(champTitre);
  else focaliser(boutonNouveau);
}

creation.addEventListener('submit', async (evenement) => {
  evenement.preventDefault();
  const valeur = champTitre.value.replace(/\s+/g, ' ').trim();
  if (!valeur) {
    erreurTitre.textContent = 'Saisissez un titre, par exemple « Capitales européennes ».';
    erreurTitre.hidden = false;
    champTitre.setAttribute('aria-invalid', 'true');
    champTitre.setAttribute('aria-describedby', 'erreur-titre aide-titre');
    focaliser(champTitre);
    return;
  }
  try {
    const projet = await p.projets.creer<Paquet>({ titre: valeur, contenu: nouveauPaquet() });
    p.naviguer('edition', projet.id);
  } catch (erreur) {
    annoncer(expliquer(erreur), true);
  }
});
champTitre.addEventListener('input', () => {
  erreurTitre.hidden = true;
  champTitre.removeAttribute('aria-invalid');
  champTitre.setAttribute('aria-describedby', 'aide-titre');
});

const boutonNouveau = bouton('Nouveau paquet', () => basculerCreation(creation.hidden), {
  classe: 'principal',
  icone: 'ajouter',
});
boutonNouveau.setAttribute('aria-expanded', 'false');
boutonNouveau.setAttribute('aria-controls', 'creation');
creation.id = 'creation';

/* Paquets de démonstration (contenu original livré avec l'extension) : une copie est créée puis ouverte */

const demonstrations = el(
  'div',
  { id: 'demonstrations', class: 'demonstrations', hidden: true },
  el('h2', { texte: 'Paquets de démonstration' }),
  el('p', {
    class: 'discret',
    texte: 'Une copie du paquet est créée dans vos paquets : modifiez-la, publiez-la, ou inspirez-vous-en.',
  }),
  el(
    'ul',
    {},
    ...demonstrationsDisponibles().map((d) =>
      el(
        'li',
        {},
        bouton(`Créer « ${d.titre} »`, () => void creerDemonstration(d.titre, d.contenu)),
        ' ',
        el('span', { class: 'discret', texte: d.description }),
      ),
    ),
  ),
);
let creationDemonstration = false;
async function creerDemonstration(titreDemo: string, contenu: Paquet): Promise<void> {
  if (creationDemonstration) return;
  creationDemonstration = true;
  try {
    const projet = await p.projets.creer<Paquet>({ titre: titreDemo, contenu });
    p.naviguer('edition', projet.id);
  } catch (erreur) {
    annoncer(expliquer(erreur), true);
  } finally {
    creationDemonstration = false;
  }
}
const boutonDemonstrations = bouton('Paquets de démonstration', () => {
  demonstrations.hidden = !demonstrations.hidden;
  boutonDemonstrations.setAttribute('aria-expanded', String(!demonstrations.hidden));
  if (!demonstrations.hidden) focaliser(demonstrations.querySelector<HTMLElement>('button'));
});
boutonDemonstrations.setAttribute('aria-expanded', 'false');
boutonDemonstrations.setAttribute('aria-controls', 'demonstrations');

principal().replaceChildren(
  el(
    'div',
    { class: 'page' },
    el('p', { class: 'surtitre', texte: 'Cartes mémoire' }),
    titre,
    el('p', {
      class: 'explication',
      texte:
        'Créez des paquets de cartes de révision : une question au recto, la réponse au verso. Une fois publié, le paquet se révise dans le lecteur de Pégase et dans PégaseLab, même sans réseau : une carte ratée revient vite, une carte sue revient de plus en plus rarement.',
    }),
    el('div', { class: 'actions barre' }, boutonNouveau, boutonDemonstrations),
    creation,
    demonstrations,
    statut,
    titreListe,
    barrePaquets,
    resultats,
  ),
);
vue = await lireVue();
await charger();
