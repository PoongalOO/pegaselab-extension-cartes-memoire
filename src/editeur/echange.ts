import { bouton, el, focaliser, remplacer } from '../commun/dom.js';
import { texteBrut } from '../commun/texte.js';
import { decoder, exporterCsv, importer, type Import } from '../format/index.js';
import type { Atelier } from './atelier.js';
import { titreVue } from './champs.js';
import type { Navigation } from './cartes.js';

const APERCU_MAX = 20;

/**
 * Importer et exporter : tableau collé (colonnes séparées par des tabulations) ou fichier CSV, aperçu avant d'ajouter
 * les cartes au paquet ; export des cartes en CSV (téléchargé depuis l'iframe, Pégase 1.57.0)
 */
export function vueEchange(atelier: Atelier, nav: Navigation): HTMLElement {
  const statut = el('p', { class: 'statut', role: 'status' });
  const apercu = el('div', { class: 'apercu-import' });

  const zone = el('textarea', { id: 'import-texte', rows: '8', 'aria-describedby': 'import-aide' });
  const fichier = el('input', { id: 'import-fichier', type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/plain' });

  const montrer = (texte: string, origine: string): void => {
    const resultat: Import = importer(texte, atelier.paquet);
    if (resultat.cartes.length === 0) {
      apercu.replaceChildren(
        el('p', {
          class: 'alerte',
          texte: `Aucune carte trouvée dans ${origine}. Vérifiez qu’il y a au moins deux colonnes : recto et verso.`,
        }),
      );
      return;
    }
    const noms = new Map([...atelier.paquet.themes, ...resultat.themes].map((t) => [t.id, t.nom]));
    const titre = el('h3', {
      id: 'titre-apercu',
      tabindex: '-1',
      texte: `Aperçu : ${resultat.cartes.length} carte(s) à ajouter`,
    });
    const confirmer = bouton(
      `Ajouter les ${resultat.cartes.length} cartes au paquet`,
      () => {
        atelier.paquet.themes.push(...resultat.themes);
        atelier.paquet.cartes.push(...resultat.cartes);
        atelier.modifie();
        nav.maj();
        zone.value = '';
        fichier.value = '';
        apercu.replaceChildren();
        statut.textContent = `${resultat.cartes.length} carte(s) ajoutée(s)${resultat.themes.length ? `, ${resultat.themes.length} thème(s) créé(s)` : ''}. Le paquet compte ${atelier.paquet.cartes.length} carte(s).`;
        focaliser(zone);
      },
      { classe: 'principal' },
    );
    remplacer(
      apercu,
      titre,
      el(
        'ul',
        { class: 'chiffres' },
        el('li', {
          texte: resultat.entete
            ? 'Ligne d’en-tête reconnue.'
            : 'Pas de ligne d’en-tête : colonnes lues dans l’ordre recto, verso, thème, réponses acceptées, pour aller plus loin.',
        }),
        resultat.themes.length
          ? el('li', { texte: `Thèmes créés : ${resultat.themes.map((t) => t.nom).join(', ')}.` })
          : null,
        resultat.ignorees.length
          ? el('li', {
              class: 'alerte',
              texte: `${resultat.ignorees.length} ligne(s) ignorée(s) : ${resultat.ignorees
                .slice(0, 8)
                .map((x) => `ligne ${x.ligne} (${x.raison})`)
                .join(', ')}${resultat.ignorees.length > 8 ? '…' : ''}.`,
            })
          : null,
      ),
      el(
        'div',
        { class: 'table-defile', tabindex: '0', role: 'region', 'aria-labelledby': 'titre-apercu' },
        el(
          'table',
          {},
          el(
            'thead',
            {},
            el(
              'tr',
              {},
              ...['Recto', 'Verso', 'Thème', 'Réponses acceptées'].map((t) => el('th', { scope: 'col', texte: t })),
            ),
          ),
          el(
            'tbody',
            {},
            ...resultat.cartes
              .slice(0, APERCU_MAX)
              .map((c) =>
                el(
                  'tr',
                  {},
                  el('td', { texte: texteBrut(c.recto.texte) }),
                  el('td', { texte: texteBrut(c.verso.texte) }),
                  el('td', { texte: c.theme ? (noms.get(c.theme) ?? '') : '' }),
                  el('td', { texte: c.acceptees.join(' | ') }),
                ),
              ),
          ),
        ),
      ),
      resultat.cartes.length > APERCU_MAX
        ? el('p', { class: 'discret', texte: `… et ${resultat.cartes.length - APERCU_MAX} autre(s).` })
        : null,
      el(
        'div',
        { class: 'actions' },
        confirmer,
        bouton('Annuler', () => {
          apercu.replaceChildren();
          focaliser(zone);
        }),
      ),
    );
    focaliser(titre);
  };

  fichier.addEventListener('change', async () => {
    const choisi = fichier.files?.[0];
    if (!choisi) return;
    if (choisi.size > 2 * 1024 * 1024) {
      statut.textContent = 'Fichier de plus de 2 Mo : est-ce bien un tableau de cartes ?';
      return;
    }
    montrer(decoder(new Uint8Array(await choisi.arrayBuffer())), `« ${choisi.name} »`);
  });
  const lire = bouton(
    'Voir l’aperçu',
    () => {
      if (!zone.value.trim()) {
        statut.textContent = 'Collez d’abord les lignes du tableau.';
        focaliser(zone);
        return;
      }
      montrer(zone.value, 'le texte collé');
    },
    { classe: 'principal' },
  );

  const exporter = bouton(
    'Télécharger les cartes (CSV)',
    () => {
      const adresse = URL.createObjectURL(new Blob([exporterCsv(atelier.paquet)], { type: 'text/csv;charset=utf-8' }));
      const nom = `${(atelier.projet.titre || 'cartes').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80)}.csv`;
      const lien = el('a', { href: adresse, download: nom, hidden: true });
      document.body.append(lien);
      lien.click();
      lien.remove();
      setTimeout(() => URL.revokeObjectURL(adresse), 60_000);
      statut.textContent = `Fichier « ${nom} » proposé au téléchargement.`;
    },
    { icone: 'importer' },
  );
  exporter.disabled = atelier.paquet.cartes.length === 0;

  return el(
    'div',
    { class: 'vue' },
    titreVue('Importer et exporter'),
    el('h3', { texte: 'Importer des cartes' }),
    el('p', {
      id: 'import-aide',
      class: 'explication',
      texte:
        'Copiez les lignes d’un tableur (une carte par ligne : recto, verso, puis si vous voulez thème, réponses acceptées séparées par « | », pour aller plus loin) et collez-les ici, ou choisissez un fichier CSV. Les cartes sont ajoutées à la fin du paquet, après un aperçu.',
    }),
    el('div', { class: 'champ' }, el('label', { for: 'import-texte', texte: 'Lignes du tableau' }), zone),
    el('div', { class: 'actions' }, lire),
    el('div', { class: 'champ' }, el('label', { for: 'import-fichier', texte: 'Ou un fichier CSV' }), fichier),
    statut,
    apercu,
    el('h3', { texte: 'Exporter les cartes' }),
    el('p', {
      class: 'explication',
      texte:
        'Un fichier CSV à ouvrir dans un tableur ou à réimporter dans un autre paquet. Les images et les sons ne sont pas exportés.',
    }),
    exporter,
  );
}
