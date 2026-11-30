/** Ce que fait le bouton retour d'Android, selon l'écran (logique pure, testée). */
export type ActionRetour = 'quitter' | 'pause' | 'menu' | 'titre' | 'rien';

export interface EtatRetour {
  /** État du jeu (title, stages, hangar, dialogue, playing, paused, results, settings, ending, loading). */
  etat: string;
  /** L'écran a une action « retour » (comme Échap ou B à la manette). */
  retourMenu: boolean;
}

export function actionRetour(e: EtatRetour): ActionRetour {
  if (e.etat === 'playing') return 'pause';
  if (e.etat === 'loading' || e.etat === 'dialogue') return 'rien';
  if (e.retourMenu) return 'menu';
  if (e.etat === 'title') return 'quitter';
  if (e.etat === 'results' || e.etat === 'ending') return 'titre';
  return 'rien';
}
