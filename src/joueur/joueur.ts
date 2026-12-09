import { pegase } from '@pegase/extension-sdk';
import { el } from '../commun/dom.js';
import { normaliser } from '../format/index.js';
import { Jeu, type Envoi } from './jeu.js';

/**
 * Joueur des paquets publiés : page du joueur du portail (en ligne) et lecteur de Pégase ou PégaseLab (paquet gardé sur
 * l'appareil, avec ou sans réseau). La progression est gardée sur l'appareil par l'hôte (joueur.etat, Pégase 1.60.0),
 * par pseudo ; le résultat de chaque séance est envoyé à l'auteur (hors ligne, le lecteur le garde et l'envoie au
 * retour du réseau). Barre d'actions de l'hôte (Pégase 1.61.0) : Accueil et Progression, statut de la séance.
 */
const p = pegase();
const main = document.querySelector('main') ?? document.body;

try {
  const contexte = await p.demarrer();
  const publie = await p.parcours.lire();
  const paquet = normaliser(publie.contenu);
  p.titre(publie.titre);
  const adresses = new Map<string, Promise<string>>();
  const jeu = new Jeu(main as HTMLElement, paquet, publie.titre, {
    fichier: (id) => {
      if (!adresses.has(id)) adresses.set(id, p.fichiers.adresse(id));
      return adresses.get(id) as Promise<string>;
    },
    enregistrer: async (resultat, pseudo): Promise<Envoi> => {
      try {
        await p.resultats.enregistrer({ ...resultat, ...(pseudo ? { pseudo } : {}) });
        return contexte.horsLigne ? 'garde' : 'envoye';
      } catch {
        return 'echec';
      }
    },
    etat: paquet.reglages.memoire
      ? {
          lire: async (profil) => (await p.joueur.etat.lire(profil)).valeur,
          ecrire: async (profil, valeur) => {
            await p.joueur.etat.ecrire(valeur, profil);
          },
          effacer: async (profil) => {
            await p.joueur.etat.effacer(profil);
          },
        }
      : null,
    // barre d'actions de l'hôte (Pégase 1.61.0) ; hôte plus ancien : navigation dans la page seulement
    barre: contexte.barre
      ? {
          definir: async (barre) => {
            await p.joueur.barre.definir(barre);
          },
          surAction: (rappel) => p.joueur.barre.surAction(rappel),
        }
      : null,
    lien: (adresse) => p.ouvrirLien(adresse),
    maintenant: () => new Date(),
  });
  await jeu.accueil(true);
} catch {
  main.replaceChildren(
    el(
      'div',
      { class: 'message' },
      el('h1', { texte: 'Paquet indisponible' }),
      el('p', { texte: 'Ce paquet ne peut pas être affiché. Vérifiez sa publication ou téléchargez-le de nouveau.' }),
    ),
  );
}
p.ajusterHauteur(main as HTMLElement);
