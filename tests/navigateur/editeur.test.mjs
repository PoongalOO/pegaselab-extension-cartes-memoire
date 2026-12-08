// Éditeur d'un paquet dans Chromium, avec le faux Core : saisie rapide au clavier, liste, fiche d'une carte (types,
// image), thèmes, import et export CSV, réglages de révision, vérifications, conflit, aperçu ; accessibilité
// (axe-core) et téléphone. Nécessite build/extension (npm test ou npm run construire).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import { lancer, ouvrir } from './faux-core.mjs';

let navigateur;
before(async () => {
  navigateur = await lancer();
});
after(() => navigateur?.close());

const exemple = JSON.parse(readFileSync('tests/donnees/exemple.json', 'utf8'));
const projet = (contenu = exemple, titre = 'Capitales') => ({
  id: 'a1',
  titre,
  contenu,
  version: 1,
  cree: '2026-12-01T08:00:00Z',
  modifie: '2026-12-01T08:00:00Z',
  publication: null,
});
const vide = { format: 1, reglages: {}, themes: [], cartes: [] };

async function sansViolation(onglet) {
  const { violations } = await new AxeBuilder({ page: onglet })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    [],
  );
}

const editeur = (contenu, options = {}) =>
  ouvrir(navigateur, { projets: [projet(contenu)], page: 'edition', parametre: 'a1', ...options });

/** Contenu enregistré par le Core, quand il remplit la condition (enregistrement automatique après un délai) */
async function enregistre(onglet, condition, delai = 5000) {
  const fin = Date.now() + delai;
  for (;;) {
    const contenu = await onglet.evaluate(() => window.projetsCore.get('a1'));
    if (condition(contenu)) return contenu;
    if (Date.now() > fin) throw new Error('enregistrement attendu : ' + JSON.stringify(contenu?.contenu).slice(0, 300));
    await onglet.waitForTimeout(100);
  }
}

