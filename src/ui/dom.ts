import { displayUrl } from '../render/assets';

export const esc = (s: string | number): string =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const img = (name: string): string => displayUrl(name);

/** Remplace le contenu de la couche d'interface par un écran. */
export function mount(root: HTMLElement, html: string, cls = 'screen dim'): HTMLElement {
  root.innerHTML = '';
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  root.appendChild(el);
  const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('button:not(:disabled)');
  if (first && !matchMedia('(pointer: coarse)').matches) first.focus({ preventScroll: true });
  const heading = el.querySelector('h1, h2');
  if (heading) announce([heading.textContent, el.querySelector('.sub')?.textContent].filter(Boolean).join('. '));
  return el;
}

/** Annonce un texte aux lecteurs d'écran (région « polite » de index.html). */
export function announce(text: string): void {
  const live = document.getElementById('sr');
  if (live) live.textContent = text;
}

const FOCUS_ATTRS = ['data-ship', 'data-up', 'data-diff', 'data-buy', 'data-launch', 'data-back', 'data-act', 'data-tog'];

/** Sélecteur qui retrouve le bouton focalisé après une reconstruction de l'écran. */
export function focusKey(el: Element | null): string | null {
  if (!(el instanceof HTMLElement)) return null;
  for (const attr of FOCUS_ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const v = el.getAttribute(attr);
    return v ? `[${attr}="${v}"]` : `[${attr}]`;
  }
  return null;
}

/** Rend le focus au bouton désigné s'il est encore utilisable (sinon garde le focus par défaut). */
export function refocus(root: HTMLElement, key: string): void {
  const el = root.querySelector<HTMLElement>(key);
  if (el && !(el as HTMLButtonElement).disabled && !matchMedia('(pointer: coarse)').matches) el.focus({ preventScroll: true });
}

export function on(root: HTMLElement, selector: string, fn: (el: HTMLElement) => void): void {
  root.querySelectorAll<HTMLElement>(selector).forEach((el) => el.addEventListener('click', () => fn(el)));
}

/** Boutons de manette suivis dans les menus : haut, bas, gauche, droite, A, B, Start. */
const PAD_BUTTONS = [12, 13, 14, 15, 0, 1, 9];
const UP = 0, DOWN = 1, LEFT = 2, RIGHT = 3, A = 4, B = 5, START = 6;

/**
 * Navigation au clavier et à la manette dans les menus : flèches pour se déplacer, Entrée/A pour valider,
 * Échap/B pour revenir, Start pour reprendre (pause). Dans un dialogue, A avance et Start passe.
 */
export class MenuNav {
  /** État des boutons à l'image précédente, tenu à jour même en jeu : un bouton déjà enfoncé (A pour la Nova)
   * quand un menu s'ouvre ne doit pas valider aussitôt le premier bouton. */
  private readonly prevPad = [false, false, false, false, false, false, false];
  private readonly edges = [false, false, false, false, false, false, false];
  back: (() => void) | null = null;
  /** Action du bouton Start dans ce menu (reprendre la partie en pause). */
  start: (() => void) | null = null;

  constructor(private readonly root: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.active()) return;
      if (['ArrowDown', 'ArrowRight'].includes(e.code)) this.move(1, e);
      else if (['ArrowUp', 'ArrowLeft'].includes(e.code)) this.move(-1, e);
      else if (e.code === 'Escape' && this.back) {
        e.preventDefault();
        this.back();
      }
    });
  }

  private active(): boolean {
    return this.root.childElementCount > 0 && !this.root.querySelector('.dialogue');
  }

  private items(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled), input')].filter((b) => b.offsetParent !== null);
  }

  private move(dir: number, e?: Event): void {
    const list = this.items();
    if (!list.length) return;
    if (document.activeElement instanceof HTMLInputElement && e instanceof KeyboardEvent && e.code.startsWith('ArrowL')) return;
    if (document.activeElement instanceof HTMLInputElement && e instanceof KeyboardEvent && e.code.startsWith('ArrowR')) return;
    e?.preventDefault();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const next = list[(i + dir + list.length) % list.length]!;
    next.focus();
  }

  /** Appelé à chaque image (aussi en jeu) : sans allocation tant qu'aucun bouton ne change. */
  pollGamepad(): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length && !pad; i++) pad = pads[i] ?? null;
    let any = false;
    for (let k = 0; k < PAD_BUTTONS.length; k++) {
      const now = !!pad?.buttons[PAD_BUTTONS[k]!]?.pressed;
      this.edges[k] = now && !this.prevPad[k];
      if (this.edges[k]) any = true;
      this.prevPad[k] = now;
    }
    if (!any || this.root.childElementCount === 0) return;
    const dialogue = this.root.querySelector<HTMLElement>('.dialogue');
    if (dialogue) {
      if (this.edges[START]) dialogue.querySelector<HTMLElement>('[data-skip]')?.click();
      else if (this.edges[A]) dialogue.click();
      return;
    }
    if (this.edges[UP] || this.edges[LEFT]) this.move(-1);
    if (this.edges[DOWN] || this.edges[RIGHT]) this.move(1);
    if (this.edges[A]) (document.activeElement as HTMLElement | null)?.click();
    if (this.edges[B]) this.back?.();
    else if (this.edges[START]) this.start?.();
  }
}
