# NOVA STRIKE (dépôt kevnova)

Shoot'em up vertical (bullet hell) dans le navigateur : TypeScript strict, Vite, canvas 2D, Web Audio, aucun framework. Jouable au clavier, à la manette et au doigt. Publié sur GitHub Pages à chaque fusion dans `main`.

**Kevin décide du game design.** Ne pas changer le gameplay, l'équilibrage, les vagues, les boss ni les textes du jeu sans son accord, sauf bug avéré (décrit dans le commit). Le test des parties de référence signale tout changement de simulation, même involontaire.

## Règles

1. Une tâche n'est finie que si `npm run check` est vert (types, lint, tests unitaires avec couverture, build, bout en bout). Avant une fusion, la CI GitHub doit être verte.
2. **Aucun fichier de plus de 400 lignes** (ESLint `max-lines`, bloquant) : découper par responsabilité.
3. **La simulation (`src/sim/`) est pure et déterministe** : pas de DOM, pas de `Math.random`, pas d'horloge ; le hasard passe par `world.rng`. Même graine + mêmes commandes = même partie, vérifié par empreinte (`worldHash`).
4. **Changement voulu de la simulation** (équilibrage, motif, trajectoire...) : régénérer les parties de référence avec `npm run rejeux:reference` et l'écrire dans le commit. Changement non voulu : c'est une régression, ne pas régénérer.
5. **Aucune allocation dans la boucle chaude.** Pas de `new`, de closure, de `filter/map/forEach`, de littéral objet ni de chaîne construite dans ce qui tourne à chaque image : réserves (`EventPool`, `EnemyPool`, `ItemField`, `ShotPool`), objets résultat réutilisés, caches. Toute nouvelle fonction appelée à chaque image va dans la liste `HOT` de `tests/alloc.test.ts`. Mesures : `tests/alloc.test.ts` (sonde V8) et `e2e/memoire.spec.ts` (rendu dans Chromium).
6. **Un événement de simulation (`world.events`) ne vit qu'une image** : il est recyclé à la suivante. Copier ses champs si on doit les garder.
7. **Sauvegarde** : tout changement de format incrémente `SAVE_VERSION` (`src/save/schema.ts`), ajoute une migration dans `src/save/migrations.ts` et un test. Jamais d'écrasement d'une sauvegarde plus récente ; un JSON corrompu ou un stockage interdit ne doit jamais empêcher de jouer.
8. **Format de rejeu** (`NSR1`, `src/sim/replay.ts`) : tout changement incrémente `REPLAY_VERSION`, avec un test.
9. Interface en français ; utilisable au clavier, à la manette et au doigt (cibles larges, `aria-label`). Tout nouvel écran ou bouton est couvert par un test de bout en bout (et mobile si c'est tactile).
10. Accessibilité : tout bouton se pilote au clavier, à la manette (`MenuNav`, `e2e/clavier-manette.spec.ts` avec `fakeGamepad`) et au doigt (≥ 44 px, `e2e/cibles-mobile.spec.ts`). Un menu qui s'ouvre ou se ferme pendant la partie appelle `input.clearQueued()` : les appuis faits dans le menu ne doivent jamais devenir une Nova ou une pause en jeu.
11. Ne jamais désactiver ni sauter un test pour obtenir du vert. Commits petits, en français.

## Commandes

```bash
npm ci
npm run dev                  # jeu en local
npm run check                # tout : types + lint + tests + couverture + build + bout en bout
npm test                     # tests unitaires (Vitest)
PW_PORT=5741 npm run e2e     # bout en bout sur un autre port (machine partagée)
npx playwright test captures --update-snapshots   # régénère les captures de référence (changement visuel VOULU), relire e2e/captures/
npm run rejeux:reference     # régénère les parties de référence (changement VOULU de la simulation)
npx tsx tools/balance.ts     # équilibrage : le bot joue chaque secteur avec chaque vaisseau
```

Options d'URL : `?bot=1` (pilote automatique), `?speed=8`, `?stage=forge`, `?seed=42`, `?fresh=1`. `window.__kevnova.debug()` et `.replay()` exposent l'état aux tests.

## Arborescence

```
src/core/     RNG, maths, émetteur
src/data/     secteurs, vagues, ennemis, boss, vaisseaux, améliorations, dialogues (données, pas de logique)
src/sim/      simulation pure : monde, balles, motifs, boss, combat, objets, rejeu, bot
src/render/   canvas : décor, sprites, balles, particules, HUD
src/audio/    effets et musiques synthétisés
src/input/    clavier, manette, tactile
src/ui/       écrans DOM (titre, hangar, résultats, pause, réglages)
src/save/     schéma versionné, migrations, stockage robuste
src/game/     orchestration des écrans, session de jeu, gouverneur de perf
tests/        Vitest (dont alloc/, fixtures/ parties de référence)
e2e/          Playwright (bureau et mobile)
tools/        équilibrage, parties de référence, illustrations
```
