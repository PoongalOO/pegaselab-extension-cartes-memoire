import type { Publication } from '@pegase/extension-sdk';

/** État de publication d'un paquet, montré dans « Mes paquets » (sans DOM) */
export interface EtatPublication {
  /** libellé court */
  libelle: string;
  /** précision éventuelle */
  detail: string;
}

export function etatPublication(publication: Publication | null, modifie: string): EtatPublication {
  if (!publication) return { libelle: 'Brouillon', detail: '' };
  if (publication.retrait === 'desinstalle') {
    return { libelle: `Retiré · code ${publication.code}`, detail: 'désinstallé des appareils' };
  }
  if (publication.retrait) return { libelle: `Retiré · code ${publication.code}`, detail: 'dépublié' };
  const aRepublier = Date.parse(modifie) > Date.parse(publication.publie);
  return {
    libelle: `Publié · code ${publication.code}`,
    detail: aRepublier ? 'modifié depuis : à republier' : `version ${publication.version}`,
  };
}
