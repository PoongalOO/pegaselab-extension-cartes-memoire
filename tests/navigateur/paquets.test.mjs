// Pages de l'éditeur dans Chromium, avec le faux Core : parcours au clavier, échanges avec le Core, accessibilité
// (axe-core, règles WCAG A et AA), affichage sur téléphone. Nécessite build/extension (npm test ou npm run construire).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import { lancer, ouvrir } from './faux-core.mjs';

let navigateur;
before(async () => {
  navigateur = await lancer();
});
after(() => navigateur?.close());

const exemple = JSON.parse(readFileSync('tests/donnees/exemple.json', 'utf8'));
const projet = (id, titre, modifie, publication = null, contenu = exemple) => ({
  id,
  titre,
  contenu,
  version: 4,
  cree: '2026-11-10T08:00:00Z',
  modifie,
  publication,
});
const PROJETS = [
  projet('a1', 'Capitales européennes', '2026-11-16T12:00:00Z', {
    code: 'ext-7k2m9qpa',
    version: 2,
    publie: '2026-11-16T10:00:00Z',
  }),
  projet('a2', 'Verbes irréguliers', '2026-11-12T12:00:00Z'),
];

async function sansViolation(onglet) {
  const { violations } = await new AxeBuilder({ page: onglet })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    [],
  );
}

