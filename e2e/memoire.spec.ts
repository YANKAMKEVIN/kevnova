import { expect, test } from '@playwright/test';
import { debug, skipDialogue, waitState, watchErrors } from './helpers';

/**
 * Profil mémoire du rendu, mesuré dans Chromium : octets JavaScript alloués par image affichée.
 * Le ramasse-miettes est appelé avant chaque fenêtre et l'espace « jeune » agrandi (64 Mo) :
 * aucun ramassage ne tombe pendant la mesure, la hausse du tas est donc exactement ce qui a été alloué.
 *
 * Le jeu est mis en pause en plein combat de boss : la simulation est figée mais la scène
 * (décor, balles, tirs, boss, HUD, particules) est redessinée à chaque image. On isole ainsi le rendu.
 */
test.use({ launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined, args: ['--js-flags=--expose-gc --max-semi-space-size=64'] } });

test('rendu : allocations par image bornées pendant un combat de boss', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto('/?fresh=1&stage=couronne&bot=1&speed=4&seed=2');
  await skipDialogue(page);
  await waitState(page, ['playing']);
  await expect.poll(async () => (await debug(page)).world?.phase, { timeout: 150_000 }).toBe('boss');
  await page.waitForTimeout(2500);
  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await page.waitForTimeout(500);

  const cdp = await page.context().newCDPSession(page);
  const heap = async (): Promise<number> => ((await cdp.send('Runtime.getHeapUsage')) as { usedSize: number }).usedSize;
  const drawn = async (): Promise<number> => ((await debug(page)) as unknown as { drawn: number }).drawn;
  const perFrame: number[] = [];
  for (let k = 0; k < 6; k++) {
    await page.evaluate(() => (globalThis as unknown as { gc: () => void }).gc());
    const f0 = await drawn();
    const h0 = await heap();
    await page.waitForTimeout(1000);
    const h1 = await heap();
    const f1 = await drawn();
    if (h1 >= h0 && f1 - f0 >= 20) perFrame.push((h1 - h0) / (f1 - f0));
  }
  const d = await debug(page);
  perFrame.sort((a, b) => a - b);
  const median = perFrame[Math.floor(perFrame.length / 2)]!;
  const line = `rendu : ${Math.round(median)} o/image (fenêtres : ${perFrame.map(Math.round).join(', ')}), balles à l’écran : ${d.world?.bullets}`;
  console.log(line);
  test.info().annotations.push({ type: 'mémoire', description: line });

  expect(perFrame.length).toBeGreaterThanOrEqual(3);
  expect(d.world!.bullets).toBeGreaterThan(50);
  // ~12,4 Ko/image avant les caches de sprites, ~10 Ko après, dont l'essentiel vient des nombres à virgule
  // passés à drawImage (V8 les « emballe » à chaque appel d'API du canvas). Un objet créé par balle
  // ou par tir à chaque image ferait exploser ce budget.
  expect(median).toBeLessThan(16_000);
  expect(errors).toEqual([]);
});
