import { ENEMIES, type EnemyDef } from '../data/enemies';
import { placeAtSpawn, stepPath, type Mover } from './paths';
import { firePattern, shouldFire, type PatternContext } from './patterns';
import { FIELD_H, FIELD_W, type EnemyId, type PathSpec } from './types';

export interface Enemy extends Mover {
  def: EnemyDef;
  path: PathSpec;
  hp: number;
  alive: boolean;
  /** Images restantes de clignotement blanc après un impact. */
  flash: number;
  /** Rotation visuelle (toupies). */
  rot: number;
}

export function createEnemy(id: EnemyId, xFrac: number, path: PathSpec, hpScale = 1): Enemy {
  const e: Enemy = { def: ENEMIES[id], path, x: 0, y: 0, x0: 0, y0: 0, t: 0, arrivedAt: -1, hp: 0, alive: true, flash: 0, rot: 0 };
  return resetEnemy(e, id, xFrac, path, hpScale);
}

/** Remet un ennemi (neuf ou recyclé) dans l'état exact d'un ennemi qui vient d'apparaître. */
function resetEnemy(e: Enemy, id: EnemyId, xFrac: number, path: PathSpec, hpScale: number): Enemy {
  const def = ENEMIES[id];
  e.def = def;
  e.path = path;
  placeAtSpawn(e, path, xFrac);
  e.hp = Math.ceil(def.hp * hpScale);
  e.alive = true;
  e.flash = 0;
  e.rot = 0;
  return e;
}

/**
 * Réserve d'ennemis : un ennemi détruit ou sorti de l'écran est rendu à la réserve,
 * et la prochaine apparition le réutilise au lieu de créer un objet.
 * Un ennemi rendu ne doit plus être référencé ailleurs (la liste du monde est compactée avant).
 */
export class EnemyPool {
  private readonly free: Enemy[] = [];
  /** Objets réellement créés depuis le début (pour les tests). */
  created = 0;

  acquire(id: EnemyId, xFrac: number, path: PathSpec, hpScale = 1): Enemy {
    const e = this.free.pop();
    if (e) return resetEnemy(e, id, xFrac, path, hpScale);
    this.created++;
    return createEnemy(id, xFrac, path, hpScale);
  }

  release(e: Enemy): void {
    e.alive = false;
    this.free.push(e);
  }

  get available(): number {
    return this.free.length;
  }
}

/** Un ennemi ne tire que s'il est bien visible (jamais de balle surprise depuis le bord). */
const canFire = (e: Enemy): boolean => e.y > 10 && e.y < FIELD_H * 0.72 && e.x > 4 && e.x < FIELD_W - 4;

export function stepEnemy(e: Enemy, ctx: PatternContext): void {
  stepPath(e, e.path);
  if (e.flash > 0) e.flash--;
  if (e.def.spin) e.rot += 0.08;
  if (canFire(e)) {
    for (const spec of e.def.fire) {
      if (shouldFire(spec, e.t, ctx.scale.rate)) firePattern(ctx, spec, e.x, e.y, e.t);
    }
  }
  const m = 80;
  if (e.t > 30 && (e.y > FIELD_H + m || e.x < -m || e.x > FIELD_W + m || e.y < -m * 2)) e.alive = false;
}
