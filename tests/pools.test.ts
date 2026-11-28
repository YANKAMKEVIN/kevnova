import { describe, expect, it } from 'vitest';
import { STAGES } from '../src/data/stages';
import { createEnemy, EnemyPool } from '../src/sim/enemy';
import { EventPool } from '../src/sim/events';
import { placeAtSpawn, spawnPoint, type Mover } from '../src/sim/paths';
import { recordStage } from '../src/sim/replay';
import { BulletColor, NO_INPUT, NO_UPGRADES, type PathSpec, type SimEvent } from '../src/sim/types';
import { World } from '../src/sim/world';

/** Réserves des objets rares (événements de phase, ramassages, ennemis) : rien n'est créé en jeu une fois la réserve chaude. */
describe('réserve d’événements : tous les types', () => {
  const all = (pool: EventPool): SimEvent[] => [
    pool.hit(1, 2), pool.graze(1, 2), pool.explode(1, 2, 1, BulletColor.Ice), pool.playerHit(1, 2, true), pool.bomb(1, 2),
    pool.pickup('life', 1, 2), pool.powerUp(3), pool.bossPhase('Rosace', 2), pool.bossDefeated(1, 2),
    pool.bossWarning(), pool.cleared(), pool.gameOver(),
  ];

  it('chaque fabrique remplit tous les champs', () => {
    const pool = new EventPool();
    expect(pool.playerHit(4, 5, true)).toEqual({ type: 'playerHit', x: 4, y: 5, shieldOnly: true });
    expect(pool.bomb(6, 7)).toEqual({ type: 'bomb', x: 6, y: 7 });
    expect(pool.pickup('bomb', 8, 9)).toEqual({ type: 'pickup', kind: 'bomb', x: 8, y: 9 });
    expect(pool.powerUp(4)).toEqual({ type: 'powerUp', level: 4 });
    expect(pool.bossPhase('Couronne', 1)).toEqual({ type: 'bossPhase', name: 'Couronne', index: 1 });
    expect(pool.bossDefeated(1, 3)).toEqual({ type: 'bossDefeated', x: 1, y: 3 });
    expect(pool.bossWarning()).toEqual({ type: 'bossWarning' });
    expect(pool.cleared()).toEqual({ type: 'cleared' });
    expect(pool.gameOver()).toEqual({ type: 'gameOver' });
  });

  it('après reset, les mêmes objets sont rendus, remis à jour', () => {
    const pool = new EventPool();
    const first = all(pool);
    pool.reset();
    const second = all(pool);
    second.forEach((e, i) => expect(e).toBe(first[i]));
    pool.reset();
    expect(pool.playerHit(9, 9, false)).toMatchObject({ x: 9, shieldOnly: false });
    expect(pool.pickup('power', 0, 0).kind).toBe('power');
  });

  it('deux événements du même type dans une image sont distincts', () => {
    const pool = new EventPool();
    expect(pool.pickup('bomb', 0, 0)).not.toBe(pool.pickup('life', 0, 0));
    expect(pool.bossPhase('a', 0)).not.toBe(pool.bossPhase('b', 1));
  });

  it('les événements sans données sont gelés (impossible de les corrompre)', () => {
    const pool = new EventPool();
    expect(Object.isFrozen(pool.bossWarning())).toBe(true);
    expect(Object.isFrozen(pool.cleared())).toBe(true);
    expect(Object.isFrozen(pool.gameOver())).toBe(true);
  });

  it.each(STAGES.map((s) => s.id))('%s : un secteur complet crée au plus quelques dizaines d’événements', (stage) => {
    const run = recordStage({ stage, ship: 'gerbe', difficulty: 'normal', upgrades: NO_UPGRADES, seed: 5 });
    const pool = (run.world as unknown as { pool: EventPool }).pool;
    expect(run.result.cleared).toBe(true);
    // Le pire cas d'UNE image borne la réserve, quelle que soit la durée de la partie.
    expect(pool.created).toBeLessThan(200);
  });
});

