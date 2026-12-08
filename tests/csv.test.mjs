import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dossier = mkdtempSync(join(tmpdir(), 'cartes-memoire-csv-'));
await build({
  entryPoints: ['src/format/index.ts'],
  outdir: dossier,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const f = await import(join(dossier, 'index.mjs'));
const exemple = () => f.normaliser(JSON.parse(readFileSync('tests/donnees/exemple.json', 'utf8')));
const vide = () => f.normaliser({});

test('lecture : séparateur détecté, guillemets, retours à la ligne entre guillemets, lignes vides', () => {
  assert.deepEqual(f.lireCsv('a\tb\nc\td\n'), {
    lignes: [
      ['a', 'b'],
      ['c', 'd'],
    ],
    separateur: '\t',
  });
  assert.deepEqual(f.lireCsv('﻿a;b\r\n\r\n"c;1";"d ""e"""\r\n'), {
    lignes: [
      ['a', 'b'],
      ['c;1', 'd "e"'],
    ],
    separateur: ';',
  });
  assert.deepEqual(f.lireCsv('a,"b\nsur deux lignes"\nc,d').lignes, [
    ['a', 'b\nsur deux lignes'],
    ['c', 'd'],
  ]);
  assert.deepEqual(f.lireCsv('"x,y";z\n').separateur, ';', 'virgule entre guillemets ignorée');
  assert.deepEqual(f.lireCsv('mot seul\nautre').lignes, [['mot seul'], ['autre']]);
});

test('décodage : UTF-8, sinon Windows-1252', () => {
  assert.equal(f.decoder(new TextEncoder().encode('Élève;café')), 'Élève;café');
  assert.equal(f.decoder(Uint8Array.from([0xc9, 0x6c, 0xe8, 0x76, 0x65])), 'Élève');
});

test('import sans en-tête : recto, verso, thème, réponses, plus loin ; lignes incomplètes signalées', () => {
  const r = f.importer(
    'Capitale de la Suède\tStockholm\tEurope du Nord\t\tQuatorze îles\nCapitale du Portugal\tLisbonne\tEurope du Sud\tLisbonne | Lisboa\n\tsans recto\nsans verso\t\n',
    vide(),
  );
  assert.equal(r.entete, false);
  assert.deepEqual(r.themes, [
    { id: 't1', nom: 'Europe du Nord' },
    { id: 't3', nom: 'Europe du Sud' },
  ]);
  assert.deepEqual(
    r.cartes.map((c) => [c.id, c.theme, c.type, c.recto.texte, c.verso.texte, c.acceptees, c.plus?.texte ?? null]),
    [
      ['c2', 't1', null, 'Capitale de la Suède', 'Stockholm', [], 'Quatorze îles'],
      ['c4', 't3', 'saisie', 'Capitale du Portugal', 'Lisbonne', ['Lisbonne', 'Lisboa'], null],
    ],
  );
  assert.deepEqual(r.ignorees, [
    { ligne: 3, raison: 'recto vide' },
    { ligne: 4, raison: 'verso vide' },
  ]);
});

test('import avec en-tête dans un autre ordre ; thèmes existants réutilisés ; identifiants libres', () => {
  const p = exemple();
  const r = f.importer(
    'Thème;Réponse;Question\neurope du nord;Helsinki;Capitale de la Finlande\nAsie;Tokyo;Capitale du Japon\n',
    p,
  );
  assert.equal(r.entete, true);
  assert.deepEqual(
    r.cartes.map((c) => [c.recto.texte, c.verso.texte, c.theme]),
    [
      ['Capitale de la Finlande', 'Helsinki', 't1'],
      ['Capitale du Japon', 'Tokyo', r.themes[0].id],
    ],
  );
  assert.equal(r.themes[0].nom, 'Asie');
  const pris = new Set([...p.cartes.map((c) => c.id), ...p.themes.map((t) => t.id)]);
  assert.ok([...r.cartes.map((c) => c.id), r.themes[0].id].every((id) => !pris.has(id) && f.MOTIF_ID.test(id)));
});

test('import : 500 cartes au plus par paquet', () => {
  const lignes = Array.from({ length: 510 }, (_, i) => `Q${i};R${i}`).join('\n');
  const r = f.importer(lignes, exemple());
  assert.equal(r.cartes.length, 494);
  assert.equal(r.ignorees.length, 16);
  assert.equal(r.ignorees[0].raison, 'limite de 500 cartes par paquet atteinte');
});

test('export CSV : point-virgule, guillemets si besoin ; relu par l’import à l’identique', () => {
  const p = exemple();
  p.cartes[0].recto.texte = 'Capitale ; de la "Suède"\nen deux lignes';
  const csv = f.exporterCsv(p);
  assert.ok(csv.startsWith('﻿Recto;Verso;Thème;Réponses acceptées;Pour aller plus loin\r\n'));
  assert.ok(
    csv.includes(
      '"Capitale ; de la ""Suède""\nen deux lignes";Stockholm;Europe du Nord;;Elle est bâtie sur quatorze îles.',
    ),
  );
  const relu = f.importer(csv, vide());
  assert.equal(relu.entete, true);
  assert.deepEqual(
    relu.cartes.map((c) => [c.recto.texte, c.verso.texte, c.acceptees]),
    p.cartes.map((c) => [c.recto.texte, c.verso.texte, c.acceptees]),
  );
  assert.deepEqual(
    relu.themes.map((t) => t.nom),
    ['Europe du Nord', 'Europe du Sud'],
  );
});
