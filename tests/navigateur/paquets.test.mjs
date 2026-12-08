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
  await cadre.getByLabel('Recto (question)').waitFor();
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('liste : vue cartes, état de publication, recherche, vue liste gardée, copie et suppression', async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur, { projets: PROJETS });
  const paquets = cadre.locator('.grille-paquets .paquet');
  await paquets.first().waitFor();
  await cadre.getByRole('heading', { name: 'Vos paquets (2)' }).waitFor();
  assert.deepEqual(
    await paquets.evaluateAll((l) =>
      l.map((x) => [
        x.querySelector('.titre-paquet').textContent,
        x.querySelector('.code-paquet')?.textContent ?? '',
        x.querySelector('.meta-paquet').textContent,
        [...x.querySelectorAll('.pastille-etat')].map((p) => p.textContent).join(' '),
        x.querySelector('.etat-paquet')?.textContent ?? '',
      ]),
    ),
    [
      [
        'Capitales européennes',
        'ext-7k2m9qpa · v2',
        '6 cartes · 2 thèmes · modifié le 16/11/2026',
        'Publié',
        'Modifié depuis la publication : à republier',
      ],
      ['Verbes irréguliers', '', '6 cartes · 2 thèmes · modifié le 12/11/2026', 'Brouillon', ''],
    ],
  );
  assert.equal(await cadre.locator('.couverture').first().textContent(), '6 cartes');
  assert.equal(await cadre.getByRole('button', { name: 'Cartes', exact: true }).getAttribute('aria-pressed'), 'true');
  // actions en icônes nommées ; Résultats pour un paquet publié seulement
  assert.equal(await cadre.getByRole('button', { name: 'Résultats « Capitales européennes »' }).count(), 1);
  assert.equal(await cadre.getByRole('button', { name: 'Résultats « Verbes irréguliers »' }).count(), 0);
  await sansViolation(onglet);

  // recherche sans casse ni accents
  await cadre.getByLabel('Rechercher').fill('VERBES IRREGULIERS');
  assert.deepEqual(await cadre.locator('.titre-paquet').allInnerTexts(), ['Verbes irréguliers']);
  await cadre.getByLabel('Rechercher').fill('géographie');
  await cadre.getByText('Aucun paquet ne correspond à « géographie ».').waitFor();
  await cadre.getByLabel('Rechercher').fill('');

  // vue liste : fil de pastilles, préférence gardée dans le stockage privé
  await cadre.getByRole('button', { name: 'Liste', exact: true }).click();
  await cadre.locator('.fil-paquets .paquet').first().waitFor();
  assert.equal(await cadre.getByRole('button', { name: 'Liste', exact: true }).getAttribute('aria-pressed'), 'true');
  await sansViolation(onglet);
  for (let i = 0; i < 20 && !(await core()).stockage.preferences; i++) await onglet.waitForTimeout(50);
  assert.deepEqual((await core()).stockage.preferences.paquets.valeur, { vue: 'liste' });
  await onglet.evaluate(() => window.ouvrirPage('paquets'));
  await cadre.locator('.fil-paquets .paquet').first().waitFor();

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
  await cadre.locator('.grille-paquets .paquet').first().waitFor();
  const largeurs = await cadre
    .locator('body')
    .evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(largeurs[0] <= largeurs[1], `page de ${largeurs[0]} px pour ${largeurs[1]} px`);
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('paquets de démonstration : liste dépliée au clavier, copie créée puis ouverte dans l’éditeur', async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur);
  const bouton = cadre.getByRole('button', { name: 'Paquets de démonstration' });
  await bouton.focus();
  await onglet.keyboard.press('Enter');
  assert.equal(await bouton.getAttribute('aria-expanded'), 'true');
  await cadre.getByRole('heading', { name: 'Paquets de démonstration' }).waitFor();
  assert.deepEqual(await cadre.locator('#demonstrations li button').allInnerTexts(), [
    'Créer « Capitales européennes »',
    'Créer « Vocabulaire d’anglais »',
    'Créer « Prendre en main Cartes mémoire »',
  ]);
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: 'Créer « Vocabulaire d’anglais »' }).click();
  await cadre.locator('#onglet-cartes', { hasText: 'Cartes (18)' }).waitFor();
  const etat = await core();
  assert.equal(etat.projets[0].titre, 'Vocabulaire d’anglais');
  assert.equal(etat.projets[0].contenu.reglages.type, 'saisie');
  assert.deepEqual(etat.navigations.at(-1), { page: 'edition', parametre: etat.projets[0].id });
  assert.deepEqual(erreurs, []);
  await onglet.close();
});
