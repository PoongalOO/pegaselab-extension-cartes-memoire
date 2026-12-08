import type { DemandeIA } from '@pegase/extension-sdk';
import { cleReponse } from '../format/verifier.js';
import { LIMITES } from '../format/limites.js';
import type { Paquet, TypeCarte } from '../format/types.js';

/**
 * Cartes proposées par l'IA réglée dans Mon compte (permission facultative ia:completer, concept § 7.1) : demande
 * (consigne, texte de cours, schéma de la réponse) et lecture de la réponse, sans DOM. La réponse est vérifiée comme
 * une saisie : elle peut ne pas suivre le schéma. Aucune carte n'entre dans le paquet sans que l'auteur l'ait cochée.
 */

/** Texte de cours envoyé, au plus (limite du Core : 120 000 caractères) */
export const TEXTE_MAXIMUM = 120_000;
export const NOMBRE = { min: 3, max: 40, defaut: 15 } as const;

export interface DemandeCartes {
  texte: string;
  nombre: number;
  type: TypeCarte;
  /** niveau ou public visé, facultatif (« élèves de 4e ») */
  public: string;
}

export interface Proposition {
  recto: string;
  verso: string;
  acceptees: string[];
  /** même recto qu'une carte du paquet ou qu'une proposition précédente */
  doublon: boolean;
}

export const SCHEMA = {
  type: 'object',
  properties: {
    cartes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          recto: { type: 'string' },
          verso: { type: 'string' },
          acceptees: { type: 'array', items: { type: 'string' } },
        },
        required: ['recto', 'verso', 'acceptees'],
        additionalProperties: false,
      },
    },
  },
  required: ['cartes'],
  additionalProperties: false,
} as const;

const CONSIGNES_TYPE: Record<TypeCarte, string> = {
  classique:
    'Les cartes sont à auto-évaluation : le verso est la réponse attendue, courte et exacte (quelques mots ou une phrase). Laisse « acceptees » vide.',
  saisie:
    'L’élève tapera la réponse : le verso tient en un à quatre mots, sans phrase. Mets dans « acceptees » la réponse et ses variantes d’écriture acceptables (abréviations, autre orthographe correcte), sans fautes.',
  choix:
    'L’élève choisira parmi quatre propositions tirées des autres cartes : les versos sont courts, de même nature (des dates, des noms, des termes) pour que les propositions se ressemblent. Laisse « acceptees » vide.',
};

/** Demande à l'IA : consigne de l'extension, texte de cours, schéma de la réponse */
export function demande(d: DemandeCartes): DemandeIA {
  const nombre = Math.min(NOMBRE.max, Math.max(NOMBRE.min, Math.round(d.nombre)));
  const consigne = [
    'Tu prépares des cartes mémoire de révision à partir du texte de cours fourni.',
    `Propose au plus ${nombre} cartes, une notion importante par carte, dans l’ordre du texte.`,
    'Recto : une question précise, compréhensible sans le texte (pas de « selon le texte »). Verso : la réponse.',
    CONSIGNES_TYPE[d.type],
    'N’invente rien : chaque réponse doit se trouver dans le texte. Pas de question en double.',
    'Écris dans la langue du texte, sans mise en forme ni HTML.',
    d.public.trim() ? `Public visé : ${d.public.trim().slice(0, 200)}.` : '',
    'Réponds par un objet JSON { "cartes": [ { "recto", "verso", "acceptees" } ] }.',
  ]
    .filter(Boolean)
    .join('\n');
  return {
    consigne,
    texte: d.texte.slice(0, TEXTE_MAXIMUM),
    schema: SCHEMA as unknown as DemandeIA['schema'],
  };
}

/** Réponse de l'IA lue comme une saisie : textes bornés, cartes incomplètes écartées, doublons signalés */
export function lirePropositions(
  reponse: unknown,
  paquet: Paquet,
  max: number = NOMBRE.max,
): { propositions: Proposition[]; ecartees: number } {
  const cartes = reponse !== null && typeof reponse === 'object' ? (reponse as { cartes?: unknown }).cartes : undefined;
  if (!Array.isArray(cartes)) throw new Error('format');
  const vus = new Set(paquet.cartes.map((c) => cleReponse(c.recto.texte)).filter(Boolean));
  const propositions: Proposition[] = [];
  let ecartees = 0;
  for (const brut of cartes) {
    const b = brut !== null && typeof brut === 'object' ? (brut as Record<string, unknown>) : {};
    const ligne = (v: unknown, n: number): string =>
      typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
    const recto = ligne(b.recto, LIMITES.face);
    const verso = ligne(b.verso, LIMITES.face);
    if (!recto || !verso || propositions.length >= max) {
      ecartees++;
      continue;
    }
    const acceptees = [
      ...new Set((Array.isArray(b.acceptees) ? b.acceptees : []).map((a) => ligne(a, LIMITES.reponse)).filter(Boolean)),
    ].slice(0, LIMITES.acceptees);
    const cle = cleReponse(recto);
    propositions.push({ recto, verso, acceptees, doublon: vus.has(cle) });
    vus.add(cle);
  }
  return { propositions, ecartees };
}
