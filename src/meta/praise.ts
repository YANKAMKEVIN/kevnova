import { SHIPS } from '../data/ships';
import { nextStage } from '../data/stages';
import { nextCost, UPGRADES } from '../data/upgrades';
import type { SaveData } from '../save/schema';
import type { Rank, StageResult } from '../sim/types';
import type { ApplyOutcome } from './progress';

/**
 * Écran de résultats : un surtitre de victoire qui change d'une partie à l'autre, une phrase qui nomme
 * ce que le joueur a fait (ou pourquoi il est tombé, avec la règle à retenir), et, en dernier, ce qui
 * l'attend ensuite. Module pur : rien ici ne touche au DOM ni à l'équilibrage.
 */
export const WIN_TITLES = [
  'Ciel rallumé',
  'Coup d’éclat',
  'Vol de maître',
  'Pluie d’étoiles',
  'Flamme vive',
  'Brèche ouverte',
  'Astrée respire',
  'Pilou applaudit',
] as const;

/** Surtitre de la victoire : il varie avec la partie (score et durée), toujours le même pour une même partie. */
export function winTitle(r: StageResult): string {
  let h = Math.imul(r.score | 0, 0x9e3779b1) ^ Math.imul((r.frames + r.grazes) | 0, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 13;
  return WIN_TITLES[(h >>> 0) % WIN_TITLES.length]!;
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Durée lisible d'une partie (60 images par seconde). */
export function duration(frames: number): string {
  const s = Math.max(0, Math.round(frames / 60));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

/** Une phrase qui nomme la performance (victoire) ou ce qui a coûté la partie (défaite). */
export function performanceLine(r: StageResult): string {
  const t = duration(r.frames);
  if (!r.cleared) return `Coque à zéro après ${pl(r.hits, 'coup reçu', 'coups reçus')}, au bout de ${t}.`;
  const graze = pl(r.grazes, 'frôlement', 'frôlements');
  if (r.hits === 0 && r.bombsUsed === 0) return `Sans une égratignure ni une Nova, en ${t}, avec ${graze}.`;
  if (r.hits === 0) return `Aucun coup reçu en ${t}, avec ${pl(r.bombsUsed, 'Nova', 'Novas')} et ${graze}.`;
  return `${pl(r.kills, 'ennemi détruit', 'ennemis détruits')} en ${t}, malgré ${pl(r.hits, 'coup reçu', 'coups reçus')}.`;
}

/** Défaite : la règle à retenir pour la prochaine fois (sans rien jouer à la place du joueur). */
export function failTip(r: StageResult, touch: boolean): string {
  if (r.bombsUsed === 0) return `Une Nova efface toutes les balles à l’écran : ${touch ? 'touche NOVA' : 'X ou Espace'} quand ça se resserre.`;
  return `Seul le cœur lumineux du vaisseau compte : ${touch ? 'PRÉCIS' : 'Maj'} ralentit et le montre.`;
}

/** Ce qu'il faut pour le rang suivant (règle de computeRank : coups reçus et Novas). */
const NEXT_RANK: Record<Rank, string | null> = {
  C: 'Rang B : trois coups reçus au plus.',
  B: 'Rang A : un coup reçu au plus.',
  A: 'Rang S : aucun coup reçu, une Nova au plus.',
  S: null,
};

/** La prochaine récompense, affichée en dernier. `save` est la sauvegarde après la partie. */
export function nextReward(r: StageResult, out: ApplyOutcome, save: SaveData): string {
  const ship = out.unlockedShips[0];
  if (ship) return `Nouveau vaisseau au hangar : ${SHIPS.find((s) => s.id === ship)!.name}.`;
  if (!r.cleared) {
    return r.shards > 0 ? `Tes ◆ ${r.shards} éclats sont gardés : relance, ou renforce-toi au hangar.` : 'Relance : le secteur repart du début.';
  }
  const next = nextStage(r.stage);
  if (!next) return out.campaignComplete ? 'Astrée t’attend : la fin de la campagne.' : NEXT_RANK[r.rank] ?? 'Rang S : le secteur n’a plus de secrets.';
  // L'amélioration la moins chère encore à prendre : à portée tout de suite, ou ce qu'il manque.
  let best: { name: string; cost: number } | null = null;
  for (const u of UPGRADES) {
    const cost = nextCost(u.id, save.upgrades[u.id]);
    if (cost !== null && (!best || cost < best.cost)) best = { name: u.name, cost };
  }
  const stage = `Prochain : secteur ${next.index + 1}, ${next.name}.`;
  if (!best) return stage;
  const have = save.wallet.shards;
  if (have >= best.cost) return `${stage} ${best.name} est à ta portée au hangar (◆ ${best.cost}).`;
  return `${stage} Encore ◆ ${best.cost - have} pour ${best.name}.`;
}

