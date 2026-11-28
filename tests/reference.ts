import type { StageResult } from '../src/sim/types';
import { NO_UPGRADES } from '../src/sim/types';
import type { WorldOptions } from '../src/sim/world';

/**
 * Parties de référence : une par secteur, avec des vaisseaux, difficultés et améliorations variés.
 * Enregistrées une fois par le bot (tools/rejeux-reference.ts), puis rejouées par les tests :
 * si la simulation change (équilibrage, motif, trajectoire, hasard...), l'empreinte change.
 */
export const REFERENCE_FILE = new URL('./fixtures/rejeux-reference.json.gz', import.meta.url);

export const REFERENCE_GAMES: readonly WorldOptions[] = [
  { stage: 'corail', ship: 'etincelle', difficulty: 'normal', upgrades: NO_UPGRADES, seed: 2026 },
  { stage: 'givre', ship: 'lance', difficulty: 'infernal', upgrades: { ...NO_UPGRADES, canon: 2, bouclier: 1 }, seed: 2027 },
  { stage: 'forge', ship: 'gerbe', difficulty: 'doux', upgrades: { ...NO_UPGRADES, satellites: 2, aimant: 1 }, seed: 2028 },
  { stage: 'abysse', ship: 'etincelle', difficulty: 'infernal', upgrades: { ...NO_UPGRADES, missiles: 2, nova: 1 }, seed: 2029 },
  { stage: 'couronne', ship: 'gerbe', difficulty: 'normal', upgrades: { ...NO_UPGRADES, canon: 3, satellites: 3, missiles: 3, coque: 2 }, seed: 2030 },
];

export interface ReferenceEntry {
  /** Rejeu au format texte NSR1 (commandes seules). */
  replay: string;
  /** Empreinte de l'état final et résultat attendus. */
  hash: string;
  result: StageResult;
}
