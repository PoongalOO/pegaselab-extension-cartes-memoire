import { ErreurPegase, type Projet } from '@pegase/extension-sdk';
import { bouton, el, focaliser } from '../commun/dom.js';
import { demarrer, expliquer, p, principal } from '../commun/pegase.js';
import { dureeLisible, statistiques, type Statistiques } from '../editeur/statistiques.js';
import { normaliser, type Paquet } from '../format/index.js';

/**
 * Résultats d'un paquet (paramètre : identifiant du projet) : séances, élèves, durée médiane, cartes qui résistent (la
 * plus utile pour reprendre une notion en classe), boîtes des élèves, défis, tableau des séances rangées par date.
 * Aucun classement entre élèves. La permission resultats:lire est facultative : sans elle, la page l'explique.
 */
const contexte = await demarrer();
const zone = principal();
const idProjet = String(contexte.parametre ?? '');
const retour = bouton("Retour à l'éditeur", () => p.naviguer('edition', idProjet), {
  classe: 'clair',
  icone: 'retour',
});
const titre = el('h1', { tabindex: '-1', texte: 'Résultats' });

const MODES = { reviser: 'Réviser', decouvrir: 'Découvrir', defi: 'Défi', inconnu: '—' } as const;
const pourcent = (n: number): string => `${Math.round(n * 100)} %`;
const quand = (iso: string): string =>
  new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

function tableau(legende: string, entetes: string[], lignes: string[][]): HTMLElement {
  return el(
    'div',
    { class: 'table-defile', role: 'region', 'aria-label': legende, tabindex: '0' },
    el(
      'table',
      {},
      el('caption', { class: 'visuellement-cache', texte: legende }),
      el('thead', {}, el('tr', {}, ...entetes.map((t) => el('th', { scope: 'col', texte: t })))),
      el(
        'tbody',
        {},
        ...lignes.map((cellules) =>
          el(
            'tr',
            {},
            ...cellules.map((c, i) => (i === 0 ? el('th', { scope: 'row', texte: c }) : el('td', { texte: c }))),
          ),
        ),
      ),
    ),
  );
}

function afficher(s: Statistiques): HTMLElement[] {
  if (s.seances === 0) {
    return [
      el('p', {
        class: 'vide',
        texte: 'Aucune séance pour l’instant. Les résultats arrivent dès qu’un élève termine une séance.',
      }),
    ];
  }
  const chiffre = (valeur: string, libelle: string): HTMLElement =>
    el('div', { class: 'chiffre' }, el('dt', { texte: libelle }), el('dd', { texte: valeur }));
  const noms = ['Nouvelles', 'Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4', 'Boîte 5'];
  return [
    el(
      'dl',
      { class: 'chiffres-resultats' },
      chiffre(String(s.seances), 'Séances'),
      chiffre(String(s.eleves), 'Élèves (pseudos)'),
      chiffre(dureeLisible(s.dureeMediane), 'Durée médiane'),
      chiffre(`${s.parMode.reviser} / ${s.parMode.decouvrir} / ${s.parMode.defi}`, 'Réviser / Découvrir / Défi'),
    ),
    s.sansPseudo > 0
      ? el('p', { class: 'discret', texte: `${s.sansPseudo} séance(s) sans pseudo.` })
      : el('span', { hidden: true }),
    el('h2', { texte: 'Les cartes qui résistent' }),
    el('p', {
      class: 'aide discret',
      texte:
        'Cartes posées dans au moins deux séances, et pas sues du premier coup au moins une fois (« Presque » ou « Je ne savais pas ») : de quoi reprendre une notion en classe.',
    }),
    s.cartes.length
      ? tableau(
          'Cartes qui résistent',
          ['Carte', 'Thème', 'Pas sue du premier coup', 'Passages'],
          s.cartes
            .slice(0, 30)
            .map((c) => [
              c.nom,
              c.theme || '—',
              `${pourcent(c.taux)} (${c.echecs} sur ${c.posees})`,
              String(c.passages),
            ]),
        )
      : el('p', { class: 'discret', texte: 'Pas encore de carte qui résiste.' }),
    el('h2', { texte: 'Les boîtes des élèves' }),
    s.boites
      ? tableau(
          'Cartes par boîte, dernière séance de chaque élève',
          ['Boîte', 'Cartes'],
          s.boites.map((n, i) => [noms[i], String(n)]),
        )
      : el('p', { class: 'discret', texte: 'Les boîtes apparaissent après des séances de révision avec un pseudo.' }),
    el('h2', { texte: 'Défis' }),
    el('p', {
      texte: s.defis.nombre
        ? `${s.defis.nombre} défi(s) terminé(s), score médian ${s.defis.scoreMedian} sur ${s.defis.questions ?? '—'}.`
        : 'Aucun défi terminé.',
    }),
    el('h2', { texte: 'Séances' }),
    el('p', {
      class: 'aide discret',
      texte: 'De la plus récente à la plus ancienne ; aucun classement n’est montré aux élèves.',
    }),
    tableau(
      'Séances des élèves',
      ['Pseudo', 'Date', 'Mode', 'Durée', 'Cartes vues', 'Sues du premier coup'],
      s.lignes.map((l) => [
        l.pseudo || 'Sans pseudo',
        quand(l.date),
        MODES[l.mode] + (l.termine ? '' : ' (arrêtée)'),
        dureeLisible(l.duree),
        String(l.vues),
        l.mode === 'decouvrir' ? '—' : String(l.suesDuPremierCoup),
      ]),
    ),
  ];
}

let contenu: HTMLElement[];
try {
  const projet: Projet<Paquet> = await p.projets.lire<Paquet>(idProjet);
  titre.textContent = `Résultats : ${projet.titre}`;
  p.titre(`Résultats : ${projet.titre}`);
  if (!projet.publication) {
    contenu = [
      el('p', {
        class: 'information',
        texte:
          'Ce paquet n’est pas encore publié : publiez-le dans « Vérifier et publier » pour recevoir les résultats des élèves.',
      }),
    ];
  } else {
    contenu = afficher(statistiques(normaliser(projet.contenu), await p.resultats.lister(projet.id)));
  }
} catch (erreur) {
  contenu = [
    el('p', {
      class: 'alerte',
      texte:
        erreur instanceof ErreurPegase && erreur.code === 'permission_refusee'
          ? "La lecture des résultats n'est pas autorisée pour cette extension : demandez à l'administrateur de Pégase d'accorder la permission « résultats »."
          : expliquer(erreur),
    }),
  ];
}
zone.replaceChildren(
  el('div', { class: 'page' }, retour, el('p', { class: 'surtitre', texte: 'Cartes mémoire' }), titre, ...contenu),
);
focaliser(titre);
