import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dossier = mkdtempSync(join(tmpdir(), 'cartes-memoire-ia-'));
await build({
  entryPoints: { ia: 'src/editeur/ia.ts', format: 'src/format/index.ts' },
  outdir: dossier,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const ia = await import(join(dossier, 'ia.mjs'));
const f = await import(join(dossier, 'format.mjs'));
const paquet = f.normaliser(JSON.parse(readFileSync('tests/donnees/exemple.json', 'utf8')));

test('demande : consigne selon le type et le public, nombre borné, texte borné, schéma JSON', () => {
  const d = ia.demande({ texte: 'x'.repeat(130_000), nombre: 99, type: 'saisie', public: ' élèves de 4e ' });
  assert.match(d.consigne, /au plus 40 cartes/);
  assert.match(d.consigne, /« acceptees » la réponse et ses variantes/);
  assert.match(d.consigne, /Public visé : élèves de 4e\./);
  assert.match(d.consigne, /N’invente rien/);
  assert.equal(d.texte.length, 120_000);
  assert.equal(d.schema.type, 'object');
  assert.deepEqual(d.schema.required, ['cartes']);
  assert.ok(JSON.stringify(d.schema).length < 32 * 1024);
  const classique = ia.demande({ texte: 'cours', nombre: 1, type: 'classique', public: '' });
  assert.match(classique.consigne, /au plus 3 cartes/);
  assert.doesNotMatch(classique.consigne, /Public visé/);
});

test('réponse lue comme une saisie : cartes incomplètes écartées, textes bornés, doublons signalés, maximum', () => {
  const { propositions, ecartees } = ia.lirePropositions(
    {
      cartes: [
        {
          recto: ' Capitale de la  Finlande ',
          verso: 'Helsinki',
          acceptees: ['Helsinki', 'Helsinki', 'Helsingfors', 42],
        },
        { recto: 'Capitale de la Suède', verso: 'Stockholm', acceptees: [] },
        { recto: 'capitale de la finlande ?', verso: 'Helsinki' },
        { recto: '', verso: 'sans question' },
        { recto: 'Sans réponse' },
        'texte',
        { recto: 'x'.repeat(2000), verso: 'y' },
        { recto: 'De trop', verso: 'z' },
      ],
    },
    paquet,
    4,
  );
  assert.deepEqual(
    propositions.map((x) => [x.recto.slice(0, 30), x.verso, x.acceptees, x.doublon]),
    [
      ['Capitale de la Finlande', 'Helsinki', ['Helsinki', 'Helsingfors'], false],
      ['Capitale de la Suède', 'Stockholm', [], true],
      ['capitale de la finlande ?', 'Helsinki', [], true],
      ['x'.repeat(30), 'y', [], false],
    ],
  );
  assert.equal(propositions[3].recto.length, 1000);
  assert.equal(ecartees, 4);
});

test('réponse sans liste de cartes : erreur de format', () => {
  for (const r of [null, 'texte', {}, { cartes: 'non' }, [{ recto: 'a', verso: 'b' }]]) {
    assert.throws(() => ia.lirePropositions(r, paquet), /format/);
  }
});
