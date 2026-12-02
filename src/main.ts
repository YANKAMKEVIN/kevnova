import '@fontsource/unbounded/600.css';
import '@fontsource/unbounded/700.css';
import '@fontsource/unbounded/800.css';
import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import './styles.css';
import { Game } from './game/game';
import { initNatif, isNative } from './native/natif';

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Élément #${id} introuvable`);
  return el;
};

const game = new Game($('game') as HTMLCanvasElement, $('ui'), $('touch'), $('btn-pause'), $('coach'), $('radio'));
(window as unknown as { __kevnova: Game }).__kevnova = game;
void game.start();

// Dans l'appli Android, les fichiers sont déjà embarqués : pas de service worker.
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNative()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}

// Appli Android : bouton retour (voir src/native/retour.ts) et passage en arrière-plan.
initNatif({
  etatRetour: () => ({ etat: game.state, retourMenu: !!game.nav.back }),
  retour: (a) => {
    if (a === 'pause') game.pause();
    else if (a === 'menu') game.nav.back?.();
    else if (a === 'titre') game.title();
  },
  // La WebView ne prévient pas toujours la page (visibilitychange) : pause et son coupé ici aussi.
  veille: (cache) => game.sleep(cache),
});
