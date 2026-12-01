import { FIELD_H, FIELD_W, type InputFrame } from '../sim/types';
import { isDrag } from '../meta/guide';
import type { View } from '../render/view';
import { deadzone, dragTarget, type DragState } from './touch';

const KEYS = {
  left: ['ArrowLeft', 'KeyA', 'KeyQ'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW', 'KeyZ'],
  down: ['ArrowDown', 'KeyS'],
  focus: ['ShiftLeft', 'ShiftRight'],
  bomb: ['KeyX', 'Space', 'KeyC'],
  pause: ['Escape', 'KeyP'],
};

const pressed = (pad: Gamepad, i: number): boolean => !!pad.buttons[i]?.pressed;

/** Clavier (QWERTY et AZERTY), manette et tactile réunis en une commande par image. */
export class Input {
  private down = new Set<string>();
  private bombQueued = false;
  private pauseQueued = false;
  private drag: DragState | null = null;
  private dragId: number | null = null;
  private fingerField: { x: number; y: number } | null = null;
  private padBomb = false;
  private padPause = false;
  touchFocus = false;
  sensitivity = 1;
  usedTouch = false;
  enabled = true;
  /** Premier geste guidé : vrai dès que le joueur a glissé, appuyé une direction ou poussé le stick. */
  private gestured = false;
  private pressX = 0;
  private pressY = 0;
  /** Commande rendue par `read` : réutilisée à chaque image (l'enregistreur la copie avant de la jouer). */
  private readonly out: InputFrame = { dx: 0, dy: 0, focus: false, bomb: false, target: null };
  private readonly target = { x: 0, y: 0 };

  constructor(
    private readonly surface: HTMLElement,
    private readonly view: View,
  ) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.down.clear());
    surface.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    window.addEventListener('pointermove', (e) => this.onPointerMove(e));
    window.addEventListener('pointerup', (e) => this.onPointerUp(e));
    window.addEventListener('pointercancel', (e) => this.onPointerUp(e));
  }

  private onKey(e: KeyboardEvent, isDown: boolean): void {
    if (isDown) {
      if (KEYS.bomb.includes(e.code) && !e.repeat) this.bombQueued = true;
      if (KEYS.pause.includes(e.code) && !e.repeat) this.pauseQueued = true;
      this.down.add(e.code);
      if (KEYS.left.includes(e.code) || KEYS.right.includes(e.code) || KEYS.up.includes(e.code) || KEYS.down.includes(e.code)) this.gestured = true;
    } else {
      this.down.delete(e.code);
    }
    if (this.enabled && Object.values(KEYS).some((k) => k.includes(e.code)) && e.target === document.body) e.preventDefault();
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.usedTouch = e.pointerType !== 'mouse';
    this.dragId = e.pointerId;
    this.pressX = e.clientX;
    this.pressY = e.clientY;
    this.fingerField = this.view.toField(e.clientX, e.clientY);
    this.drag = null;
  }

  private onPointerMove(e: PointerEvent): void {
    if (e.pointerId !== this.dragId) return;
    if (!this.gestured && isDrag(this.pressX, this.pressY, e.clientX, e.clientY)) this.gestured = true;
    this.fingerField = this.view.toField(e.clientX, e.clientY);
  }

  /** Attend un nouveau premier geste (la main fantôme vient d'apparaître). */
  armGesture(): void {
    this.gestured = false;
  }

  /** Le joueur a-t-il bougé depuis armGesture ? Appelé seulement tant que la main fantôme attend. */
  pollGesture(): boolean {
    if (this.gestured) return true;
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (!pads) return false;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad) continue;
      if (deadzone(pad.axes[0] ?? 0) || deadzone(pad.axes[1] ?? 0) || pressed(pad, 12) || pressed(pad, 13) || pressed(pad, 14) || pressed(pad, 15)) this.gestured = true;
    }
    return this.gestured;
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== this.dragId) return;
    this.dragId = null;
    this.drag = null;
    this.fingerField = null;
  }

  queueBomb(): void {
    this.bombQueued = true;
  }

  consumePause(): boolean {
    const p = this.pauseQueued;
    this.pauseQueued = false;
    return p;
  }

  private any(list: string[]): boolean {
    for (let i = 0; i < list.length; i++) if (this.down.has(list[i]!)) return true;
    return false;
  }

  /** Commande de l'image courante. `ship` sert d'ancre au glisser tactile. Objet réutilisé : le copier pour le garder. */
  read(ship: { x: number; y: number }): InputFrame {
    let dx = (this.any(KEYS.right) ? 1 : 0) - (this.any(KEYS.left) ? 1 : 0);
    let dy = (this.any(KEYS.down) ? 1 : 0) - (this.any(KEYS.up) ? 1 : 0);
    let focus = this.any(KEYS.focus) || this.touchFocus;
    let bomb = this.bombQueued;
    this.bombQueued = false;

    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (pads) {
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad) continue;
        const ax = deadzone(pad.axes[0] ?? 0);
        const ay = deadzone(pad.axes[1] ?? 0);
        if (ax || ay) {
          dx = ax;
          dy = ay;
        }
        if (pressed(pad, 14)) dx = -1;
        if (pressed(pad, 15)) dx = 1;
        if (pressed(pad, 12)) dy = -1;
        if (pressed(pad, 13)) dy = 1;
        focus = focus || pressed(pad, 2) || pressed(pad, 4) || pressed(pad, 5) || pressed(pad, 7);
        const bombBtn = pressed(pad, 0) || pressed(pad, 1);
        if (bombBtn && !this.padBomb) bomb = true;
        this.padBomb = bombBtn;
        if (pressed(pad, 9) && !this.padPause) this.pauseQueued = true;
        this.padPause = pressed(pad, 9);
      }
    }

    let target: { x: number; y: number } | null = null;
    if (this.fingerField) {
      if (!this.drag) this.drag = { fingerX: this.fingerField.x, fingerY: this.fingerField.y, shipX: ship.x, shipY: ship.y };
      target = dragTarget(this.drag, this.fingerField.x, this.fingerField.y, this.sensitivity, this.target);
    }
    const out = this.out;
    out.dx = dx;
    out.dy = dy;
    out.focus = focus;
    out.bomb = bomb;
    out.target = target;
    return out;
  }

  /**
   * Oublie les appuis faits dans un menu (Espace sur « Reprendre », Échap pour sortir de la pause...) :
   * sinon, à la reprise, ils déclenchaient une Nova ou remettaient aussitôt en pause. Les boutons de manette
   * encore enfoncés devront être relâchés avant de compter.
   */
  clearQueued(): void {
    this.bombQueued = false;
    this.pauseQueued = false;
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (!pads) return;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad) continue;
      this.padBomb = pressed(pad, 0) || pressed(pad, 1);
      this.padPause = pressed(pad, 9);
    }
  }

  /** Recale l'ancre du glisser quand le vaisseau est bloqué au bord. */
  rebaseDrag(ship: { x: number; y: number }, target: { x: number; y: number } | null | undefined): void {
    if (!this.drag || !target || !this.fingerField) return;
    const ex = target.x - ship.x;
    const ey = target.y - ship.y;
    const atX = ship.x <= 12.5 || ship.x >= FIELD_W - 12.5;
    const atY = ship.y <= 20.5 || ship.y >= FIELD_H - 18.5;
    if (atX && Math.abs(ex) > 2) this.drag.shipX -= ex;
    if (atY && Math.abs(ey) > 2) this.drag.shipY -= ey;
  }

  reset(): void {
    this.down.clear();
    this.clearQueued();
    this.drag = null;
  }
}
