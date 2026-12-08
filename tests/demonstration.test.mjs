import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dossier = mkdtempSync(join(tmpdir(), 'cartes-memoire-demo-'));
await build({
  entryPoints: { demo: 'src/demo/paquets.ts', format: 'src/format/index.ts', moteur: 'src/moteur/index.ts' },
  outdir: dossier,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const d = await import(join(dossier, 'demo.mjs'));
const f = await import(join(dossier, 'format.mjs'));
const m = await import(join(dossier, 'moteur.mjs'));

test('paquets de démonstration : publiables, stables à la normalisation, nombres annoncés', () => {
  const liste = d.demonstrations();
  assert.deepEqual(
    liste.map((x) => [x.id, x.contenu.cartes.length, x.contenu.themes.length]),
    [
      ['capitales', 24, 4],
      ['anglais', 18, 3],
      ['prise-en-main', 12, 3],
    ],
  );
  for (const x of liste) {
    assert.deepEqual(f.verifier(x.contenu), [], x.titre);
    assert.deepEqual(f.normaliser(JSON.parse(JSON.stringify(x.contenu))), x.contenu, x.titre);
    assert.ok(x.description.startsWith(String(x.contenu.cartes.length)), x.titre);
  }
});

test('paquets de démonstration : une séance de défi jouée de bout en bout, bonnes réponses reconnues', () => {
  for (const x of d.demonstrations()) {
    const s = m.demarrerSeance(x.contenu, null, { mode: 'defi', graine: 3 });
    for (let q = s.question(); q; q = s.question()) {
      const reponse =
        q.type === 'saisie'
          ? { saisie: q.carte.acceptees[0] ?? q.reponse.texte }
          : q.type === 'choix'
            ? { choix: q.reponse.texte }
            : 'su';
      assert.equal(s.repondre(reponse).juste, true, `${x.titre} : ${q.question.texte}`);
    }
    assert.equal(s.bilan().score, x.contenu.cartes.length, x.titre);
  }
});
