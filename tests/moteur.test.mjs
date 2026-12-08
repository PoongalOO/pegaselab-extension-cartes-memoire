import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// moteur et format compilés à la volée (TypeScript sans DOM)
const dossier = mkdtempSync(join(tmpdir(), 'cartes-memoire-moteur-'));
await build({
  entryPoints: { moteur: 'src/moteur/index.ts', format: 'src/format/index.ts' },
  outdir: dossier,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  sourcemap: 'inline',
  logLevel: 'error',
});
const m = await import(join(dossier, 'moteur.mjs'));
const f = await import(join(dossier, 'format.mjs'));

const exemple = () => f.normaliser(JSON.parse(readFileSync('tests/donnees/exemple.json', 'utf8')));
/** Paquet de n cartes classiques « Qi » → « Ri », réglages modifiables */
const paquet = (n, reglages = {}, autres = {}) =>
  f.normaliser({
    reglages,
    cartes: Array.from({ length: n }, (_, i) => ({
      id: `c${i + 1}`,
      recto: { texte: `Q${i + 1}` },
      verso: { texte: `R${i + 1}` },
      ...autres,
    })),
  });
const LE = (jourDuMois, mois = 12) => new Date(2026, mois - 1, jourDuMois, 10, 0, 0);

/** Joue toute la séance : decide(question) rend la réponse */
function jouer(seance, decide) {
  const corrections = [];
  for (let q = seance.question(); q; q = seance.question()) corrections.push([q, seance.repondre(decide(q))]);
  return corrections;
}

