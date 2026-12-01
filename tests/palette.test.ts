import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, deltaE, hex, simulate, type Deficiency, type Rgb } from './support/vision';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const results = readFileSync(new URL('../src/ui/results.ts', import.meta.url), 'utf8');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
/** Une couleur à moitié transparente posée sur un fond opaque. */
const over = (fg: Rgb, a: number, bg: Rgb): Rgb => fg.map((v, k) => v * a + bg[k]! * (1 - a)) as Rgb;
// Le fond le plus clair sous un texte : le panneau (13, 16, 44 à 78 %) posé sur l'indigo.
const PANEL = over([13, 16, 44], 0.78, token('indigo'));
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('les textes pleins sur la nuit et sur le panneau', () => {
    for (const bg of [token('night'), PANEL]) {
      for (const fg of ['pearl', 'gold', 'cyan', 'magenta']) expect(contrast(token(fg), bg), fg).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('les textes estompés gardent assez d’opacité', () => {
    // Chaque blanc perle translucide de la feuille de style, posé sur le panneau.
    const alphas = [...css.matchAll(/(?<![-\w])color: rgba\(244, 241, 255, (\.\d+)\)/g)].map((m) => Number(m[1]));
    expect(alphas.length).toBeGreaterThan(4);
    for (const a of alphas) expect(contrast(over(token('pearl'), a, PANEL), PANEL), `perle à ${a}`).toBeGreaterThanOrEqual(4.5);
  });
  it('le bouton d’action : texte sombre et gras sur l’or, aux deux bouts du dégradé', () => {
    for (const bg of ['#ffe08a', '#f2a93b']) expect(contrast(hex('#2a1340'), hex(bg))).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.btn\.primary \{[^}]*color: #2a1340/);
  });
});

describe('palette : daltonisme et sens hors couleur', () => {
  it('les couleurs qui portent une règle restent distinctes (ΔE ≥ 10)', () => {
    // Hangar : prix abordable (or), trop cher (magenta), niveau max (cyan).
    const pairs: [string, string][] = [['gold', 'magenta'], ['gold', 'cyan'], ['cyan', 'magenta']];
    for (const d of DEFICIENCIES) {
      for (const [a, b] of pairs) expect(deltaE(simulate(token(a), d), simulate(token(b), d)), `${a} / ${b} en ${d}`).toBeGreaterThanOrEqual(10);
    }
  });
  it('jamais la couleur seule : barré, coches et mots accompagnent les états', () => {
    expect(css).toMatch(/\.up\.poor \.c \{[^}]*line-through/);
    expect(css).toMatch(/\.diff button\.on::after \{ content: ' ✓'/);
    expect(css).toMatch(/\.ship\.sel \.n::after/);
    expect(css).toMatch(/\.up\.max \.c::before \{ content: '✓ '/);
    expect(results).toContain('<b>Règle :</b>');
    expect(results).toContain('★ ');
  });
});
