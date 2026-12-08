import type { Projet } from '@pegase/extension-sdk';
import { bouton, el, focaliser, icone } from '../commun/dom.js';
import { demarrer, expliquer, p, principal } from '../commun/pegase.js';
import { Atelier, type EtatEnregistrement } from '../editeur/atelier.js';
import { vueCarte, vueCartes } from '../editeur/cartes.js';
import { vueEchange } from '../editeur/echange.js';
import { vueGeneral, vueRevision } from '../editeur/reglages.js';
import { vueThemes } from '../editeur/themes.js';
import { bloquants, vuePublier, type NavigationPublication } from '../editeur/verification.js';
import { vueIA } from '../editeur/vue-ia.js';
import { normaliser, type Paquet } from '../format/index.js';

/**
 * Éditeur d'un paquet (paramètre d'adresse : identifiant du projet), organisé comme l'éditeur du jeu de piste : bandeau
 * (titre, code, enregistrement, Mes paquets, Aperçu, Publier), menu à gauche (Cartes, Général, Thèmes, Importer et
 * exporter, Révision, Vérifier et publier), vue à droite. Chaque modification est enregistrée automatiquement.
 */
const contexte = await demarrer();
const zone = principal();

let projet: Projet<Paquet>;
try {
  projet = await p.projets.lire<Paquet>(String(contexte.parametre ?? ''));
} catch (erreur) {
  zone.replaceChildren(
    el(
      'div',
      { class: 'page' },
      bouton('Mes paquets', () => p.naviguer('paquets'), { classe: 'clair', icone: 'retour' }),
      el('h1', { texte: "Édition d'un paquet" }),
      el('p', { class: 'alerte', texte: expliquer(erreur) }),
    ),
  );
  throw erreur;
}
const atelier = new Atelier(projet, normaliser(projet.contenu));
const paquet = atelier.paquet;
p.titre(`Cartes mémoire : ${projet.titre}`);

/* Bandeau : titre, code, état de l'enregistrement, Mes paquets, Aperçu */

const titre = el('h1', { texte: projet.titre });
const etatVisible = el('span', { class: 'etat-enregistrement', 'aria-hidden': 'true' });
// annonces aux lecteurs d'écran : seulement les problèmes, pas « enregistrement… » à chaque frappe
const etatAnnonce = el('span', { class: 'visuellement-cache', role: 'status' });
const recharger = bouton('Recharger', () => p.naviguer('edition', atelier.projet.id), { classe: 'petit' });
recharger.hidden = true;
const LIBELLES_ETAT: Record<EtatEnregistrement, string> = {
  enregistre: 'Enregistré',
  attente: 'Modifications en attente…',
  encours: 'Enregistrement…',
  erreur: 'Non enregistré',
  conflit: 'Non enregistré',
  tropGros: 'Non enregistré',
  plein: 'Non enregistré : espace plein',
};
let nouvelEssai: ReturnType<typeof setTimeout> | null = null;
const messagePlein = el('p', {});
const alertePlein = el(
  'div',
  { class: 'alerte-plein', hidden: true },
  el('p', {
    class: 'titre-alerte',
    texte: 'Vos dernières modifications ne sont pas enregistrées : ne quittez pas la page.',
  }),
  messagePlein,
  bouton('Réessayer', () => atelier.modifie(), { classe: 'petit' }),
);
atelier.surEnregistrement((etat, message) => {
  alertePlein.hidden = etat !== 'plein';
  if (etat === 'plein') messagePlein.textContent = message;
  etatVisible.textContent = message && etat !== 'plein' ? `${LIBELLES_ETAT[etat]} : ${message}` : LIBELLES_ETAT[etat];
  etatVisible.className = `etat-enregistrement etat-${etat}`;
  if (etat === 'enregistre' || etat === 'erreur' || etat === 'conflit' || etat === 'tropGros' || etat === 'plein') {
    etatAnnonce.textContent = message ? `${LIBELLES_ETAT[etat]} : ${message}` : '';
  }
  recharger.hidden = etat !== 'conflit';
  if (etat === 'erreur' && nouvelEssai === null) {
    nouvelEssai = setTimeout(() => {
      nouvelEssai = null;
      if (atelier.etatEnregistrement === 'erreur') atelier.modifie();
    }, 5000);
  }
});

async function quitter(action: () => void): Promise<void> {
  if (await atelier.enregistrer()) action();
  else etatAnnonce.textContent = "Le paquet n'est pas enregistré : réessayez dans un instant, ou rechargez la page.";
}

const codeParcours = el('p', { class: 'code-editeur' });
function majCode(): void {
  const pub = atelier.projet.publication;
  codeParcours.replaceChildren(
    ...(pub && !pub.retrait
      ? [
          'Code du parcours : ',
          el('strong', { texte: pub.code }),
          el('span', { class: 'version-editeur', texte: `Version ${pub.version}` }),
        ]
      : pub
        ? [`Retiré · code ${pub.code}`]
        : ['Brouillon : pas encore publié']),
  );
}
majCode();

/* Menu et vues */

