import { ErreurPegase, pegase, type Contexte } from '@pegase/extension-sdk';
import { el } from './dom.js';

/** Instance du SDK de la page (iframe de l'extension) */
export const p = pegase();

export function principal(): HTMLElement {
  return document.querySelector('main') ?? document.body;
}

/** Message d'erreur lisible, selon le code rendu par le Core */
export function expliquer(erreur: unknown): string {
  if (!(erreur instanceof ErreurPegase)) {
    return erreur instanceof Error && erreur.message ? erreur.message : 'Une erreur est survenue.';
  }
  switch (erreur.code) {
    case 'non_connecte':
      return 'Connectez-vous pour continuer.';
    case 'permission_refusee':
      return "Cette fonction n'est pas autorisée par l'administrateur de Pégase.";
    case 'extension_inactive':
      return "L'extension a été désactivée.";
    case 'conflit':
      return 'Le paquet a été modifié ailleurs (dans un autre onglet ?) : rechargez la page.';
    case 'annule_par_utilisateur':
      return 'Action annulée.';
    case 'introuvable':
      return 'Paquet introuvable : il a peut-être été supprimé.';
    case 'quota_depasse':
      return "Votre espace est plein : supprimez des paquets ou des fichiers, ou demandez plus de place à l'administrateur.";
    case 'debit_depasse':
      return 'Trop de demandes en peu de temps : patientez un instant puis recommencez.';
    case 'ia_indisponible':
      return 'Aucune IA n’est réglée ou activée dans Mon compte.';
    case 'ia_echec':
      return `L’IA n’a pas répondu correctement : ${erreur.message}`;
    default:
      return erreur.message;
  }
}

/** Démarrage d'une page de l'éditeur : contexte, hauteur suivie, désactivation */
export async function demarrer(): Promise<Contexte> {
  const contexte = await p.demarrer();
  p.ajusterHauteur(principal());
  p.surDesactivation(() => {
    principal().replaceChildren(el('p', { class: 'alerte', texte: "Cette extension vient d'être désactivée." }));
  });
  return contexte;
}

export const date = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR');
