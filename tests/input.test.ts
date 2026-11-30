import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../src/input/input';
import { dragTarget } from '../src/input/touch';
import type { View } from '../src/render/view';

/** Entrées sans navigateur : écouteurs factices, manette simulée par navigator.getGamepads. */
const buttons = (): { pressed: boolean }[] => Array.from({ length: 17 }, () => ({ pressed: false }));
let pad: { axes: number[]; buttons: { pressed: boolean }[] } | null = null;
const listeners: Record<string, (e: unknown) => void> = {};

beforeEach(() => {
  pad = null;
  vi.stubGlobal('window', { addEventListener: (t: string, f: (e: unknown) => void) => (listeners[t] = f) });
  vi.stubGlobal('navigator', { getGamepads: () => [pad] });
  vi.stubGlobal('document', { body: {} });
});
afterEach(() => vi.unstubAllGlobals());

const make = (): Input => new Input({ addEventListener: () => undefined } as unknown as HTMLElement, {} as View);
const key = (code: string, down = true): void =>
  listeners[down ? 'keydown' : 'keyup']!({ code, repeat: false, target: null, preventDefault: () => undefined });
const ship = { x: 100, y: 300 };

describe('commandes du joueur', () => {
  it('read réutilise le même objet à chaque image (aucune allocation)', () => {
    const input = make();
    const a = input.read(ship);
    key('ArrowLeft');
    const b = input.read(ship);
    expect(b).toBe(a);
    expect(b.dx).toBe(-1);
    key('ArrowLeft', false);
    expect(input.read(ship).dx).toBe(0);
  });

  it('dragTarget écrit dans l’objet fourni', () => {
    const out = { x: 0, y: 0 };
    const r = dragTarget({ fingerX: 10, fingerY: 10, shipX: 50, shipY: 60 }, 20, 0, 1.5, out);
    expect(r).toBe(out);
    expect(out).toEqual({ x: 65, y: 45 });
  });

  it('les appuis faits dans un menu sont oubliés à la reprise (pas de Nova ni de pause fantôme)', () => {
    const input = make();
    key('Space');
    key('Escape');
    input.clearQueued();
    expect(input.consumePause()).toBe(false);
    expect(input.read(ship).bomb).toBe(false);
    // Sans clearQueued, l'appui compte (comportement normal en jeu).
    key('KeyX', false);
    key('KeyX');
    expect(input.read(ship).bomb).toBe(true);
  });

  it('manette : un bouton Nova tenu pendant le menu doit être relâché avant de compter', () => {
    const input = make();
    pad = { axes: [0, 0], buttons: buttons() };
    pad.buttons[1]!.pressed = true; // B, qui sert aussi à quitter la pause
    input.clearQueued();
    expect(input.read(ship).bomb).toBe(false);
    pad.buttons[1]!.pressed = false;
    expect(input.read(ship).bomb).toBe(false);
    pad.buttons[0]!.pressed = true;
    expect(input.read(ship).bomb).toBe(true);
    expect(input.read(ship).bomb).toBe(false); // un appui = une Nova
  });

  it('manette : Start tenu à la reprise ne remet pas en pause', () => {
    const input = make();
    pad = { axes: [0, 0], buttons: buttons() };
    pad.buttons[9]!.pressed = true;
    input.clearQueued();
    input.read(ship);
    expect(input.consumePause()).toBe(false);
    pad.buttons[9]!.pressed = false;
    input.read(ship);
    pad.buttons[9]!.pressed = true;
    input.read(ship);
    expect(input.consumePause()).toBe(true);
  });

  it('manette : stick avec zone morte et croix', () => {
    const input = make();
    pad = { axes: [0.1, -0.9], buttons: buttons() };
    const f = input.read(ship);
    expect(f.dx).toBe(0);
    expect(f.dy).toBeLessThan(-0.8);
    pad.buttons[15]!.pressed = true;
    expect(input.read(ship).dx).toBe(1);
  });
});
