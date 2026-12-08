import type { Projet } from '@pegase/extension-sdk';
import { bouton, el } from '../commun/dom.js';
import { date, demarrer, expliquer, p, principal } from '../commun/pegase.js';
import { etatPublication } from '../commun/publication.js';
import { LIMITES, normaliser, resume, taille, verifier, type Paquet, type Probleme } from '../format/index.js';

/**
 * Édition d'un paquet (paramètre d'adresse : identifiant du projet). Socle : titre, chiffres du paquet, vérifications
 * avant publication. La saisie des cartes, l'import, les réglages, l'aperçu et la publication arrivent avec les lots
 * suivants.
 */
const contexte = await demarrer();
const zone = principal();
const retour = bouton('Mes paquets', () => p.naviguer('paquets'), { classe: 'clair', icone: 'retour' });

let projet: Projet<Paquet>;
try {
  projet = await p.projets.lire<Paquet>(String(contexte.parametre ?? ''));
} catch (erreur) {
  zone.replaceChildren(
    el(
      'div',
      { class: 'page' },
      retour,
      el('h1', { texte: "Édition d'un paquet" }),
      el('p', { class: 'alerte', texte: expliquer(erreur) }),
    ),
  );
  throw erreur;
}
const paquet = normaliser(projet.contenu);
const titre = el('h1', { texte: projet.titre });
p.titre(`Cartes mémoire : ${projet.titre}`);

/* Titre */

const champTitre = el('input', {
  id: 'titre',
  type: 'text',
  maxlength: String(LIMITES.titre),
  autocomplete: 'off',
  required: true,
});
champTitre.value = projet.titre;
const etat = el('p', { class: 'statut', role: 'status' });
const formulaire = el(
  'form',
  { class: 'formulaire-titre', novalidate: true },
  el('label', { for: 'titre', texte: 'Titre du paquet' }),
  el(
    'div',
    { class: 'actions' },
    champTitre,
    el('button', { type: 'submit', class: 'principal', texte: 'Enregistrer' }),
  ),
  etat,
);
formulaire.addEventListener('submit', async (evenement) => {
  evenement.preventDefault();
  const valeur = champTitre.value.replace(/\s+/g, ' ').trim();
  if (!valeur) {
    etat.textContent = 'Saisissez un titre.';
    etat.classList.add('alerte');
    champTitre.setAttribute('aria-invalid', 'true');
    champTitre.focus();
    return;
  }
  try {
    projet = await p.projets.modifier<Paquet>(projet.id, { titre: valeur, contenu: paquet, version: projet.version });
    champTitre.removeAttribute('aria-invalid');
    etat.classList.remove('alerte');
    etat.textContent = 'Titre enregistré.';
    titre.textContent = projet.titre;
    p.titre(`Cartes mémoire : ${projet.titre}`);
  } catch (erreur) {
    etat.classList.add('alerte');
    etat.textContent = expliquer(erreur);
  }
});

/* Chiffres et vérifications */

const chiffres = resume(paquet);
const problemes = verifier(paquet);
const publication = etatPublication(projet.publication, projet.modifie);
const octets = taille(paquet);

function listeProblemes(gravite: Probleme['gravite'], titreListe: string): HTMLElement | null {
  const liste = problemes.filter((x) => x.gravite === gravite);
  if (liste.length === 0) return null;
  return el(
    'div',
    {},
    el('h3', { texte: `${titreListe} (${liste.length})` }),
    el(
      'ul',
      { class: 'problemes' },
      ...liste.map((x) => el('li', {}, el('strong', { texte: `${x.ou} : ` }), x.message)),
    ),
  );
}

zone.replaceChildren(
  el(
    'div',
    { class: 'page' },
    retour,
    el('p', { class: 'surtitre', texte: 'Cartes mémoire' }),
    titre,
    el(
      'p',
      { class: 'information' },
      "La saisie des cartes arrive dans une prochaine version de l'extension. Vous pouvez déjà renommer le paquet.",
    ),
    formulaire,
    el('h2', { texte: 'En bref' }),
    el(
      'ul',
      { class: 'chiffres' },
      el('li', { texte: `${chiffres.cartes} carte(s), ${chiffres.themes} thème(s)` }),
      el('li', {
        texte: `${chiffres.parType.classique} classique(s), ${chiffres.parType.saisie} à saisir, ${chiffres.parType.choix} à choix`,
      }),
      el('li', {
        texte: `Publication : ${publication.libelle}${publication.detail ? ` (${publication.detail})` : ''}`,
      }),
      el('li', { texte: `Modifié le ${date(projet.modifie)}` }),
      el('li', { texte: `Contenu : ${Math.ceil(octets / 1024)} Kio sur ${LIMITES.contenu / 1024} Kio` }),
    ),
    el('h2', { texte: 'Avant de publier' }),
    problemes.length === 0
      ? el('p', { class: 'succes', texte: 'Aucun problème : le paquet peut être publié.' })
      : el(
          'div',
          {},
          listeProblemes('bloquant', 'À corriger avant de publier'),
          listeProblemes('avertissement', 'À vérifier'),
        ),
  ),
);
