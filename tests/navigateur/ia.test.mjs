// « Proposer avec l'IA » dans Chromium, avec le faux Core : vue cachée sans IA ou sans permission, mention du
// fournisseur, cartes proposées relues, corrigées et cochées avant l'ajout, erreurs de l'IA ; accessibilité (axe-core).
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
const projet = {
  id: 'a1',
  titre: 'Capitales',
  contenu: exemple,
  version: 1,
  cree: '2026-12-01T08:00:00Z',
  modifie: '2026-12-01T08:00:00Z',
  publication: null,
};
const COURS =
  'La Finlande a pour capitale Helsinki, sur le golfe de Finlande. La capitale de l’Estonie est Tallinn, ville hanséatique. Riga est la capitale de la Lettonie.';
const MISTRAL = { disponible: true, fournisseur: 'Mistral AI' };
const REPONSE = {
  cartes: [
    { recto: 'Capitale de la Finlande', verso: 'Helsinki', acceptees: ['Helsinki', 'Helsingfors'] },
    { recto: 'Capitale de l’Estonie', verso: 'Tallin', acceptees: ['Tallinn'] },
    { recto: 'Capitale de la Suède', verso: 'Stockholm', acceptees: [] },
  ],
};
const editeur = (options) => ouvrir(navigateur, { projets: [projet], page: 'edition', parametre: 'a1', ...options });

async function sansViolation(onglet) {
  const { violations } = await new AxeBuilder({ page: onglet })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    [],
  );
}

test('sans IA réglée, ou sans la permission : la vue n’apparaît pas', async () => {
  for (const ia of [{ disponible: false, fournisseur: null }, 'refuse']) {
    const { onglet, cadre, erreurs } = await editeur({ ia });
    await cadre.locator('.table-cartes').waitFor();
    await onglet.waitForTimeout(200);
    assert.equal(await cadre.locator('#onglet-ia').isVisible(), false);
    assert.deepEqual(erreurs, []);
    await onglet.close();
  }
});

test('cartes proposées : mention du fournisseur, relecture, correction, rien sans être coché, ajout', async () => {
  const { onglet, cadre, erreurs, core } = await editeur({ ia: MISTRAL, reponseIA: REPONSE });
  await cadre.locator('#onglet-ia').click();
  await cadre.getByText('Votre texte est envoyé à Mistral AI, réglé dans Mon compte.', { exact: false }).waitFor();
  await cadre.getByRole('button', { name: 'Proposer des cartes' }).click();
  await cadre.getByText('Collez d’abord un texte de cours').waitFor();
  await cadre.getByLabel('Texte de cours').fill(COURS);
  const nombre = cadre.getByLabel('Nombre de cartes, au plus');
  await nombre.fill('5');
  await nombre.press('Tab');
  await cadre.getByLabel('Type des cartes').selectOption('saisie');
  await cadre.getByLabel('Thème des cartes ajoutées').selectOption({ label: 'Europe du Nord' });
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: 'Proposer des cartes' }).click();
  await cadre.getByText('3 carte(s) proposée(s) : relisez-les et cochez celles à garder.').waitFor();
  const demande = (await core()).demandesIA[0];
  assert.equal(demande.texte, COURS);
  assert.match(demande.consigne, /au plus 5 cartes/);
  assert.equal(await cadre.locator('.proposition-ia .badge', { hasText: 'recto déjà dans le paquet' }).count(), 1);
  const ajouter = cadre.getByRole('button', { name: /^Ajouter les/ });
  assert.equal(await ajouter.isDisabled(), true, 'rien de coché : rien à ajouter');
  await sansViolation(onglet);
  // relecture : verso corrigé, deux cartes cochées
  await cadre.locator('#ia-verso-1').fill('Tallinn');
  await cadre.getByLabel('Garder cette carte').nth(0).check();
  await cadre.getByLabel('Garder cette carte').nth(1).check();
  await cadre.getByRole('button', { name: 'Ajouter les 2 carte(s) cochée(s)' }).click();
  await cadre.getByText('2 carte(s) ajoutée(s) au paquet, qui en compte 8.').waitFor();
  await cadre.locator('#onglet-cartes', { hasText: 'Cartes (8)' }).waitFor();
  let p;
  for (let i = 0; i < 50 && !(p?.contenu.cartes.length === 8); i++) {
    await onglet.waitForTimeout(100);
    p = await onglet.evaluate(() => window.projetsCore.get('a1'));
  }
  assert.deepEqual(
    p.contenu.cartes.slice(6).map((c) => [c.recto.texte, c.verso.texte, c.type, c.acceptees, c.theme]),
    [
      ['Capitale de la Finlande', 'Helsinki', 'saisie', ['Helsinki', 'Helsingfors'], 't1'],
      ['Capitale de l’Estonie', 'Tallinn', 'saisie', ['Tallinn'], 't1'],
    ],
  );
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('erreurs de l’IA expliquées : échec du fournisseur, réponse dans un format inattendu', async () => {
  const echec = await editeur({
    ia: MISTRAL,
    erreurIA: { code: 'ia_echec', message: 'Le fournisseur n’a pas répondu.' },
  });
  await echec.cadre.locator('#onglet-ia').click();
  await echec.cadre.getByLabel('Texte de cours').fill(COURS);
  await echec.cadre.getByRole('button', { name: 'Proposer des cartes' }).click();
  await echec.cadre
    .getByText('Aucune carte proposée : L’IA n’a pas répondu correctement : Le fournisseur n’a pas répondu.')
    .waitFor();
  assert.equal(await echec.cadre.getByRole('button', { name: 'Proposer des cartes' }).isDisabled(), false);
  await echec.onglet.close();

  const format = await editeur({ ia: MISTRAL, reponseIA: { cartes: 'aucune' } });
  await format.cadre.locator('#onglet-ia').click();
  await format.cadre.getByLabel('Texte de cours').fill(COURS);
  await format.cadre.getByRole('button', { name: 'Proposer des cartes' }).click();
  await format.cadre.getByText('L’IA a répondu dans un format inattendu', { exact: false }).waitFor();
  await format.onglet.close();
});
