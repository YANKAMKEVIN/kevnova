import { expect, test, type Page } from '@playwright/test';
import { WIN_TITLES } from '../src/meta/praise';
import { debug, waitState, watchErrors } from './helpers';

/**
 * Grille tirée du top 10 mobile, mesurée sur le téléphone (Pixel 7) : accueil à un seul gros bouton sous le
 * pouce, deux touchers avant de jouer, main fantôme jusqu'au premier glisser (fait en moins de 10 s),
 * contrastes, cibles d'au moins 44 px, résultats qui arrivent en file et finissent sur la suite.
 * Chaque mesure attend la fin des animations d'entrée (la CI est plus lente que nos machines).
 */
const lum = (c: number[]): number => {
  const f = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
};
/** Contraste WCAG d'une couleur CSS (rgb ou rgba, alpha composé) posée sur un fond opaque. */
function contrast(css: string, bg: number[]): number {
  const [r, g, b, a = 1] = css.match(/[\d.]+/g)!.map(Number) as [number, number, number, number?];
  const c = [r, g, b].map((v, k) => v * a + bg[k]! * (1 - a));
  const [hi, lo] = [lum(c), lum(bg)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
const NIGHT = [11, 15, 42];
const PANEL = [16, 18, 52]; // panneau (13, 16, 44 à 78 %) sur l'indigo : le fond le plus clair sous un texte
const GOLD_DARK = [242, 169, 59]; // bas du dégradé du bouton d'action

async function readable(page: Page, selectors: string[], bg: number[]): Promise<void> {
  for (const sel of selectors) {
    const css = await page.locator(sel).first().evaluate((el) => getComputedStyle(el).color);
    expect(contrast(css, bg), `contraste de « ${sel} »`).toBeGreaterThanOrEqual(4.5);
  }
}

/** Zone réellement touchable autour du centre d'un élément (pseudo-éléments élargis compris). */
const reach = (page: Page, selector: string): Promise<{ w: number; h: number }> =>
  page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)!;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const hits = (x: number, y: number): boolean => {
      const t = document.elementFromPoint(x, y);
      return !!t && (t === el || el.contains(t));
    };
    const walk = (dx: number, dy: number): number => {
      let n = 0;
      while (hits(cx + dx * (n + 1), cy + dy * (n + 1)) && n < 300) n++;
      return n;
    };
    return { w: walk(-1, 0) + walk(1, 0) + 1, h: walk(0, -1) + walk(0, 1) + 1 };
  }, selector);

/** Attend qu'un élément ne bouge plus (animation d'entrée finie). */
async function settled(page: Page, selector: string): Promise<{ x: number; y: number; width: number; height: number }> {
  let last = '';
  await expect.poll(async () => {
    const b = await page.locator(selector).boundingBox();
    const now = JSON.stringify(b);
    const same = now === last;
    last = now;
    return same && b !== null;
  }, { intervals: [150] }).toBe(true);
  return JSON.parse(last) as { x: number; y: number; width: number; height: number };
}

