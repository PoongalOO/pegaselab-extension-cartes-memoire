import { pegase } from '@pegase/extension-sdk';
import { el } from '../commun/dom.js';
import { normaliser, resume } from '../format/index.js';

/**
 * Joueur des paquets publiés (lecteur de Pégase et PégaseLab, en ligne et hors ligne). Socle : lecture du parcours
 * publié et de son format ; le moteur de révision et les séances arrivent avec les lots 2 et 3.
 */
const p = pegase();
const main = document.querySelector('main') ?? document.body;

try {
  await p.demarrer();
  const publie = await p.parcours.lire();
  const paquet = normaliser(publie.contenu);
  p.titre(publie.titre);
  main.replaceChildren(
    el(
      'div',
      { class: 'message' },
      el('h1', { texte: publie.titre }),
      el('p', { texte: `Paquet de ${resume(paquet).cartes} carte(s).` }),
      el('p', { texte: "Ce paquet sera jouable avec une prochaine version de l'extension Cartes mémoire." }),
    ),
  );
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
