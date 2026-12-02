import { expect, test, type Page } from '@playwright/test';
import { playing, waitState } from './helpers';

/** Vrai si un toucher à `dy` pixels au-dessus/en dessous du centre du bouton tombe encore sur lui. */
async function reach(page: Page, selector: string): Promise<{ h: number; w: number }> {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)!;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const hits = (x: number, y: number): boolean => {
      const t = document.elementFromPoint(x, y);
      return !!t && (t === el || el.contains(t));
    };
    let up = 0;
    while (hits(cx, cy - up - 1) && up < 60) up++;
    let down = 0;
    while (hits(cx, cy + down + 1) && down < 60) down++;
    let left = 0;
    while (hits(cx - left - 1, cy) && left < 200) left++;
    let right = 0;
    while (hits(cx + right + 1, cy) && right < 200) right++;
    return { h: up + down + 1, w: left + right + 1 };
  }, selector);
}

test('mobile : les petits boutons ont une zone de toucher d’au moins 44 px', async ({ page }) => {
  await page.goto('/?fresh=1');
  await waitState(page, ['title']);
  await page.getByRole('button', { name: 'Réglages' }).tap();
  for (const sel of ['[data-tog="shake"]', '[data-reset]']) {
    const r = await reach(page, sel);
    expect(r.h, sel).toBeGreaterThanOrEqual(44);
    expect(r.w, sel).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole('button', { name: 'Retour' }).tap();
  await page.getByRole('button', { name: 'Secteurs' }).tap();
  await waitState(page, ['stages']);
  for (const sel of ['[data-back]', '[data-prologue]']) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    const r = await reach(page, sel);
    expect(r.h, sel).toBeGreaterThanOrEqual(44);
    expect(r.w, sel).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole('button', { name: 'Retour' }).tap();
  await page.getByRole('button', { name: 'Hangar' }).tap();
  await waitState(page, ['hangar']);
  for (const sel of ['[data-back]', '[data-diff="doux"]', '[data-diff="infernal"]']) {
    await page.locator(sel).scrollIntoViewIfNeeded();
    const r = await reach(page, sel);
    expect(r.h, sel).toBeGreaterThanOrEqual(44);
  }
  // Un toucher juste sous « Doux » (dans la zone élargie) choisit bien Doux.
  const box = (await page.locator('[data-diff="doux"]').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height + 6);
  await expect(page.locator('[data-diff="doux"]')).toHaveAttribute('aria-pressed', 'true');
});

test('mobile : le bouton pause se touche facilement (≥ 44 px)', async ({ page }) => {
  await playing(page, 'stage=corail&seed=3');
  const r = await reach(page, '#btn-pause');
  expect(r.h).toBeGreaterThanOrEqual(44);
  expect(r.w).toBeGreaterThanOrEqual(44);
});
