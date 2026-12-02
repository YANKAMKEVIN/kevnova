import { AudioEngine } from '../audio/engine';
import { Music } from '../audio/music';
import { AFTER, BEFORE, INTRO } from '../data/dialogues';
import { nextStage, stageById, STAGES } from '../data/stages';
import { Input } from '../input/input';
import { applyStageResult, buyUpgrade, isShipUnlocked, isStageUnlocked, nextStageToPlay, type ApplyOutcome } from '../meta/progress';
import { Assets } from '../render/assets';
import { View } from '../render/view';
import { defaultSave, type SaveData } from '../save/schema';
import { SaveStore } from '../save/storage';
import type { Replay } from '../sim/replay';
import type { StageId, StageResult } from '../sim/types';
import type { WorldOptions } from '../sim/world';
import { playDialogue } from '../ui/dialogue';
import { MenuNav } from '../ui/dom';
import { hangarScreen } from '../ui/hangar';
import { endingScreen, pauseScreen, settingsScreen } from '../ui/panels';
import { resultsScreen } from '../ui/results';
import { loadingScreen, stagesScreen, titleScreen } from '../ui/screens';
import { guideHint, guideStep } from '../meta/guide';
import { Coach } from '../ui/coach';
import { RadioBanner } from '../ui/radio';
import { bindTouchButtons } from './touchButtons';
import { parseParams, type GameParams } from './params';
import { PerfGovernor } from './perf';
import { Session } from './session';
import { storage } from './stockage';

export type GameState = 'loading' | 'title' | 'stages' | 'hangar' | 'dialogue' | 'playing' | 'paused' | 'results' | 'settings' | 'ending';