test('saisie rapide : 30 cartes au clavier, enregistrées ; menu et liste à jour ; aucune violation', async () => {
  const { onglet, cadre, erreurs } = await editeur(vide);
  await cadre.locator('h1', { hasText: 'Capitales' }).waitFor();
  await cadre.getByText('Brouillon : pas encore publié').waitFor();
  await sansViolation(onglet);
  const recto = cadre.getByLabel('Recto (question)');
  await recto.click();
  const debut = Date.now();
  for (let i = 1; i <= 30; i++) {
    await onglet.keyboard.type(`Question ${i}`);
    await onglet.keyboard.press('Enter');
    await onglet.keyboard.type(`Réponse ${i}`);
    await onglet.keyboard.press('Enter');
  }
  const duree = Date.now() - debut;
  await cadre.getByText('Carte 30 ajoutée : « Question 30 ».').waitFor();
  assert.ok(await recto.evaluate((e) => e === document.activeElement), 'focus revenu au recto');
  assert.equal(await cadre.locator('.table-cartes tbody tr').count(), 30);
  await cadre.locator('#onglet-cartes', { hasText: 'Cartes (30)' }).waitFor();
  const p = await enregistre(onglet, (x) => x.contenu.cartes.length === 30);
  assert.deepEqual([p.contenu.cartes[29].recto.texte, p.contenu.cartes[29].verso.texte], ['Question 30', 'Réponse 30']);
  assert.equal(new Set(p.contenu.cartes.map((c) => c.id)).size, 30);
  await cadre.locator('.etat-enregistrement', { hasText: 'Enregistré' }).waitFor();
  console.log(`30 cartes saisies au clavier en ${Math.round(duree / 1000)} s`);
  // Maj+Entrée : retour à la ligne dans le recto ; carte incomplète refusée
  await recto.click();
  await onglet.keyboard.type('Ligne 1');
  await onglet.keyboard.press('Shift+Enter');
  await onglet.keyboard.type('Ligne 2');
  assert.equal(await recto.inputValue(), 'Ligne 1\nLigne 2');
  await cadre.getByRole('button', { name: 'Ajouter la carte' }).click();
  await cadre.getByText('Écrivez le verso de la carte.').waitFor();
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('liste : recherche, monter et descendre, supprimer puis annuler, recto en double signalé', async () => {
  const contenu = structuredClone(exemple);
  contenu.cartes[4].recto.texte = 'Capitale de la Suède';
  const { onglet, cadre, erreurs } = await editeur(contenu);
  await cadre.locator('.table-cartes tbody tr').first().waitFor();
  assert.equal(await cadre.locator('.badge', { hasText: 'recto en double' }).count(), 2);
  await cadre.getByLabel('Rechercher').fill('norvege');
  await cadre.getByText('1 carte(s) sur 6.').waitFor();
  assert.deepEqual(await cadre.locator('.table-cartes tbody th').allInnerTexts(), ['Capitale de la Norvège']);
  await cadre.getByLabel('Rechercher').fill('');
  await cadre.getByRole('button', { name: 'Descendre « Capitale de la Suède »' }).first().click();
  await cadre.getByText('déplacée en position 2', { exact: false }).waitFor();
  let p = await enregistre(onglet, (x) => x.contenu.cartes[1].id === 'c1');
  assert.deepEqual(
    p.contenu.cartes.slice(0, 2).map((c) => c.id),
    ['c2', 'c1'],
  );
  await cadre.getByRole('button', { name: "Supprimer « Formule de l'eau »" }).click();
  await cadre.getByText('supprimée.', { exact: false }).waitFor();
  await enregistre(onglet, (x) => x.contenu.cartes.length === 5);
  await cadre.getByRole('button', { name: 'Annuler' }).click();
  await cadre.getByText('Carte rétablie.').waitFor();
  p = await enregistre(onglet, (x) => x.contenu.cartes.length === 6);
  assert.equal(p.contenu.cartes[5].id, 'c6');
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('fiche d’une carte : texte, type à saisir et réponses, choix, thème, pour aller plus loin, image', async () => {
  const { onglet, cadre, erreurs, core } = await editeur(exemple);
  await cadre.getByRole('button', { name: 'Capitale de la Suède', exact: true }).click();
  await cadre.locator('#titre-vue', { hasText: 'Carte 1 sur 6' }).waitFor();
  await sansViolation(onglet);
  await cadre.locator('#verso-texte').fill('Stockholm (Suède)');
  await cadre.getByLabel('Type de carte').selectOption('saisie');
  const reponses = cadre.getByLabel('Réponses acceptées (une par ligne)');
  await reponses.fill('Stockholm\n\nstockholm \nSthlm');
  await cadre.getByLabel('Thème').selectOption({ label: 'Europe du Sud' });
  await cadre
    .locator('fieldset', { hasText: 'Pour aller plus loin' })
    .getByLabel('Lien (adresse d’un site)')
    .fill('https://fr.wikipedia.org/wiki/Stockholm');
  let p = await enregistre(onglet, (x) => x.contenu.cartes[0].acceptees.length === 3 && x.contenu.cartes[0].plus?.lien);
  const c1 = p.contenu.cartes[0];
  assert.deepEqual(
    [c1.verso.texte, c1.type, c1.acceptees, c1.theme, c1.plus.lien],
    [
      'Stockholm (Suède)',
      'saisie',
      ['Stockholm', 'stockholm', 'Sthlm'],
      't2',
      'https://fr.wikipedia.org/wiki/Stockholm',
    ],
  );
  // image déposée au recto : texte alternatif à écrire, sinon la vérification le signale
  await cadre
    .locator('#recto-image-fichier')
    .setInputFiles({ name: 'drapeau.png', mimeType: 'image/png', buffer: Buffer.from('89504e47', 'hex') });
  await cadre.getByText('Image ajoutée.').waitFor();
  await cadre.locator('.face-edition.recto img.miniature').waitFor();
  p = await enregistre(onglet, (x) => x.contenu.cartes[0].recto.image);
  assert.equal(p.contenu.cartes[0].recto.image.fichier, (await core()).fichiers[0].id);
  await cadre.getByRole('button', { name: 'Vérifier' }).click();
  await cadre.getByText("L'image du recto n'a pas de texte alternatif", { exact: false }).waitFor();
  await cadre.getByRole('button', { name: 'Modifier Carte 1 (« Capitale de la Suède »)' }).click();
  await cadre.getByLabel('Texte alternatif (ce que montre l’image)').fill('Drapeau bleu à croix jaune');
  await enregistre(onglet, (x) => x.contenu.cartes[0].recto.image.alternative === 'Drapeau bleu à croix jaune');
  // carte à choix : mauvaises réponses de l'auteur
  await cadre.getByRole('button', { name: 'Carte suivante' }).click();
  await cadre.locator('#titre-vue', { hasText: 'Carte 2 sur 6' }).waitFor();
  await cadre.getByLabel('Type de carte').selectOption('choix');
  await cadre.getByLabel('Mauvaise réponse 1').fill('Bergen');
  await cadre.getByLabel('Mauvaise réponse 3').fill('Trondheim');
  p = await enregistre(onglet, (x) => x.contenu.cartes[1].propositions.length === 2);
  assert.deepEqual(p.contenu.cartes[1].propositions, ['Bergen', 'Trondheim']);
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: 'Supprimer la carte' }).click();
  await cadre.locator('#titre-vue', { hasText: 'Cartes' }).waitFor();
  await enregistre(onglet, (x) => x.contenu.cartes.length === 5);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('thèmes : ajouter, renommer, supprimer puis annuler', async () => {
  const { onglet, cadre, erreurs } = await editeur(exemple);
  await cadre.getByRole('button', { name: 'Thèmes (2)' }).click();
  await cadre.getByLabel('Nouveau thème').fill('Europe de l’Est');
  await onglet.keyboard.press('Enter');
  await cadre.getByText('Thème « Europe de l’Est » ajouté.').waitFor();
  await cadre.getByLabel('Nom du thème 1').fill('Nord');
  let p = await enregistre(onglet, (x) => x.contenu.themes.length === 3 && x.contenu.themes[0].nom === 'Nord');
  assert.deepEqual(
    p.contenu.themes.map((t) => t.nom),
    ['Nord', 'Europe du Sud', 'Europe de l’Est'],
  );
  await cadre.locator('#onglet-themes', { hasText: 'Thèmes (3)' }).waitFor();
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: 'Supprimer le thème « Nord »' }).click();
  await cadre.getByText('3 carte(s) passent sans thème.', { exact: false }).waitFor();
  p = await enregistre(onglet, (x) => x.contenu.themes.length === 2);
  assert.equal(p.contenu.cartes.filter((c) => c.theme === 't1').length, 0);
  await cadre.getByRole('button', { name: 'Annuler' }).click();
  p = await enregistre(onglet, (x) => x.contenu.themes.length === 3);
  assert.equal(p.contenu.cartes.filter((c) => c.theme === 't1').length, 3);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('importer : texte collé et fichier CSV en Windows-1252, aperçu, ajout ; exporter en CSV', async () => {
  const { onglet, cadre, erreurs } = await editeur(exemple);
  await cadre.getByRole('button', { name: 'Importer et exporter' }).click();
  await cadre
    .getByLabel('Lignes du tableau')
    .fill(
      'Capitale de la Grèce\tAthènes\tEurope du Sud\nCapitale de la Pologne\tVarsovie\tEurope de l’Est\n\tsans recto\n',
    );
  await cadre.getByRole('button', { name: 'Voir l’aperçu' }).click();
  await cadre.getByText('Aperçu : 2 carte(s) à ajouter').waitFor();
  await cadre.getByText('Thèmes créés : Europe de l’Est.').waitFor();
  await cadre.getByText('1 ligne(s) ignorée(s) : ligne 3 (recto vide).').waitFor();
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: 'Ajouter les 2 cartes au paquet' }).click();
  await cadre.getByText('2 carte(s) ajoutée(s), 1 thème(s) créé(s). Le paquet compte 8 carte(s).').waitFor();
  let p = await enregistre(onglet, (x) => x.contenu.cartes.length === 8);
  assert.deepEqual(p.contenu.cartes[6].theme, 't2', 'thème existant réutilisé');
  // fichier d'un tableur sous Windows : point-virgule, accents en Windows-1252
  const csv = Buffer.from([
    ...Buffer.from('Recto;Verso\n', 'latin1'),
    ...Buffer.from('Capitale de la Hongrie;Budapest\nÉlève;Pupil\n', 'latin1'),
  ]);
  await cadre.getByLabel('Ou un fichier CSV').setInputFiles({ name: 'cartes.csv', mimeType: 'text/csv', buffer: csv });
  await cadre.getByText('Ligne d’en-tête reconnue.').waitFor();
  assert.ok((await cadre.locator('.apercu-import tbody').innerText()).includes('Élève'));
  await cadre.getByRole('button', { name: 'Ajouter les 2 cartes au paquet' }).click();
  p = await enregistre(onglet, (x) => x.contenu.cartes.length === 10);
  assert.equal(p.contenu.cartes[9].recto.texte, 'Élève');
  // export
  const [telechargement] = await Promise.all([
    onglet.waitForEvent('download'),
    cadre.getByRole('button', { name: 'Télécharger les cartes (CSV)' }).click(),
  ]);
  assert.equal(telechargement.suggestedFilename(), 'Capitales.csv');
  const contenu = readFileSync(await telechargement.path(), 'utf8');
  assert.ok(contenu.startsWith('﻿Recto;Verso;Thème;Réponses acceptées;Pour aller plus loin'));
  assert.ok(contenu.includes('Élève;Pupil;;;'));
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('général et révision : titre, consigne, réglages bornés, au moins un mode', async () => {
  const { onglet, cadre, erreurs, core } = await editeur(exemple);
  await cadre.getByRole('button', { name: 'Général' }).click();
  await cadre.getByLabel('Titre du paquet').fill('Capitales d’Europe');
  await cadre.locator('h1', { hasText: 'Capitales d’Europe' }).waitFor();
  await cadre.getByLabel('Consigne de l’accueil').fill('Révisez **chaque** jour.');
  await enregistre(
    onglet,
    (x) => x.titre === 'Capitales d’Europe' && x.contenu.reglages.consigne === 'Révisez **chaque** jour.',
  );
  assert.ok((await core()).titres.includes('Cartes mémoire : Capitales d’Europe'));
  await sansViolation(onglet);

  await cadre.getByRole('button', { name: 'Révision' }).click();
  await cadre.getByLabel('Type des cartes par défaut').selectOption('saisie');
  await cadre.getByLabel('Sens des questions').selectOption('les-deux');
  const parSeance = cadre.getByLabel('Cartes par séance', { exact: true });
  await parSeance.fill('500');
  await parSeance.press('Tab');
  assert.equal(await parSeance.inputValue(), '100');
  await cadre.getByLabel('Sur le trimestre (3, 7, 15, 30 jours)').check();
  await cadre.getByLabel('Personnalisé').check();
  await cadre.getByLabel('Boîte 5 : revient après (jours)').fill('60');
  await cadre.getByLabel('Boîte 5 : revient après (jours)').press('Tab');
  await cadre.getByLabel('Découvrir les cartes').uncheck();
  await cadre.getByLabel('Défi avec score').uncheck();
  // dernier mode : la case reste cochée (click : uncheck() exigerait qu'elle se décoche)
  await cadre.getByLabel('Réviser (boîtes de Leitner)').click();
  await cadre.getByText('Il faut au moins un mode.').waitFor();
  assert.equal(await cadre.getByLabel('Réviser (boîtes de Leitner)').isChecked(), true);
  await cadre.getByLabel('Pseudo de l’élève').selectOption('demande');
  const p = await enregistre(
    onglet,
    (x) => x.contenu.reglages.pseudo === 'demande' && x.contenu.reglages.intervalles[4] === 60,
  );
  const r = p.contenu.reglages;
  assert.deepEqual(
    [r.type, r.sens, r.cartesParSeance, r.intervalles, r.modes],
    ['saisie', 'les-deux', 100, [0, 3, 7, 15, 60], { decouvrir: false, reviser: true, defi: false }],
  );
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('conflit d’enregistrement expliqué, avec « Recharger » ; paquet introuvable', async () => {
  const { onglet, cadre } = await editeur(exemple);
  await onglet.evaluate(() => (window.etatCore.conflit = true));
  await cadre.getByLabel('Recto (question)').fill('Capitale de Malte');
  await cadre.getByLabel('Verso (réponse)').fill('La Valette');
  await cadre.getByRole('button', { name: 'Ajouter la carte' }).click();
  await cadre.locator('.etat-enregistrement', { hasText: 'modifié ailleurs' }).waitFor();
  await cadre.getByRole('button', { name: 'Recharger' }).waitFor();
  await onglet.close();

  const introuvable = await ouvrir(navigateur, { page: 'edition', parametre: 'zz' });
  await introuvable.cadre.getByText('Paquet introuvable', { exact: false }).waitFor();
  await introuvable.cadre.getByRole('button', { name: 'Mes paquets' }).click();
  await introuvable.cadre.locator('h1', { hasText: 'Mes paquets' }).waitFor();
  await introuvable.onglet.close();
});

test('aperçu : le joueur avec le contenu enregistré, élève qui commence ou qui a déjà révisé ; rien d’envoyé', async () => {
  const { onglet, cadre, erreurs, core } = await editeur(exemple);
  await cadre.getByRole('button', { name: 'Aperçu comme un élève' }).click();
  await cadre.locator('.barre-apercu').waitFor();
  await cadre.locator('.jeu-apercu h1', { hasText: 'Capitales' }).waitFor();
  assert.deepEqual((await core()).navigations.at(-1), { page: 'apercu', parametre: 'a1' });
  await cadre.getByText('Aujourd’hui : 0 carte à revoir, 6 nouvelles.').waitFor();
  await cadre.getByLabel('Progression simulée').selectOption('simule');
  await cadre.locator('.a-reviser', { hasText: 'à revoir' }).filter({ hasNotText: '0 carte à revoir' }).waitFor();
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: 'Découvrir les cartes' }).click();
  await cadre.getByRole('button', { name: 'Terminer la séance' }).click();
  await cadre.getByText('Aperçu : le résultat n’est pas envoyé.').waitFor();
  assert.deepEqual((await core()).resultats, []);
  await cadre.getByRole('button', { name: "Retour à l'éditeur" }).click();
  await cadre.locator('#titre-vue', { hasText: 'Cartes' }).waitFor();
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('sur téléphone : éditeur sans défilement horizontal de la page, aucune violation', async () => {
  const { onglet, cadre, erreurs } = await editeur(exemple, { largeur: 390 });
  await cadre.locator('.table-cartes').waitFor();
  const [page, fenetre] = await cadre
    .locator('body')
    .evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(page <= fenetre, `page de ${page} px pour ${fenetre} px`);
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('« Recharger » n’apparaît qu’en cas de conflit', async () => {
  const { onglet, cadre } = await editeur(exemple);
  await cadre.locator('.etat-enregistrement', { hasText: 'Enregistré' }).waitFor();
  assert.equal(await cadre.getByRole('button', { name: 'Recharger' }).isVisible(), false);
  await onglet.close();
});
