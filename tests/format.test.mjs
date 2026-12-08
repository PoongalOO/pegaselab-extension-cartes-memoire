import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// format et état de publication compilés à la volée (TypeScript sans DOM)
const dossier = mkdtempSync(join(tmpdir(), 'cartes-memoire-'));
await build({
  entryPoints: ['src/format/index.ts', 'src/commun/publication.ts'],
  outdir: dossier,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const f = await import(join(dossier, 'format', 'index.mjs'));
const { etatPublication } = await import(join(dossier, 'commun', 'publication.mjs'));
const exemple = () => JSON.parse(readFileSync('tests/donnees/exemple.json', 'utf8'));
const FICHIER = '01JD8Z6Q3K5V7W9X1Y2Z3A4B5C';
const carte = (id, recto, verso, autres = {}) => ({ id, recto: { texte: recto }, verso: { texte: verso }, ...autres });
const messages = (paquet) => f.verifier(f.normaliser(paquet)).map((p) => [p.gravite, p.ou, p.message]);

test('contenu absent ou invalide : paquet vide utilisable, réglages par défaut', () => {
  for (const brut of [null, undefined, 'texte', 42, [], { cartes: 'non', themes: 3 }]) {
    const p = f.normaliser(brut);
    assert.equal(p.format, 1);
    assert.deepEqual([p.themes, p.cartes], [[], []]);
    assert.deepEqual(p.reglages, {
      consigne: '',
      type: 'classique',
      sens: 'recto',
      cartesParSeance: 20,
      nouvellesParSeance: 10,
      intervalles: [0, 2, 4, 8, 16],
      modes: { decouvrir: true, reviser: true, defi: true },
      memoire: true,
      pseudo: 'facultatif',
      couleur: '#047857',
      chronoDefi: true,
    });
  }
});

test('exemple : normalisation sans changement, idempotente, publiable', () => {
  const e = exemple();
  assert.deepEqual(f.normaliser(e), e);
  assert.deepEqual(f.normaliser(f.normaliser(e)), e);
  assert.deepEqual(f.verifier(f.normaliser(e)), []);
  assert.equal(f.publiable(f.normaliser(e)), true);
});

test('réglages bornés : séances, intervalles croissants, au moins un mode, couleur', () => {
  const r = f.normaliser({
    reglages: {
      consigne: '  Révisez\r\nbien  ',
      type: 'qcm',
      sens: 'les-deux',
      cartesParSeance: 8.4,
      nouvellesParSeance: 40,
      intervalles: [3, 10, 5, 999, 2],
      modes: { decouvrir: false, reviser: false, defi: false },
      memoire: 'oui',
      pseudo: 'demande',
      couleur: '#ABCDEF',
      chronoDefi: false,
    },
  }).reglages;
  assert.deepEqual(r, {
    consigne: 'Révisez\nbien',
    type: 'classique',
    sens: 'les-deux',
    cartesParSeance: 8,
    nouvellesParSeance: 8,
    intervalles: [0, 10, 10, 365, 365],
    modes: { decouvrir: false, reviser: true, defi: false },
    memoire: true,
    pseudo: 'demande',
    couleur: '#abcdef',
    chronoDefi: false,
  });
  assert.equal(f.normaliser({ reglages: { cartesParSeance: 1000, couleur: 'rouge' } }).reglages.cartesParSeance, 100);
  assert.equal(f.normaliser({ reglages: { couleur: 'rouge' } }).reglages.couleur, '#047857');
  assert.deepEqual(f.normaliser({ reglages: { intervalles: [0, 1] } }).reglages.intervalles, [0, 2, 4, 8, 16]);
});

test('identifiants : doublons et invalides renouvelés, sans reprendre un identifiant cité plus loin', () => {
  const p = f.normaliser({
    themes: [
      { id: 't1', nom: 'Un' },
      { id: 't1', nom: 'Deux' },
      { id: 'X', nom: 'Trois' },
      { id: 't9', nom: '   ' },
    ],
    cartes: [carte('c1', 'a', 'b'), carte('c1', 'c', 'd'), carte('', 'e', 'f'), carte('c2', 'g', 'h')],
  });
  const ids = [...p.themes.map((t) => t.id), ...p.cartes.map((c) => c.id)];
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(
    p.themes.map((t) => t.nom),
    ['Un', 'Deux', 'Trois'],
    'thème sans nom retiré',
  );
  assert.equal(p.cartes[0].id, 'c1');
  assert.equal(p.cartes[3].id, 'c2', 'identifiant cité plus loin gardé par sa carte');
  assert.notEqual(p.cartes[1].id, 'c2');
});

test('cartes : thème disparu, type, faces, réponses, « pour aller plus loin »', () => {
  const p = f.normaliser({
    themes: [{ id: 't1', nom: 'Un' }],
    cartes: [
      {
        id: 'c1',
        theme: 't7',
        type: 'inconnu',
        recto: {
          texte: 'x'.repeat(1500),
          image: { fichier: 'pas-un-ulid', alternative: 'a' },
          son: { fichier: FICHIER },
        },
        verso: { texte: 'Réponse', image: { fichier: FICHIER, alternative: 'gardée ?', decorative: true } },
        acceptees: ['Oslo', 'oslo', ' OSLO ', '', 42, ...Array.from({ length: 30 }, (_, i) => `r${i}`)],
        propositions: ['a', 'b', 'A', 'c', 'd'],
        plus: { texte: '', lien: 'javascript:alert(1)' },
      },
      { id: 'c2', theme: 't1', type: null, recto: {}, verso: {}, plus: { lien: 'https://exemple.org/page' } },
    ],
  });
  const [c1, c2] = p.cartes;
  assert.equal(c1.theme, null);
  assert.equal(c1.type, 'classique');
  assert.equal(c1.recto.texte.length, 1000);
  assert.equal(c1.recto.image, null);
  assert.deepEqual(c1.recto.son, { fichier: FICHIER, transcription: '' });
  assert.deepEqual(c1.verso.image, { fichier: FICHIER, alternative: '', decorative: true });
  assert.equal(c1.acceptees.length, 20);
  assert.deepEqual(c1.acceptees.slice(0, 2), ['Oslo', 'r0']);
  assert.deepEqual(c1.propositions, ['a', 'b', 'c']);
  assert.equal(c1.plus, null);
  assert.equal(c2.theme, 't1');
  assert.equal(c2.type, null);
  assert.deepEqual(c2.plus, { texte: '', lien: 'https://exemple.org/page' });
});

test('limites : 500 cartes, 50 thèmes, taille mesurée en octets', () => {
  const p = f.normaliser({
    themes: Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, nom: `Thème ${i}` })),
    cartes: Array.from({ length: 600 }, (_, i) => carte(`c${i}`, `Question ${i}`, `Réponse ${i}`)),
  });
  assert.equal(p.themes.length, 50);
  assert.equal(p.cartes.length, 500);
  assert.equal(f.taille(p), Buffer.byteLength(JSON.stringify(p)));
  assert.ok(f.taille(p) < f.LIMITES.contenu);
});

