import { expect, type Page } from '@playwright/test';

export interface Debug {
  state: string;
  stage: string;
  fps: number;
  world: { phase: string; frame: number; score: number; bullets: number; lives: number; bombs: number; bombsUsed: number; focus: boolean; x: number; y: number } | null;
  save: { progress: { cleared: string[]; bestScore: Record<string, number> }; wallet: { shards: number }; upgrades: Record<string, number>; ship: string };
  imagesLoaded: number;
}

export const debug = (page: Page): Promise<Debug> =>
  page.evaluate(() => (window as unknown as { __kevnova: { debug(): unknown } }).__kevnova.debug() as Debug);

export async function waitState(page: Page, states: string[], timeout = 120_000): Promise<string> {
  let last = '';
  await expect
    .poll(async () => (last = (await debug(page)).state), { timeout, intervals: [200] })
    .toMatch(new RegExp(`^(${states.join('|')})$`));
  return last;
}

/** Collecte les erreurs JavaScript de la page (le test échoue s'il y en a). */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

export async function skipDialogue(page: Page): Promise<void> {
  const skip = page.getByRole('button', { name: 'Passer' });
  if (await skip.isVisible().catch(() => false)) await skip.click();
}

export const replayOf = (page: Page): Promise<{ text: string; hash: string; frames: number } | null> =>
  page.evaluate(() => (window as unknown as { __kevnova: { replay(): { text: string; hash: string; frames: number } | null } }).__kevnova.replay());

/**
 * Fausse manette standard (Chromium headless n'en a pas) : `press(page, i, true)` enfonce le bouton i.
 * À appeler avant `page.goto`.
 */
export async function fakeGamepad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = { id: 'manette de test', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    (window as unknown as { __pad: (i: number, v: boolean) => void }).__pad = (i, v) => {
      pad.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 };
    };
  });
}

export const press = (page: Page, button: number, down: boolean): Promise<void> =>
  page.evaluate(([i, v]) => (window as unknown as { __pad: (i: number, v: boolean) => void }).__pad(i as number, v as boolean), [button, down]);

/** Appui bref sur un bouton de manette (assez long pour être vu par la boucle à 60 i/s). */
export async function tapPad(page: Page, button: number): Promise<void> {
  await press(page, button, true);
  await page.waitForTimeout(120);
  await press(page, button, false);
  await page.waitForTimeout(120);
}

export const PAD = { A: 0, B: 1, START: 9, UP: 12, DOWN: 13 } as const;

/** Une partie lancée directement sur un secteur (sans dialogue), prête à jouer. */
export async function playing(page: Page, query = 'stage=corail&seed=1'): Promise<void> {
  await page.goto(`/?fresh=1&${query}`);
  await waitState(page, ['playing']);
}
