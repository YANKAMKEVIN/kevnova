import { expect, test } from '@playwright/test';
import { debug, waitState, watchErrors } from './helpers';

/** Grille, au clavier (bureau) : le premier geste guidé se fait aussi aux flèches, puis ne revient plus. */
test('grille : au clavier, la main attend une flèche puis s’efface pour de bon', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?fresh=1');
  await waitState(page, ['title']);
  await expect(page.getByTestId('principal')).toBeFocused();
  await page.keyboard.press('Enter'); // jeu direct : pas d'écran de récit
  await waitState(page, ['playing']);
  const hand = page.getByTestId('main-guide');
  const radio = page.locator('#radio');
  await expect(hand).toBeVisible();
  // Le récit attend la fin du premier geste : la radio ne parle pas par-dessus la main.
  await expect(radio).toBeHidden();
  await expect(page.getByTestId('consigne-guide')).toContainText('Flèches');
  await page.waitForTimeout(400);
  expect((await debug(page)).world!.frame).toBe(0);
  // Pendant l'attente, la pause marche et cache la main.
  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await expect(hand).toBeHidden();
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await waitState(page, ['playing']);
  await expect(hand).toBeVisible();
  // Une Nova frappée pendant l'attente ne part pas au démarrage.
  await page.keyboard.press('KeyX');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowLeft');
  await expect(hand).toBeHidden();
  await expect.poll(async () => (await debug(page)).world!.frame).toBeGreaterThan(0);
  expect((await debug(page)).world!.bombsUsed).toBe(0);
  // Puis la radio de bord déroule l'intro en bandeau, sans rien bloquer ; la pause la cache.
  await expect(radio).toBeVisible();
  await expect(radio).toContainText('Pilou');
  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await expect(radio).toBeHidden();
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await waitState(page, ['playing']);
  await expect(radio).toBeVisible();
  await page.goto('/'); // sans ?fresh : la sauvegarde est gardée
  await waitState(page, ['title']);
  await page.keyboard.press('Enter');
  await waitState(page, ['playing']);
  await page.waitForTimeout(300);
  await expect(hand).toBeHidden();
  expect(errors).toEqual([]);
});
