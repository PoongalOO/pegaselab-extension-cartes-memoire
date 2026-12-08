import type { Projet } from '@pegase/extension-sdk';
import { bouton, el, focaliser, icone, noeuds } from '../commun/dom.js';
import { date, demarrer, expliquer, p, principal } from '../commun/pegase.js';
import { etatPublication } from '../commun/publication.js';
import { demonstrations as demonstrationsDisponibles } from '../demo/paquets.js';
import {
  copierPaquet,
  LIMITES,
  normaliser,
  nouveauPaquet,
  resume,
  titreDeCopie,
  type Paquet,
} from '../format/index.js';

/**
 * Mes paquets (carte « Cartes mémoire » du tableau de bord) : création d'un paquet, liste en tableau (cartes, date, état
 * de publication), copie et suppression. La suppression est confirmée par la page hôte du Core.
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

function ligne(projet: Projet<Paquet>): HTMLTableRowElement {
  const ouvrir = el('button', { type: 'button', class: 'lien', texte: projet.titre || 'Paquet sans titre' });
  ouvrir.addEventListener('click', () => p.naviguer('edition', projet.id));
  const etat = etatPublication(projet.publication, projet.modifie);
  return el(
    'tr',
    {},
    el('th', { scope: 'row' }, ouvrir),
    el('td', { texte: String(resume(normaliser(projet.contenu)).cartes) }),
    el('td', { texte: date(projet.modifie) }),
    el('td', {}, etat.libelle, ...noeuds(etat.detail && el('span', { class: 'discret detail', texte: etat.detail }))),
    el(
      'td',
      {},
      el(
        'div',
        { class: 'actions' },
        bouton('Copier', () => void copier(projet), { icone: 'copier', precision: `« ${projet.titre} »` }),
        bouton('Supprimer', () => void supprimer(projet), {
          classe: 'danger',
          icone: 'supprimer',
          precision: `« ${projet.titre} »`,
        }),
      ),
    ),
  );
}

function afficher(): void {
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
      : el(
          'div',
          { class: 'table-defile', tabindex: '0', role: 'region', 'aria-labelledby': 'legende-paquets' },
          el(
            'table',
            {},
            el('caption', {
              id: 'legende-paquets',
              class: 'visuellement-cache',
              texte: `Mes paquets (${projets.length})`,
            }),
            el(
              'thead',
              {},
              el(
                'tr',
                {},
                ...['Paquet', 'Cartes', 'Modifié le', 'Publication', 'Actions'].map((t) =>
                  el('th', { scope: 'col', texte: t }),
                ),
              ),
            ),
            el('tbody', {}, ...projets.map(ligne)),
          ),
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
    el('h2', { texte: 'Vos paquets' }),
    resultats,
  ),
);
await charger();
