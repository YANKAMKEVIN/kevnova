import { SHIPS } from '../data/ships';
import { stageById } from '../data/stages';
import { failTip, nextReward, performanceLine, winTitle } from '../meta/praise';
import type { ApplyOutcome } from '../meta/progress';
import type { SaveData } from '../save/schema';
import type { StageResult } from '../sim/types';
import { esc, mount, on } from './dom';

export interface ResultsActions {
  next: () => void;
  retry: () => void;
  menu: () => void;
  watch?: () => void;
}

/**
 * Résultats. Victoire : surtitre qui varie, rang, phrase qui nomme l'exploit, chiffres, et la prochaine
 * récompense en dernier ; les lignes arrivent en file, une toutes les 300 ms (`--i`), sans bloquer les
 * boutons. Défaite : courte, elle dit pourquoi et rappelle une règle, puis « Réessayer » en un toucher.
 */
export function resultsScreen(root: HTMLElement, r: StageResult, out: ApplyOutcome, save: SaveData, touch: boolean, a: ResultsActions): void {
  const st = stageById(r.stage);
  let i = 0;
  const q = (): string => `style="--i:${i++}"`;
  const badges = [
    out.newBest ? 'Nouveau record' : '',
    ...out.unlockedShips.map((id) => `Vaisseau débloqué : ${SHIPS.find((s) => s.id === id)!.name}`),
  ].filter(Boolean).map((b) => `<span class="badge">★ ${esc(b)}</span>`).join('');
  const head = r.cleared
    ? `<p class="kicker in" ${q()} data-testid="surtitre">${esc(winTitle(r))}</p><h2 class="in" ${q()}>Secteur libéré</h2>`
    : `<h2 class="in" ${q()}>Étincelle abattue</h2>`;
  const rows = r.cleared
    ? [['Score', r.score.toLocaleString('fr-FR'), 'data-score'], ['Éclats récupérés', `◆ ${r.shards}`], ['Ennemis détruits', String(r.kills)],
       ['Frôlements', String(r.grazes)], ['Coups reçus', String(r.hits)], ['Novas utilisées', String(r.bombsUsed)]]
    : [['Score', r.score.toLocaleString('fr-FR'), 'data-score'], ['Éclats récupérés', `◆ ${r.shards}`]];
  const stats = rows.map(([k, v, attr]) => `<span>${k}</span><b ${attr ?? ''}>${v}</b>`).join('');
  const el = mount(
    root,
    `${head}<p class="sub in" ${q()}>${esc(st.subtitle)} · ${esc(st.name)}</p>
     <div class="panel results ${r.cleared ? 'won' : 'lost'}">
       ${r.cleared ? `<div class="rank-big ${r.rank} in" ${q()} aria-label="Rang ${r.rank}">${r.rank}</div>` : ''}
       <p class="feat in" ${q()} data-testid="exploit">${esc(performanceLine(r))}</p>
       ${r.cleared ? '' : `<p class="tip in" ${q()} data-testid="regle"><b>Règle :</b> ${esc(failTip(r, touch))}</p>`}
       ${badges ? `<div class="in" ${q()}>${badges}</div>` : ''}
       <div class="stats in" ${q()}>${stats}</div>
       <p class="reward in" ${q()} data-testid="suite">${esc(nextReward(r, out, save))}</p>
       <div class="menu">
         ${r.cleared ? '<button class="btn primary" data-act="next" data-autofocus>Continuer</button>' : '<button class="btn primary" data-act="retry" data-autofocus>Réessayer</button>'}
         ${r.cleared ? '<button class="btn" data-act="retry">Rejouer le secteur</button>' : '<button class="btn" data-act="next">Hangar</button>'}
         ${a.watch ? '<button class="btn" data-act="watch" aria-label="Revoir la partie depuis le début">Revoir la partie</button>' : ''}
         <button class="btn small" data-act="menu">Menu principal</button>
       </div>
     </div>`,
  );
  on(el, '[data-act]', (b) => a[b.dataset.act as keyof ResultsActions]?.());
}
