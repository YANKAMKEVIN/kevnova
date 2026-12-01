import type { StageId } from '../sim/types';

/**
 * Premier geste guidé : au tout premier secteur, une main fantôme montre qu'il suffit de glisser
 * pour piloter. Le terrain attend ce geste (le secteur ne commence qu'à ce moment), le vaisseau est
 * éclairé, le reste assombri. Une fois le geste fait, la main ne revient plus (drapeau `guided`).
 */
export interface GuideContext {
  /** Premier geste déjà fait sur cet appareil (sauvegarde). */
  guided: boolean;
  /** Pilote automatique (?bot=1) : personne à guider. */
  bot: boolean;
  /** Secteur lancé directement par l'adresse (?stage=…) : démos et tests. */
  direct: boolean;
  /** On revoit une partie enregistrée : les commandes ne viennent pas du joueur. */
  replaying: boolean;
  stage: StageId;
}

/** Ce que la main désigne : le vaisseau, à piloter en glissant (point en unités du terrain). */
export interface GuideStep {
  kind: 'piloter';
  x: number;
  y: number;
  /** Amplitude du glisser montré, en unités du terrain (de part et d'autre du point). */
  sweep: number;
}

/** Le secteur où l'on apprend à piloter : le premier de la campagne. */
export const GUIDE_STAGE: StageId = 'corail';

export function guideStep(ctx: GuideContext, ship: { x: number; y: number }): GuideStep | null {
  if (ctx.guided || ctx.bot || ctx.direct || ctx.replaying || ctx.stage !== GUIDE_STAGE) return null;
  // La main se pose sous le vaisseau (le doigt ne le cache jamais : le glisser est relatif).
  return { kind: 'piloter', x: ship.x, y: ship.y + 56, sweep: 70 };
}

/** Consigne écrite sous la main : une seule règle, celle du geste attendu. */
export function guideHint(touch: boolean): string {
  return touch ? 'Glisse n’importe où pour piloter' : 'Flèches, ZQSD ou glisser pour piloter';
}

/** Distance (pixels CSS) au-delà de laquelle un doigt posé devient un glisser, donc le premier geste. */
export const GESTURE_PX = 10;

/** Vrai si le doigt (ou la souris) a assez glissé depuis où il s'est posé. */
export function isDrag(fromX: number, fromY: number, x: number, y: number): boolean {
  return Math.hypot(x - fromX, y - fromY) >= GESTURE_PX;
}

/** Main fantôme (index pointé vers le haut), dessinée dans une boîte de 64 × 64. */
export const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
