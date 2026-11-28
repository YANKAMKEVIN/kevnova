import type { BulletColor, ItemKind, SimEvent } from './types';

type Ev<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

/** Réserve d'objets d'un même type d'événement : `take` rend le suivant libre (créé une seule fois). */
class Slot<E> {
  private readonly list: E[] = [];
  private n = 0;
  constructor(private readonly make: () => E) {}
  reset(): void {
    this.n = 0;
  }
  take(): E {
    const e = this.list[this.n] ?? (this.list[this.n] = this.make());
    this.n++;
    return e;
  }
  /** Objets créés depuis le début (pour les tests : la réserve ne grossit pas indéfiniment). */
  get created(): number {
    return this.list.length;
  }
}

/** Événements sans données : une seule instance, gelée, suffit. */
const BOSS_WARNING: Ev<'bossWarning'> = Object.freeze({ type: 'bossWarning' });
const CLEARED: Ev<'cleared'> = Object.freeze({ type: 'cleared' });
const GAME_OVER: Ev<'gameOver'> = Object.freeze({ type: 'gameOver' });

/**
 * Réserve de TOUS les événements de la simulation, recyclés à chaque image.
 * Les événements d'une image ne sont lus que pendant cette image (effets, sons) : on peut
 * réutiliser les mêmes objets à l'image suivante au lieu d'en allouer à chaque impact,
 * frôlement, explosion, objet ramassé ou changement de phase.
 * Conséquence : un événement ne doit jamais être conservé d'une image à l'autre (copier ses champs).
 */
export class EventPool {
  private readonly hits = new Slot<Ev<'hit'>>(() => ({ type: 'hit', x: 0, y: 0 }));
  private readonly grazes = new Slot<Ev<'graze'>>(() => ({ type: 'graze', x: 0, y: 0 }));
  private readonly explodes = new Slot<Ev<'explode'>>(() => ({ type: 'explode', x: 0, y: 0, size: 0, color: 0 }));
  private readonly playerHits = new Slot<Ev<'playerHit'>>(() => ({ type: 'playerHit', x: 0, y: 0, shieldOnly: false }));
  private readonly bombs = new Slot<Ev<'bomb'>>(() => ({ type: 'bomb', x: 0, y: 0 }));
  private readonly pickups = new Slot<Ev<'pickup'>>(() => ({ type: 'pickup', kind: 'power', x: 0, y: 0 }));
  private readonly powerUps = new Slot<Ev<'powerUp'>>(() => ({ type: 'powerUp', level: 0 }));
  private readonly bossPhases = new Slot<Ev<'bossPhase'>>(() => ({ type: 'bossPhase', name: '', index: 0 }));
  private readonly bossDefeats = new Slot<Ev<'bossDefeated'>>(() => ({ type: 'bossDefeated', x: 0, y: 0 }));
  private readonly slots = [
    this.hits, this.grazes, this.explodes, this.playerHits, this.bombs, this.pickups, this.powerUps, this.bossPhases, this.bossDefeats,
  ];

  reset(): void {
    for (let i = 0; i < this.slots.length; i++) this.slots[i]!.reset();
  }

  /** Nombre total d'objets créés par la réserve (borné par le pire cas d'une seule image). */
  get created(): number {
    let n = 0;
    for (let i = 0; i < this.slots.length; i++) n += this.slots[i]!.created;
    return n;
  }

  hit(x: number, y: number): Ev<'hit'> {
    const e = this.hits.take();
    e.x = x;
    e.y = y;
    return e;
  }

  graze(x: number, y: number): Ev<'graze'> {
    const e = this.grazes.take();
    e.x = x;
    e.y = y;
    return e;
  }

  explode(x: number, y: number, size: number, color: BulletColor): Ev<'explode'> {
    const e = this.explodes.take();
    e.x = x;
    e.y = y;
    e.size = size;
    e.color = color;
    return e;
  }

  playerHit(x: number, y: number, shieldOnly: boolean): Ev<'playerHit'> {
    const e = this.playerHits.take();
    e.x = x;
    e.y = y;
    e.shieldOnly = shieldOnly;
    return e;
  }

  bomb(x: number, y: number): Ev<'bomb'> {
    const e = this.bombs.take();
    e.x = x;
    e.y = y;
    return e;
  }

  pickup(kind: ItemKind, x: number, y: number): Ev<'pickup'> {
    const e = this.pickups.take();
    e.kind = kind;
    e.x = x;
    e.y = y;
    return e;
  }

  powerUp(level: number): Ev<'powerUp'> {
    const e = this.powerUps.take();
    e.level = level;
    return e;
  }

  bossPhase(name: string, index: number): Ev<'bossPhase'> {
    const e = this.bossPhases.take();
    e.name = name;
    e.index = index;
    return e;
  }

  bossDefeated(x: number, y: number): Ev<'bossDefeated'> {
    const e = this.bossDefeats.take();
    e.x = x;
    e.y = y;
    return e;
  }

  bossWarning(): Ev<'bossWarning'> {
    return BOSS_WARNING;
  }

  cleared(): Ev<'cleared'> {
    return CLEARED;
  }

  gameOver(): Ev<'gameOver'> {
    return GAME_OVER;
  }
}
