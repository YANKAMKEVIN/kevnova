/**
 * Parcours complet de l'appli Android de Nova Strike sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, menus au
 * doigt (réglages, secteurs, hangar), dialogue d'ouverture, vaisseau piloté au doigt, bouton
 * retour (menus, pause en plein secteur, titre), arrière-plan (partie en pause), paysage, cadence
 * d'images, « Abandonner » au doigt, puis sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { back, check, diag, finish, homeAndBack, inForeground, launch, measureFps, MIN_FPS, OUT, rotate, screenPoint, shot, sh, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const etat = (nom) => window.__kevnova?.state === nom;
const monde = (page) => page.evaluate(() => window.__kevnova.debug().world);

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, libelle, fn, arg = null) {
  await back();
  if (await until(page, libelle, fn, 8000, arg)) check(true, libelle);
  else await diag(libelle);
}

// Journal d'Android en continu dans un fichier : il reste lisible même si l'émulateur s'arrête net.
mkdirSync(OUT, { recursive: true });
const journal = createWriteStream(`${OUT}/logcat-continu.txt`);
const logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', 'pipe', 'ignore'] });
logcat.stdout.pipe(journal);
const finJournal = () => {
  logcat.kill();
  const lignes = readFileSync(`${OUT}/logcat-continu.txt`, 'utf8').split('\n');
  const utiles = lignes.filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM|ActivityManager|Capacitor|AndroidRuntime|DEBUG|libc/i.test(l));
  console.log(`      journal continu (${lignes.length} lignes), dernières lignes utiles :\n${utiles.slice(-60).map((l) => '      | ' + l.trim()).join('\n')}`);
};

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => window.__kevnova?.state === 'title' && !!document.querySelector('[data-act=play]'), 60000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  const POLICES = ['Unbounded', 'Chakra Petch'];
  await page.evaluate(() => Promise.all(['800 20px Unbounded', '700 20px "Chakra Petch"'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(await page.evaluate((noms) => noms.every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded')), POLICES), 'polices embarquées chargées (hors ligne)');
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVNOVA natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  await sleep(1500);
  check(await page.evaluate(async () => !navigator.serviceWorker?.controller && !(await navigator.serviceWorker?.getRegistrations?.())?.length), "pas de service worker dans l'appli (fichiers déjà embarqués)");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Réglages, secteurs et hangar au doigt ; le retour ramène au titre sans quitter l'appli.
  for (const [act, nom] of [['settings', 'settings'], ['stages', 'stages'], ['hangar', 'hangar']]) {
    await tapOn(page, `[data-act=${act}]`);
    await until(page, `${nom} au toucher`, etat, 8000, nom);
    if (nom === 'hangar') await shot('2-hangar');
    await retourVers(page, `retour sur « ${nom} » : on revient au titre`, etat, 'title');
  }

  // Récit d'ouverture relu depuis l'accueil (le retour ne le saute pas), passé au doigt.
  await tapOn(page, '[data-act=stages]');
  await until(page, 'carte des secteurs', etat, 8000, 'stages');
  await tapOn(page, '[data-prologue]');
  await until(page, "récit d'ouverture", () => !!document.querySelector('.dialogue [data-skip]'), 10000);
  await shot('3-dialogue');
  await back();
  await sleep(1200);
  check(await page.evaluate(() => !!document.querySelector('.dialogue [data-skip]')), 'retour sur un dialogue : il reste ouvert');
  for (let i = 0; i < 4 && !(await page.evaluate(() => window.__kevnova.state === 'stages')); i++) {
    if (await page.evaluate(() => !!document.querySelector('.dialogue [data-skip]'))) await tapOn(page, '.dialogue [data-skip]');
    await sleep(800);
  }
  if (!(await until(page, 'récit passé : retour à la carte', etat, 15000, 'stages'))) throw new Error("le récit ne s'est pas refermé");
  await retourVers(page, 'retour depuis la carte : on revient au titre', etat, 'title');

  // Première partie : « Jouer » lance le secteur d'un seul toucher (le récit passe en bandeau).
  await tapOn(page, '[data-act=play]');
  if (!(await until(page, 'secteur lancé', etat, 15000, 'playing'))) throw new Error("le secteur n'a pas commencé");
  check(await page.evaluate(() => !document.getElementById('touch').classList.contains('hidden') && !document.getElementById('btn-pause').classList.contains('hidden')), 'commandes tactiles affichées (Nova, Précis, pause)');
  await sleep(1500);
  await shot('4-partie');

  // Pilotage au doigt : un glissé vers la gauche sur l'écran déplace le vaisseau.
  const avant = await monde(page);
  const v = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  const a = await screenPoint(page, v.w * 0.6, v.h * 0.55);
  const b = await screenPoint(page, v.w * 0.3, v.h * 0.5);
  await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} 900`);
  await sleep(300);
  const apres = await monde(page);
  const dist = Math.hypot(apres.x - avant.x, apres.y - avant.y);
  if (!check(dist > 10, `vaisseau piloté au doigt (déplacé de ${dist.toFixed(0)} unités)`)) await diag('pilotage');

  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en partie : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // Bouton retour en plein secteur : pause (l'appli ne se ferme pas) ; une deuxième fois : on repart.
  if (await page.evaluate(() => window.__kevnova.state === 'playing')) {
    await retourVers(page, "retour en plein secteur : pause (l'appli ne se ferme pas)", etat, 'paused');
    await shot('5-pause');
    await retourVers(page, 'retour sur la pause : la partie reprend', etat, 'playing');
  } else check(false, `la partie s'est arrêtée trop tôt (${await page.evaluate(() => window.__kevnova.state)})`);

  // Arrière-plan (bouton accueil) : la partie se met en pause.
  await homeAndBack();
  await sleep(1500);
  const st = await page.evaluate(() => window.__kevnova.state);
  if (!check(st === 'paused' && (await page.evaluate(() => !!document.querySelector('[data-act=resume]'))), `après un passage en arrière-plan : partie en pause (${st})`)) await diag('après accueil');

  // Téléphone tourné à l'horizontale : shoot'em up vertical, l'appli reste en portrait (Android
  // ne la couche pas) et le menu de pause reste entier à l'écran.
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const c = document.querySelector('#ui .screen')?.getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, portrait: innerHeight > innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 1, pause: !!c && c.top >= -1 && c.bottom <= innerHeight + 1 && !!document.querySelector('[data-act=resume]') };
  });
  check(land.portrait && !land.overflow && land.pause, `téléphone couché : l'appli reste en portrait, menu de pause entier (${JSON.stringify(land)})`);
  await shot('6-couche');
  await rotate(page, 0);

  // « Abandonner » au doigt : retour au titre. Juste après le retour en portrait, le premier toucher
  // peut tomber à côté (écran qui se réajuste) : on vérifie où il a mené et on recommence au besoin.
  await sleep(1500);
  let auTitre = false;
  for (let essai = 1; essai <= 3 && !auTitre; essai++) {
    if (await page.evaluate(() => window.__kevnova.state === 'playing')) await back();
    await page.waitForFunction(() => !!document.querySelector('[data-act=quit]'), null, { timeout: 8000 }).catch(() => {});
    await tapOn(page, '[data-act=quit]');
    auTitre = await page.waitForFunction(() => window.__kevnova.state === 'title', null, { timeout: 6000 }).then(() => true, () => false);
    if (!auTitre) console.log(`      essai ${essai} : ${JSON.stringify(await page.evaluate(() => ({ etat: window.__kevnova.state, w: innerWidth, h: innerHeight })))}`);
  }
  check(auTitre, '« Abandonner » au doigt depuis la pause : écran titre');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
  logcat.kill();
} catch (e) {
  error = e;
  finJournal();
}
await finish(error);
