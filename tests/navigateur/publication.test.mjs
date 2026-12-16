// Publication et résultats dans Chromium, avec le faux Core : vérifications, publication (code, QR codes, joueur),
// nouvelle version, intégration web, retrait, refus de l'auteur ; page Résultats (cartes qui résistent, boîtes, défis,
// séances), sans publication ou sans permission ; accessibilité (axe-core). Nécessite build/extension.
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
const projet = (contenu = exemple, publication = null) => ({
  id: 'a1',
  titre: 'Capitales',
  contenu,
  version: 1,
  cree: '2026-12-01T08:00:00Z',
  modifie: '2026-12-01T08:00:00Z',
  publication,
});

async function sansViolation(onglet) {
  const { violations } = await new AxeBuilder({ page: onglet })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    [],
  );
}

test('paquet incomplet : publication impossible, expliquée', async () => {
  const contenu = structuredClone(exemple);
  contenu.cartes = contenu.cartes.slice(0, 3);
  const { onglet, cadre, erreurs } = await ouvrir(navigateur, {
    projets: [projet(contenu)],
    page: 'edition',
    parametre: 'a1',
  });
  await cadre.getByRole('button', { name: 'Vérifier et publier (1 à corriger)' }).click();
  await cadre.getByText("Il faut au moins 5 cartes pour publier (3 pour l'instant).").waitFor();
  const publier = cadre.locator('#publier');
  assert.equal(await publier.isDisabled(), true);
  assert.equal(await publier.getAttribute('aria-describedby'), 'publication-impossible');
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('publier : code, joueur, QR codes ; nouvelle version après une modification ; intégration web ; retrait', async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur, {
    projets: [projet()],
    page: 'edition',
    parametre: 'a1',
  });
  await cadre.getByRole('button', { name: 'Publier (ouvre « Vérifier et publier »)' }).click();
  await cadre.locator('#titre-vue', { hasText: 'Vérifier et publier' }).waitFor();
  await cadre.getByText('Aucun problème : le paquet peut être publié.').waitFor();
  assert.equal(await cadre.getByRole('button', { name: 'Ouvrir le joueur' }).isVisible(), false);
  await cadre.locator('#publier').click();
  await cadre.getByText('Paquet publié : code ext-essai123, version 1.').waitFor();
  await cadre.locator('.code-editeur', { hasText: 'Code du parcours : ext-essai123' }).waitFor();
  await cadre.locator('.statut-publication', { hasText: 'Publié · code ext-essai123' }).waitFor();
  assert.equal((await cadre.locator('#publier').innerText()).trim(), 'Publier la nouvelle version');
  // QR code « Télécharger dans PégaseLab » (Pégase 1.65.0), image chargée et téléchargeable
  const qr = cadre.getByRole('img', { name: 'QR code de téléchargement du paquet ext-essai123 dans PégaseLab' });
  await qr.waitFor();
  assert.ok(await qr.evaluate((img) => img.complete && img.naturalWidth > 0), 'image du QR code chargée');
  assert.equal(
    await cadre.getByRole('link', { name: 'Télécharger l’image (SVG)' }).getAttribute('href'),
    'http://pegase.test/lecteur/api/qrcode/ext-essai123?telecharger=1',
  );
  await cadre.getByRole('button', { name: 'Ouvrir le joueur' }).click();
  await cadre.getByRole('button', { name: 'Page des QR codes à imprimer' }).click();
  await onglet.waitForTimeout(100);
  assert.deepEqual((await core()).liens, [
    'http://pegase.test/extensions/joueur/ext-essai123',
    'http://pegase.test/extensions/parcours/ext-essai123/codes',
  ]);
  await sansViolation(onglet);

  // modification puis nouvelle version, même code
  await cadre.getByRole('button', { name: 'Cartes (6)' }).click();
  await cadre.getByLabel('Recto (question)').fill('Capitale de Malte');
  await cadre.getByLabel('Verso (réponse)').fill('La Valette');
  await cadre.getByRole('button', { name: 'Ajouter la carte' }).click();
  await cadre.getByRole('button', { name: 'Vérifier et publier', exact: true }).click();
  await cadre.locator('.statut-publication', { hasText: 'modifié depuis : à republier' }).waitFor();
  await cadre.locator('#publier').click();
  await cadre.getByText('Paquet publié : code ext-essai123, version 2.').waitFor();
  const publie = (await core()).projets.find((x) => x.id === 'a1');
  assert.equal(publie.contenu.cartes.length, 7, 'contenu enregistré avant la publication');

  // intégration web : codes à copier
  await cadre.getByLabel('Intégration web', { exact: false }).check();
  await cadre.getByRole('textbox', { name: 'Code pour SPIP' }).waitFor();
  assert.equal(await cadre.getByRole('textbox', { name: 'Code pour SPIP' }).inputValue(), '<pegase|code=ext-essai123>');
  await sansViolation(onglet);

  // retrait : dépublier, puis désinstaller ; une nouvelle publication rétablit le même code
  await cadre.getByRole('button', { name: 'Dépublier' }).click();
  await cadre.getByText('Paquet dépublié', { exact: false }).waitFor();
  await cadre.locator('.statut-publication', { hasText: 'Retiré · code ext-essai123' }).waitFor();
  assert.equal((await cadre.locator('#publier').innerText()).trim(), 'Publier de nouveau');
  assert.equal(await cadre.locator('.qr-telechargement').count(), 0, 'QR code de téléchargement retiré');
  await cadre.getByRole('button', { name: 'Désinstaller des appareils' }).click();
  await cadre.getByText('Paquet désinstallé', { exact: false }).waitFor();
  await cadre.locator('#publier').click();
  await cadre.getByText('Paquet publié : code ext-essai123, version 3.').waitFor();
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('publication refusée par l’auteur dans la page hôte : annoncée sans changement', async () => {
  const { onglet, cadre, core } = await ouvrir(navigateur, { projets: [projet()], page: 'edition', parametre: 'a1' });
  await onglet.evaluate(() => (window.etatCore.publicationAcceptee = false));
  await cadre.getByRole('button', { name: 'Vérifier et publier', exact: true }).click();
  await cadre.locator('#publier').click();
  await cadre.getByText('Action annulée.').waitFor();
  assert.equal((await core()).projets[0].publication, null);
  await cadre.locator('.code-editeur', { hasText: 'Brouillon : pas encore publié' }).waitFor();
  await onglet.close();
});

/** Résultat d'une séance, comme l'envoie le joueur */
const seance = (pseudo, date, mode, cartes, duree = 90) => ({
  pseudo,
  date,
  score: Object.values(cartes).filter((c) => c.su).length,
  termine: true,
  details: { format: 1, mode, theme: null, cartes, boites: [1, 2, 2, 1, 0, 0], duree },
});
const RESULTATS = [
  seance('Lina', '2026-12-08T17:00:00Z', 'reviser', {
    c1: { vue: 3, su: false, boite: 1 },
    c2: { vue: 1, su: true, boite: 2 },
  }),
  seance('Lina', '2026-12-09T17:00:00Z', 'reviser', {
    c1: { vue: 2, su: false, boite: 1 },
    c3: { vue: 1, su: true, boite: 2 },
  }),
  seance(
    'Tom',
    '2026-12-09T18:00:00Z',
    'defi',
    { c1: { vue: 1, su: true, boite: null }, c4: { vue: 1, su: false, boite: null } },
    45,
  ),
  seance(null, '2026-12-09T19:00:00Z', 'decouvrir', { c5: { vue: 1, su: false, boite: null } }),
];
const PUBLICATION = { code: 'ext-essai123', version: 1, publie: '2026-12-08T08:00:00Z' };

const FREQUENTATION = {
  telechargements: 4,
  lancements: 1250,
  integrations: 3,
  mois: [
    { mois: '2026-10', telechargements: 1, lancements: 50, integrations: 0 },
    { mois: '2026-11', telechargements: 0, lancements: 0, integrations: 0 },
    { mois: '2026-12', telechargements: 3, lancements: 1200, integrations: 3 },
  ],
};

test('résultats : fréquentation par mois, chiffres, cartes qui résistent, boîtes, défis, séances ; retour à l’éditeur', async () => {
  const { onglet, cadre, erreurs, core } = await ouvrir(navigateur, {
    projets: [projet(exemple, PUBLICATION)],
    page: 'resultats',
    parametre: 'a1',
    resultatsAuteur: RESULTATS,
    frequentation: FREQUENTATION,
  });
  await cadre.locator('h1', { hasText: 'Résultats : Capitales' }).waitFor();
  assert.deepEqual(
    (await cadre.locator('.chiffre').allTextContents()).map((t) => t.replace(/\s/g, ' ')),
    [
      'Téléchargements dans PégaseLab4',
      'Lancements1 250',
      'Parties depuis d’autres sites3',
      'Séances4',
      'Élèves (pseudos)2',
      'Durée médiane1 min 30 s',
      'Réviser / Découvrir / Défi2 / 1 / 1',
    ],
  );
  assert.deepEqual(
    (await cadre.getByRole('region', { name: 'Fréquentation par mois' }).locator('tbody tr').allTextContents()).map(
      (t) => t.replace(/\s/g, ' '),
    ),
    ['décembre 202631 2003', 'novembre 2026000', 'octobre 20261500'],
  );
  assert.deepEqual(await cadre.locator('h2').allInnerTexts(), [
    'Fréquentation',
    'Résultats des élèves',
    'Les cartes qui résistent',
    'Les boîtes des élèves',
    'Défis',
    'Séances',
  ]);
  await cadre.getByText('1 séance(s) sans pseudo.').waitFor();
  assert.deepEqual(
    await cadre
      .getByRole('region', { name: 'Cartes qui résistent' })
      .locator('tbody tr')
      .evaluateAll((l) => l.map((tr) => [...tr.cells].map((c) => c.textContent))),
    [['Capitale de la Suède', 'Europe du Nord', '67 % (2 sur 3)', '6']],
  );
  assert.deepEqual(
    await cadre
      .getByRole('region', { name: 'Cartes par boîte, dernière séance de chaque élève' })
      .locator('td')
      .allInnerTexts(),
    ['1', '2', '2', '1', '0', '0'],
  );
  await cadre.getByText('1 défi(s) terminé(s), score médian 1 sur 2.').waitFor();
  assert.deepEqual(
    await cadre.getByRole('region', { name: 'Séances des élèves' }).locator('tbody th').allInnerTexts(),
    ['Sans pseudo', 'Tom', 'Lina', 'Lina'],
  );
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: "Retour à l'éditeur" }).click();
  await cadre.locator('#titre-vue', { hasText: 'Cartes' }).waitFor();
  assert.deepEqual((await core()).navigations.at(-1), { page: 'edition', parametre: 'a1' });
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('résultats : paquet non publié, aucune séance, permission refusée, Pégase ancien', async () => {
  const nonPublie = await ouvrir(navigateur, { projets: [projet()], page: 'resultats', parametre: 'a1' });
  await nonPublie.cadre.getByText('Ce paquet n’est pas encore publié', { exact: false }).waitFor();
  await nonPublie.onglet.close();

  const vide = await ouvrir(navigateur, {
    projets: [projet(exemple, PUBLICATION)],
    page: 'resultats',
    parametre: 'a1',
  });
  await vide.cadre.getByText('Aucune séance pour l’instant.', { exact: false }).waitFor();
  // jamais téléchargé ni lancé
  await vide.cadre.getByText('Personne n’a encore téléchargé ni lancé ce paquet.').waitFor();
  await sansViolation(vide.onglet);
  await vide.onglet.close();

  const refuse = await ouvrir(navigateur, {
    projets: [projet(exemple, PUBLICATION)],
    page: 'resultats',
    parametre: 'a1',
    permissionResultats: false,
    frequentation: FREQUENTATION,
  });
  await refuse.cadre.getByText("La lecture des résultats n'est pas autorisée", { exact: false }).waitFor();
  // la fréquentation reste affichée sans la permission resultats:lire
  await refuse.cadre.getByRole('region', { name: 'Fréquentation par mois' }).waitFor();
  await sansViolation(refuse.onglet);
  await refuse.onglet.close();

  // Pégase plus ancien que 1.71.0 : fréquentation expliquée, résultats affichés
  const ancien = await ouvrir(navigateur, {
    projets: [projet(exemple, PUBLICATION)],
    page: 'resultats',
    parametre: 'a1',
    resultatsAuteur: RESULTATS,
    frequentation: null,
  });
  await ancien.cadre
    .getByText('Les téléchargements et les lancements s’affichent avec Pégase 1.71.0 ou plus récent.')
    .waitFor();
  await ancien.cadre.getByRole('region', { name: 'Séances des élèves' }).waitFor();
  assert.deepEqual(ancien.erreurs, []);
  await ancien.onglet.close();
});
