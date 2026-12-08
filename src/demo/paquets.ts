import { normaliser, type Paquet, type TypeCarte } from '../format/index.js';

/**
 * Paquets de démonstration livrés avec l'extension (concept, § 11, Q5), au contenu original : un auteur en crée une
 * copie depuis « Mes paquets », puis la modifie à son gré.
 */

export interface Demonstration {
  id: string;
  titre: string;
  description: string;
  contenu: Paquet;
}

type Ligne = [recto: string, verso: string, autres?: { acceptees?: string[]; plus?: string; type?: TypeCarte }];

function paquet(reglages: Record<string, unknown>, themes: [nom: string, cartes: Ligne[]][]): Paquet {
  let n = 0;
  return normaliser({
    reglages,
    themes: themes.map(([nom], i) => ({ id: `t${i + 1}`, nom })),
    cartes: themes.flatMap(([, cartes], i) =>
      cartes.map(([recto, verso, autres = {}]) => ({
        id: `c${++n}`,
        theme: `t${i + 1}`,
        type: autres.type ?? null,
        recto: { texte: recto },
        verso: { texte: verso },
        acceptees: autres.acceptees ?? [],
        plus: autres.plus ? { texte: autres.plus, lien: '' } : null,
      })),
    ),
  });
}

const capitales = (): Paquet =>
  paquet(
    {
      consigne: 'Révisez les capitales des pays d’Europe. Choisissez un thème pour réviser une région seule.',
      type: 'choix',
    },
    [
      [
        'Europe du Nord',
        [
          ['Capitale de la Suède', 'Stockholm', { plus: 'La ville est bâtie sur quatorze îles.' }],
          ['Capitale de la Norvège', 'Oslo'],
          ['Capitale du Danemark', 'Copenhague'],
          ['Capitale de la Finlande', 'Helsinki'],
          ['Capitale de l’Islande', 'Reykjavik', { plus: 'C’est la capitale d’État la plus au nord du monde.' }],
          ['Capitale de l’Irlande', 'Dublin'],
        ],
      ],
      [
        'Europe de l’Ouest',
        [
          ['Capitale de la Belgique', 'Bruxelles'],
          [
            'Capitale des Pays-Bas',
            'Amsterdam',
            { plus: 'Amsterdam est la capitale, mais le gouvernement et le Parlement siègent à La Haye.' },
          ],
          ['Capitale du Luxembourg', 'Luxembourg'],
          ['Capitale de l’Allemagne', 'Berlin'],
          ['Capitale de l’Autriche', 'Vienne'],
          [
            'Capitale de la Suisse',
            'Berne',
            { plus: 'La Constitution suisse ne nomme pas de capitale : Berne est la « ville fédérale ».' },
          ],
        ],
      ],
      [
        'Europe du Sud',
        [
          ['Capitale de l’Italie', 'Rome'],
          ['Capitale de l’Espagne', 'Madrid'],
          ['Capitale du Portugal', 'Lisbonne'],
          ['Capitale de la Grèce', 'Athènes'],
          ['Capitale de Malte', 'La Valette'],
          ['Capitale de la Croatie', 'Zagreb'],
        ],
      ],
      [
        'Europe de l’Est',
        [
          ['Capitale de la Pologne', 'Varsovie'],
          ['Capitale de la Tchéquie', 'Prague'],
          ['Capitale de la Hongrie', 'Budapest', { plus: 'Le Danube sépare Buda et Pest, réunies en 1873.' }],
          ['Capitale de la Roumanie', 'Bucarest'],
          ['Capitale de la Lituanie', 'Vilnius'],
          ['Capitale de l’Estonie', 'Tallinn'],
        ],
      ],
    ],
  );

