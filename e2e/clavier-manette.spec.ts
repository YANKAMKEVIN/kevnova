import { expect, test } from '@playwright/test';
import { debug, fakeGamepad, PAD, playing, press, tapPad, waitState, watchErrors } from './helpers';

test('clavier : Échap met en pause puis reprend (avant : la pause se rouvrait aussitôt)', async ({ page }) => {
  const errors = watchErrors(page);
  await playing(page);
  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await page.keyboard.press('Escape');
  await waitState(page, ['playing']);
  await page.waitForTimeout(300);
  expect((await debug(page)).state).toBe('playing');
  // P fait de même.
  await page.keyboard.press('KeyP');
  await waitState(page, ['paused']);
  await page.keyboard.press('KeyP');
  await waitState(page, ['playing']);
  await page.waitForTimeout(300);
  expect((await debug(page)).state).toBe('playing');
  expect(errors).toEqual([]);
});

test('clavier : Espace sur « Reprendre » reprend sans gaspiller une Nova', async ({ page }) => {
  await playing(page);
  const bombs = (await debug(page)).world!.bombs;
  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await expect(page.getByRole('button', { name: 'Reprendre' })).toBeFocused();
  // X (Nova) appuyé dans le menu ne doit pas partir à la reprise non plus.
  await page.keyboard.press('KeyX');
  await page.keyboard.press('Space');
  await waitState(page, ['playing']);
  await page.waitForTimeout(400);
  const w = (await debug(page)).world!;
  expect(w.bombsUsed).toBe(0);
  expect(w.bombs).toBe(bombs);
});

test('clavier : dans le hangar, le focus reste sur le bouton choisi et Entrée achète sans décoller', async ({ page }) => {
  await page.goto('/?fresh=1');
  await waitState(page, ['title']);
  await page.evaluate(() => {
    (window as unknown as { __kevnova: { save: { wallet: { shards: number } } } }).__kevnova.save.wallet.shards = 500;
  });
  await page.getByRole('button', { name: 'Hangar' }).click();
  await waitState(page, ['hangar']);
  const missiles = page.getByRole('button', { name: /Missiles chercheurs/ });
  await missiles.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Missiles chercheurs/ })).toBeFocused();
  await expect(page.getByRole('button', { name: /Missiles chercheurs/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Améliorer/ }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  expect((await debug(page)).state).toBe('hangar');
  const d = await debug(page);
  expect(d.save.upgrades.missiles).toBe(2);
  // Difficulté : état annoncé et focus conservé.
  await page.getByRole('button', { name: 'Doux' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Doux' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Doux' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Normal' })).toHaveAttribute('aria-pressed', 'false');
});

test('manette : A fait avancer les dialogues et Start les passe (avant : bloqué au premier dialogue)', async ({ page }) => {
  const errors = watchErrors(page);
  await fakeGamepad(page);
  await page.goto('/?fresh=1');
  await waitState(page, ['title']);
  await page.getByRole('button', { name: 'Secteurs' }).click();
  await waitState(page, ['stages']);
  await page.getByRole('button', { name: 'Prologue' }).focus();
  await tapPad(page, PAD.A); // le récit d'ouverture, relu depuis la carte des secteurs
  await waitState(page, ['dialogue']);
  const txt = page.locator('.dlg .txt');
  await tapPad(page, PAD.A); // termine la ligne en cours
  const first = await txt.textContent();
  await tapPad(page, PAD.A); // ligne suivante
  await expect.poll(() => txt.textContent()).not.toBe(first);
  await tapPad(page, PAD.START); // passe tout le récit d'un coup
  await waitState(page, ['stages']);
  expect(errors).toEqual([]);
});

test('manette : Start met en pause et reprend, un bouton tenu ne valide rien, B ne gaspille pas de Nova', async ({ page }) => {
  await fakeGamepad(page);
  await playing(page);
  await tapPad(page, PAD.START);
  await waitState(page, ['paused']);
  await tapPad(page, PAD.START);
  await waitState(page, ['playing']);

  // A (Nova) tenu au moment où la pause s'ouvre : le menu ne doit pas « Reprendre » tout seul.
  await press(page, PAD.A, true);
  await page.waitForTimeout(150);
  const used = (await debug(page)).world!.bombsUsed;
  await tapPad(page, PAD.START);
  await waitState(page, ['paused']);
  await page.waitForTimeout(300);
  expect((await debug(page)).state).toBe('paused');
  await press(page, PAD.A, false);
  await page.waitForTimeout(150);

  // B revient au jeu sans déclencher de Nova (B est aussi le bouton Nova en jeu).
  await press(page, PAD.B, true);
  await waitState(page, ['playing']);
  await page.waitForTimeout(300);
  await press(page, PAD.B, false);
  expect((await debug(page)).world!.bombsUsed).toBe(used);

  // Croix bas puis A dans la pause : « Recommencer le secteur ».
  await tapPad(page, PAD.START);
  await waitState(page, ['paused']);
  await tapPad(page, PAD.DOWN);
  await expect(page.getByRole('button', { name: 'Recommencer le secteur' })).toBeFocused();
});

test('réglages ouverts depuis la pause : la partie figée reste visible derrière', async ({ page }) => {
  await playing(page);
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await waitState(page, ['paused']);
  await page.getByRole('button', { name: 'Réglages' }).click();
  await waitState(page, ['settings']);
  await page.waitForTimeout(200);
  // Avant : le terrain était effacé en bleu nuit uni. On compte les couleurs distinctes au centre du canvas.
  const colors = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    const g = c.getContext('2d')!;
    const d = g.getImageData(Math.floor(c.width / 2) - 50, Math.floor(c.height / 2) - 50, 100, 100).data;
    const set = new Set<number>();
    for (let i = 0; i < d.length; i += 4) set.add((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!);
    return set.size;
  });
  expect(colors).toBeGreaterThan(50);
  await page.getByRole('button', { name: 'Retour' }).click();
  await waitState(page, ['paused']);
});

test('lecteurs d’écran : écrans et répliques annoncés, interrupteurs à jour', async ({ page }) => {
  await page.goto('/?fresh=1');
  await waitState(page, ['title']);
  const live = page.locator('#sr');
  await expect(live).toHaveAttribute('aria-live', 'polite');
  await page.getByRole('button', { name: 'Réglages' }).click();
  await expect(live).toHaveText(/Réglages/);
  const shake = page.getByRole('button', { name: 'Tremblements d’écran' });
  await expect(shake).toHaveAttribute('aria-pressed', 'true');
  await shake.click();
  await expect(shake).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Retour' }).click();
  await page.getByRole('button', { name: 'Secteurs' }).click();
  await expect(live).toHaveText(/Carte des secteurs/);
  await page.getByRole('button', { name: 'Prologue' }).click();
  await waitState(page, ['dialogue']);
  // La réplique entière est annoncée d'un coup, avec le nom de qui parle.
  await expect(live).toHaveText(/^[^:]+ : .{10,}/);
  await expect(page.locator('.dlg .txt')).toHaveAttribute('aria-hidden', 'true');
});

test('clavier : le bouton pause à l’écran s’atteint avec Tab et s’active avec Entrée', async ({ page }) => {
  await playing(page);
  await page.locator('#btn-pause').focus();
  await page.keyboard.press('Enter');
  await waitState(page, ['paused']);
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await waitState(page, ['playing']);
  // Les boutons tactiles (cachés au bureau) ne sont pas dans l'ordre de tabulation.
  await expect(page.locator('#btn-nova')).toHaveAttribute('tabindex', '-1');
});
