import type { Publication } from '@pegase/extension-sdk';
import { bouton, el, remplacer } from '../commun/dom.js';
import { date, expliquer, p } from '../commun/pegase.js';
import { etatPublication } from '../commun/publication.js';
import { verifier, type Probleme } from '../format/index.js';
import type { Atelier } from './atelier.js';
import type { Navigation } from './cartes.js';
import { blocCatalogue } from './catalogue.js';
import { titreVue } from './champs.js';
import { blocIntegration } from './integration.js';

export interface NavigationPublication extends Navigation {
  /** page Résultats du paquet */
  resultats: () => void;
  /** publication changée (bandeau : code et version) */
  publie: () => void;
}

/**
 * Vérifier et publier : problèmes bloquants et avertissements (chacun mène à sa carte), publication (code `ext-…`, page
 * des QR codes à imprimer, joueur), catalogue public avec sa fiche, intégration web, retrait (dépublier, désinstaller
 * des appareils), accès aux résultats. Le Core confirme chaque publication et chaque retrait.
 */
export function vuePublier(atelier: Atelier, nav: NavigationPublication): HTMLElement {
  const problemes = verifier(atelier.paquet);
  const nombreBloquants = problemes.filter((x) => x.gravite === 'bloquant').length;
  const statut = el('p', { class: 'statut', role: 'status' });
  const etatPublie = el('p', { class: 'statut-publication' });
  const details = el('div', { class: 'details-publication' });
  const zoneCatalogue = el('div', { class: 'zone-catalogue' });
  const zoneIntegration = el('div', { class: 'zone-integration' });
  const annoncer = (message: string, erreur = false): void => {
    statut.textContent = message;
    statut.classList.toggle('alerte', erreur);
  };

  const liste = (gravite: Probleme['gravite'], titre: string): HTMLElement | null => {
    const choisis = problemes.filter((x) => x.gravite === gravite);
    if (choisis.length === 0) return null;
    return el(
      'div',
      {},
      el('h4', { texte: `${titre} (${choisis.length})` }),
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

  /** Appel au Core (il demande confirmation) puis état à jour ; refus de l'auteur annoncé sans alarme */
  const agir = async (action: () => Promise<Publication>, message: (pub: Publication) => string): Promise<void> => {
    if (!(await atelier.enregistrer())) {
      annoncer("Le paquet n'est pas enregistré : réessayez dans un instant.", true);
      return;
    }
    try {
      const publication = await action();
      atelier.projet = { ...atelier.projet, publication };
      if (!publication.retrait) atelier.projet.modifie = publication.publie;
      afficher();
      nav.publie();
      annoncer(message(publication));
    } catch (erreur) {
      annoncer(expliquer(erreur), true);
    }
  };

  const publier = bouton(
    'Publier',
    () =>
      void agir(
        () => p.projets.publier(atelier.projet.id),
        (pub) => `Paquet publié : code ${pub.code}, version ${pub.version}.`,
      ),
    { classe: 'principal' },
  );
  publier.id = 'publier';
  publier.disabled = nombreBloquants > 0;
  if (nombreBloquants > 0) publier.setAttribute('aria-describedby', 'publication-impossible');
  const ouvrirJoueur = bouton('Ouvrir le joueur', () => {
    if (atelier.projet.publication?.adresse) p.ouvrirLien(atelier.projet.publication.adresse);
  });
  const imprimer = bouton('Page des QR codes à imprimer', () => {
    if (atelier.projet.publication?.codes_qr) p.ouvrirLien(atelier.projet.publication.codes_qr);
  });
  const resultats = bouton('Résultats des élèves', () => nav.resultats());
  const zoneQr = el('div', { class: 'zone-qr' });
  const depublier = bouton(
    'Dépublier',
    () =>
      void agir(
        () => p.projets.depublier(atelier.projet.id),
        () => 'Paquet dépublié : il ne peut plus être téléchargé ni révisé en ligne.',
      ),
    { classe: 'danger' },
  );
  const desinstaller = bouton(
    'Désinstaller des appareils',
    () =>
      void agir(
        () => p.projets.desinstaller(atelier.projet.id),
        () => 'Paquet désinstallé : il sera effacé des appareils à leur prochaine connexion.',
      ),
    { classe: 'danger' },
  );
  const retrait = el(
    'div',
    { class: 'retrait' },
    el('h3', { texte: 'Retrait' }),
    el('p', {
      class: 'aide discret',
      texte:
        '« Dépublier » : le paquet ne peut plus être téléchargé ni révisé en ligne ; les appareils qui l’ont gardé le révisent encore. « Désinstaller des appareils » : en plus, il est effacé du lecteur et de PégaseLab à leur prochaine connexion. Une nouvelle publication le rétablit avec le même code.',
    }),
    el('div', { class: 'actions' }, depublier, desinstaller),
  );

  function afficher(): void {
    const pub = atelier.projet.publication;
    const etat = etatPublication(pub, atelier.projet.modifie);
    etatPublie.textContent = `${etat.libelle}${etat.detail ? ` (${etat.detail})` : ''}`;
    const libelle = !pub ? 'Publier' : pub.retrait ? 'Publier de nouveau' : 'Publier la nouvelle version';
    publier.replaceChildren(libelle);
    const enLigne = Boolean(pub && !pub.retrait);
    ouvrirJoueur.hidden = !enLigne || !pub?.adresse;
    imprimer.hidden = !enLigne || !pub?.codes_qr;
    depublier.hidden = !enLigne;
    desinstaller.hidden = !pub || pub.retrait === 'desinstalle';
    resultats.hidden = !pub;
    remplacer(zoneQr, enLigne && pub?.qr_telechargement ? qrTelechargement(pub.code, pub.qr_telechargement) : null);
    retrait.hidden = !pub || pub.retrait === 'desinstalle';
    remplacer(
      details,
      pub ? el('p', {}, 'Code du parcours : ', el('strong', { class: 'code-parcours', texte: pub.code })) : null,
      enLigne && pub?.adresse
        ? el('p', { class: 'adresse-joueur', texte: `Adresse du joueur : ${pub.adresse}` })
        : null,
      pub?.retrait
        ? el('p', {
            class: 'information',
            texte: `Retiré le ${date(pub.retire ?? pub.publie)}. Une nouvelle publication le rétablit, avec le même code.`,
          })
        : null,
    );
    remplacer(
      zoneCatalogue,
      blocCatalogue({
        projet: atelier.projet.id,
        paquet: atelier.paquet,
        publication: pub,
        enregistrer: () => atelier.enregistrer(),
        changer: (nouvelle) => {
          atelier.projet = { ...atelier.projet, publication: nouvelle };
          afficher();
        },
      }),
    );
    remplacer(
      zoneIntegration,
      blocIntegration({
        pegase: p,
        projet: atelier.projet.id,
        publication: pub,
        nom: 'le paquet',
        expliquer,
        changer: (nouvelle) => {
          atelier.projet = { ...atelier.projet, publication: nouvelle };
          afficher();
        },
      }),
    );
  }
  afficher();

  const vue = el(
    'div',
    { class: 'vue' },
    titreVue('Vérifier et publier'),
    el('h3', { texte: 'Vérifications' }),
    problemes.length === 0
      ? el('p', { class: 'succes', texte: 'Aucun problème : le paquet peut être publié.' })
      : el('div', {}, liste('bloquant', 'À corriger avant de publier'), liste('avertissement', 'À vérifier')),
    el('h3', { texte: 'Publication' }),
    el('p', {
      class: 'aide discret',
      texte:
        'Publié, le paquet reçoit un code et des QR codes : les élèves le révisent dans le lecteur de Pégase et dans PégaseLab, même sans réseau. Après une modification, publiez la nouvelle version : le code ne change pas.',
    }),
    etatPublie,
    details,
    el('div', { class: 'actions' }, publier, ouvrirJoueur, imprimer, resultats),
    zoneQr,
    nombreBloquants > 0
      ? el('p', {
          id: 'publication-impossible',
          class: 'discret',
          texte: 'Corrigez les problèmes bloquants avant de publier.',
        })
      : null,
    statut,
    zoneCatalogue,
    zoneIntegration,
    retrait,
  );
  // état de la publication tenu à jour après chaque enregistrement (« modifié depuis : à republier »)
  atelier.surEnregistrement((etat) => {
    if (etat === 'enregistre' && vue.isConnected) afficher();
  });
  return vue;
}

/** Nombre de problèmes bloquants, montré dans le menu */
export const bloquants = (atelier: Atelier): number =>
  verifier(atelier.paquet).filter((x) => x.gravite === 'bloquant').length;

/**
 * Paquet publié : QR code « Télécharger dans PégaseLab » (Pégase 1.65.0, qr_telechargement), à afficher en classe ;
 * image servie par Pégase, téléchargeable en SVG
 */
function qrTelechargement(code: string, adresse: string): HTMLElement {
  return el(
    'div',
    { class: 'qr-codes' },
    el(
      'figure',
      { class: 'qr-telechargement' },
      el('img', {
        src: adresse,
        alt: `QR code de téléchargement du paquet ${code} dans PégaseLab`,
        width: '190',
        height: '221',
      }),
    ),
    el(
      'div',
      {},
      el('h3', { texte: 'Télécharger dans PégaseLab' }),
      el('p', {
        texte:
          'Ce QR code, à afficher en classe ou à distribuer, télécharge le paquet dans l’application PégaseLab (bouton +, « Scanner un QR code ») : les élèves le révisent ensuite même sans réseau. Scanné par l’appareil photo d’un téléphone sans PégaseLab, il ouvre le paquet dans le lecteur web. La page des QR codes à imprimer le reprend.',
      }),
      el(
        'p',
        {},
        el('a', {
          href: `${adresse}?telecharger=1`,
          download: `pegaselab-${code}.svg`,
          texte: 'Télécharger l’image (SVG)',
        }),
      ),
    ),
  );
}
