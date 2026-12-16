// Faux Core de Pégase pour les essais dans le navigateur : une page hôte place la page de l'extension dans une iframe
// isolée (sandbox, origine opaque, politique de sécurité stricte comme dans Pégase) et répond au pont pegase-pont/1
// avec des projets gardés en mémoire.
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

export const ORIGINE = 'http://pegase.test';
const RACINE = join(import.meta.dirname, '..', '..', 'build', 'extension');
// politique des fichiers d'extension du Core (PagesController::CSP_FICHIERS)
const CSP =
  "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'self'; style-src 'self'; " +
  "img-src 'self' data: blob:; font-src 'self'; media-src 'self' data: blob:; connect-src 'none'; form-action 'none'; " +
  "frame-src 'none'; worker-src 'none'; base-uri 'none'; frame-ancestors 'self'";
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

// script de la page hôte : pont, projets, navigation entre les pages de l'extension
function hote() {
  const PONT = 'pegase-pont/1';
  const etat = (window.etatCore = {
    navigations: [],
    titres: [],
    suppressionAcceptee: true,
    conflit: false,
    suivant: 1,
    // joueur : parcours publié, résultats reçus, état gardé « sur l'appareil » (par profil), lecteur hors ligne
    parcours: null,
    resultats: [],
    etats: {},
    stockageIndisponible: false,
    hoteAncien: false,
    // barre d'actions de l'hôte (Pégase 1.61.0) : barres reçues, dans l'ordre
    barre: false,
    barres: [],
    horsLigne: false,
    liens: [],
    // fichiers déposés par l'auteur
    fichiers: [],
    // publication confirmée par la page hôte, résultats lus par l'auteur
    publicationAcceptee: true,
    permissionResultats: true,
    resultatsAuteur: [],
    // fréquentation du parcours publié (Pégase 1.71.0) ; null : méthode inconnue d'un Pégase plus ancien
    frequentation: { telechargements: 0, lancements: 0, integrations: 0, mois: [] },
    // IA de Mon compte : { disponible, fournisseur }, ou « refuse » (permission ia:completer non accordée)
    ia: { disponible: false, fournisseur: null },
    reponseIA: null,
    erreurIA: null,
    demandesIA: [],
    // stockage privé de l'extension (préférences), gardé d'une page à l'autre
    stockage: {},
  });
  const projets = (window.projetsCore = new Map());
  const cadre = document.querySelector('iframe');
  let contexte = null;

  window.ouvrirPage = (page, parametre = null) => {
    contexte = {
      pont: PONT,
      extension: { id: 'poongaloo/cartes-memoire', version: '1.2.0' },
      utilisateur: { connecte: true, id: 'u1', niveau: 'valide' },
      permissions: [],
      page,
      parametre,
      langue: 'fr',
      ...(page === 'joueur'
        ? {
            joueur: { session: 's1', pseudo: null, parcours: 'ext-essai123' },
            horsLigne: etat.horsLigne,
            ...(etat.barre ? { barre: true } : {}),
          }
        : {}),
    };
    // téléchargements permis aux pages des auteurs (Pégase 1.57.0), jamais au joueur
    cadre.setAttribute(
      'sandbox',
      page === 'joueur' ? 'allow-scripts allow-forms' : 'allow-scripts allow-forms allow-downloads',
    );
    cadre.src = page === 'joueur' ? '/ext/joueur/index.html' : `/ext/interface/${page}.html`;
  };
  window.ajouterProjet = (projet) => projets.set(projet.id, projet);
  // action de la barre touchée par la personne (notification « action »)
  window.toucherAction = (id) =>
    cadre.contentWindow.postMessage({ pont: PONT, type: 'notification', nom: 'action', donnees: { id } }, '*');

  const erreur = (code, message) => ({ ok: false, erreur: { code, message } });
  const cleProfil = (profil) => (profil ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  const maintenant = () => new Date().toISOString();
  const methodes = {
    'projets.lister': () => ({ projets: [...projets.values()] }),
    'projets.lire': ({ id }) => projets.get(id) ?? erreur('introuvable', 'Projet introuvable.'),
    'projets.creer': ({ titre, contenu }) => {
      const id = `p${etat.suivant++}`;
      const projet = { id, titre, contenu, version: 1, cree: maintenant(), modifie: maintenant(), publication: null };
      projets.set(id, projet);
      return projet;
    },
    'projets.modifier': ({ id, titre, contenu, version }) => {
      const projet = projets.get(id);
      if (!projet) return erreur('introuvable', 'Projet introuvable.');
      if (etat.conflit || projet.version !== version) return erreur('conflit', 'Version dépassée.');
      Object.assign(projet, { titre, contenu, version: version + 1, modifie: maintenant() });
      return projet;
    },
    'fichiers.lister': () => ({ fichiers: etat.fichiers }),
    'fichiers.deposer': (_p, fichier) => {
      const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
      const n = etat.fichiers.length + 1;
      const id = '01JD8Z6Q3K5V7W9X1Y2Z3A4B' + alphabet[Math.floor(n / 32) % 32] + alphabet[n % 32];
      const depose = {
        id,
        type: fichier.type,
        nature: fichier.type.startsWith('audio/') ? 'audio' : 'image',
        taille: fichier.size,
        largeur: 160,
        hauteur: 90,
        nom: fichier.name ?? null,
      };
      etat.fichiers.unshift(depose);
      return depose;
    },
    // publication, catalogue, intégration web, retrait, résultats (repris du faux Core d'Escape Place)
    'projets.publier': ({ id, acces, vignette }) => {
      const projet = projets.get(id);
      if (!projet) return erreur('introuvable', 'Projet introuvable.');
      if (!etat.publicationAcceptee) return erreur('annule_par_utilisateur', 'Annulé.');
      const version = (projet.publication?.version ?? 0) + 1;
      etat.acces = acces ?? [];
      etat.vignette = vignette;
      projet.publication = {
        code: 'ext-essai123',
        version,
        publie: maintenant(),
        adresse: 'http://pegase.test/extensions/joueur/ext-essai123',
        codes_qr: 'http://pegase.test/extensions/parcours/ext-essai123/codes',
        qr_telechargement: 'http://pegase.test/lecteur/api/qrcode/ext-essai123',
        vignette: vignette ?? null,
        // choix gardés d'une publication à la suivante, comme le vrai Core
        ...(projet.publication && !projet.publication.retrait
          ? {
              integration_web: projet.publication.integration_web,
              au_catalogue: projet.publication.au_catalogue,
            }
          : {}),
        ...(projet.publication?.fiche_catalogue ? { fiche_catalogue: projet.publication.fiche_catalogue } : {}),
      };
      return projet.publication;
    },
    // catalogue public (Pégase 1.58.0) : fiche contrôlée, intégration web activée, fiches reçues gardées
    'catalogue.listes': () => ({
      categories: [
        { valeur: 3, libelle: 'Histoire' },
        { valeur: 12, libelle: 'Sciences' },
      ],
      niveaux: [
        { valeur: 2, libelle: 'Primaire' },
        { valeur: 3, libelle: 'Collège' },
      ],
      classes: [{ valeur: 9, libelle: '6e' }],
      licences: [
        { valeur: 1, libelle: 'CC BY' },
        { valeur: 7, libelle: 'Licence personnelle' },
      ],
    }),
    'projets.cataloguer': ({ id, catalogue, fiche }) => {
      const projet = projets.get(id);
      if (!projet?.publication || projet.publication.retrait)
        return erreur('invalide', 'Publiez ce parcours avant de le proposer au catalogue.');
      if (!etat.publicationAcceptee) return erreur('annule_par_utilisateur', 'Annulé.');
      if (catalogue) {
        if (!fiche?.description || !fiche.categories.length || !fiche.niveaux.length || !fiche.cgu)
          return erreur('invalide', 'Fiche du catalogue incomplète.');
        (etat.fiches ??= []).push(fiche);
        Object.assign(projet.publication, { fiche_catalogue: fiche, integration_web: true });
      }
      projet.publication.au_catalogue = catalogue === true;
      return projet.publication;
    },
    // intégration web (Pégase 1.55.0) : choix gardé dans la publication, codes à copier quand il est fait
    'projets.integrer': ({ id, web }) => {
      const projet = projets.get(id);
      if (!projet?.publication) return erreur('introuvable', "Ce projet n'est pas publié.");
      if (web && projet.publication.retrait)
        return erreur(
          'invalide',
          "Ce parcours est retiré : publiez-le de nouveau avant de l'intégrer dans d'autres sites.",
        );
      const code = projet.publication.code;
      const carte = `http://pegase.test/carte/${code}`;
      delete projet.publication.integration;
      Object.assign(
        projet.publication,
        { integration_web: web === true },
        web
          ? {
              integration: {
                spip: `<pegase|code=${code}>`,
                wordpress: `[pegase code="${code}"]`,
                moodle: `[pegase code=${code}]`,
                carte,
                iframe: `<iframe src="${carte}" title="Parcours PégaseLab ${code}" width="640" height="600"></iframe>`,
              },
            }
          : {},
      );
      return projet.publication;
    },
    'projets.integrations': () => ({
      parties: 3,
      sites: [
        { site: 'ent.example', parties: 2, dernierePartie: maintenant() },
        { site: null, parties: 1, dernierePartie: maintenant() },
      ],
    }),
    'projets.statistiques': () => etat.frequentation ?? erreur('invalide', 'Méthode inconnue.'),
    'projets.depublier': ({ id }) => {
      const projet = projets.get(id);
      if (!projet?.publication) return erreur('introuvable', 'Parcours introuvable.');
      Object.assign(projet.publication, { retrait: 'depublie', retire: maintenant(), au_catalogue: false });
      return projet.publication;
    },
    'projets.desinstaller': ({ id }) => {
      const projet = projets.get(id);
      if (!projet?.publication) return erreur('introuvable', 'Parcours introuvable.');
      Object.assign(projet.publication, { retrait: 'desinstalle', retire: maintenant(), au_catalogue: false });
      return projet.publication;
    },
    'resultats.lister': () =>
      etat.permissionResultats
        ? { resultats: etat.resultatsAuteur }
        : erreur('permission_refusee', 'Permission refusée.'),
    'stockage.lister': ({ collection }) => ({
      documents: Object.entries(etat.stockage[collection] ?? {}).map(([cle, d]) => ({ cle, ...d })),
      suivant: null,
    }),
    'stockage.ecrire': ({ collection, cle, valeur }) => {
      const documents = (etat.stockage[collection] ??= {});
      documents[cle] = { valeur, version: (documents[cle]?.version ?? 0) + 1, modifie: maintenant() };
      return { cle, ...documents[cle] };
    },
    'ia.disponible': () => (etat.ia === 'refuse' ? erreur('permission_refusee', 'ia:completer') : etat.ia),
    'ia.completer': (demande) => {
      etat.demandesIA.push(demande);
      return etat.erreurIA ? erreur(etat.erreurIA.code, etat.erreurIA.message) : { resultat: etat.reponseIA };
    },
    'parcours.lire': () => etat.parcours ?? erreur('introuvable', 'Parcours introuvable.'),
    'resultats.enregistrer': (resultat) => {
      etat.resultats.push(resultat);
      return { enregistre: true };
    },
    // image de remplacement (data: est permis aux images par la politique du Core)
    'fichiers.adresse': ({ id }) => ({
      adresse:
        'data:image/svg+xml,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#5a6b7d"/><text x="8" y="50" fill="#fff" font-size="12">${id.slice(-4)}</text></svg>`,
        ),
      expire: '2099-01-01T00:00:00Z',
    }),
    // état du joueur (Pégase 1.60.0) : profil comparé sans casse ni espaces en trop, comme les hôtes de Pégase
    'joueur.etat.lire': ({ profil }) => {
      // hôte antérieur à Pégase 1.60.0 : réponse du lecteur à une méthode qu'il ne connaît pas
      if (etat.hoteAncien) return erreur('permission_refusee', 'Opération indisponible dans le joueur hors ligne.');
      if (etat.stockageIndisponible) return erreur('stockage_indisponible', 'Stockage indisponible.');
      return etat.etats[cleProfil(profil)] ?? { valeur: null, modifie: null };
    },
    'joueur.etat.ecrire': ({ profil, valeur }) => {
      if (etat.stockageIndisponible) return erreur('stockage_indisponible', 'Stockage indisponible.');
      const modifie = new Date().toISOString();
      etat.etats[cleProfil(profil)] = { valeur, modifie };
      return { modifie };
    },
    'joueur.barre.definir': (barre) => {
      if (!etat.barre) return erreur('permission_refusee', 'Opération indisponible dans le joueur hors ligne.');
      etat.barres.push(barre);
      return { affichee: true };
    },
    'joueur.etat.effacer': ({ profil }) => {
      const present = cleProfil(profil) in etat.etats;
      Reflect.deleteProperty(etat.etats, cleProfil(profil));
      return { efface: present };
    },
    'projets.supprimer': ({ id }) => {
      if (!etat.suppressionAcceptee) return erreur('annule_par_utilisateur', 'Annulé.');
      projets.delete(id);
      return null;
    },
  };

  window.addEventListener('message', (evenement) => {
    const m = evenement.data;
    if (evenement.source !== cadre.contentWindow || !m || m.pont !== PONT) return;
    const repondre = (message) => cadre.contentWindow.postMessage({ pont: PONT, ...message }, '*');
    if (m.type === 'signal') {
      if (m.signal === 'pret') repondre({ type: 'notification', nom: 'contexte', donnees: contexte });
      if (m.signal === 'titre') etat.titres.push(m.texte);
      if (m.signal === 'naviguer') {
        etat.navigations.push({ page: m.page, parametre: m.parametre ?? null });
        window.ouvrirPage(m.page, m.parametre ?? null);
      }
      if (m.signal === 'hauteur') cadre.style.height = `${m.hauteur}px`;
      if (m.signal === 'lien') etat.liens.push(m.adresse);
      return;
    }
    if (m.type === 'requete') {
      const methode = methodes[m.methode];
      const resultat = methode
        ? structuredClone(methode(m.parametres ?? {}, m.fichier))
        : erreur('methode_inconnue', m.methode);
      if (resultat && resultat.ok === false) repondre({ type: 'reponse', id: m.id, ...resultat });
      else repondre({ type: 'reponse', id: m.id, ok: true, resultat });
    }
  });
}

