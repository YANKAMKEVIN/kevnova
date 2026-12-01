import { describe, expect, it } from 'vitest';
import { GESTURE_PX, GUIDE_STAGE, guideHint, guideStep, HAND_PATH, isDrag, type GuideContext } from '../src/meta/guide';
import { FIELD_H, FIELD_W } from '../src/sim/types';

const first: GuideContext = { guided: false, bot: false, direct: false, replaying: false, stage: 'corail' };
const ship = { x: FIELD_W / 2, y: FIELD_H - 90 };

describe('premier geste guidé', () => {
  it('au tout premier secteur, la main se pose sous le vaisseau, dans le terrain', () => {
    const s = guideStep(first, ship)!;
    expect(GUIDE_STAGE).toBe('corail');
    expect(s.kind).toBe('piloter');
    expect(s.x).toBe(ship.x);
    expect(s.y).toBeGreaterThan(ship.y);
    expect(s.y).toBeLessThan(FIELD_H);
    expect(s.x - s.sweep).toBeGreaterThan(0);
    expect(s.x + s.sweep).toBeLessThan(FIELD_W);
  });
  it('ne revient jamais une fois le geste fait, ni pour le bot, un revoir, un lancement direct ou un autre secteur', () => {
    expect(guideStep({ ...first, guided: true }, ship)).toBeNull();
    expect(guideStep({ ...first, bot: true }, ship)).toBeNull();
    expect(guideStep({ ...first, replaying: true }, ship)).toBeNull();
    expect(guideStep({ ...first, direct: true }, ship)).toBeNull();
    expect(guideStep({ ...first, stage: 'givre' }, ship)).toBeNull();
  });
  it('une seule consigne, adaptée au doigt ou au clavier', () => {
    expect(guideHint(true)).toBe('Glisse n’importe où pour piloter');
    expect(guideHint(false)).toContain('Flèches');
  });
  it('un doigt posé ne compte pas, un glisser de quelques pixels oui', () => {
    expect(isDrag(100, 100, 103, 104)).toBe(false);
    expect(isDrag(100, 100, 100 + GESTURE_PX, 100)).toBe(true);
    expect(HAND_PATH.startsWith('M')).toBe(true);
  });
});
