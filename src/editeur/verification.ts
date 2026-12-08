import { bouton, el } from '../commun/dom.js';
import { verifier, type Probleme } from '../format/index.js';
import type { Atelier } from './atelier.js';
import { titreVue } from './champs.js';
import type { Navigation } from './cartes.js';

/** Vérifier : problèmes bloquants et avertissements avant publication, chacun menant à sa carte */
export function vueVerification(atelier: Atelier, nav: Navigation): HTMLElement {
  const problemes = verifier(atelier.paquet);
  const liste = (gravite: Probleme['gravite'], titre: string): HTMLElement | null => {
    const choisis = problemes.filter((x) => x.gravite === gravite);
    if (choisis.length === 0) return null;
    return el(
      'div',
      {},
      el('h3', { texte: `${titre} (${choisis.length})` }),
      el(
        'ul',
        { class: 'problemes' },
        ...choisis.map((x) =>
          el(
            'li',
            {},
            el('strong', { texte: `${x.ou} : ` }),
            x.message,
            x.carte
              ? bouton('Modifier', () => nav.ouvrirCarte(x.carte), {
                  classe: 'petit',
                  icone: 'modifier',
                  precision: x.ou,
                })
              : null,
          ),
        ),
      ),
    );
  };
  return el(
    'div',
    { class: 'vue' },
    titreVue('Vérifier'),
    problemes.length === 0
      ? el('p', { class: 'succes', texte: 'Aucun problème : le paquet peut être publié.' })
      : el('div', {}, liste('bloquant', 'À corriger avant de publier'), liste('avertissement', 'À vérifier')),
    el('p', {
      class: 'information',
      texte:
        'La publication (code et QR codes) arrive dans une prochaine version de l’extension. En attendant, l’aperçu permet d’essayer le paquet comme un élève.',
    }),
  );
}

/** Nombre de problèmes bloquants, montré dans le menu */
export const bloquants = (atelier: Atelier): number =>
  verifier(atelier.paquet).filter((x) => x.gravite === 'bloquant').length;
