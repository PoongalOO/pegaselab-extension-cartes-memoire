// Joueur des paquets publiés dans Chromium, avec le faux Core en mode joueur : séances au clavier, progression gardée
// « sur l'appareil » d'un jour à l'autre et par pseudo, résultat envoyé, accessibilité (axe-core), téléphone.
// Nécessite build/extension (npm test ou npm run construire).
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
const parcours = (contenu = exemple) => ({ code: 'ext-essai123', titre: 'Capitales', version: 1, contenu });
/** Réponses justes de l'exemple, d'après le recto */
const REPONSES = {
  'Capitale de la Norvège': 'oslo',
  "Capitale de l'Italie": 'Rome',
};
const JOUR1 = new Date('2026-12-08T17:00:00');
const JOUR2 = new Date('2026-12-09T08:00:00');

async function sansViolation(onglet) {
  const { violations } = await new AxeBuilder({ page: onglet })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  assert.deepEqual(
    violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    [],
  );
}

const joueur = (options = {}) =>
  ouvrir(navigateur, { page: 'joueur', parcours: parcours(), horloge: JOUR1, ...options });

/**
 * Joue la séance au clavier jusqu'au bilan. decide(recto) : 'su', 'presque', 'pas-su' pour une carte classique ;
 * pour une carte à saisir ou à choix, la bonne réponse est donnée, sauf si decide rend 'faux'
 */
async function seanceAuClavier(onglet, cadre, decide = () => 'su') {
  const vus = [];
  for (let tour = 0; tour < 60; tour++) {
    if (await cadre.locator('.bilan').count()) return vus;
    const recto = (await cadre.locator('.face.recto').innerText()).trim();
    vus.push(recto);
    const choix = decide(recto);
    if (await cadre.locator('#saisie').count()) {
      await cadre.locator('#saisie').waitFor();
      assert.ok(await cadre.locator('#saisie').evaluate((e) => e === document.activeElement), 'focus dans le champ');
      await onglet.keyboard.type(choix === 'faux' ? 'Bergen' : REPONSES[recto]);
      await onglet.keyboard.press('Enter');
      await cadre.getByRole('button', { name: 'Continuer' }).waitFor();
      await onglet.keyboard.press('Enter');
    } else if (await cadre.locator('.options').count()) {
      const options = await cadre.locator('.options button').allInnerTexts();
      const rang =
        choix === 'faux' ? options.findIndex((o) => o !== REPONSES[recto]) : options.indexOf(REPONSES[recto]);
      await onglet.keyboard.press(String(rang + 1));
      await cadre.getByRole('button', { name: 'Continuer' }).waitFor();
      await onglet.keyboard.press('Enter');
    } else {
      const retourner = cadre.getByRole('button', { name: 'Retourner la carte' });
      await retourner.waitFor();
      assert.ok(await retourner.evaluate((e) => e === document.activeElement), 'focus sur « Retourner la carte »');
      await onglet.keyboard.press('Space');
      await cadre.locator('.face.verso:not([hidden])').waitFor();
      await onglet.keyboard.press({ 'pas-su': '1', presque: '2', su: '3' }[choix]);
    }
    await cadre.locator('.bilan, .face.recto').first().waitFor();
    await onglet.waitForTimeout(30);
  }
  throw new Error('séance sans fin');
}