describe('réserve d’ennemis', () => {
  const dive: PathSpec = { kind: 'dive', speed: 2 };
  const cross: PathSpec = { kind: 'cross', speed: 1, dir: -1, stopY: 90 };

  it('placeAtSpawn place exactement comme spawnPoint et remet la trajectoire à zéro', () => {
    for (const path of [dive, cross, { kind: 'cross', speed: 1 } as PathSpec]) {
      const m: Mover = { x: 1, y: 1, x0: 1, y0: 1, t: 50, arrivedAt: 12 };
      placeAtSpawn(m, path, 0.3);
      const p = spawnPoint(path, 0.3);
      expect(m).toEqual({ x: p.x, y: p.y, x0: p.x, y0: p.y, t: 0, arrivedAt: -1 });
    }
  });

  it('un ennemi recyclé est identique à un ennemi neuf', () => {
    const pool = new EnemyPool();
    const e = pool.acquire('cuirasse', 0.2, dive, 1.15);
    e.hp = 0;
    e.flash = 5;
    e.rot = 3;
    e.t = 400;
    e.arrivedAt = 30;
    e.x = 999;
    pool.release(e);
    expect(e.alive).toBe(false);
    const again = pool.acquire('toupie', 0.7, cross, 0.8);
    expect(again).toBe(e);
    expect(again).toEqual(createEnemy('toupie', 0.7, cross, 0.8));
    expect(pool.created).toBe(1);
    expect(pool.available).toBe(0);
  });

  it('la réserve crée seulement quand elle est vide', () => {
    const pool = new EnemyPool();
    const a = pool.acquire('dard', 0.5, dive);
    const b = pool.acquire('dard', 0.5, dive);
    expect(a).not.toBe(b);
    pool.release(a);
    pool.release(b);
    expect(pool.available).toBe(2);
    pool.acquire('mante', 0.1, dive);
    pool.acquire('mante', 0.1, dive);
    pool.acquire('mante', 0.1, dive);
    expect(pool.created).toBe(3);
  });

  it('un ennemi recyclé n’est jamais en double dans la liste du monde', () => {
    const w = new World({ stage: 'abysse', ship: 'lance', difficulty: 'infernal', upgrades: NO_UPGRADES, seed: 8 });
    while (w.phase === 'waves') {
      w.player.invuln = 1e9;
      w.step(NO_INPUT);
      expect(new Set(w.enemies).size).toBe(w.enemies.length);
      for (const e of w.enemies) expect(e.alive).toBe(true);
    }
  });

  it('la Nova rend les ennemis détruits à la réserve à l’image suivante', () => {
    const w = new World({ stage: 'forge', ship: 'etincelle', difficulty: 'doux', upgrades: NO_UPGRADES, seed: 4 });
    while (w.enemies.length < 3) {
      w.player.invuln = 1e9;
      w.step(NO_INPUT);
    }
    for (const e of w.enemies) e.hp = 1;
    const before = w.enemyPool.available;
    const n = w.enemies.length;
    w.step({ ...NO_INPUT, bomb: true });
    expect(w.enemyPool.available).toBeGreaterThanOrEqual(before + n - 1);
  });

  it('fin de secteur : les ennemis restants sont détruits et rendus à la réserve', () => {
    const w = new World({ stage: 'corail', ship: 'etincelle', difficulty: 'normal', upgrades: NO_UPGRADES, seed: 3 });
    while (w.enemies.length < 2) w.step(NO_INPUT);
    const kept = [...w.enemies];
    (w as unknown as { finishStage(): void }).finishStage();
    expect(w.enemies).toHaveLength(0);
    expect(w.enemyPool.available).toBeGreaterThanOrEqual(kept.length);
    for (const e of kept) expect(e.alive).toBe(false);
  });
});
