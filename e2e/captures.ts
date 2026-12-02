import { expect, test, type Page } from '@playwright/test';
import { waitState } from './helpers';

/**
 * Captures de référence de l'interface (DOM). Le canvas vivant est caché : on compare les écrans, pas le décor
 * animé. Régénérer après un changement VOULU : `npx playwright test captures --update-snapshots`, puis relire
 * les images de e2e/captures/.
 */
const STABLE = '*, *::before, *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; } img { filter: none !important; }';

const shot = async (page: Page, name: string): Promise<void> => {
  await page.mouse.move(0, 0); // aucun survol accidentel
  // Entrée de l'écran (fondu, lignes en file) terminée : la CI est plus lente, on ne capture jamais en plein fondu.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
  await page.evaluate((css) => {
    document.getElementById('game')!.style.visibility = 'hidden';
    const st = document.createElement('style');
    st.id = 'captures-stables';
    st.textContent = css;
    document.head.appendChild(st);
    return document.fonts.ready;
  }, STABLE);
  // Flous (backdrop-filter) et halos (drop-shadow) neutralisés par précaution : leur rendu peut varier d'une
  // version de Chromium à l'autre. Les métriques de police, elles, sont fixées par --font-render-hinting=none
  // (playwright.config.ts) : c'était la vraie cause des écarts en CI.
  await expect(page).toHaveScreenshot(`${name}.png`, { animations: 'disabled', caret: 'hide' });
  await page.evaluate(() => {
    document.getElementById('game')!.style.visibility = '';
    document.getElementById('captures-stables')?.remove();
  });
};

async function title(page: Page): Promise<void> {
  await page.goto('/?fresh=1&seed=1');
  await waitState(page, ['title']);
  await page.evaluate(async () => {
    const imgs = [...document.images];
    await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => i.addEventListener('load', r, { once: true })))));
  });
}

export function captureScreens(): void {
  test('captures : titre, secteurs, hangar, réglages', async ({ page }) => {
    await title(page);
    await shot(page, 'titre');
    await page.getByRole('button', { name: 'Secteurs' }).click();
    await waitState(page, ['stages']);
    await shot(page, 'secteurs');
    await page.getByRole('button', { name: 'Retour' }).click();
    await page.evaluate(() => {
      (window as unknown as { __kevnova: { save: { wallet: { shards: number } } } }).__kevnova.save.wallet.shards = 500;
    });
    await page.getByRole('button', { name: 'Hangar' }).click();
    await waitState(page, ['hangar']);
    await page.waitForTimeout(300);
    await shot(page, 'hangar');
    await page.getByRole('button', { name: 'Retour' }).click();
    await page.getByRole('button', { name: 'Réglages' }).click();
    await waitState(page, ['settings']);
    await shot(page, 'reglages');
  });

  test('captures : dialogue, pause, fin', async ({ page }) => {
    await title(page);
    await page.getByRole('button', { name: 'Secteurs' }).click();
    await page.getByRole('button', { name: 'Prologue' }).click();
    await waitState(page, ['dialogue']);
    await page.keyboard.press('Enter'); // affiche la réplique entière
    await page.waitForTimeout(300);
    await shot(page, 'dialogue');
    await page.keyboard.press('Escape'); // passe le récit : retour à la carte
    await waitState(page, ['stages']);
    await page.getByRole('button', { name: 'Retour' }).click();
    await page.getByRole('button', { name: 'Jouer' }).click(); // jeu direct
    await waitState(page, ['playing']);
    await page.locator('#btn-pause').dispatchEvent('pointerdown');
    await waitState(page, ['paused']);
    await shot(page, 'pause');
    await page.evaluate(() => (window as unknown as { __kevnova: { ending(): void } }).__kevnova.ending());
    await waitState(page, ['ending']);
    await page.waitForTimeout(300);
    await shot(page, 'fin');
  });

  test('captures : résultats d’une défaite', async ({ page }) => {
    test.setTimeout(300_000);
    // Sans commande, le vaisseau finit abattu : même graine, même partie, mêmes chiffres.
    await page.goto('/?speed=16&fresh=1&seed=4&stage=corail');
    await waitState(page, ['results'], 240_000);
    await page.waitForTimeout(300);
    await shot(page, 'resultats');
  });
}