const anglais = (): Paquet =>
  paquet(
    {
      consigne:
        'Écrivez le mot en français. Les majuscules et les accents ne comptent pas.\n\nLes verbes irréguliers se révisent en disant le prétérit et le participe passé, puis en retournant la carte.',
      type: 'saisie',
      sens: 'recto',
    },
    [
      [
        'La maison',
        [
          ['the kitchen', 'la cuisine', { acceptees: ['cuisine', 'la cuisine'] }],
          ['the bedroom', 'la chambre', { acceptees: ['chambre', 'la chambre'] }],
          [
            'the bathroom',
            'la salle de bain',
            { acceptees: ['salle de bain', 'salle de bains', 'la salle de bain', 'la salle de bains'] },
          ],
          ['the garden', 'le jardin', { acceptees: ['jardin', 'le jardin'] }],
          [
            'the stairs',
            'l’escalier',
            { acceptees: ['escalier', 'l’escalier', "l'escalier", 'les escaliers', 'escaliers'] },
          ],
          ['the roof', 'le toit', { acceptees: ['toit', 'le toit'] }],
        ],
      ],
      [
        'L’école',
        [
          [
            'the timetable',
            'l’emploi du temps',
            { acceptees: ['emploi du temps', 'l’emploi du temps', "l'emploi du temps"] },
          ],
          [
            'the playground',
            'la cour de récréation',
            { acceptees: ['cour de récréation', 'la cour de récréation', 'la cour', 'cour'] },
          ],
          ['homework', 'les devoirs', { acceptees: ['devoirs', 'les devoirs'] }],
          ['a pencil case', 'une trousse', { acceptees: ['trousse', 'une trousse', 'la trousse'] }],
          ['a ruler', 'une règle', { acceptees: ['règle', 'une règle', 'la règle'] }],
          [
            'the headteacher',
            'le directeur ou la directrice',
            {
              acceptees: [
                'directeur',
                'directrice',
                'le directeur',
                'la directrice',
                'chef d’établissement',
                'principal',
                'proviseur',
              ],
            },
          ],
        ],
      ],
      [
        'Verbes irréguliers',
        [
          ['to go', '- went\n- gone\n\n(aller)', { type: 'classique' }],
          ['to see', '- saw\n- seen\n\n(voir)', { type: 'classique' }],
          ['to take', '- took\n- taken\n\n(prendre)', { type: 'classique' }],
          ['to write', '- wrote\n- written\n\n(écrire)', { type: 'classique' }],
          ['to buy', '- bought\n- bought\n\n(acheter)', { type: 'classique' }],
          ['to teach', '- taught\n- taught\n\n(enseigner)', { type: 'classique' }],
        ],
      ],
    ],
  );

const priseEnMain = (): Paquet =>
  paquet(
    {
      consigne:
        'Pour les formateurs et les enseignants : les notions clés de Cartes mémoire, à réviser avant de créer vos propres paquets.',
      type: 'classique',
      sens: 'recto',
    },
    [
      [
        'Réviser',
        [
          [
            'Sur quelle méthode reposent les révisions de Cartes mémoire ?',
            'Les **boîtes de Leitner** : une carte sue monte d’une boîte, une carte ratée retourne en boîte 1.',
          ],
          ['Combien y a-t-il de boîtes ?', '**5** : la boîte 1 revient à chaque séance, la boîte 5 le plus rarement.'],
          [
            'Que devient une carte ratée pendant une séance ?',
            'Elle retourne en boîte 1 et **revient dans la même séance**, quelques cartes plus loin.',
          ],
          [
            'Où la progression de l’élève est-elle gardée ?',
            'Sur **son appareil** (téléphone, tablette ou ordinateur), par pseudo : rien n’est envoyé sur le site.',
          ],
          ['Quels sont les trois modes proposés à l’élève ?', '- Réviser\n- Découvrir les cartes\n- Défi'],
        ],
      ],
      [
        'Créer',
        [
          [
            'Comment ajouter vite des cartes au clavier ?',
            'Avec la **saisie rapide** : Entrée passe au verso, puis ajoute la carte.',
          ],
          [
            'Comment reprendre des cartes écrites dans un tableur ?',
            'Les coller dans **Importer et exporter**, ou importer un fichier **CSV**.',
          ],
          [
            'Quels sont les trois types de cartes ?',
            '- Classique : l’élève dit s’il savait\n- À saisir : l’élève tape la réponse\n- À choix : quatre propositions',
          ],
          [
            'Avant d’ajouter une carte proposée par l’IA, que faut-il faire ?',
            'La **relire**, la corriger si besoin, puis la **cocher** : rien n’entre dans le paquet sans cela.',
          ],
        ],
      ],
      [
        'Publier et suivre',
        [
          ['Par quoi commence le code d’un paquet publié ?', '**ext-**, suivi de huit lettres ou chiffres.'],
          [
            'Que faire après avoir modifié un paquet déjà publié ?',
            '**Publier la nouvelle version** : le code et les QR codes ne changent pas.',
          ],
          [
            'Où voir les cartes qui posent problème aux élèves ?',
            'Dans la page **Résultats**, rubrique « Les cartes qui résistent ».',
          ],
        ],
      ],
    ],
  );

export function demonstrations(): Demonstration[] {
  return [
    {
      id: 'capitales',
      titre: 'Capitales européennes',
      description: '24 cartes à choix, en quatre régions.',
      contenu: capitales(),
    },
    {
      id: 'anglais',
      titre: 'Vocabulaire d’anglais',
      description: '18 cartes : mots à écrire en français, et verbes irréguliers.',
      contenu: anglais(),
    },
    {
      id: 'prise-en-main',
      titre: 'Prendre en main Cartes mémoire',
      description: '12 cartes pour les formateurs et les enseignants.',
      contenu: priseEnMain(),
    },
  ];
}