test('vérifications bloquantes : cartes, faces vides, texte alternatif, saisie, choix', () => {
  assert.deepEqual(messages({ cartes: [carte('c1', 'a', 'b')] }), [
    ['bloquant', 'Paquet', "Il faut au moins 5 cartes pour publier (1 pour l'instant)."],
  ]);
  const cinq = [
    carte('c1', 'Un', '1'),
    carte('c2', 'Deux', '2'),
    carte('c3', 'Trois', '3'),
    carte('c4', 'Quatre', '4'),
  ];
  assert.deepEqual(
    messages({
      cartes: [
        ...cinq,
        { id: 'c5', recto: { image: { fichier: FICHIER, alternative: '' } }, verso: {} },
        carte('c6', 'Capitale', 'Oslo', { type: 'saisie' }),
        carte('c7', 'Couleur', 'Bleu', { type: 'choix', propositions: ['Rouge'] }),
      ],
    }),
    [
      ['bloquant', 'Carte 5 (« image »)', 'Le verso est vide.'],
      [
        'bloquant',
        'Carte 5 (« image »)',
        "L'image du recto n'a pas de texte alternatif (ou indiquez qu'elle est décorative).",
      ],
      ['bloquant', 'Carte 6 (« Capitale »)', 'Carte à saisir sans réponse acceptée.'],
    ],
    'carte à choix : 4 réponses possibles avec les versos des cartes sans thème',
  );
  const seule = messages({
    themes: [{ id: 't1', nom: 'Couleurs' }],
    cartes: [...cinq, carte('c7', 'Couleur', 'Bleu', { theme: 't1', type: 'choix', propositions: ['Rouge'] })],
  });
  assert.deepEqual(
    seule.map((m) => m[2].slice(0, 32)),
    ['Carte à choix : il faut au moins'],
  );
});