type Vue = 'cartes' | 'general' | 'themes' | 'echange' | 'ia' | 'revision' | 'publier';
const VUES: [Vue, () => string, string][] = [
  ['cartes', () => `Cartes (${paquet.cartes.length})`, 'cartes'],
  ['general', () => 'Général', 'general'],
  ['themes', () => `Thèmes (${paquet.themes.length})`, 'themes'],
  ['echange', () => 'Importer et exporter', 'importer'],
  ['ia', () => 'Proposer avec l’IA', 'ia'],
  ['revision', () => 'Révision', 'revision'],
  [
    'publier',
    () => {
      const n = bloquants(atelier);
      return n ? `Vérifier et publier (${n} à corriger)` : 'Vérifier et publier';
    },
    'verifier',
  ],
];
let vueOuverte: Vue = 'cartes';
// IA réglée dans Mon compte et permission ia:completer accordée : sinon, la vue « Proposer avec l'IA » reste cachée
let fournisseurIA = '';
let carteOuverte: string | null = null;
const contenu = el('div', { class: 'contenu-vue' });
const boutons = new Map<Vue, HTMLButtonElement>();
const menu = el(
  'nav',
  { class: 'menu-editeur', 'aria-label': "Parties de l'éditeur" },
  el(
    'ul',
    {},
    ...VUES.map(([id, libelle, nomIcone]) => {
      const b = el(
        'button',
        { type: 'button', class: 'onglet', id: `onglet-${id}` },
        icone(nomIcone),
        el('span', { texte: libelle() }),
      );
      b.addEventListener('click', () => ouvrir(id, null, true));
      boutons.set(id, b);
      return el('li', {}, b);
    }),
  ),
);
function majMenu(): void {
  for (const [id, libelle] of VUES) {
    const b = boutons.get(id) as HTMLButtonElement;
    const span = b.querySelector('span:last-child') as HTMLSpanElement;
    if (span.textContent !== libelle()) span.textContent = libelle();
    if (id === vueOuverte) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}

const navigation: NavigationPublication = {
  ouvrirCarte: (id) => ouvrir('cartes', id, true),
  maj: majMenu,
  resultats: () => void quitter(() => p.naviguer('resultats', atelier.projet.id)),
  publie: majCode,
};

function ouvrir(vue: Vue, carte: string | null, focus: boolean): void {
  vueOuverte = vue;
  carteOuverte = carte;
  majMenu();
  const element = (() => {
    switch (vue) {
      case 'cartes':
        return carteOuverte ? vueCarte(atelier, carteOuverte, navigation) : vueCartes(atelier, navigation);
      case 'general':
        return vueGeneral(atelier, (t) => {
          titre.textContent = t;
          p.titre(`Cartes mémoire : ${t}`);
        });
      case 'themes':
        return vueThemes(atelier, navigation);
      case 'echange':
        return vueEchange(atelier, navigation);
      case 'ia':
        return vueIA(atelier, navigation, fournisseurIA);
      case 'revision':
        return vueRevision(atelier);
      case 'publier':
        return vuePublier(atelier, navigation);
    }
  })();
  contenu.replaceChildren(element);
  if (focus) {
    // liste des cartes : le focus va dans la saisie rapide, pour ajouter des cartes tout de suite
    focaliser(
      element.querySelector<HTMLElement>(
        vue === 'cartes' && !carte && paquet.cartes.length === 0 ? '#rapide-recto' : '#titre-vue',
      ),
    );
  }
}
// le compte des problèmes suit les modifications
atelier.surEnregistrement((etat) => {
  if (etat === 'enregistre' || etat === 'attente') majMenu();
  majCode();
});

zone.replaceChildren(
  el(
    'div',
    { class: 'page-editeur' },
    el(
      'header',
      { class: 'bandeau-editeur' },
      el(
        'div',
        { class: 'identite-editeur' },
        el('span', { class: 'logo-editeur' }, icone('cartes')),
        el('div', { class: 'titres' }, titre, codeParcours),
      ),
      el(
        'div',
        { class: 'boutons-editeur' },
        el('p', { class: 'enregistrement' }, etatVisible, etatAnnonce, recharger),
        bouton('Mes paquets', () => void quitter(() => p.naviguer('paquets')), { icone: 'retour' }),
        bouton('Aperçu', () => void quitter(() => p.naviguer('apercu', atelier.projet.id)), {
          icone: 'apercu',
          precision: 'comme un élève',
        }),
        bouton('Publier', () => ouvrir('publier', null, true), {
          classe: 'principal',
          icone: 'verifier',
          precision: '(ouvre « Vérifier et publier »)',
        }),
      ),
    ),
    alertePlein,
    el('div', { class: 'corps-editeur' }, el('div', { class: 'colonne-editeur' }, menu), contenu),
  ),
);
ouvrir(vueOuverte, null, false);
const ongletIA = boutons.get('ia')?.parentElement as HTMLElement;
ongletIA.hidden = true;
p.ia.disponible().then(
  (ia) => {
    if (!ia.disponible) return;
    fournisseurIA = ia.fournisseur ?? 'votre fournisseur d’IA';
    ongletIA.hidden = false;
  },
  () => undefined,
);
