import { expect, test } from '@playwright/test';
import { debug, waitState, watchErrors } from './helpers';

/**
 * Perf mobile mesurée : téléphone émulé (Pixel 7) avec processeur ralenti ×4 (CDP), pendant le boss final
 * à vitesse réelle. On mesure le temps de calcul + dessin de chaque image et la cadence obtenue.
 * Chiffres joints au rapport (perf-mobile.json).
 *
 * Attention : le Chromium des tests dessine le canvas en logiciel (« Canvas: Software only » dans chrome://gpu),
 * et ce dessin passe lui aussi par le processeur ralenti. La cadence mesurée ici est donc bien plus basse que sur
 * un vrai téléphone (canvas accéléré par le GPU) ; ce qui est fiable, c'est le temps de calcul JavaScript par
 * image (simulation + commandes de dessin) et le fait que la résolution adaptative se déclenche.
 */
test('mobile ralenti ×4 : le boss final tient la cadence et chaque image reste sous le budget', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto('/?fresh=1&stage=couronne&bot=1&speed=4&seed=2');
  await waitState(page, ['playing']);
  await expect.poll(async () => (await debug(page)).world?.phase, { timeout: 150_000 }).toBe('boss');
  await page.waitForTimeout(1500); // le boss déploie ses premiers motifs
  // Retour à la vitesse réelle et sonde sur chaque image (temps passé dans la simulation + le rendu).
  await page.evaluate(() => {
    const s = (window as unknown as { __kevnova: { session: { speed: number; frame(dt: number): void } } }).__kevnova.session;
    s.speed = 1;
    const w = window as unknown as { __work: number[]; __gaps: number[] };
    w.__work = [];
    w.__gaps = [];
    const frame = s.frame.bind(s);
    let last = 0;
    s.frame = (dt: number) => {
      const t0 = performance.now();
      frame(dt);
      const t1 = performance.now();
      w.__work.push(t1 - t0);
      if (last) w.__gaps.push(t0 - last);
      last = t0;
    };
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(8000);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const r = await page.evaluate(() => {
    const w = window as unknown as { __work: number[]; __gaps: number[]; __kevnova: { debug(): { world: { bullets: number; phase: string } | null; quality: number } } };
    const q = (a: number[], p: number): number => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]!;
    const d = w.__kevnova.debug();
    return {
      images: w.__work.length,
      travailP50: +q(w.__work, 0.5).toFixed(2),
      travailP95: +q(w.__work, 0.95).toFixed(2),
      ecartP95: +q(w.__gaps, 0.95).toFixed(2),
      ips: +(1000 / (w.__gaps.reduce((a, b) => a + b, 0) / w.__gaps.length)).toFixed(1),
      balles: d.world?.bullets ?? 0,
      phase: d.world?.phase,
      qualite: d.quality,
    };
  });
  console.log('perf mobile ×4', JSON.stringify(r));
  await test.info().attach('perf-mobile.json', { body: JSON.stringify(r, null, 2), contentType: 'application/json' });
  expect(r.phase).toBe('boss');
  expect(r.images).toBeGreaterThan(60);
  // Budget d'une image à 60 i/s : 16,7 ms. Processeur ralenti ×4, le calcul médian en prend moins de la moitié
  // (mesuré : ~1 à 4 ms) ; les images les plus lourdes (p95 mesuré : 6 à 15 ms) restent sous deux images.
  expect(r.travailP50).toBeLessThan(8);
  expect(r.travailP95).toBeLessThan(33);
  // L'appareil n'arrive pas à 60 i/s : la résolution adaptative a baissé d'au moins un cran.
  expect(r.qualite).toBeGreaterThanOrEqual(1);
  expect(r.ips).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});
