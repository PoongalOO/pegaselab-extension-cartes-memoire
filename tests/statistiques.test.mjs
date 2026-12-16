import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dossier = mkdtempSync(join(tmpdir(), 'cartes-memoire-stats-'));
await build({
  entryPoints: { statistiques: 'src/editeur/statistiques.ts', format: 'src/format/index.ts' },
  outdir: dossier,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const s = await import(join(dossier, 'statistiques.mjs'));
const f = await import(join(dossier, 'format.mjs'));
const paquet = f.normaliser(JSON.parse(readFileSync('tests/donnees/exemple.json', 'utf8')));

/** Ligne de résultat comme l'envoie le joueur (Seance.resultat(), durée ajoutée) */
const seance = (pseudo, date, mode, cartes, autres = {}) => ({
  pseudo,
  date,
  score: Object.values(cartes).filter((c) => c.su).length,
  termine: true,
  details: { format: 1, mode, theme: null, cartes, boites: [0, 1, 2, 3, 0, 0], duree: 120, ...autres },
});

test('aucune séance', () => {
  const r = s.statistiques(paquet, []);
  assert.deepEqual([r.seances, r.eleves, r.dureeMediane, r.cartes, r.boites, r.lignes], [0, 0, null, [], null, []]);
});

test('séances : élèves, modes, durée médiane, cartes qui résistent, boîtes, défis, ordre par date', () => {
  const resultats = [
    seance('Lina', '2026-12-08T10:00:00Z', 'reviser', {
      c1: { vue: 3, su: false, boite: 1 },
      c2: { vue: 1, su: true, boite: 2 },
      'c3~v': { vue: 1, su: true, boite: 2 },
    }),
    seance(
      'lina',
      '2026-12-09T10:00:00Z',
      'reviser',
      { c1: { vue: 2, su: false, boite: 1 }, c2: { vue: 1, su: true, boite: 3 } },
      { boites: [0, 1, 0, 2, 0, 0], duree: 200 },
    ),
    seance(
      'Tom',
      '2026-12-09T11:00:00Z',
      'reviser',
      { c1: { vue: 1, su: true, boite: 2 }, c3: { vue: 2, su: false, boite: 1 } },
      { duree: 60 },
    ),
    seance(null, '2026-12-09T12:00:00Z', 'decouvrir', { c1: { vue: 1, su: false, boite: null } }),
    seance('Tom', '2026-12-10T09:00:00Z', 'defi', {
      c1: { vue: 1, su: true, boite: null },
      c2: { vue: 1, su: false, boite: null },
      c4: { vue: 1, su: true, boite: null },
    }),
    { pseudo: 'Zoé', date: '2026-12-10T10:00:00Z', score: 3, termine: false },
    seance('Zoé', '2026-12-10T11:00:00Z', 'reviser', { c99: { vue: 1, su: false, boite: 1 } }),
  ];
  const r = s.statistiques(paquet, resultats);
  assert.deepEqual([r.seances, r.terminees, r.eleves, r.sansPseudo], [7, 6, 3, 1]);
  assert.deepEqual(r.parMode, { reviser: 4, decouvrir: 1, defi: 1, inconnu: 1 });
  assert.equal(r.dureeMediane, 120);
  // c1 : posée 4 fois (découverte exclue), ratée 2 fois ; c3 : 2 fois (dont le sens inverse), ratée 1 fois (même taux,
  // moins d'échecs) ; c2 : 3 fois, ratée 1 fois ; c4 posée une fois seulement ; c99 absente du paquet
  assert.deepEqual(
    r.cartes.map((c) => [c.id, c.nom, c.theme, c.posees, c.echecs, c.passages]),
    [
      ['c1', 'Capitale de la Suède', 'Europe du Nord', 4, 2, 7],
      ['c3', 'Capitale du pays dont voici le drapeau', 'Europe du Nord', 2, 1, 3],
      ['c2', 'Capitale de la Norvège', 'Europe du Nord', 3, 1, 3],
    ],
  );
  assert.equal(r.cartes[0].taux, 0.5);
  // dernière répartition de Lina (2026-12-09) et de Tom ; Zoé : une séance sur une carte retirée, boîtes comptées
  assert.deepEqual(r.boites, [0, 3, 4, 8, 0, 0]);
  assert.deepEqual(r.defis, { nombre: 1, scoreMedian: 2, questions: 3 });
  assert.deepEqual(
    r.lignes.map((l) => [l.pseudo, l.mode, l.vues, l.suesDuPremierCoup, l.termine]),
    [
      ['Zoé', 'reviser', 1, 0, true],
      ['Zoé', 'inconnu', 0, 0, false],
      ['Tom', 'defi', 3, 2, true],
      ['', 'decouvrir', 1, 0, true],
      ['Tom', 'reviser', 2, 1, true],
      ['lina', 'reviser', 2, 1, true],
      ['Lina', 'reviser', 3, 2, true],
    ],
  );
});

test('durées lisibles', () => {
  assert.equal(s.dureeLisible(null), '—');
  assert.equal(s.dureeLisible(42), '42 s');
  assert.equal(s.dureeLisible(125), '2 min 05 s');
});

test('mois lisibles', () => {
  assert.equal(s.moisLisible('2026-12'), 'décembre 2026');
  assert.equal(s.moisLisible('2027-02'), 'février 2027');
  assert.equal(s.moisLisible('2026-13'), '2026-13');
  assert.equal(s.moisLisible('bientôt'), 'bientôt');
});