test('Mes paquets vide : invitation à créer, aucune violation', async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur);
  await cadre.getByText("Aucun paquet pour l'instant").waitFor();
  assert.equal(await cadre.locator('h1').textContent(), 'Mes paquets');
  assert.deepEqual((await core()).titres, ['Cartes mémoire : mes paquets']);
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test("création au clavier : titre exigé, puis paquet créé et ouvert dans l'éditeur", async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur);
  const nouveau = cadre.getByRole('button', { name: 'Nouveau paquet' });
  await nouveau.focus();
  await onglet.keyboard.press('Enter');
  assert.equal(await nouveau.getAttribute('aria-expanded'), 'true');
  const champ = cadre.getByLabel('Titre du paquet');
  assert.ok(await champ.evaluate((e) => e === document.activeElement), 'focus dans le champ');
  await onglet.keyboard.press('Enter');
  await cadre.getByText('Saisissez un titre').waitFor();
  assert.equal(await champ.getAttribute('aria-invalid'), 'true');
  assert.match(await champ.getAttribute('aria-describedby'), /erreur-titre/);
  await sansViolation(onglet);
  await onglet.keyboard.type('Vocabulaire anglais');
  assert.equal(await champ.getAttribute('aria-invalid'), null, 'erreur retirée à la saisie');
  await onglet.keyboard.press('Enter');
  await cadre.locator('h1', { hasText: 'Vocabulaire anglais' }).waitFor();
  const etat = await core();
  assert.equal(etat.projets.length, 1);
  assert.equal(etat.projets[0].titre, 'Vocabulaire anglais');
  assert.equal(etat.projets[0].contenu.format, 1);
  assert.deepEqual(etat.projets[0].contenu.cartes, []);
  assert.deepEqual(etat.navigations, [{ page: 'edition', parametre: 'p1' }]);
  await cadre.getByText("Il faut au moins 5 cartes pour publier (0 pour l'instant).").waitFor();
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('liste : tableau, état de publication, copie et suppression', async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur, { projets: PROJETS });
  const lignes = cadre.locator('tbody tr');
  await lignes.first().waitFor();
  assert.deepEqual(
    await lignes.evaluateAll((l) => l.map((tr) => [...tr.cells].slice(0, 4).map((c) => c.textContent))),
    [
      ['Capitales européennes', '6', '16/11/2026', 'Publié · code ext-7k2m9qpamodifié depuis : à republier'],
      ['Verbes irréguliers', '6', '12/11/2026', 'Brouillon'],
    ],
  );
  await sansViolation(onglet);

  await cadre.getByRole('button', { name: 'Copier « Verbes irréguliers »' }).click();
  await cadre.getByRole('status').getByText('Paquet copié : « Copie de Verbes irréguliers ».').waitFor();
  const copie = (await core()).projets.find((p) => p.titre === 'Copie de Verbes irréguliers');
  assert.deepEqual(copie.contenu, exemple, 'mêmes identifiants, mêmes fichiers');
  assert.equal(copie.publication, null);

  await cadre.getByRole('button', { name: 'Supprimer « Capitales européennes »' }).click();
  await cadre.getByRole('status').getByText('Paquet « Capitales européennes » supprimé.', { exact: false }).waitFor();
  assert.ok(await cadre.locator('h1').evaluate((e) => e === document.activeElement), 'focus remis sur le titre');
  assert.deepEqual((await core()).projets.map((p) => p.id).sort(), ['a2', 'p1']);

  await onglet.evaluate(() => (window.etatCore.suppressionAcceptee = false));
  await cadre.getByRole('button', { name: 'Supprimer « Verbes irréguliers »' }).click();
  await cadre.getByRole('status').getByText('Action annulée.').waitFor();
  assert.equal((await core()).projets.length, 2);

  await cadre.getByRole('button', { name: 'Verbes irréguliers', exact: true }).click();
  await cadre.locator('h1', { hasText: 'Verbes irréguliers' }).waitFor();
  assert.deepEqual((await core()).navigations.at(-1), { page: 'edition', parametre: 'a2' });
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('sur téléphone : pas de défilement horizontal de la page, aucune violation', async () => {
  const { onglet, cadre, erreurs } = await ouvrir(navigateur, { largeur: 390, projets: PROJETS });
  await cadre.locator('tbody tr').first().waitFor();
  const largeurs = await cadre
    .locator('body')
    .evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(largeurs[0] <= largeurs[1], `page de ${largeurs[0]} px pour ${largeurs[1]} px`);
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('édition : chiffres, vérifications, titre renommé, conflit expliqué', async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur, {
    projets: PROJETS,
    page: 'edition',
    parametre: 'a2',
  });
  await cadre.locator('h1', { hasText: 'Verbes irréguliers' }).waitFor();
  await cadre.getByText('Aucun problème : le paquet peut être publié.').waitFor();
  await cadre.getByText('6 carte(s), 2 thème(s)').waitFor();
  await cadre.getByText('4 classique(s), 1 à saisir, 1 à choix').waitFor();
  await sansViolation(onglet);

  const champ = cadre.getByLabel('Titre du paquet');
  await champ.fill('Verbes irréguliers, niveau 2');
  await champ.press('Enter');
  await cadre.getByRole('status').getByText('Titre enregistré.').waitFor();
  const enregistre = (await core()).projets.find((p) => p.id === 'a2');
  assert.equal(enregistre.titre, 'Verbes irréguliers, niveau 2');
  assert.equal(enregistre.version, 5);
  assert.deepEqual(enregistre.contenu, exemple, 'contenu inchangé');

  await onglet.evaluate(() => (window.etatCore.conflit = true));
  await champ.fill('Autre titre');
  await champ.press('Enter');
  await cadre.getByRole('status').getByText('modifié ailleurs', { exact: false }).waitFor();
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('édition : problèmes bloquants et avertissements listés, paquet introuvable expliqué', async () => {
  const abime = structuredClone(exemple);
  abime.cartes[1].acceptees = [];
  abime.cartes[4].recto.texte = abime.cartes[0].recto.texte;
  const { onglet, cadre } = await ouvrir(navigateur, {
    projets: [projet('a3', 'Abîmé', '2026-11-16T12:00:00Z', null, abime)],
    page: 'edition',
    parametre: 'a3',
  });
  await cadre.getByRole('heading', { name: 'À corriger avant de publier (1)' }).waitFor();
  await cadre.getByText('Carte à saisir sans réponse acceptée.').waitFor();
  await cadre.getByRole('heading', { name: 'À vérifier (1)' }).waitFor();
  await cadre.getByText('Même recto qu’une carte précédente.').waitFor();
  await sansViolation(onglet);
  await onglet.close();

  const introuvable = await ouvrir(navigateur, { page: 'edition', parametre: 'zz' });
  await introuvable.cadre.getByText('Paquet introuvable', { exact: false }).waitFor();
  await introuvable.cadre.getByRole('button', { name: 'Mes paquets' }).click();
  await introuvable.cadre.locator('h1', { hasText: 'Mes paquets' }).waitFor();
  await introuvable.onglet.close();
});