/** Chef d'orchestre : enchaîne les écrans, lance les secteurs et tient la sauvegarde à jour. */
export class Game {
  state: GameState = 'loading';
  save: SaveData;
  readonly store: SaveStore;
  readonly params: GameParams;
  readonly assets = new Assets();
  readonly view = new View();
  readonly audio = new AudioEngine();
  readonly music = new Music(this.audio);
  readonly input: Input;
  readonly perf = new PerfGovernor();
  readonly nav: MenuNav;
  /** Main fantôme du premier geste : tant qu'elle attend, le secteur ne commence pas. */
  readonly coach: Coach;
  readonly radio: RadioBanner;
  private readonly g: CanvasRenderingContext2D;
  /** Téléphone tenu à l'horizontale : la consigne « Tourne ton téléphone » (styles.css) cache le terrain. */
  private readonly sideways = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
  session: Session | null = null;
  stage: StageId = 'corail';
  campaignScore = 0;
  lastResult: StageResult | null = null;
  /** Dernière partie terminée, pour « Revoir la partie » (le revoir ne change ni la sauvegarde ni le score). */
  private watched: { replay: Replay; result: StageResult; outcome: ApplyOutcome } | null = null;
  private last = 0;
  /** Images affichées depuis le lancement (mesures de bout en bout : octets alloués par image). */
  private drawn = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ui: HTMLElement,
    private readonly touch: HTMLElement,
    private readonly pauseBtn: HTMLElement,
    coach: HTMLElement,
    radio: HTMLElement,
  ) {
    this.params = parseParams(location.search);
    this.store = new SaveStore(storage());
    if (this.params.fresh) this.store.reset();
    this.save = this.store.load().save;
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.input = new Input(canvas, this.view);
    this.nav = new MenuNav(ui);
    this.applySettings();
    bindTouchButtons(touch, pauseBtn, this.input, () => this.pause());
    this.coach = new Coach(coach);
    this.radio = new RadioBanner(radio);
    window.addEventListener('resize', () => this.resize());
    // Onglet caché : partie en pause et son coupé (la musique des menus ne joue pas en arrière-plan).
    document.addEventListener('visibilitychange', () => this.sleep(document.hidden));
    // Le premier geste débloque l'audio (règle des navigateurs).
    const unlock = (): void => {
      this.audio.unlock();
      if (this.state === 'title') this.music.play('titre');
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  async start(): Promise<void> {
    this.resize();
    const progress = loadingScreen(this.ui);
    await Promise.race([this.assets.loadAll(progress), new Promise((r) => setTimeout(r, 15000))]);
    await document.fonts?.ready;
    requestAnimationFrame((t) => this.loop(t));
    if (this.params.stage) this.launch(this.params.stage, false);
    else this.title();
  }

  private loop(t: number): void {
    const dt = this.last ? t - this.last : 16.7;
    this.last = t;
    this.drawn++;
    this.nav.pollGamepad();
    // Réglages ouverts depuis la pause : la partie figée reste visible derrière.
    if (this.session && (this.state === 'playing' || this.state === 'paused' || this.state === 'dialogue' || this.state === 'results' || this.state === 'settings')) {
      // Terrain caché par la consigne de rotation : la partie ne continue pas sans que le joueur la voie.
      if (this.state === 'playing' && (this.sideways.matches || this.input.consumePause())) this.pause();
      else if (this.state === 'paused' && this.input.consumePause()) this.resume();
      if (this.coach.active && this.state === 'playing' && this.input.pollGesture()) this.guided();
      this.session.paused = this.state !== 'playing' || this.coach.active;
      this.session.frame(dt);
      this.radio.tick(dt, this.state === 'playing' && !this.coach.active);
      if (this.state === 'playing' && this.perf.sample(dt)) {
        this.view.quality = this.perf.quality;
        this.session.fx.setQuality(this.perf.level > 0);
        this.resize();
      }
    } else {
      this.g.setTransform(1, 0, 0, 1, 0, 0);
      this.g.fillStyle = '#0b0f2a';
      this.g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    requestAnimationFrame((n) => this.loop(n));
  }

  private resize(): void {
    this.view.layout(this.canvas, window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    this.session?.prepare();
    this.coach.place(this.view);
  }

  private persist(): void {
    this.store.write(this.save);
  }

  private applySettings(): void {
    const s = this.save.settings;
    this.audio.setVolumes(s.music, s.sfx);
    this.input.sensitivity = s.touchSensitivity;
  }

  /** Écran tactile ? Appli native (classe « natif ») comprise, même si la WebView annonce un pointeur fin. */
  private coarse(): boolean {
    return matchMedia('(pointer: coarse)').matches || this.input.usedTouch || document.documentElement.classList.contains('natif');
  }

  private setState(s: GameState): void {
    this.state = s;
    const playing = s === 'playing';
    this.touch.classList.toggle('hidden', !(playing && this.coarse() && !this.session?.replaying));
    this.pauseBtn.classList.toggle('hidden', !playing);
    this.coach.show(playing);
    this.input.enabled = playing;
    if (!playing) this.input.touchFocus = false;
    this.nav.start = null;
  }

  // ---------- Écrans ----------
  title(): void {
    this.session = null;
    this.radio.stop();
    this.setState('title');
    this.nav.back = null;
    if (this.audio.ctx) this.music.play('titre');
    titleScreen(this.ui, this.save, {
      play: () => {
        this.audio.ui('ok');
        if (this.save.progress.cleared.length === 0 && this.save.progress.plays === 0) {
          // Jeu direct : l'intro et le briefing passent à la radio de bord, en bandeau, sans rien bloquer.
          this.launch('corail', false);
          this.radio.start([...INTRO, ...BEFORE.corail]);
        } else this.hangar(nextStageToPlay(this.save));
      },
      stages: () => this.stages(),
      hangar: () => this.hangar(nextStageToPlay(this.save)),
      settings: () => this.settings(() => this.title()),
    });
  }

  stages(): void {
    this.setState('stages');
    this.audio.ui('ok');
    this.music.play('hangar');
    this.nav.back = () => this.title();
    stagesScreen(this.ui, this.save, (id) => this.hangar(id), () => this.title(), () => {
      this.audio.ui('ok');
      this.setState('dialogue');
      playDialogue(this.ui, INTRO, () => this.stages());
    });
  }

  hangar(stage: StageId): void {
    this.session = null;
    this.stage = stage;
    this.setState('hangar');
    this.music.play('hangar');
    this.nav.back = () => this.title();
    if (!isShipUnlocked(this.save, this.save.ship)) this.save.ship = 'etincelle';
    hangarScreen(this.ui, this.save, stage, {
      buy: (id) => {
        const r = buyUpgrade(this.save, id);
        this.audio.ui(r.ok ? 'buy' : 'deny');
        if (r.ok) this.persist();
        return r.ok;
      },
      ship: (id) => {
        this.save.ship = id;
        this.audio.ui('move');
        this.persist();
      },
      difficulty: (d) => {
        this.save.settings.difficulty = d;
        this.audio.ui('move');
        this.persist();
      },
      launch: () => this.launch(stage),
      back: () => this.title(),
    });
  }

  settings(back: () => void): void {
    const prev = this.state;
    this.setState('settings');
    this.nav.back = back;
    settingsScreen(
      this.ui,
      this.save,
      () => {
        this.applySettings();
        this.persist();
      },
      () => {
        this.store.reset();
        this.save = defaultSave(Date.now());
        this.persist();
        this.title();
      },
      () => {
        this.state = prev;
        back();
      },
    );
  }

  /** Dialogue d'avant-secteur puis départ. */
  launch(stage: StageId, withDialogue = true): void {
    if (!isStageUnlocked(this.save, stage) && !this.params.stage) stage = nextStageToPlay(this.save);
    this.stage = stage;
    this.audio.ui('ok');
    this.setState('dialogue');
    this.nav.back = null;
    const go = (): void => this.play(stage);
    if (withDialogue) playDialogue(this.ui, BEFORE[stage], go);
    else go();
  }

  private play(stage: StageId): void {
    this.ui.innerHTML = '';
    const st = stageById(stage);
    if (st.index === 0) this.campaignScore = 0;
    const seed = this.params.seed ?? (Date.now() % 100000) + st.index;
    this.startSession({ stage, ship: this.save.ship, difficulty: this.save.settings.difficulty, upgrades: { ...this.save.upgrades }, seed }, null);
  }

  /** Revoir la dernière partie : mêmes réglages, mêmes commandes, donc exactement la même partie. */
  watch(): void {
    if (!this.watched) return;
    this.audio.ui('ok');
    this.ui.innerHTML = '';
    this.startSession(this.watched.replay.opts, this.watched.replay);
  }

  private startSession(opts: WorldOptions, source: Replay | null): void {
    const st = stageById(opts.stage);
    this.session = new Session(
      opts, this.g, this.assets, this.view, this.input, this.audio, this.music,
      { onFinished: (r) => this.finish(r) },
      this.params.bot && !source, this.params.speed, this.save.progress.bestScore[opts.stage] ?? 0, this.save.settings.alwaysShowHitbox,
      source,
    );
    this.radio.stop();
    this.session.fx.shakeEnabled = this.save.settings.shake;
    this.session.fx.calmFlashes = this.save.settings.calmFlashes;
    this.session.fx.setQuality(this.perf.level > 0);
    this.input.reset();
    const ctx = { guided: this.save.progress.guided, bot: this.params.bot, direct: !!this.params.stage, replaying: !!source, stage: opts.stage };
    const step = guideStep(ctx, this.session.world.player);
    if (step) {
      this.input.armGesture();
      this.coach.start(step, guideHint(this.coarse()), this.view);
    } else this.coach.done();
    this.music.play(`s${st.music}`);
    this.setState('playing');
  }

  /** Premier geste fait : la main s'efface, le secteur démarre, et elle ne reviendra plus. */
  private guided(): void {
    this.coach.done();
    // Une touche de Nova ou de pause frappée pendant l'attente ne part pas au démarrage.
    this.input.clearQueued();
    this.save.progress.guided = true;
    this.persist();
  }

  pause(): void {
    if (this.state !== 'playing') return;
    const replaying = this.session?.replaying ?? false;
    this.setState('paused');
    this.input.clearQueued();
    this.audio.ui('back');
    this.nav.back = () => this.resume();
    this.nav.start = this.nav.back;
    pauseScreen(this.ui, {
      resume: () => this.resume(),
      restart: () => (replaying ? this.watch() : this.launch(this.stage, false)),
      settings: () => this.settings(() => this.pauseAgain()),
      quit: () => (replaying ? this.showWatched() : this.title()),
    }, replaying);
  }

  private pauseAgain(): void {
    this.state = 'playing';
    this.pause();
  }

  resume(): void {
    if (this.sideways.matches) return;
    this.ui.innerHTML = '';
    this.input.clearQueued();
    this.audio.ui('ok');
    this.setState('playing');
  }

  private finish(r: StageResult): void {
    this.radio.stop();
    if (this.session?.replaying) {
      this.showWatched();
      return;
    }
    this.lastResult = r;
    const out = applyStageResult(this.save, r);
    this.watched = this.session ? { replay: this.session.recording(), result: r, outcome: out } : null;
    if (r.cleared) this.campaignScore += r.score;
    this.persist();
    this.music.play(r.cleared ? 'hangar' : 'titre');
    const show = (): void => this.showResults(r, out);
    if (r.cleared) {
      this.setState('dialogue');
      playDialogue(this.ui, AFTER[r.stage], show);
    } else show();
  }

  /** Retour à l'écran de résultats de la partie revue (rien n'est recompté). */
  private showWatched(): void {
    if (this.watched) this.showResults(this.watched.result, this.watched.outcome);
  }

  private showResults(r: StageResult, out: ApplyOutcome): void {
    this.setState('results');
    this.nav.back = null;
    resultsScreen(this.ui, r, out, this.save, this.coarse(), {
      next: () => {
        const nx = nextStage(r.stage);
        if (r.cleared && !nx) this.ending();
        else this.hangar(r.cleared && nx ? nx.id : r.stage);
      },
      retry: () => this.launch(r.stage, false),
      menu: () => this.title(),
      watch: this.watched ? () => this.watch() : undefined,
    });
  }

  ending(): void {
    this.session = null;
    this.setState('ending');
    this.save.progress.endingSeen = true;
    this.persist();
    this.music.play('fin');
    endingScreen(this.ui, this.campaignScore, () => this.title());
  }

  /** Onglet caché ou appli Android passée derrière (partie en pause, son coupé), ou retour au premier plan. */
  sleep(hidden: boolean): void {
    if (hidden && this.state === 'playing') this.pause();
    if (hidden) void this.audio.ctx?.suspend();
    else if (this.audio.ctx?.state === 'suspended') void this.audio.ctx.resume();
    this.persist();
  }

  /** Données exposées aux tests de bout en bout. */
  debug(): Record<string, unknown> {
    const w = this.session?.world;
    return {
      state: this.state,
      stage: this.stage,
      fps: Math.round(this.perf.fps),
      drawn: this.drawn,
      quality: this.perf.level,
      replaying: this.session?.replaying ?? false,
      world: w
        ? { phase: w.phase, frame: w.frame, score: w.score, bullets: w.bullets.count, lives: w.player.lives, bombs: w.player.bombs, bombsUsed: w.bombsUsed, focus: w.player.focus, x: w.player.x, y: w.player.y }
        : null,
      save: this.save,
      stages: STAGES.length,
      imagesLoaded: this.assets.loaded,
    };
  }

  /** Rejeu de la partie en cours (ou de la dernière) : rejouable hors navigateur avec playReplay. */
  replay(): { text: string; hash: string; frames: number } | null {
    return this.session?.replay() ?? null;
  }
}
