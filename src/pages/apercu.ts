import type { Projet } from '@pegase/extension-sdk';
import { bouton, el } from '../commun/dom.js';
import { demarrer, expliquer, p, principal } from '../commun/pegase.js';
import { normaliser, type Paquet } from '../format/index.js';
import { Jeu } from '../joueur/jeu.js';
import { etatSimule } from '../moteur/index.js';

/**
 * Aperçu d'un paquet (paramètre d'adresse : identifiant du projet) : le joueur, tel que le verront les élèves, avec le
 * contenu enregistré. Rien n'est envoyé ni gardé ; la progression est celle d'un élève qui commence, ou simulée (cartes
 * réparties dans les boîtes, certaines à revoir aujourd'hui).
 */
const contexte = await demarrer();
const zone = principal();
const retour = bouton("Retour à l'éditeur", () => p.naviguer('edition', String(contexte.parametre ?? '')), {
  icone: 'retour',
});

let projet: Projet<Paquet>;
try {
  projet = await p.projets.lire<Paquet>(String(contexte.parametre ?? ''));
} catch (erreur) {
  zone.replaceChildren(
    el(
      'div',
      { class: 'message' },
      retour,
      el('h1', { texte: 'Aperçu' }),
      el('p', { class: 'alerte', texte: expliquer(erreur) }),
    ),
  );
  throw erreur;
}
const paquet = normaliser(projet.contenu);
p.titre(`Aperçu : ${projet.titre}`);

const choix = el(
  'select',
  { id: 'progression' },
  el('option', { value: 'nouveau', texte: 'Un élève qui commence' }),
  el('option', { value: 'simule', texte: 'Un élève qui a déjà révisé' }),
);
const jeu = el('div', { class: 'jeu-apercu' });

function lancer(): void {
  const etats = new Map<string, unknown>();
  const initial = choix.value === 'simule' ? etatSimule(paquet, new Date()) : null;
  void new Jeu(jeu, paquet, projet.titre, {
    fichier: (id) => p.fichiers.adresse(id),
    enregistrer: async () => 'apercu',
    etat: {
      lire: async (profil) => (etats.has(profil) ? etats.get(profil) : initial),
      ecrire: async (profil, valeur) => void etats.set(profil, valeur),
      effacer: async (profil) => void etats.set(profil, null),
    },
    // pas de barre d'actions de l'hôte dans les pages des auteurs
    barre: null,
    lien: (adresse) => p.ouvrirLien(adresse),
    maintenant: () => new Date(),
  }).accueil(true);
}
choix.addEventListener('change', lancer);

zone.replaceChildren(
  el(
    'div',
    { class: 'barre-apercu' },
    retour,
    el('p', { texte: 'Aperçu : rien n’est envoyé ni gardé.' }),
    el('div', { class: 'champ' }, el('label', { for: 'progression', texte: 'Progression simulée' }), choix),
  ),
  jeu,
);
lancer();
p.ajusterHauteur(zone as HTMLElement);
