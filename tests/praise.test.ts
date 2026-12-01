import { describe, expect, it } from 'vitest';
import { applyStageResult, type ApplyOutcome } from '../src/meta/progress';
import { duration, failTip, nextReward, performanceLine, WIN_TITLES, winTitle } from '../src/meta/praise';
import { defaultSave } from '../src/save/schema';
import type { StageResult } from '../src/sim/types';

const result = (over: Partial<StageResult> = {}): StageResult => ({
  stage: 'corail', cleared: true, score: 1000, shards: 50, grazes: 10, hits: 0, bombsUsed: 0, frames: 600, kills: 20, rank: 'S', ...over,
});
const none: ApplyOutcome = { newlyCleared: true, newBest: true, unlockedShips: [], campaignComplete: false };

describe('résultats : surtitre, exploit, suite', () => {
  it('8 surtitres de victoire distincts, qui varient d’une partie à l’autre', () => {
    expect(new Set(WIN_TITLES).size).toBe(8);
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) seen.add(winTitle(result({ score: 1000 + i * 137, frames: 3000 + i * 61 })));
    expect(seen.size).toBeGreaterThanOrEqual(6);
    // Une même partie garde son surtitre (l'écran peut être reconstruit après « Revoir »).
    expect(winTitle(result())).toBe(winTitle(result()));
  });
  it('la phrase nomme la performance', () => {
    expect(performanceLine(result())).toBe('Sans une égratignure ni une Nova, en 10 s, avec 10 frôlements.');
    expect(performanceLine(result({ bombsUsed: 1, grazes: 1, frames: 7500 }))).toBe('Aucun coup reçu en 2 min 05 s, avec 1 Nova et 1 frôlement.');
    expect(performanceLine(result({ hits: 2, kills: 1, rank: 'B' }))).toBe('1 ennemi détruit en 10 s, malgré 2 coups reçus.');
  });
  it('la défaite dit pourquoi et rappelle une règle', () => {
    const lost = result({ cleared: false, hits: 3, rank: 'C', frames: 5400 });
    expect(performanceLine(lost)).toBe('Coque à zéro après 3 coups reçus, au bout de 1 min 30 s.');
    expect(failTip(lost, true)).toContain('touche NOVA');
    expect(failTip(lost, false)).toContain('X ou Espace');
    expect(failTip({ ...lost, bombsUsed: 2 }, true)).toContain('PRÉCIS');
    expect(failTip({ ...lost, bombsUsed: 2 }, false)).toContain('Maj');
    expect(nextReward(lost, { ...none, newlyCleared: false }, defaultSave())).toBe('Tes ◆ 50 éclats sont gardés : relance, ou renforce-toi au hangar.');
    expect(nextReward({ ...lost, shards: 0 }, { ...none, newlyCleared: false }, defaultSave())).toBe('Relance : le secteur repart du début.');
  });
  it('la suite annonce le secteur suivant et l’amélioration la plus proche', () => {
    const s = defaultSave();
    s.wallet.shards = 30;
    expect(nextReward(result(), none, s)).toBe('Prochain : secteur 2, Anneaux de Givre. Encore ◆ 20 pour Aimant à éclats.');
    s.wallet.shards = 60;
    expect(nextReward(result(), none, s)).toBe('Prochain : secteur 2, Anneaux de Givre. Aimant à éclats est à ta portée au hangar (◆ 50).');
    for (const k of Object.keys(s.upgrades) as (keyof typeof s.upgrades)[]) s.upgrades[k] = 9;
    expect(nextReward(result(), none, s)).toBe('Prochain : secteur 2, Anneaux de Givre.');
  });
  it('un vaisseau débloqué passe en premier ; au dernier secteur, la fin ou le rang suivant', () => {
    const s = defaultSave();
    s.progress.cleared = ['corail'];
    const out = applyStageResult(s, result({ stage: 'givre' }));
    expect(nextReward(result({ stage: 'givre' }), out, s)).toBe('Nouveau vaisseau au hangar : Lance.');
    const last = result({ stage: 'couronne', rank: 'A', hits: 1 });
    expect(nextReward(last, { ...none, campaignComplete: true }, s)).toBe('Astrée t’attend : la fin de la campagne.');
    expect(nextReward(last, none, s)).toBe('Rang S : aucun coup reçu, une Nova au plus.');
    expect(nextReward({ ...last, rank: 'C' }, none, s)).toBe('Rang B : trois coups reçus au plus.');
    expect(nextReward({ ...last, rank: 'B' }, none, s)).toBe('Rang A : un coup reçu au plus.');
    expect(nextReward({ ...last, rank: 'S' }, none, s)).toBe('Rang S : le secteur n’a plus de secrets.');
  });
  it('durées lisibles', () => {
    expect(duration(0)).toBe('0 s');
    expect(duration(-5)).toBe('0 s');
    expect(duration(60 * 61)).toBe('1 min 01 s');
  });
});
