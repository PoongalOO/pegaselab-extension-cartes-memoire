import { bouton, el, focaliser } from '../commun/dom.js';
import { LIMITES, type Theme } from '../format/index.js';
import type { Atelier } from './atelier.js';
import { titreVue } from './champs.js';
import type { Navigation } from './cartes.js';

/** Thèmes : ajout, renommage, ordre, suppression (les cartes du thème passent « sans thème », avec annulation) */
export function vueThemes(atelier: Atelier, nav: Navigation): HTMLElement {
  const paquet = atelier.paquet;
  const statut = el('p', { class: 'statut', role: 'status' });
  const liste = el('ol', { class: 'liste-themes' });

  const nom = el('input', {
    id: 'nouveau-theme',
    type: 'text',
    maxlength: String(LIMITES.nomTheme),
    autocomplete: 'off',
  });
  const formulaire = el(
    'form',
    { class: 'ajout-theme', novalidate: true },
    el('label', { for: 'nouveau-theme', texte: 'Nouveau thème' }),
    el(
      'div',
      { class: 'actions' },
      nom,
      el('button', { type: 'submit', class: 'principal', texte: 'Ajouter le thème' }),
    ),
  );
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    const valeur = nom.value.replace(/\s+/g, ' ').trim();
    if (!valeur) {
      statut.textContent = 'Écrivez le nom du thème, par exemple « Chapitre 2 ».';
      focaliser(nom);
      return;
    }
    if (paquet.themes.length >= LIMITES.themes) {
      statut.textContent = `${LIMITES.themes} thèmes au plus.`;
      return;
    }
    paquet.themes.push({ id: atelier.ids.nouveau('t'), nom: valeur });
    atelier.modifie();
    nom.value = '';
    statut.textContent = `Thème « ${valeur} » ajouté.`;
    dessiner();
    nav.maj();
    focaliser(nom);
  });

  const deplacer = (theme: Theme, sens: -1 | 1): void => {
    const i = paquet.themes.indexOf(theme);
    const j = i + sens;
    if (j < 0 || j >= paquet.themes.length) return;
    [paquet.themes[i], paquet.themes[j]] = [paquet.themes[j], paquet.themes[i]];
    atelier.modifie();
    dessiner();
    focaliser(liste.querySelector<HTMLElement>(`[data-theme="${theme.id}"] .${sens < 0 ? 'monter' : 'descendre'}`));
  };

  const supprimerTheme = (theme: Theme): void => {
    const i = paquet.themes.indexOf(theme);
    const cartes = paquet.cartes.filter((c) => c.theme === theme.id);
    paquet.themes.splice(i, 1);
    for (const c of cartes) c.theme = null;
    atelier.modifie();
    dessiner();
    nav.maj();
    const annuler = bouton(
      'Annuler',
      () => {
        paquet.themes.splice(Math.min(i, paquet.themes.length), 0, theme);
        for (const c of cartes) c.theme = theme.id;
        atelier.modifie();
        dessiner();
        nav.maj();
        statut.textContent = `Thème « ${theme.nom} » rétabli.`;
      },
      { classe: 'petit' },
    );
    statut.replaceChildren(`Thème « ${theme.nom} » supprimé ; ${cartes.length} carte(s) passent sans thème. `, annuler);
    focaliser(annuler);
  };

  function dessiner(): void {
    liste.replaceChildren(
      ...paquet.themes.map((theme, i) => {
        const champ = el('input', {
          id: `theme-${theme.id}`,
          type: 'text',
          maxlength: String(LIMITES.nomTheme),
          value: theme.nom,
          autocomplete: 'off',
        });
        const n = paquet.cartes.filter((c) => c.theme === theme.id).length;
        const monter = bouton('Monter', () => deplacer(theme, -1), {
          classe: 'petit monter',
          icone: 'monter',
          precision: `« ${theme.nom} »`,
        });
        const descendre = bouton('Descendre', () => deplacer(theme, 1), {
          classe: 'petit descendre',
          icone: 'descendre',
          precision: `« ${theme.nom} »`,
        });
        monter.disabled = i === 0;
        descendre.disabled = i === paquet.themes.length - 1;
        const supprimer = bouton('Supprimer', () => supprimerTheme(theme), {
          classe: 'petit danger',
          icone: 'supprimer',
          precision: `le thème « ${theme.nom} »`,
        });
        champ.addEventListener('input', () => {
          const valeur = champ.value.replace(/\s+/g, ' ').trim();
          if (valeur) {
            theme.nom = valeur;
            atelier.modifie();
            // noms des boutons de la ligne (« Supprimer le thème « … » ») tenus à jour
            for (const [b, prefixe] of [
              [monter, ''],
              [descendre, ''],
              [supprimer, 'le thème '],
            ] as const) {
              const precision = b.querySelector('.visuellement-cache');
              if (precision) precision.textContent = ` ${prefixe}« ${valeur} »`;
            }
          }
        });
        return el(
          'li',
          { 'data-theme': theme.id },
          el('label', { for: champ.id, class: 'visuellement-cache', texte: `Nom du thème ${i + 1}` }),
          champ,
          el('span', { class: 'discret', texte: `${n} carte(s)` }),
          el('div', { class: 'actions' }, monter, descendre, supprimer),
        );
      }),
    );
    if (paquet.themes.length === 0) {
      liste.replaceChildren(
        el('li', { class: 'discret', texte: 'Aucun thème : toutes les cartes se révisent ensemble.' }),
      );
    }
  }
  dessiner();

  return el(
    'div',
    { class: 'vue' },
    titreVue('Thèmes'),
    el('p', {
      class: 'explication',
      texte:
        'Les thèmes regroupent les cartes (« Chapitre 2 », « Verbes irréguliers ») : l’élève peut réviser un thème seul, et les cartes à choix tirent leurs mauvaises réponses du même thème.',
    }),
    formulaire,
    statut,
    liste,
  );
}
