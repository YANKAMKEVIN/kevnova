import type { AudioEngine } from '../audio/engine';
import type { Music } from '../audio/music';
import type { Input } from '../input/input';
import type { Assets } from '../render/assets';
import { Fx } from '../render/fx';
import { Renderer, type RenderOptions } from '../render/renderer';
import type { View } from '../render/view';
import { Bot } from '../sim/bot';
import { encodeReplay, ReplayReader, ReplayRecorder, worldHash, type Replay } from '../sim/replay';
import { NO_INPUT, type StageResult } from '../sim/types';
import { World, type WorldOptions } from '../sim/world';

const STEP_MS = 1000 / 60;

export interface SessionHooks {
  onFinished: (r: StageResult) => void;
}

/** Une partie en cours : pas de temps fixe (60 Hz), effets, sons et rendu. */
export class Session {
  readonly world: World;
  readonly fx = new Fx();
  readonly renderer: Renderer;
  private readonly bot = new Bot();
  /** Toutes les commandes de la partie : la rejouer sur la même graine redonne la même partie. */
  private readonly recorder: ReplayRecorder;
  private readonly reader: ReplayReader | null;
  /** Options de dessin, créées une fois (pas d'objet par image). */
  private readonly drawOpts: RenderOptions;
  private acc = 0;
  paused = false;
  private ended = false;
  private endDelay = 0;

  constructor(
    opts: WorldOptions,
    g: CanvasRenderingContext2D,
    private readonly assets: Assets,
    private readonly view: View,
    private readonly input: Input,
    private readonly audio: AudioEngine,
    private readonly music: Music,
    private readonly hooks: SessionHooks,
    private readonly autopilot: boolean,
    private readonly speed: number,
    private readonly hiScore: number,
    private readonly showHitbox: boolean,
    /** Partie enregistrée à revoir : ses commandes remplacent celles du joueur (ni bot, ni clavier). */
    source: Replay | null = null,
  ) {
    this.world = new World(opts);
    this.recorder = new ReplayRecorder(opts);
    this.reader = source ? new ReplayReader(source) : null;
    this.drawOpts = { alwaysShowHitbox: showHitbox, hiScore, replay: source !== null };
    this.renderer = new Renderer(g, assets);
    this.renderer.bg.reset();
    this.prepare();
    const st = this.world.stage;
    this.fx.banner = source
      ? { text: 'REVOIR', sub: st.name, t: 160, color: '#5ee0ff' }
      : { text: st.name.toUpperCase(), sub: st.subtitle, t: 160, color: '#ffcf5a' };
  }

  prepare(): void {
    this.renderer.prepare(this.view, this.world);
  }

  /** Appelé à chaque image d'affichage avec le temps écoulé réel. */
  frame(dtMs: number): void {
    if (!this.paused) {
      this.acc += Math.min(dtMs, 100) * this.speed;
      let steps = 0;
      const maxSteps = 4 * this.speed;
      while (this.acc >= STEP_MS && steps < maxSteps) {
        this.acc -= STEP_MS;
        steps++;
        this.tick();
      }
      if (steps >= maxSteps) this.acc = 0;
    }
    this.renderer.draw(this.view, this.world, this.fx, this.drawOpts);
  }

  private tick(): void {
    const w = this.world;
    const p = w.player;
    const raw = this.reader
      ? this.reader.frame(this.recorder.frames)
      : ((this.autopilot ? this.bot.decide(w) : this.input.read(p)) ?? NO_INPUT);
    // La commande quantifiée est celle qui est jouée ET enregistrée : le rejeu est exact.
    if (!w.finished) w.step(this.recorder.record(raw));
    else w.step(NO_INPUT);
    if (!this.autopilot && !this.reader) this.input.rebaseDrag(p, raw.target);
    for (const e of w.events) {
      this.fx.handle(e);
      this.audio.handle(e);
      if (e.type === 'bossWarning') this.music.play('boss');
    }
    if (w.phase !== 'clearing' && !w.finished && w.shots.items.length) this.audio.shoot();
    this.fx.step();
    this.renderer.bg.step(w.phase === 'boss' ? 1.6 : 1);
    if (w.finished && !this.ended) {
      this.ended = true;
      this.endDelay = w.phase === 'gameover' ? 90 : 20;
    }
    if (this.ended && this.endDelay > 0 && --this.endDelay === 0) this.hooks.onFinished(w.result());
  }

  /** Vrai si la session revoit une partie enregistrée (le résultat ne compte pas). */
  get replaying(): boolean {
    return this.reader !== null;
  }

  /** Commandes enregistrées jusqu'ici (pour revoir la partie). */
  recording(): Replay {
    return this.recorder.finish();
  }

  /** Rejeu de la partie (texte partageable) et empreinte de l'état courant. */
  replay(): { text: string; hash: string; frames: number } {
    return { text: encodeReplay(this.recorder.finish()), hash: worldHash(this.world), frames: this.recorder.frames };
  }

  get assetsReady(): boolean {
    return this.assets.loaded > 0;
  }
}