const PAGE_HOTE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Pégase (essai)</title>
<style>body{margin:0}iframe{border:0;width:100%;height:600px;display:block}</style></head>
<body><iframe title="Contenu d'extension" sandbox="allow-scripts allow-forms"></iframe><script>(${hote})()</script></body></html>`;

/** Navigateur prêt : Chromium de Playwright, ou celui désigné par CHROMIUM */
export async function lancer() {
  return chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
}

/** Onglet avec le faux Core ; renvoie l'onglet et le cadre de l'extension */
export async function ouvrir(
  navigateur,
  {
    largeur = 1280,
    projets = [],
    page = 'paquets',
    parametre = null,
    parcours = null,
    etats = {},
    stockageIndisponible = false,
    hoteAncien = false,
    barre = false,
    horsLigne = false,
    horloge = null,
    resultatsAuteur = [],
    permissionResultats = true,
    frequentation = { telechargements: 0, lancements: 0, integrations: 0, mois: [] },
    ia = { disponible: false, fournisseur: null },
    reponseIA = null,
    erreurIA = null,
  } = {},
) {
  const contexteNavigateur = await navigateur.newContext({
    viewport: { width: largeur, height: 900 },
    locale: 'fr-FR',
  });
  const onglet = await contexteNavigateur.newPage();
  const erreurs = [];
  // axe-core relit les feuilles de style par fetch, ce que la politique du Core interdit : ce n'est pas l'extension
  const axe =
    /^Connecting to '[^']+\.css' violates the following Content Security Policy directive: "connect-src 'none'"/;
  onglet.on('console', (m) => m.type() === 'error' && !axe.test(m.text()) && erreurs.push(m.text()));
  onglet.on('pageerror', (e) => erreurs.push(e.message));
  await onglet.route(`${ORIGINE}/**`, (route) => {
    const chemin = new URL(route.request().url()).pathname;
    if (chemin === '/') return route.fulfill({ contentType: 'text/html', body: PAGE_HOTE });
    // QR code « Télécharger dans PégaseLab » servi par Pégase (1.65.0)
    if (chemin.startsWith('/lecteur/api/qrcode/'))
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 190 221"><rect width="190" height="221" fill="#fff"/><rect x="20" y="20" width="150" height="150"/></svg>',
      });
    if (!chemin.startsWith('/ext/') || chemin.includes('..')) return route.fulfill({ status: 404 });
    try {
      const corps = readFileSync(join(RACINE, chemin.slice(5)));
      return route.fulfill({
        body: corps,
        headers: {
          'content-type': TYPES[extname(chemin)] ?? 'application/octet-stream',
          'content-security-policy': chemin.startsWith('/ext/interface/')
            ? CSP.replace('sandbox allow-scripts allow-forms', 'sandbox allow-scripts allow-forms allow-downloads')
            : CSP,
          'access-control-allow-origin': '*',
        },
      });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });
  // horloge maîtrisée (jour de la séance, chronomètre) : installée avant le chargement, dans l'iframe aussi
  if (horloge) await onglet.clock.install({ time: horloge });
  await onglet.goto(`${ORIGINE}/`);
  await onglet.evaluate((o) => Object.assign(window.etatCore, o), {
    parcours,
    etats,
    stockageIndisponible,
    hoteAncien,
    barre,
    horsLigne,
    resultatsAuteur,
    permissionResultats,
    frequentation,
    ia,
    reponseIA,
    erreurIA,
  });
  for (const projet of projets) await onglet.evaluate((p) => window.ajouterProjet(p), projet);
  await onglet.evaluate(([pg, pa]) => window.ouvrirPage(pg, pa), [page, parametre]);
  const cadre = onglet.frameLocator('iframe');
  return {
    onglet,
    cadre,
    erreurs,
    core: () => onglet.evaluate(() => ({ ...window.etatCore, projets: [...window.projetsCore.values()] })),
  };
}

/** Cadre Playwright de l'extension (pour axe-core) */
export const cadreExtension = (onglet) => onglet.frames().find((f) => f !== onglet.mainFrame());
