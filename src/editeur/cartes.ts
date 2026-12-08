import { bouton, el, focaliser, remplacer } from '../commun/dom.js';
import { texteBrut } from '../commun/texte.js';
import { cleReponse, LIMITES, typeDeCarte, type Carte, type TypeCarte } from '../format/index.js';
import type { Atelier } from './atelier.js';
import { AIDE_TEXTE, champChoix, champTexte, titreVue } from './champs.js';
import { choixMedia } from './medias.js';

/**
 * Cartes : saisie rapide au clavier (Tab ou Entrée passe du recto au verso, Entrée ajoute la carte, Maj+Entrée va à la
 * ligne), recherche, liste en tableau (monter, descendre, modifier, supprimer avec annulation), et fiche d'une carte.
 */

export interface Navigation {
  /** fiche d'une carte, ou la liste (null) */
  ouvrirCarte: (id: string | null) => void;
  /** nombres de cartes et de thèmes changés (menu) */
  maj: () => void;
}

const NOMS_TYPES: Record<TypeCarte, string> = { classique: 'Classique', saisie: 'À saisir', choix: 'À choix' };
const court = (texte: string, n = 60): string => {
  const t = texteBrut(texte).replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const sansAccents = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

let themeSaisie: string | null = null;

export function vueCartes(atelier: Atelier, nav: Navigation): HTMLElement {
  const paquet = atelier.paquet;
  const statut = el('p', { class: 'statut', role: 'status' });
  const corps = el('tbody');
  const compte = el('p', { class: 'discret' });

  /* Saisie rapide */

  const recto = el('textarea', {
    id: 'rapide-recto',
    rows: '2',
    maxlength: String(LIMITES.face),
    'aria-describedby': 'rapide-aide',
  });
  const verso = el('textarea', {
    id: 'rapide-verso',
    rows: '2',
    maxlength: String(LIMITES.face),
    'aria-describedby': 'rapide-aide',
  });
  const choixTheme = el(
    'select',
    { id: 'rapide-theme' },
    el('option', { value: '', texte: 'Sans thème' }),
    ...paquet.themes.map((t) => el('option', { value: t.id, texte: t.nom, selected: t.id === themeSaisie })),
  );
  choixTheme.addEventListener('change', () => (themeSaisie = choixTheme.value || null));
  const ajouter = (): void => {
    const r = recto.value.trim();
    const v = verso.value.trim();
    if (!r || !v) {
      statut.textContent = !r ? 'Écrivez le recto de la carte.' : 'Écrivez le verso de la carte.';
      focaliser(!r ? recto : verso);
      return;
    }
    if (paquet.cartes.length >= LIMITES.cartes) {
      statut.textContent = `Le paquet a déjà ${LIMITES.cartes} cartes : créez un autre paquet.`;
      return;
    }
    const carte = atelier.nouvelleCarte(
      r,
      v,
      themeSaisie && paquet.themes.some((t) => t.id === themeSaisie) ? themeSaisie : null,
    );
    paquet.cartes.push(carte);
    atelier.modifie();
    recto.value = '';
    verso.value = '';
    statut.textContent = `Carte ${paquet.cartes.length} ajoutée : « ${court(r, 40)} ».`;
    afficherListe();
    nav.maj();
    focaliser(recto);
  };
  recto.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      focaliser(verso);
    }
  });
  verso.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ajouter();
    }
  });
  const saisie = el(
    'form',
    { class: 'saisie-rapide', 'aria-labelledby': 'titre-rapide', novalidate: true },
    el('h3', { id: 'titre-rapide', texte: 'Ajouter des cartes' }),
    el('p', {
      id: 'rapide-aide',
      class: 'discret aide',
      texte: 'Entrée passe au verso, puis ajoute la carte ; Maj+Entrée va à la ligne. ' + AIDE_TEXTE,
    }),
    el(
      'div',
      { class: 'grille-rapide' },
      el('div', { class: 'champ' }, el('label', { for: 'rapide-recto', texte: 'Recto (question)' }), recto),
      el('div', { class: 'champ' }, el('label', { for: 'rapide-verso', texte: 'Verso (réponse)' }), verso),
    ),
    el(
      'div',
      { class: 'actions' },
      paquet.themes.length > 0 ? el('label', { for: 'rapide-theme', texte: 'Thème' }) : null,
      paquet.themes.length > 0 ? choixTheme : null,
      el('button', { type: 'submit', class: 'principal', texte: 'Ajouter la carte' }),
    ),
  );
  saisie.addEventListener('submit', (e) => {
    e.preventDefault();
    ajouter();
  });

  /* Recherche et liste */

  const recherche = el('input', { id: 'recherche', type: 'search', autocomplete: 'off' });
  recherche.addEventListener('input', () => afficherListe());

  const deplacer = (carte: Carte, sens: -1 | 1): void => {
    const i = paquet.cartes.indexOf(carte);
    const j = i + sens;
    if (j < 0 || j >= paquet.cartes.length) return;
    [paquet.cartes[i], paquet.cartes[j]] = [paquet.cartes[j], paquet.cartes[i]];
    atelier.modifie();
    afficherListe();
    statut.textContent = `Carte « ${court(carte.recto.texte, 40)} » déplacée en position ${j + 1}.`;
    focaliser(corps.querySelector<HTMLElement>(`[data-carte="${carte.id}"] .${sens < 0 ? 'monter' : 'descendre'}`));
  };
  const supprimer = (carte: Carte): void => {
    const i = paquet.cartes.indexOf(carte);
    paquet.cartes.splice(i, 1);
    atelier.modifie();
    afficherListe();
    nav.maj();
    const annuler = bouton(
      'Annuler',
      () => {
        paquet.cartes.splice(Math.min(i, paquet.cartes.length), 0, carte);
        atelier.modifie();
        afficherListe();
        nav.maj();
        statut.textContent = 'Carte rétablie.';
      },
      { classe: 'petit' },
    );
    statut.replaceChildren(`Carte « ${court(carte.recto.texte, 40)} » supprimée. `, annuler);
    focaliser(annuler);
  };

  function afficherListe(): void {
    const filtre = sansAccents(recherche.value.trim());
    const noms = new Map(paquet.themes.map((t) => [t.id, t.nom]));
    const rectos = new Map<string, number>();
    for (const c of paquet.cartes) {
      const cle = cleReponse(c.recto.texte);
      if (cle) rectos.set(cle, (rectos.get(cle) ?? 0) + 1);
    }
    const lignes = paquet.cartes
      .map((carte, i) => ({ carte, i }))
      .filter(({ carte }) => !filtre || sansAccents(`${carte.recto.texte} ${carte.verso.texte}`).includes(filtre));
    compte.textContent = filtre
      ? `${lignes.length} carte(s) sur ${paquet.cartes.length}.`
      : `${paquet.cartes.length} carte(s) sur ${LIMITES.cartes} au plus.`;
    corps.replaceChildren(
      ...lignes.map(({ carte, i }) => {
        const nom = court(carte.recto.texte, 40) || (carte.recto.image ? 'image' : 'carte sans texte');
        const double = (rectos.get(cleReponse(carte.recto.texte)) ?? 0) > 1;
        const ouvrir = el('button', {
          type: 'button',
          class: 'lien',
          texte: court(carte.recto.texte) || '(sans texte)',
        });
        ouvrir.addEventListener('click', () => nav.ouvrirCarte(carte.id));
        const monter = bouton('Monter', () => deplacer(carte, -1), {
          classe: 'petit monter',
          icone: 'monter',
          precision: `« ${nom} »`,
        });
        const descendre = bouton('Descendre', () => deplacer(carte, 1), {
          classe: 'petit descendre',
          icone: 'descendre',
          precision: `« ${nom} »`,
        });
        monter.disabled = i === 0;
        descendre.disabled = i === paquet.cartes.length - 1;
        return el(
          'tr',
          { 'data-carte': carte.id },
          el('td', { texte: String(i + 1) }),
          el(
            'th',
            { scope: 'row' },
            ouvrir,
            carte.recto.image ? el('span', { class: 'badge', texte: 'image' }) : null,
            carte.recto.son ? el('span', { class: 'badge', texte: 'son' }) : null,
            double ? el('span', { class: 'badge alerte', texte: 'recto en double' }) : null,
          ),
          el('td', { texte: court(carte.verso.texte) }),
          el('td', { texte: carte.theme ? (noms.get(carte.theme) ?? '') : '' }),
          el('td', { texte: NOMS_TYPES[typeDeCarte(paquet, carte)] }),
          el(
            'td',
            {},
            el(
              'div',
              { class: 'actions' },
              monter,
              descendre,
              bouton('Supprimer', () => supprimer(carte), {
                classe: 'petit danger',
                icone: 'supprimer',
                precision: `« ${nom} »`,
              }),
            ),
          ),
        );
      }),
    );
  }
  afficherListe();

  return el(
    'div',
    { class: 'vue' },
    titreVue('Cartes'),
    saisie,
    statut,
    el(
      'div',
      { class: 'barre-liste' },
      el('h3', { texte: 'Les cartes du paquet' }),
      el('div', { class: 'champ recherche' }, el('label', { for: 'recherche', texte: 'Rechercher' }), recherche),
    ),
    compte,
    el(
      'div',
      { class: 'table-defile', tabindex: '0', role: 'region', 'aria-labelledby': 'legende-cartes' },
      el(
        'table',
        { class: 'table-cartes' },
        el('caption', { id: 'legende-cartes', class: 'visuellement-cache', texte: 'Cartes du paquet' }),
        el(
          'thead',
          {},
          el(
            'tr',
            {},
            ...['N°', 'Recto', 'Verso', 'Thème', 'Type', 'Actions'].map((t) => el('th', { scope: 'col', texte: t })),
          ),
        ),
        corps,
      ),
    ),
  );
}