test('grille : un gros bouton sous le pouce, deux touchers avant de jouer, premier glisser guidé en moins de 10 s', async ({ page }) => {
  const errors = watchErrors(page);
  const t0 = Date.now();
  await page.goto('/?fresh=1');
  await waitState(page, ['title']);
  const h = page.viewportSize()!.height;

  // Accueil : un seul bouton d'action, à 72-79 % de la hauteur, au moins 240 × 52.
  const hero = page.getByTestId('principal');
  await expect(hero).toContainText('Jouer');
  await expect(page.locator('#ui .btn.primary')).toHaveCount(1);
  const b = await settled(page, '[data-testid="principal"]');
  const centre = (b.y + b.height / 2) / h;
  expect(centre, `centre du bouton à ${(centre * 100).toFixed(1)} %`).toBeGreaterThanOrEqual(0.72);
  expect(centre).toBeLessThanOrEqual(0.79);
  expect(b.width).toBeGreaterThanOrEqual(240);
  expect(b.height).toBeGreaterThanOrEqual(52);
  expect(parseFloat(await page.locator('.hero-label').evaluate((e) => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(20);
  await readable(page, ['.hero-label', '.hero-sub'], GOLD_DARK);
  await readable(page, ['.tagline', '.foot', '.more .btn'], NIGHT);
  for (const sel of ['[data-act="play"]', '[data-act="stages"]', '[data-act="hangar"]', '[data-act="settings"]']) {
    const r = await reach(page, sel);
    expect(Math.min(r.w, r.h), `cible ${sel}`).toBeGreaterThanOrEqual(44);
  }

  // Deux touchers avant de jouer : « Jouer », puis « Passer » (introduction et briefing d'un coup).
  let taps = 0;
  await hero.tap();
  taps++;
  await waitState(page, ['dialogue']);
  await settled(page, '[data-skip]');
  await page.locator('[data-skip]').tap();
  taps++;
  await waitState(page, ['playing']);
  expect(taps).toBeLessThanOrEqual(2);

  // La main fantôme montre le glisser ; le secteur attend le premier geste.
  const hand = page.getByTestId('main-guide');
  await expect(hand).toBeVisible();
  await expect(page.getByTestId('consigne-guide')).toHaveText('Glisse n’importe où pour piloter');
  expect(await hand.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  await readable(page, ['.coach-hint'], PANEL);
  const frame0 = (await debug(page)).world!.frame;
  await page.waitForTimeout(300);
  expect((await debug(page)).world!.frame, 'le terrain attend le premier geste').toBe(frame0);

  // Premier glisser, posé sur la main elle-même : il passe « à travers » et pilote le vaisseau.
  const hb = (await hand.boundingBox())!;
  const x0 = hb.x + hb.width / 2;
  const y0 = hb.y + hb.height / 2;
  const before = (await debug(page)).world!;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', x0, y0);
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', x0 - i * 8, y0);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(250);
  await touch('touchEnd', 0, 0);
  expect(Date.now() - t0, 'premier geste en moins de 10 s').toBeLessThan(10_000);
  await expect(hand).toBeHidden();
  await expect.poll(async () => (await debug(page)).world!.frame).toBeGreaterThan(frame0);
  expect((await debug(page)).world!.x).toBeLessThan(before.x - 10);
  expect((await debug(page)).save.progress).toMatchObject({ guided: true });
  for (const sel of ['#btn-pause', '#btn-nova', '#btn-focus']) {
    const r = await reach(page, sel);
    expect(Math.min(r.w, r.h), `cible ${sel}`).toBeGreaterThanOrEqual(44);
  }

  // Le guidage ne revient pas : même nouvelle partie après un rechargement (sauvegarde gardée).
  await page.goto('/'); // sans ?fresh : la sauvegarde est gardée
  await waitState(page, ['title']);
  await settled(page, '[data-testid="principal"]');
  await hero.tap();
  await waitState(page, ['dialogue']);
  await settled(page, '[data-skip]');
  await page.locator('[data-skip]').tap();
  await waitState(page, ['playing']);
  await page.waitForTimeout(300);
  await expect(hand).toBeHidden();
  await expect.poll(async () => (await debug(page)).world!.frame).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

/** Les lignes en file : `--i` de 0 à n-1, la suite en dernier, 300 ms entre deux. */
async function inFile(page: Page): Promise<void> {
  const items = page.locator('#ui [style*="--i"]');
  const ranks = await items.evaluateAll((els) => els.map((e) => Number((e as HTMLElement).style.getPropertyValue('--i'))));
  expect(ranks).toEqual(ranks.map((_, i) => i));
  expect(ranks.length).toBeGreaterThanOrEqual(5);
  await expect(items.last()).toHaveAttribute('data-testid', 'suite');
  expect(parseFloat(await items.last().evaluate((e) => getComputedStyle(e).animationDelay))).toBeCloseTo((ranks.length - 1) * 0.3, 2);
  // On lit une fois tout arrivé.
  await expect.poll(() => items.last().evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
}

test('grille : la défaite est courte, dit pourquoi et se relance en un toucher', async ({ page }) => {
  test.setTimeout(300_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Sans commande, le vaisseau finit abattu (même graine, même partie).
  await page.goto('/?speed=16&fresh=1&seed=4&stage=corail');
  await waitState(page, ['results'], 240_000);
  await expect(page.getByRole('heading', { name: 'Étincelle abattue' })).toBeVisible();
  await expect(page.getByTestId('surtitre')).toHaveCount(0);
  await expect(page.getByTestId('exploit')).toContainText(/^Coque à zéro après \d+ coups? reçus?, au bout de/);
  await expect(page.getByTestId('regle')).toContainText('Règle :');
  await inFile(page);
  await readable(page, ['.feat', '.tip', '.reward', '.stats span', '.stats b', '.sub'], PANEL);
  const retry = page.getByRole('button', { name: 'Réessayer' });
  await expect(retry).toHaveClass(/primary/);
  await expect(page.getByRole('button', { name: /Revanche/ })).toHaveCount(0);
  await retry.tap();
  await waitState(page, ['playing']);
});

test('grille : la victoire varie son surtitre, nomme l’exploit et finit sur la suite', async ({ page }) => {
  test.setTimeout(300_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?bot=1&speed=16&fresh=1&seed=5&stage=corail');
  const s = await waitState(page, ['dialogue', 'results'], 240_000);
  if (s === 'dialogue') await page.getByRole('button', { name: 'Passer' }).tap();
  await waitState(page, ['results']);
  await expect(page.getByRole('heading', { name: 'Secteur libéré' })).toBeVisible();
  const title = (await page.getByTestId('surtitre').textContent())!;
  expect(WIN_TITLES as readonly string[]).toContain(title);
  await expect(page.getByTestId('exploit')).toContainText(/ en \d/);
  await expect(page.getByTestId('suite')).toContainText(/Prochain : secteur 2|Nouveau vaisseau/);
  await inFile(page);
  await readable(page, ['.kicker', '.feat', '.reward', '.stats span', '.stats b'], PANEL);
  // Les boutons n'attendent pas la fin de la file : Continuer marche tout de suite.
  await page.getByRole('button', { name: 'Continuer' }).tap();
  await waitState(page, ['hangar']);
});

test('grille : en mouvement réduit, tout arrive sans délai', async ({ page }) => {
  test.setTimeout(300_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?speed=16&fresh=1&seed=4&stage=corail');
  await waitState(page, ['results'], 240_000);
  const last = page.getByTestId('suite');
  expect(await last.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  expect(await last.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});
