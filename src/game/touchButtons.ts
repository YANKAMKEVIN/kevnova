import type { Input } from '../input/input';

/** Boutons tactiles de la partie (Nova, Précis) et bouton pause à l'écran. */
export function bindTouchButtons(touch: HTMLElement, pauseBtn: HTMLElement, input: Input, pause: () => void): void {
  const nova = touch.querySelector<HTMLElement>('#btn-nova')!;
  const focus = touch.querySelector<HTMLElement>('#btn-focus')!;
  const stop = (e: Event): void => e.stopPropagation();
  nova.addEventListener('pointerdown', (e) => {
    stop(e);
    input.queueBomb();
  });
  focus.addEventListener('pointerdown', (e) => {
    stop(e);
    input.touchFocus = !input.touchFocus;
    focus.classList.toggle('active', input.touchFocus);
  });
  pauseBtn.addEventListener('pointerdown', (e) => {
    stop(e);
    pause();
  });
  // Au clavier (Tab puis Entrée/Espace), seul « click » arrive (detail 0) : la pause doit marcher aussi.
  pauseBtn.addEventListener('click', (e) => {
    if (e.detail === 0) pause();
  });
}
