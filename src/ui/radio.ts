import { SPEAKERS, type Line } from '../data/dialogues';
import { announce, img } from './dom';

/** Temps d'affichage d'une réplique : de quoi la lire sans quitter le terrain des yeux trop longtemps. */
export function lineDuration(text: string): number {
  return Math.min(7000, 2200 + text.length * 45);
}

/**
 * Radio de bord (couche #radio de index.html) : le récit d'ouverture défile en bandeau pendant la
 * partie au lieu de la bloquer. Rien ici ne prend de toucher (`pointer-events: none`). Le bandeau
 * attend tant que la partie ne tourne pas (main du premier geste, pause, réglages) et n'écrit dans le
 * DOM qu'au changement de réplique : rien n'est alloué à chaque image.
 */
export class RadioBanner {
  private readonly portrait: HTMLImageElement;
  private readonly who: HTMLElement;
  private readonly txt: HTMLElement;
  private lines: readonly Line[] = [];
  private index = -1;
  private elapsed = 0;
  private shown = false;

  constructor(private readonly el: HTMLElement) {
    el.innerHTML = `<img class="radio-portrait" alt=""><p class="radio-line"><b class="radio-who"></b><span class="radio-txt"></span></p>`;
    this.portrait = el.querySelector('img')!;
    this.who = el.querySelector('.radio-who')!;
    this.txt = el.querySelector('.radio-txt')!;
  }

  get active(): boolean {
    return this.index >= 0;
  }

  /** Réplique affichée (tests). */
  get current(): Line | null {
    return this.index >= 0 ? (this.lines[this.index] ?? null) : null;
  }

  start(lines: readonly Line[]): void {
    this.lines = lines;
    this.index = -1;
    if (lines.length > 0) this.show(0);
  }

  /** Avance le bandeau ; `running` faux (partie figée) le cache sans perdre la réplique en cours. */
  tick(dtMs: number, running: boolean): void {
    if (this.index < 0) return;
    this.visible(running);
    if (!running) return;
    this.elapsed += dtMs;
    if (this.elapsed < lineDuration(this.lines[this.index]!.text)) return;
    if (this.index + 1 < this.lines.length) this.show(this.index + 1);
    else this.stop();
  }

  stop(): void {
    this.index = -1;
    this.visible(false);
  }

  private show(i: number): void {
    const line = this.lines[i]!;
    const sp = SPEAKERS[line.who];
    this.index = i;
    this.elapsed = 0;
    this.portrait.src = img(sp.portrait);
    this.who.textContent = sp.name;
    this.txt.textContent = line.text;
    this.el.style.setProperty('--who', sp.color);
    // Relancer l'animation d'entrée à chaque réplique.
    this.el.classList.remove('radio-in');
    void this.el.offsetWidth;
    this.el.classList.add('radio-in');
    if (this.shown) announce(`${sp.name} : ${line.text}`);
  }

  private visible(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.el.classList.toggle('hidden', !on);
    const line = this.current;
    if (on && line) announce(`${SPEAKERS[line.who].name} : ${line.text}`);
  }
}
