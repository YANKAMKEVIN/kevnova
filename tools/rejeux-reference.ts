// Régénère les parties de référence rejouées par tests/reference.test.ts.
// À lancer SEULEMENT après un changement voulu de la simulation (équilibrage, motifs...),
// et à mentionner dans le commit. Usage : npm run rejeux:reference
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { encodeReplay, recordStage } from '../src/sim/replay';
import { REFERENCE_FILE, REFERENCE_GAMES, type ReferenceEntry } from '../tests/reference';

const entries: ReferenceEntry[] = REFERENCE_GAMES.map((opts) => {
  const run = recordStage(opts);
  const r = run.result;
  console.log(`${opts.stage.padEnd(9)} ${opts.ship.padEnd(9)} ${opts.difficulty.padEnd(8)} ${r.cleared ? 'libéré' : 'abattu'} score ${r.score} ${(r.frames / 60).toFixed(0)} s empreinte ${run.hash}`);
  return { replay: encodeReplay(run.replay), hash: run.hash, result: r };
});
const gz = gzipSync(JSON.stringify(entries, null, 1), { level: 9 });
writeFileSync(REFERENCE_FILE, gz);
console.log(`${entries.length} parties écrites (${(gz.length / 1024).toFixed(1)} Ko)`);
