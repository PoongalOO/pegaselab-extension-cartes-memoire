import { bouton, el } from '../commun/dom.js';
import { expliquer } from '../commun/pegase.js';
import { LIMITES, type Face } from '../format/index.js';
import { decrireFichier, natureDe, type Atelier, type NatureMedia } from './atelier.js';
import { caseACocher, champTexte } from './champs.js';

/**
 * Image ou son d'une face : aperçu, dépôt d'un fichier (il devient celui de la face), choix parmi les fichiers déjà
 * déposés, retrait ; texte alternatif ou transcription. Les fichiers restent dans le compte de l'auteur.
 */
export function choixMedia(atelier: Atelier, face: Face, nature: NatureMedia, prefixe: string): HTMLElement {
  const conteneur = el('div', { class: `media media-${nature}` });
  const statut = el('p', { class: 'statut', role: 'status' });
  const libelle = nature === 'image' ? 'Image' : 'Son';

  const dessiner = (): void => {
    const actuel = nature === 'image' ? face.image?.fichier : face.son?.fichier;
    const apercu = actuel
      ? nature === 'image'
        ? el('img', { class: 'miniature', alt: face.image?.decorative ? '' : (face.image?.alternative ?? '') })
        : el('audio', { controls: true, preload: 'none' })
      : null;
    if (apercu && actuel) {
      void atelier.adresse(actuel).then(
        (adresse) => ((apercu as HTMLImageElement | HTMLAudioElement).src = adresse),
        () => apercu.replaceWith(el('p', { class: 'alerte', texte: 'Fichier introuvable : choisissez-en un autre.' })),
      );
    }

    const depot = el('input', {
      id: `${prefixe}-${nature}-fichier`,
      type: 'file',
      accept:
        nature === 'image'
          ? 'image/png,image/jpeg,image/webp,image/gif'
          : 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/webm',
    });
    depot.addEventListener('change', async () => {
      const fichier = depot.files?.[0];
      if (!fichier) return;
      statut.textContent = 'Envoi…';
      try {
        const depose = await atelier.deposer(fichier, (envoye, total) => {
          statut.textContent = `Envoi : ${Math.round((envoye / Math.max(1, total)) * 100)} %`;
        });
        choisir(depose.id);
        statut.textContent = `${libelle} ajouté${nature === 'image' ? 'e' : ''}.`;
      } catch (erreur) {
        statut.textContent = expliquer(erreur);
      }
    });

    const existants = el(
      'select',
      { id: `${prefixe}-${nature}-existant` },
      el('option', { value: '', texte: 'Choisir…' }),
    );
    void atelier.listerFichiers().then(
      (fichiers) => {
        for (const f of fichiers.filter((x) => natureDe(x) === nature)) {
          existants.append(el('option', { value: f.id, texte: decrireFichier(f), selected: f.id === actuel }));
        }
      },
      () => existants.remove(),
    );
    existants.addEventListener('change', () => existants.value && choisir(existants.value));

    const details =
      actuel && nature === 'image' && face.image
        ? [
            champTexte({
              libelle: 'Texte alternatif (ce que montre l’image)',
              valeur: face.image.alternative,
              max: LIMITES.alternative,
              id: `${prefixe}-alternative`,
              surSaisie: (v) => {
                if (face.image) face.image.alternative = v;
                atelier.modifie();
              },
            }),
            caseACocher({
              libelle: 'Image décorative (rien à décrire)',
              valeur: face.image.decorative,
              surChange: (v) => {
                if (face.image) {
                  face.image.decorative = v;
                  if (v) face.image.alternative = '';
                }
                atelier.modifie();
                dessiner();
              },
            }),
          ]
        : actuel && nature === 'audio' && face.son
          ? [
              champTexte({
                libelle: 'Transcription (facultative)',
                valeur: face.son.transcription,
                max: LIMITES.transcription,
                lignes: 2,
                surSaisie: (v) => {
                  if (face.son) face.son.transcription = v;
                  atelier.modifie();
                },
              }),
            ]
          : [];

    conteneur.replaceChildren(
      el(
        'fieldset',
        {},
        el('legend', { texte: libelle }),
        apercu,
        ...details,
        el(
          'div',
          { class: 'actions' },
          el('label', {
            for: depot.id,
            class: 'bouton-fichier',
            texte: actuel ? `Remplacer : déposer un fichier` : 'Déposer un fichier',
          }),
          depot,
          el('label', { for: existants.id, class: 'visuellement-cache', texte: `${libelle} déjà déposé` }),
          existants,
          actuel
            ? bouton(
                `Retirer ${nature === 'image' ? 'l’image' : 'le son'}`,
                () => {
                  if (nature === 'image') face.image = null;
                  else face.son = null;
                  atelier.modifie();
                  dessiner();
                },
                { classe: 'clair' },
              )
            : null,
        ),
        statut,
      ),
    );
  };

  const choisir = (id: string): void => {
    if (nature === 'image') face.image = { fichier: id, alternative: face.image?.alternative ?? '', decorative: false };
    else face.son = { fichier: id, transcription: face.son?.transcription ?? '' };
    atelier.modifie();
    dessiner();
  };

  dessiner();
  return conteneur;
}