test('tirage reproductible : même graine, même suite ; mélange sans perte', () => {
  const a = m.alea(42);
  const b = m.alea(42);
  const suite = Array.from({ length: 5 }, () => a());
  assert.deepEqual(
    Array.from({ length: 5 }, () => b()),
    suite,
  );
  assert.ok(suite.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(Array.from({ length: 5 }, m.alea(43)), suite);
  const melange = m.melanger([1, 2, 3, 4, 5, 6], m.alea(1));
  assert.deepEqual([...melange].sort(), [1, 2, 3, 4, 5, 6]);
  const h = m.alea(7);
  for (let i = 0; i < 200; i++) {
    const x = m.entre(h, 3, 5);
    assert.ok(x >= 3 && x <= 5 && Number.isInteger(x));
  }
});

test('jours : date locale, écart en jours à travers les mois et le changement d’heure', () => {
  assert.equal(m.jour(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(m.joursEntre('2026-02-27', '2026-03-02'), 3);
  assert.equal(m.joursEntre('2026-03-28', '2026-03-30'), 2);
  assert.equal(m.joursEntre('2026-12-31', '2027-01-01'), 1);
  assert.equal(m.joursEntre('2026-12-08', '2026-12-01'), -7);
});

test('état relu : forme vérifiée, cartes disparues oubliées, rien d’illisible', () => {
  const cartes = new Set(['c1', 'c2']);
  for (const brut of [null, 'x', [], { format: 2, q: { c1: { b: 2, j: '2026-12-01' } } }]) {
    assert.deepEqual(m.normaliserEtat(brut, cartes), m.etatVide());
  }
  const etat = m.normaliserEtat(
    {
      format: 1,
      seances: 3,
      q: {
        c1: { b: 2, j: '2026-12-01' },
        'c2~v': { b: 5, j: '2026-11-30' },
        c3: { b: 1, j: '2026-12-01' },
        c2: { b: 6, j: '2026-12-01' },
        'c1~x': { b: 1, j: '2026-12-01' },
        'c1~v': { b: 2, j: '01/12/2026' },
      },
    },
    cartes,
  );
  assert.deepEqual(etat, {
    format: 1,
    seances: 3,
    q: { c1: { b: 2, j: '2026-12-01' }, 'c2~v': { b: 5, j: '2026-11-30' } },
  });
  assert.equal(m.normaliserEtat({ format: 1, seances: -2, q: null }, cartes).seances, 0);
  assert.equal(m.carteDeCle('c12~v'), 'c12');
  assert.equal(m.cleQuestion('c12', 'v'), 'c12~v');
});

test('première séance : nouvelles cartes dans la limite des réglages, dans un ordre tiré au hasard', () => {
  const p = paquet(30, { cartesParSeance: 20, nouvellesParSeance: 12 });
  const s = m.demarrerSeance(p, null, { mode: 'reviser', maintenant: LE(1), graine: 5 });
  assert.deepEqual(s.aReviser(), { dues: 0, nouvelles: 30 });
  const vues = jouer(s, () => 'su').map(([q]) => q.cle);
  assert.equal(vues.length, 12);
  assert.deepEqual(
    [...vues].sort(),
    Array.from({ length: 12 }, (_, i) => `c${i + 1}`).sort(),
    'les 12 premières cartes du paquet',
  );
  assert.notDeepEqual(
    vues,
    Array.from({ length: 12 }, (_, i) => `c${i + 1}`),
  );
  assert.deepEqual(
    vues,
    jouer(m.demarrerSeance(p, null, { mode: 'reviser', maintenant: LE(1), graine: 5 }), () => 'su').map(([q]) => q.cle),
    'même graine, même ordre',
  );
  const bilan = s.bilan();
  assert.deepEqual(
    [bilan.vues, bilan.reponses, bilan.suesDuPremierCoup, bilan.montees, bilan.score, bilan.scoreMax, bilan.termine],
    [12, 12, 12, 12, 12, 12, true],
  );
  assert.deepEqual(bilan.boites, [18, 0, 12, 0, 0, 0], 'nouvelles sues : boîte 2');
  const etat = s.etat();
  assert.equal(etat.seances, 1);
  assert.deepEqual(etat.q.c1, { b: 2, j: '2026-12-01' });
});

test('Leitner : « presque » revient une fois en fin de séance, « pas su » revient après 3 à 5 cartes jusqu’à être su', () => {
  const p = paquet(8);
  const s = m.demarrerSeance(p, null, { mode: 'reviser', maintenant: LE(1), graine: 3 });
  const premiers = new Map();
  const reponses = { c1: ['pas-su', 'pas-su', 'su'], c2: ['presque', 'pas-su'] };
  const journal = jouer(s, (q) => {
    const liste = reponses[q.cle];
    const r = liste ? (liste.shift() ?? 'su') : 'su';
    if (!premiers.has(q.cle)) premiers.set(q.cle, r);
    return r;
  });
  const passages = (cle) =>
    journal.filter(([q]) => q.cle === cle).map(([q, c]) => [q.passage, c.evaluation, c.revient, c.boite]);
  assert.deepEqual(passages('c1'), [
    [1, 'pas-su', true, 1],
    [2, 'pas-su', true, 1],
    [3, 'su', false, 1],
  ]);
  assert.deepEqual(passages('c2'), [
    [1, 'presque', true, 1],
    [2, 'pas-su', true, 1],
    [3, 'su', false, 1],
  ]);
  // « pas su » : la carte revient après 3 à 5 autres cartes, ou à la fin s'il en reste moins
  const rangs = journal.map(([q]) => q.cle);
  const premier = rangs.indexOf('c1');
  const restantes = journal[premier][0].restantes;
  const retour = rangs.indexOf('c1', premier + 1) - premier - 1;
  assert.ok(retour >= Math.min(3, restantes) && retour <= 5, `revient après ${retour} cartes (${restantes} restantes)`);
  const bilan = s.bilan();
  assert.deepEqual(
    [bilan.vues, bilan.reponses, bilan.suesDuPremierCoup, bilan.presque, bilan.ratees],
    [8, 12, 6, 1, 1],
  );
  assert.deepEqual(new Set(bilan.aRevoir), new Set(['c1', 'c2']));
  assert.deepEqual(bilan.boites, [0, 2, 6, 0, 0, 0]);
  assert.equal(bilan.score, 6);
  const r = s.resultat();
  assert.deepEqual(r.details.cartes.c1, { vue: 3, su: false, boite: 1 });
  assert.deepEqual(r.details.cartes.c3, { vue: 1, su: true, boite: 2 });
  assert.equal(r.termine, true);
});

test('une carte jamais sue laisse la place après 5 passages', () => {
  const s = m.demarrerSeance(paquet(2), null, { mode: 'reviser', maintenant: LE(1), graine: 1 });
  const journal = jouer(s, (q) => (q.cle === 'c1' ? 'pas-su' : 'su'));
  assert.equal(journal.filter(([q]) => q.cle === 'c1').length, m.PASSAGES_MAX);
  assert.equal(journal.at(-1)[1].revient, false);
  assert.equal(s.terminee, true);
  assert.equal(s.question(), null);
  assert.throws(() => s.repondre('su'), /Aucune question/);
});

test('jours suivants : cartes en retard d’abord, intervalles des boîtes, montées et descentes', () => {
  const p = paquet(6, { nouvellesParSeance: 0, cartesParSeance: 5 });
  const etat = {
    format: 1,
    seances: 4,
    q: {
      c1: { b: 1, j: '2026-12-07' },
      c2: { b: 2, j: '2026-12-07' },
      c3: { b: 2, j: '2026-12-05' },
      c4: { b: 4, j: '2026-11-20' },
      c5: { b: 5, j: '2026-11-01' },
      c6: { b: 3, j: '2026-12-06' },
    },
  };
  const s = m.demarrerSeance(p, etat, { mode: 'reviser', maintenant: LE(8), graine: 9 });
  // c1 : boîte 1, chaque séance ; c2 : 1 jour sur 2, pas dû ; c3 : 3 jours sur 2 ; c4 : 18 sur 8 ; c5 : 37 sur 16 ;
  // c6 : 2 sur 4, pas dû
  assert.deepEqual(s.aReviser(), { dues: 4, nouvelles: 0 });
  const journal = jouer(s, (q) => (q.cle === 'c4' ? 'pas-su' : 'su'));
  const premieres = [...new Set(journal.map(([q]) => q.cle))];
  assert.deepEqual(premieres.sort(), ['c1', 'c3', 'c4', 'c5']);
  assert.equal(journal.find(([q]) => q.cle === 'c4')[0].boite, 4, 'boîte avant la séance');
  const apres = s.etat();
  assert.deepEqual(
    Object.fromEntries(Object.entries(apres.q).map(([cle, suivi]) => [cle, suivi.b])),
    { c1: 2, c2: 2, c3: 3, c4: 1, c5: 5, c6: 3 },
    'boîte 5 sue : reste en boîte 5',
  );
  assert.equal(apres.q.c2.j, '2026-12-07', 'carte non révisée : date inchangée');
  assert.equal(apres.q.c5.j, '2026-12-08');
  assert.equal(apres.seances, 5);
  const bilan = s.bilan();
  assert.deepEqual([bilan.montees, bilan.descendues], [2, 1]);
  assert.deepEqual(bilan.boites, [0, 1, 2, 2, 0, 1]);
});

test('limite de la séance : les cartes les plus en retard d’abord', () => {
  const p = paquet(7, { cartesParSeance: 5, nouvellesParSeance: 5 });
  const q = {};
  for (let i = 1; i <= 6; i++) q[`c${i}`] = { b: 2, j: `2026-12-0${i}` };
  const s = m.demarrerSeance(p, { format: 1, seances: 1, q }, { mode: 'reviser', maintenant: LE(8), graine: 2 });
  assert.deepEqual(s.aReviser(), { dues: 6, nouvelles: 1 });
  const vues = jouer(s, () => 'su').map(([x]) => x.cle);
  assert.deepEqual(
    [...vues].sort(),
    ['c1', 'c2', 'c3', 'c4', 'c5'],
    'c6, la moins en retard, et la nouvelle attendent',
  );
});

test('rien à revoir : séance vide, sauf en anticipant (boîtes les plus basses d’abord)', () => {
  const p = paquet(3, { nouvellesParSeance: 0, cartesParSeance: 5 });
  const etat = {
    format: 1,
    seances: 2,
    q: { c1: { b: 3, j: '2026-12-07' }, c2: { b: 2, j: '2026-12-07' }, c3: { b: 5, j: '2026-12-07' } },
  };
  const vide = m.demarrerSeance(p, etat, { mode: 'reviser', maintenant: LE(8) });
  assert.equal(vide.question(), null);
  assert.equal(vide.bilan().termine, true);
  assert.equal(vide.etat().seances, 2, 'séance sans réponse : pas comptée');
  const s = m.demarrerSeance(p, etat, { mode: 'reviser', maintenant: LE(8), anticiper: true, graine: 4 });
  assert.equal(jouer(s, () => 'su').length, 3);
});

test('cartes à saisir : réponse comparée sans majuscules ni accents ; sens inverse : le recto attendu', () => {
  const p = f.normaliser({
    reglages: { type: 'saisie', sens: 'les-deux' },
    cartes: [
      {
        id: 'c1',
        recto: { texte: 'Capitale du Danemark' },
        verso: { texte: 'Copenhague' },
        acceptees: ['Copenhague', 'København'],
      },
      {
        id: 'c2',
        recto: { texte: 'Image seule' },
        verso: { image: { fichier: '01JD8Z6Q3K5V7W9X1Y2Z3A4B5C', alternative: 'x' } },
      },
    ],
  });
  const s = m.demarrerSeance(p, null, { mode: 'reviser', maintenant: LE(1), graine: 8 });
  const vus = {};
  jouer(s, (q) => {
    vus[q.cle] = q.type;
    if (q.cle === 'c1') return { saisie: '  copenhague. ' };
    if (q.cle === 'c1~v') return { saisie: 'capitale du DANEMARK' };
    if (q.cle === 'c2') return 'su';
    return { saisie: 'Image seule' };
  });
  assert.deepEqual(
    vus,
    { c1: 'saisie', 'c1~v': 'saisie', c2: 'classique', 'c2~v': 'saisie' },
    'verso sans texte : auto-évaluation',
  );
  assert.equal(s.bilan().suesDuPremierCoup, 4);
  assert.equal(m.saisieJuste('KØBENHAVN', ['København']), true);
  assert.equal(m.saisieJuste('', ['']), false);
  assert.equal(m.saisieJuste('Copenhag', ['Copenhague']), false);
  const t = m.demarrerSeance(p, null, { mode: 'reviser', maintenant: LE(1), graine: 8 });
  const q = t.question();
  assert.throws(() => t.repondre(q.type === 'saisie' ? { choix: 'x' } : { saisie: 'x' }), /Réponse inattendue/);
  assert.throws(() => t.repondre('peut-être'), /Réponse inattendue/);
});

test('cartes à choix : bonne réponse et trois mauvaises, celles de l’auteur d’abord, sans doublon', () => {
  const e = exemple();
  const c4 = e.cartes.find((c) => c.id === 'c4');
  const duTheme = e.cartes.filter((c) => c.theme === c4.theme);
  for (let graine = 1; graine <= 20; graine++) {
    const { options, bonne } = m.propositions(c4, 'r', duTheme, m.alea(graine));
    assert.equal(bonne, 'Rome');
    assert.deepEqual([...options].sort(), ['Madrid', 'Milan', 'Naples', 'Rome']);
  }
  const s = m.demarrerSeance(e, null, { mode: 'defi', theme: 't2', graine: 6 });
  const journal = jouer(s, (q) => (q.type === 'choix' ? { choix: q.options.find((o) => o !== 'Rome') } : 'su'));
  const choix = journal.find(([q]) => q.cle === 'c4');
  assert.equal(choix[0].options.length, 4);
  assert.deepEqual([choix[1].juste, choix[1].attendue], [false, 'Rome']);
  // trop peu de réponses différentes : la carte devient classique
  const seule = f.normaliser({
    reglages: { type: 'choix' },
    cartes: [{ id: 'c1', recto: { texte: 'Q' }, verso: { texte: 'R' } }],
  });
  const t = m.demarrerSeance(seule, null, { mode: 'reviser', graine: 1 });
  assert.equal(t.question().type, 'classique');
  assert.equal(t.question().options, null);
});

test('thème et sens : questions du thème seulement, deux par carte dans les deux sens', () => {
  const e = exemple();
  const nord = m.demarrerSeance(e, null, { mode: 'decouvrir', theme: 't1' });
  const cles = [];
  for (let q = nord.question(); q; q = nord.question()) {
    cles.push(q.cle);
    nord.passer();
  }
  assert.deepEqual(cles, ['c1', 'c2', 'c3'], 'Découvrir : ordre du paquet');
  const deuxSens = f.normaliser({ ...e, reglages: { ...e.reglages, sens: 'les-deux' } });
  const s = m.demarrerSeance(deuxSens, null, { mode: 'defi', theme: 't2', graine: 1 });
  const vues = jouer(s, (q) => (q.type === 'choix' ? { choix: q.reponse.texte } : 'su')).map(([q]) => q.cle);
  assert.deepEqual([...vues].sort(), ['c4', 'c4~v', 'c5', 'c5~v']);
  const inverse = jouer(m.demarrerSeance(deuxSens, null, { mode: 'defi', theme: 't2', graine: 1 }), (q) =>
    q.type === 'choix' ? { choix: q.reponse.texte } : 'su',
  ).find(([q]) => q.cle === 'c4~v');
  assert.equal(inverse[0].question.texte, 'Rome');
  assert.equal(inverse[1].attendue, "Capitale de l'Italie");
  assert.equal(inverse[1].juste, true);
});

test('Découvrir : feuilleter sans réponse ni changement de l’état', () => {
  const etat = { format: 1, seances: 2, q: { c1: { b: 3, j: '2026-12-01' } } };
  const s = m.demarrerSeance(paquet(3), etat, { mode: 'decouvrir' });
  assert.throws(() => s.repondre('su'), /Découvrir/);
  s.passer();
  s.passer();
  assert.equal(s.question().cle, 'c3');
  s.passer();
  s.passer();
  assert.equal(s.question(), null);
  assert.deepEqual(s.etat(), etat);
  const bilan = s.bilan();
  assert.deepEqual([bilan.vues, bilan.reponses, bilan.score, bilan.scoreMax, bilan.termine], [3, 0, 0, 0, true]);
});

test('Défi : toutes les cartes une fois, sans retour ; score des bonnes réponses ; état inchangé', () => {
  const etat = { format: 1, seances: 1, q: { c2: { b: 4, j: '2026-12-01' } } };
  const s = m.demarrerSeance(paquet(25), etat, { mode: 'defi', graine: 11 });
  const journal = jouer(s, (q) => (Number(q.cle.slice(1)) % 5 === 0 ? 'pas-su' : 'su'));
  assert.equal(journal.length, 25);
  assert.ok(journal.every(([, c]) => !c.revient && c.boite === null));
  const bilan = s.bilan();
  assert.deepEqual([bilan.score, bilan.scoreMax, bilan.ratees], [20, 25, 5]);
  assert.deepEqual(s.etat(), etat);
  assert.equal(s.resultat().details.mode, 'defi');
});

test('arrêt en cours de séance : bilan et résultat partiels, état des cartes vues gardé', () => {
  const s = m.demarrerSeance(paquet(10), null, { mode: 'reviser', maintenant: LE(1), graine: 12 });
  const premiere = s.question();
  s.repondre('su');
  s.question();
  s.repondre('pas-su');
  s.arreter();
  assert.equal(s.question(), null);
  assert.equal(s.terminee, true);
  const bilan = s.bilan();
  assert.deepEqual([bilan.vues, bilan.termine, bilan.score, bilan.scoreMax], [2, false, 1, 10]);
  const r = s.resultat();
  assert.equal(r.termine, false);
  assert.equal(Object.keys(r.details.cartes).length, 2);
  assert.equal(s.etat().q[premiere.cle].b, 2);
  assert.equal(Object.keys(s.etat().q).length, 2);
  s.passer();
});

test('republication : cartes supprimées oubliées, nouvelles cartes nouvelles', () => {
  const etat = { format: 1, seances: 3, q: { c1: { b: 3, j: '2026-12-01' }, c9: { b: 5, j: '2026-12-01' } } };
  const s = m.demarrerSeance(paquet(2), etat, { mode: 'reviser', maintenant: LE(8), graine: 1 });
  assert.deepEqual(s.aReviser(), { dues: 1, nouvelles: 1 });
  jouer(s, () => 'su');
  assert.deepEqual(Object.keys(s.etat().q).sort(), ['c1', 'c2']);
});

test('de bout en bout : un élève révise 500 cartes pendant six semaines', () => {
  const p = paquet(500, { cartesParSeance: 40, nouvellesParSeance: 20 });
  // élève simulé : chaque carte a une difficulté ; plus elle a été revue, mieux il la connaît
  const vues = new Map();
  const hasard = m.alea(2026);
  const difficulte = (cle) => (Number(cle.slice(1)) % 7) / 10;
  let etat = null;
  let reponses = 0;
  const resultats = [];
  for (let j = 0; j < 42; j++) {
    const s = m.demarrerSeance(p, etat === null ? null : JSON.parse(JSON.stringify(etat)), {
      mode: 'reviser',
      maintenant: new Date(2026, 10, 1 + j, 18, 0),
      graine: 100 + j,
    });
    jouer(s, (q) => {
      const n = (vues.get(q.cle) ?? 0) + 1;
      vues.set(q.cle, n);
      reponses++;
      const chance = Math.min(0.97, 0.35 + 0.15 * n - difficulte(q.cle));
      const tirage = hasard();
      return tirage < chance ? 'su' : tirage < chance + 0.1 ? 'presque' : 'pas-su';
    });
    etat = s.etat();
    resultats.push(s.resultat());
  }
  const boites = [0, 0, 0, 0, 0, 0];
  for (const carte of p.cartes) boites[etat.q[carte.id]?.b ?? 0]++;
  assert.equal(etat.seances, 42);
  assert.ok(boites[0] < 500, 'nouvelles cartes découvertes chaque jour');
  // les cartes à revoir passent avant les nouvelles : un élève en difficulté en découvre moins
  assert.ok(boites[0] <= 250, `nouvelles restantes : ${boites[0]}`);
  assert.ok(boites[4] + boites[5] > boites[1], `boîtes ${boites} : les cartes montent`);
  assert.ok(reponses < 42 * 40 * 2, 'séances bornées');
  // tailles : état gardé sur l'appareil (64 Kio), résultat envoyé au Core (16 Kio)
  assert.ok(JSON.stringify(etat).length < 64 * 1024, `état de ${JSON.stringify(etat).length} caractères`);
  assert.ok(Math.max(...resultats.map((r) => JSON.stringify(r).length)) < 16 * 1024);
  const etatPlein = {
    format: 1,
    seances: 1,
    q: Object.fromEntries(
      p.cartes.flatMap((c) => [
        [c.id, { b: 5, j: '2026-12-31' }],
        [`${c.id}~v`, { b: 5, j: '2026-12-31' }],
      ]),
    ),
  };
  assert.ok(JSON.stringify(etatPlein).length < 64 * 1024, '500 cartes dans les deux sens');
});

test('aperçu : progression simulée, une question sur six nouvelle, une sur deux à revoir', () => {
  const p = paquet(12);
  const maintenant = LE(8);
  const etat = m.etatSimule(p, maintenant);
  assert.equal(Object.keys(etat.q).length, 10);
  assert.ok(Object.values(etat.q).every((s) => s.b >= 1 && s.b <= 5));
  assert.deepEqual(m.normaliserEtat(etat, new Set(p.cartes.map((c) => c.id))), etat, 'état valide');
  const { dues, nouvelles } = m.demarrerSeance(p, etat, { mode: 'reviser', maintenant }).aReviser();
  assert.deepEqual([dues, nouvelles], [5, 2]);
  const deuxSens = f.normaliser({ ...p, reglages: { sens: 'les-deux' } });
  assert.equal(Object.keys(m.etatSimule(deuxSens, maintenant).q).length, 20);
});
