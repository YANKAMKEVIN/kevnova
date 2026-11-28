import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeReplay, playReplay } from '../src/sim/replay';
import { REFERENCE_FILE, REFERENCE_GAMES, type ReferenceEntry } from './reference';

const entries = JSON.parse(gunzipSync(readFileSync(REFERENCE_FILE)).toString('utf8')) as ReferenceEntry[];

const HELP =
  'La simulation ne rejoue plus la partie de référence à l’identique : équilibrage, motif, trajectoire ou hasard ont changé. ' +
  'Si ce changement est voulu, régénérer avec « npm run rejeux:reference » et l’écrire dans le commit ; sinon, c’est une régression.';

/** Garde-fou contre les changements involontaires de gameplay : des parties enregistrées une fois, rejouées à chaque CI. */
describe('parties de référence', () => {
  it('le fichier contient une partie par configuration prévue', () => {
    expect(entries).toHaveLength(REFERENCE_GAMES.length);
    entries.forEach((e, i) => expect(decodeReplay(e.replay).opts).toEqual(REFERENCE_GAMES[i]));
  });

  it.each(entries.map((e, i) => [REFERENCE_GAMES[i]!.stage, e] as const))('%s : rejouée à l’identique (empreinte et résultat)', (_stage, e) => {
    const run = playReplay(decodeReplay(e.replay));
    expect(run.result, HELP).toEqual(e.result);
    expect(run.hash, HELP).toBe(e.hash);
  });

  it('les parties couvrent victoires et vaisseaux variés', () => {
    expect(entries.filter((e) => e.result.cleared).length).toBeGreaterThanOrEqual(3);
    expect(new Set(REFERENCE_GAMES.map((g) => g.ship)).size).toBe(3);
    expect(new Set(REFERENCE_GAMES.map((g) => g.difficulty)).size).toBe(3);
  });
});