test('accueil : consigne, nombre de cartes, modes, cartes à revoir ; aucune violation', async () => {
  const { onglet, cadre, erreurs, core } = await joueur();
  await cadre.locator('h1', { hasText: 'Capitales' }).waitFor();
  await cadre.getByText('Révisez les capitales européennes.').waitFor();
  await cadre.getByText('Aujourd’hui : 0 carte à revoir, 6 nouvelles.').waitFor();
  assert.deepEqual(await cadre.locator('.modes button').allInnerTexts(), ['Réviser', 'Découvrir les cartes', 'Défi']);
  assert.deepEqual(await cadre.locator('#theme option').allInnerTexts(), [
    'Tout le paquet (6 cartes)',
    'Europe du Nord (3 cartes)',
    'Europe du Sud (2 cartes)',
  ]);
  await cadre.getByText('Votre progression est gardée sur cet appareil, pas sur le site.').waitFor();
  assert.deepEqual((await core()).titres, ['Capitales']);
  assert.deepEqual((await core()).barres, [], 'hôte sans barre d’actions : rien de demandé');
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('révision au clavier : retourner, s’évaluer, saisir, choisir ; bilan, état et résultat', async () => {
  const { onglet, cadre, erreurs, core } = await joueur();
  await cadre.getByLabel('Votre pseudo (facultatif)').fill('Lina');
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  await cadre.locator('.face.recto').waitFor();
  await sansViolation(onglet);
  // « Capitale de la Suède » ratée puis sue : elle revient dans la séance
  let suede = 0;
  const vus = await seanceAuClavier(onglet, cadre, (recto) =>
    recto === 'Capitale de la Suède' ? (suede++ === 0 ? 'pas-su' : 'su') : 'su',
  );
  assert.equal(vus.length, 7, 'six cartes, dont une revue');
  await cadre.locator('h1', { hasText: 'Séance terminée' }).waitFor();
  await cadre.getByText('5 cartes sues du premier coup, 0 presque, 1 ratée.').waitFor();
  await cadre.getByRole('heading', { name: 'Cartes à revoir' }).waitFor();
  assert.deepEqual(await cadre.locator('.a-revoir li').allInnerTexts(), ['Capitale de la Suède']);
  assert.deepEqual(await cadre.locator('.boites tbody tr').evaluateAll((l) => l.map((tr) => tr.cells[1].textContent)), [
    '0',
    '1',
    '5',
    '0',
    '0',
    '0',
  ]);
  await cadre.getByText('Résultat envoyé à votre enseignant.').waitFor();
  await sansViolation(onglet);

  const etat = await core();
  assert.equal(etat.resultats.length, 1);
  const resultat = etat.resultats[0];
  assert.deepEqual([resultat.score, resultat.termine, resultat.pseudo], [5, true, 'Lina']);
  assert.deepEqual(resultat.details.boites, [0, 1, 5, 0, 0, 0]);
  assert.deepEqual(resultat.details.cartes.c1, { vue: 2, su: false, boite: 1 });
  assert.ok(Number.isInteger(resultat.details.duree));
  const garde = etat.etats.lina.valeur;
  assert.deepEqual(garde.q.c2, { b: 2, j: '2026-12-08' });
  assert.equal(garde.seances, 1);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('le lendemain : boîtes retrouvées pour le même pseudo, pas pour un autre ; « Tout recommencer »', async () => {
  const etats = {
    lina: {
      valeur: {
        format: 1,
        seances: 1,
        q: {
          c1: { b: 1, j: '2026-12-08' },
          c2: { b: 2, j: '2026-12-08' },
          c3: { b: 2, j: '2026-12-07' },
          c4: { b: 2, j: '2026-12-08' },
          c5: { b: 2, j: '2026-12-08' },
          c6: { b: 2, j: '2026-12-08' },
        },
      },
      modifie: '2026-12-08T17:10:00Z',
    },
  };
  const { onglet, cadre, erreurs, core } = await joueur({ etats, horloge: JOUR2 });
  await cadre.getByText('Aujourd’hui : 0 carte à revoir, 6 nouvelles.').waitFor();
  await cadre.getByLabel('Votre pseudo (facultatif)').fill(' LINA ');
  // c1 (boîte 1) et c3 (deux jours) sont à revoir
  await cadre.getByText('Aujourd’hui : 2 cartes à revoir, 0 nouvelle.').waitFor();
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  const vus = await seanceAuClavier(onglet, cadre);
  assert.deepEqual(vus.sort(), ['Capitale de la Suède', 'Capitale du pays dont voici le drapeau']);
  assert.deepEqual((await core()).etats.lina.valeur.q.c3, { b: 3, j: '2026-12-09' });

  await cadre.getByRole('button', { name: 'Retour à l’accueil' }).click();
  await cadre.getByText('Rien à revoir aujourd’hui : vous pourrez anticiper.').waitFor();
  await cadre.getByRole('button', { name: 'Tout recommencer' }).click();
  await cadre.getByText('Effacer votre progression sur cet appareil ?', { exact: false }).waitFor();
  await sansViolation(onglet);
  await cadre.getByRole('button', { name: 'Oui, effacer ma progression' }).click();
  await cadre.getByText('Progression effacée', { exact: false }).waitFor();
  await cadre.getByText('Aujourd’hui : 0 carte à revoir, 6 nouvelles.').waitFor();
  assert.equal((await core()).etats.lina, undefined);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('rien à revoir : la séance propose des cartes en avance', async () => {
  const q = Object.fromEntries(exemple.cartes.map((c) => [c.id, { b: 3, j: '2026-12-08' }]));
  const { onglet, cadre } = await joueur({ etats: { '': { valeur: { format: 1, seances: 2, q }, modifie: '' } } });
  await cadre.getByText('Rien à revoir aujourd’hui', { exact: false }).waitFor();
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  await cadre.getByText('voici des cartes en avance', { exact: false }).waitFor();
  assert.equal((await seanceAuClavier(onglet, cadre)).length, 6);
  await onglet.close();
});

test('pseudo demandé : erreur reliée au champ ; thème choisi ; défi avec score et chronomètre', async () => {
  const contenu = structuredClone(exemple);
  contenu.reglages.pseudo = 'demande';
  const { onglet, cadre, erreurs, core } = await joueur({ parcours: parcours(contenu) });
  await cadre.getByRole('button', { name: 'Défi' }).click();
  const champ = cadre.getByLabel('Votre pseudo');
  await cadre.getByText('Saisissez votre pseudo pour commencer.').waitFor();
  assert.equal(await champ.getAttribute('aria-invalid'), 'true');
  assert.match(await champ.getAttribute('aria-describedby'), /erreur-pseudo/);
  assert.ok(await champ.evaluate((e) => e === document.activeElement));
  await sansViolation(onglet);
  await champ.fill('Équipe 2');
  await cadre.locator('#theme').selectOption({ label: 'Europe du Sud (2 cartes)' });
  await cadre.getByRole('button', { name: 'Défi' }).click();
  await cadre.locator('.chrono').getByText('Temps :', { exact: false }).waitFor();
  await onglet.clock.runFor(65_000);
  await cadre.getByText(/^Temps : 1 min 0\d s$/).waitFor();
  const vus = await seanceAuClavier(onglet, cadre, (recto) => (recto === "Capitale de l'Italie" ? 'faux' : 'su'));
  assert.equal(vus.length, 2, 'défi : une fois chaque carte, sans retour');
  await cadre.getByText('Score : 1 sur 2.').waitFor();
  await cadre.getByRole('button', { name: 'Rejouer le défi' }).waitFor();
  const etat = await core();
  assert.deepEqual(
    [etat.resultats[0].score, etat.resultats[0].details.mode, etat.resultats[0].details.theme],
    [1, 'defi', 't2'],
  );
  assert.deepEqual(etat.etats, {}, 'le défi ne change pas les boîtes');
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('défi sans chronomètre ; découvrir : feuilleter, texte mis en forme, image, « pour aller plus loin »', async () => {
  const { onglet, cadre, core } = await joueur();
  await cadre.getByLabel('Chronomètre pendant le défi').uncheck();
  await cadre.getByRole('button', { name: 'Défi' }).click();
  await cadre.locator('.face.recto').waitFor();
  assert.equal(await cadre.locator('.chrono').isHidden(), true);
  await cadre.getByRole('button', { name: 'Terminer la séance' }).click();
  await cadre.locator('h1', { hasText: 'Séance arrêtée' }).waitFor();
  await cadre.getByRole('button', { name: 'Retour à l’accueil' }).click();

  await cadre.getByRole('button', { name: 'Découvrir les cartes' }).click();
  const textes = [];
  for (let i = 0; i < 6; i++) {
    textes.push((await cadre.locator('.face.recto').innerText()).trim());
    if (i === 0) {
      await onglet.keyboard.press('Space');
      await cadre.getByText('Elle est bâtie sur quatorze îles.').waitFor();
      await onglet.waitForTimeout(450); // fin de l'animation de retournement avant de mesurer les contrastes
      await sansViolation(onglet);
    } else {
      await cadre.getByRole('button', { name: 'Retourner la carte' }).click();
    }
    if (i === 2) {
      assert.equal(await cadre.locator('.face.recto img').getAttribute('alt'), 'Drapeau rouge à croix blanche');
    }
    if (i === 5) assert.equal(await cadre.locator('.face.verso sub').innerText(), '2', 'H~2~O : indice');
    await cadre.getByRole('button', { name: i === 5 ? 'Fin' : 'Carte suivante' }).click();
  }
  assert.equal(textes[0], 'Capitale de la Suède', 'ordre du paquet');
  await cadre.locator('h1', { hasText: 'Séance terminée' }).waitFor();
  await cadre.getByText('6 cartes vues.').waitFor();
  assert.equal((await core()).resultats.at(-1).details.mode, 'decouvrir');
  await onglet.close();
});

test('barre d’actions de l’hôte (Pégase 1.61.0) : Accueil et Progression, statut de la séance, fenêtres', async () => {
  const { onglet, cadre, erreurs, core } = await joueur({ barre: true });
  await cadre.locator('h1', { hasText: 'Capitales' }).waitFor();
  const derniere = async () => (await core()).barres.at(-1);
  // la barre arrive au Core par un message : attendre la barre voulue
  const attendre = (attendue) =>
    onglet.waitForFunction((a) => {
      const b = window.etatCore.barres.at(-1);
      return (
        b &&
        Object.entries(a).every(
          ([cle, v]) =>
            JSON.stringify(cle === 'courantes' ? b.actions.map((x) => x.courante) : b[cle]) === JSON.stringify(v),
        )
      );
    }, attendue);
  await onglet.waitForFunction(() => window.etatCore.barres.length > 0);
  assert.deepEqual(await derniere(), {
    actions: [
      { id: 'accueil', courante: true },
      { id: 'progression', libelle: 'Progression', icone: 'boites', courante: false },
    ],
    statut: null,
  });

  // en séance : carte en cours dans le statut, Accueil n'est plus l'écran courant
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  await cadre.locator('h2', { hasText: 'Carte 1 sur 6' }).waitFor();
  await attendre({ statut: '1/6', courantes: [false, false] });

  // Accueil pendant la séance : fenêtre avec la consigne, puis on continue
  await onglet.evaluate(() => window.toucherAction('accueil'));
  const fenetre = cadre.getByRole('dialog', { name: 'Capitales' });
  await fenetre.getByText('Révisez les capitales européennes.').waitFor();
  await attendre({ courantes: [true, false] });
  await sansViolation(onglet);
  await fenetre.getByRole('button', { name: 'Continuer la séance' }).click();
  await fenetre.waitFor({ state: 'detached' });
  await cadre.locator('h2', { hasText: 'Carte 1 sur 6' }).waitFor();

  // Progression : cartes à revoir et boîtes ; Échap ferme la fenêtre
  await onglet.evaluate(() => window.toucherAction('progression'));
  const progression = cadre.getByRole('dialog', { name: 'Votre progression' });
  await progression.getByText('Aujourd’hui : 0 carte à revoir, 6 nouvelles.').waitFor();
  await progression.getByRole('table').waitFor();
  await attendre({ courantes: [false, true] });
  await sansViolation(onglet);
  await progression.getByRole('heading', { name: 'Votre progression' }).click();
  await onglet.keyboard.press('Escape');
  await progression.waitFor({ state: 'detached' });
  await attendre({ courantes: [false, false] });

  // Accueil, puis « Terminer la séance » : bilan ; Accueil depuis le bilan : retour à l'accueil
  await onglet.evaluate(() => window.toucherAction('accueil'));
  await cadre.getByRole('button', { name: 'Terminer la séance' }).last().click();
  await cadre.locator('h1', { hasText: 'Séance arrêtée' }).waitFor();
  await attendre({ statut: null });
  await onglet.evaluate(() => window.toucherAction('accueil'));
  await cadre.locator('h1', { hasText: 'Capitales' }).waitFor();
  await attendre({ statut: null, courantes: [true, false] });
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('hôte trop ancien (PégaseLab avant la 2.24.0) : la révision continue et l’élève est invité à mettre à jour', async () => {
  const { onglet, cadre, erreurs } = await joueur({ hoteAncien: true });
  await cadre.getByText('Mettez à jour l’application pour garder votre progression', { exact: false }).waitFor();
  assert.equal(await cadre.getByText('Cet appareil ne permet pas', { exact: false }).count(), 0);
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  assert.equal((await seanceAuClavier(onglet, cadre)).length, 6);
  await cadre.locator('h1', { hasText: 'Séance terminée' }).waitFor();
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('stockage refusé par l’appareil : la révision continue, sans mémoire, avec un message', async () => {
  const { onglet, cadre, erreurs, core } = await joueur({ stockageIndisponible: true });
  await cadre.getByText('Cet appareil ne permet pas de garder votre progression', { exact: false }).waitFor();
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  assert.equal((await seanceAuClavier(onglet, cadre)).length, 6);
  await cadre.locator('h1', { hasText: 'Séance terminée' }).waitFor();
  assert.equal((await core()).resultats.length, 1);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('lecteur hors ligne : résultat gardé sur l’appareil ; mémoire désactivée par l’auteur', async () => {
  const contenu = structuredClone(exemple);
  contenu.reglages.memoire = false;
  const { onglet, cadre, core } = await joueur({ parcours: parcours(contenu), horsLigne: true });
  await cadre.locator('h1', { hasText: 'Capitales' }).waitFor();
  assert.equal(await cadre.getByRole('button', { name: 'Tout recommencer' }).count(), 0);
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  await seanceAuClavier(onglet, cadre);
  await cadre.getByText('Résultat gardé sur l’appareil : il sera envoyé au retour du réseau.').waitFor();
  assert.deepEqual((await core()).etats, {});
  await onglet.close();
});

test('sur téléphone : pas de défilement horizontal, aucune violation sur la carte et le bilan', async () => {
  const { onglet, cadre, erreurs } = await joueur({ largeur: 390 });
  await cadre.getByRole('button', { name: 'Réviser' }).click();
  await cadre.locator('.face.recto').waitFor();
  const largeurs = async () =>
    cadre.locator('body').evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  let [page, fenetre] = await largeurs();
  assert.ok(page <= fenetre, `page de ${page} px pour ${fenetre} px`);
  await sansViolation(onglet);
  await seanceAuClavier(onglet, cadre);
  [page, fenetre] = await largeurs();
  assert.ok(page <= fenetre, `bilan de ${page} px pour ${fenetre} px`);
  await sansViolation(onglet);
  assert.deepEqual(erreurs, []);
  await onglet.close();
});

test('paquet introuvable : message clair', async () => {
  const { onglet, cadre } = await ouvrir(navigateur, { page: 'joueur', parcours: null });
  await cadre.locator('h1', { hasText: 'Paquet indisponible' }).waitFor();
  await onglet.close();
});
