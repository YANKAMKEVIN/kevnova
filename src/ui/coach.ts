import { HAND_PATH, type GuideStep } from '../meta/guide';
import type { View } from '../render/view';
import { announce } from './dom';

/**
 * Main fantôme du premier geste (couche #coach de index.html) : le vaisseau reste éclairé, le reste du
 * terrain s'assombrit sous un voile, et la main glisse sous le vaisseau. Elle ne prend aucun toucher
 * (`pointer-events: none`) : glisser « à travers » elle pilote déjà.
 */
export class Coach {
  private readonly hand: SVGSVGElement;
  private readonly hint: HTMLElement;
  private step: GuideStep | null = null;
  private text = '';

  constructor(private readonly el: HTMLElement) {
    el.innerHTML = `<div class="coach-veil"></div><div class="coach-ring"></div>
      <svg class="coach-hand" data-testid="main-guide" viewBox="0 0 64 64" aria-hidden="true"><path d="${HAND_PATH}"/></svg>
      <p class="coach-hint" data-testid="consigne-guide"></p>`;
    this.hand = el.querySelector('svg')!;
    this.hint = el.querySelector('.coach-hint')!;
  }

  get active(): boolean {
    return this.step !== null;
  }

  start(step: GuideStep, hint: string, view: View): void {
    this.step = step;
    this.text = hint;
    this.hint.textContent = hint;
    this.place(view);
  }

  /** Recalcule la position (au lancement et quand la fenêtre change de taille). */
  place(view: View): void {
    const s = this.step;
    if (!s) return;
    const x = view.offX + s.x * view.scale;
    const y = view.offY + s.y * view.scale;
    const st = this.el.style;
    st.setProperty('--hx', `${Math.round(x)}px`);
    st.setProperty('--hy', `${Math.round(y)}px`);
    // Le cercle éclairé entoure le vaisseau, au-dessus de la main.
    st.setProperty('--sy', `${Math.round(y - 56 * view.scale)}px`);
    st.setProperty('--sweep', `${Math.round(s.sweep * view.scale)}px`);
    this.hand.style.width = this.hand.style.height = `${Math.max(56, Math.round(44 * view.scale))}px`;
  }

  /** Montre la main seulement pendant le jeu (cachée sous la pause, les réglages…). */
  show(visible: boolean): void {
    const on = visible && this.step !== null;
    if (on === !this.el.classList.contains('hidden')) return;
    this.el.classList.toggle('hidden', !on);
    if (on) announce(this.text);
  }

  /** Premier geste fait : la main s'efface pour de bon. */
  done(): void {
    this.step = null;
    this.el.classList.add('hidden');
  }
}
