import { expect, test, type Page } from '@playwright/test';
import { debug, replayOf, skipDialogue, waitState, watchErrors } from './helpers';

/** « Revoir la partie » : la dernière partie est rejouée à partir de ses seules commandes, sans rien recompter. */

const replaying = async (page: Page): Promise<boolean> => ((await debug(page)) as unknown as { replaying: boolean }).replaying;

async function playToResults(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await skipDialogue(page);
  await waitState(page, ['playing']);
  const s = await waitState(page, ['dialogue', 'results'], 240_000);
  if (s === 'dialogue') await skipDialogue(page);
  await waitState(page, ['results']);
}

test('revoir : la partie revue est identique et ne change pas la sauvegarde', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await playToResults(page, '/?bot=1&speed=16&fresh=1&seed=5&stage=corail');
  const original = (await replayOf(page))!;
  const saveBefore = JSON.stringify((await debug(page)).save);
  const scoreText = await page.locator('[data-score]').textContent();

  const watch = page.getByRole('button', { name: 'Revoir la partie depuis le début' });
  await expect(watch).toBeVisible();
  await watch.click();
  await waitState(page, ['playing']);
  expect(await replaying(page)).toBe(true);
  expect((await debug(page)).world!.frame).toBeLessThan(600);
  // Le clavier ne pilote pas le vaisseau pendant un revoir (sinon la partie divergerait).
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.press('x');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowLeft');

  // Fin du revoir : retour aux mêmes résultats, sans dialogue ni gain.
  await waitState(page, ['results'], 240_000);
  const again = (await replayOf(page))!;
  expect(again.hash).toBe(original.hash);
  expect(again.text).toBe(original.text);
  expect(again.frames).toBe(original.frames);
  expect(await page.locator('[data-score]').textContent()).toBe(scoreText);
  expect(JSON.stringify((await debug(page)).save)).toBe(saveBefore);
  // On peut revoir encore, puis continuer normalement.
  await expect(watch).toBeVisible();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await waitState(page, ['hangar']);
  expect(errors).toEqual([]);
});

test('revoir : pause, revoir depuis le début, retour aux résultats', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await playToResults(page, '/?bot=1&speed=16&fresh=1&seed=9&stage=corail');
  const saveBefore = JSON.stringify((await debug(page)).save);
  await page.getByRole('button', { name: 'Revoir la partie depuis le début' }).click();
  await waitState(page, ['playing']);
  await expect.poll(async () => (await debug(page)).world!.frame, { timeout: 30_000 }).toBeGreaterThan(900);

  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await expect(page.locator('#ui').getByText('Revoir : la partie enregistrée est figée.')).toBeVisible();
  await page.getByRole('button', { name: 'Revoir depuis le début' }).click();
  await waitState(page, ['playing']);
  expect((await debug(page)).world!.frame).toBeLessThan(600);
  expect(await replaying(page)).toBe(true);

  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await page.getByRole('button', { name: 'Retour aux résultats' }).click();
  await waitState(page, ['results']);
  await expect(page.getByRole('button', { name: 'Revoir la partie depuis le début' })).toBeVisible();
  expect(JSON.stringify((await debug(page)).save)).toBe(saveBefore);
  expect(errors).toEqual([]);
});

test('revoir : une partie perdue se revoit aussi et finit au même endroit', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  // Sans bot ni commande, le vaisseau finit abattu : la défaite doit se rejouer à l'identique.
  await page.goto('/?speed=16&fresh=1&seed=4&stage=corail');
  await skipDialogue(page);
  await waitState(page, ['playing']);
  await waitState(page, ['results'], 240_000);
  await expect(page.getByRole('heading', { name: 'Étincelle abattue' })).toBeVisible();
  const original = (await replayOf(page))!;
  await page.getByRole('button', { name: 'Revoir la partie depuis le début' }).click();
  await waitState(page, ['playing']);
  await waitState(page, ['results'], 240_000);
  expect((await replayOf(page))!.hash).toBe(original.hash);
  expect(errors).toEqual([]);
});