/** Fiche d'une carte : faces (texte, image, son), thème, type, réponses acceptées, propositions, pour aller plus loin */
export function vueCarte(atelier: Atelier, id: string, nav: Navigation): HTMLElement {
  const paquet = atelier.paquet;
  const rang = paquet.cartes.findIndex((c) => c.id === id);
  const carte = paquet.cartes[rang];
  if (!carte) {
    return el(
      'div',
      { class: 'vue' },
      titreVue('Carte introuvable'),
      bouton('Retour aux cartes', () => nav.ouvrirCarte(null)),
    );
  }
  const conteneur = el('div', { class: 'vue fiche-carte' });

  const dessiner = (): void => {
    const type = typeDeCarte(paquet, carte);
    const face = (cote: 'recto' | 'verso'): HTMLElement =>
      el(
        'fieldset',
        { class: `face-edition ${cote}` },
        el('legend', { texte: cote === 'recto' ? 'Recto (question)' : 'Verso (réponse)' }),
        champTexte({
          libelle: 'Texte',
          id: `${cote}-texte`,
          valeur: carte[cote].texte,
          max: LIMITES.face,
          lignes: 3,
          aide: AIDE_TEXTE,
          surSaisie: (v) => {
            carte[cote].texte = v;
            atelier.modifie();
          },
        }),
        choixMedia(atelier, carte[cote], 'image', cote),
        choixMedia(atelier, carte[cote], 'audio', cote),
      );
    const precedente = paquet.cartes[rang - 1];
    const suivante = paquet.cartes[rang + 1];
    remplacer(
      conteneur,
      titreVue(`Carte ${rang + 1} sur ${paquet.cartes.length}`),
      el(
        'div',
        { class: 'actions navigation-carte' },
        bouton('Toutes les cartes', () => nav.ouvrirCarte(null), { icone: 'retour' }),
        precedente ? bouton('Carte précédente', () => nav.ouvrirCarte(precedente.id), { icone: 'monter' }) : null,
        suivante ? bouton('Carte suivante', () => nav.ouvrirCarte(suivante.id), { icone: 'descendre' }) : null,
      ),
      el(
        'div',
        { class: 'grille-deux' },
        champChoix({
          libelle: 'Thème',
          valeur: carte.theme ?? '',
          options: [['', 'Sans thème'], ...paquet.themes.map((t): [string, string] => [t.id, t.nom])],
          surChange: (v) => {
            carte.theme = v || null;
            atelier.modifie();
          },
        }),
        champChoix({
          libelle: 'Type de carte',
          valeur: carte.type ?? '',
          options: [
            ['', `Comme le paquet (${NOMS_TYPES[paquet.reglages.type].toLowerCase()})`],
            ['classique', 'Classique : l’élève dit s’il savait'],
            ['saisie', 'À saisir : l’élève tape la réponse'],
            ['choix', 'À choix : quatre propositions'],
          ],
          surChange: (v) => {
            carte.type = (v || null) as TypeCarte | null;
            atelier.modifie();
            dessiner();
            focaliser(conteneur.querySelector<HTMLElement>('#titre-vue'));
          },
        }),
      ),
      face('recto'),
      face('verso'),
      type === 'saisie'
        ? champTexte({
            libelle: 'Réponses acceptées (une par ligne)',
            valeur: carte.acceptees.join('\n'),
            max: LIMITES.acceptees * (LIMITES.reponse + 1),
            lignes: 3,
            aide: 'Comparées sans majuscules, accents ni ponctuation finale. Par exemple : Copenhague, puis København.',
            surSaisie: (v) => {
              carte.acceptees = v
                .split('\n')
                .map((x) => x.trim().slice(0, LIMITES.reponse))
                .filter(Boolean)
                .slice(0, LIMITES.acceptees);
              atelier.modifie();
            },
          })
        : null,
      type === 'choix'
        ? el(
            'fieldset',
            {},
            el('legend', { texte: 'Mauvaises réponses proposées (facultatives)' }),
            el('p', {
              class: 'discret aide',
              texte: 'Sinon, elles sont tirées des réponses des autres cartes du même thème.',
            }),
            ...[0, 1, 2].map((i) =>
              champTexte({
                libelle: `Mauvaise réponse ${i + 1}`,
                valeur: carte.propositions[i] ?? '',
                max: LIMITES.reponse,
                surSaisie: (v) => {
                  const liste = [0, 1, 2].map((j) => (j === i ? v : (carte.propositions[j] ?? '')).trim());
                  carte.propositions = liste.filter(Boolean);
                  atelier.modifie();
                },
              }),
            ),
          )
        : null,
      el(
        'fieldset',
        {},
        el('legend', { texte: 'Pour aller plus loin (facultatif, montré avec la réponse)' }),
        champTexte({
          libelle: 'Texte',
          valeur: carte.plus?.texte ?? '',
          max: LIMITES.plusLoin,
          lignes: 2,
          surSaisie: (v) => {
            carte.plus = { texte: v, lien: carte.plus?.lien ?? '' };
            if (!carte.plus.texte && !carte.plus.lien) carte.plus = null;
            atelier.modifie();
          },
        }),
        champTexte({
          libelle: 'Lien (adresse d’un site)',
          valeur: carte.plus?.lien ?? '',
          max: LIMITES.lien,
          aide: 'Commence par https://',
          surSaisie: (v) => {
            carte.plus = { texte: carte.plus?.texte ?? '', lien: v.trim() };
            if (!carte.plus.texte && !carte.plus.lien) carte.plus = null;
            atelier.modifie();
          },
        }),
      ),
      el(
        'div',
        { class: 'actions' },
        bouton(
          'Supprimer la carte',
          () => {
            const i = paquet.cartes.indexOf(carte);
            if (i >= 0) paquet.cartes.splice(i, 1);
            atelier.modifie();
            nav.maj();
            nav.ouvrirCarte(null);
          },
          { classe: 'danger', icone: 'supprimer' },
        ),
      ),
    );
  };
  dessiner();
  return conteneur;
}