test('avertissements : recto en double, verso long pour une carte à saisir ; type du paquet appliqué', () => {
  const p = {
    reglages: { type: 'saisie' },
    cartes: [
      carte('c1', 'Capitale de la Suède', 'Stockholm', { acceptees: ['Stockholm'] }),
      carte('c2', 'capitale de la SUEDE !', 'Stockholm', { acceptees: ['Stockholm'] }),
      carte('c3', 'Un', 'x'.repeat(301), { acceptees: ['x'] }),
      carte('c4', 'Deux', '2', { type: 'classique' }),
      carte('c5', 'Trois', '3', { acceptees: ['trois', '3'] }),
    ],
  };
  assert.deepEqual(messages(p), [
    ['avertissement', 'Carte 2 (« capitale de la SUEDE ! »)', 'Même recto qu’une carte précédente.'],
    ['avertissement', 'Carte 3 (« Un »)', 'Verso de plus de 300 caractères : long à taper pour une carte à saisir.'],
  ]);
  assert.equal(f.publiable(f.normaliser(p)), true);
  assert.deepEqual(f.resume(f.normaliser(p)), { cartes: 5, themes: 0, parType: { classique: 1, saisie: 4, choix: 0 } });
});

test('réponses comparées sans majuscules, accents, ponctuation finale ni espaces en trop', () => {
  assert.equal(f.cleReponse('  Élan   Vital ! '), 'elan vital');
  assert.equal(f.cleReponse('Copenhague.'), 'copenhague');
  assert.equal(f.cleReponse("L'Œuvre"), "l'œuvre");
});

test('création, copie et état de publication', () => {
  const neuf = f.nouveauPaquet('Révisez !');
  assert.equal(neuf.reglages.consigne, 'Révisez !');
  assert.deepEqual(neuf.cartes, []);
  assert.deepEqual(f.copierPaquet(exemple()), exemple(), 'mêmes identifiants, mêmes fichiers');
  assert.equal(f.titreDeCopie('Capitales'), 'Copie de Capitales');
  assert.equal(f.titreDeCopie('x'.repeat(200)).length, f.LIMITES.titre);
  assert.equal(f.extrait({ texte: 'x'.repeat(60), image: null, son: null }).length, 40);

  assert.deepEqual(etatPublication(null, '2026-12-08T10:00:00Z'), { libelle: 'Brouillon', detail: '' });
  const publie = { code: 'ext-a2b3c4d5', version: 2, publie: '2026-12-08T10:00:00Z' };
  assert.deepEqual(etatPublication(publie, '2026-12-08T11:00:00Z'), {
    libelle: 'Publié · code ext-a2b3c4d5',
    detail: 'modifié depuis : à republier',
  });
  assert.equal(etatPublication(publie, '2026-12-08T09:00:00Z').detail, 'version 2');
});
