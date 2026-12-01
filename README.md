# NOVA STRIKE

**Shoot'em up vertical original (bullet hell), jouable dans le navigateur, sur ordinateur et sur téléphone.**

Lyse et son drone-lanterne Pilou pilotent l'Étincelle à travers cinq secteurs pour rallumer Astrée, la dernière étoile, que la Flotte Éteignoir de l'Archonte Cendre est en train d'aspirer.

👉 **Jouer : https://yankamkevin.github.io/kevnova/**

## Le jeu

- **5 secteurs** (Nébuleuse Corail, Anneaux de Givre, Forge Écarlate, Abysse Lumineuse, Couronne Éteinte), chacun avec ses vagues, son décor et sa musique.
- **5 boss** à phases nommées (3 à 5 phases chacun), avec chrono et bonus de capture si on termine une phase sans être touché.
- **3 vaisseaux** : Étincelle (équilibrée), Lance (perçante, débloquée après le secteur 2), Gerbe (couvrante, après le secteur 4).
- **Hangar** : 7 améliorations permanentes achetées avec les éclats ramassés (canon, satellites Pilou, missiles chercheurs, bouclier, aimant, réserve Nova, coque).
- **Frôlement et Nova** : frôler les balles remplit la jauge Nova ; pleine, elle offre une bombe qui efface l'écran et transforme les balles en étoiles.
- **3 difficultés** (Doux, Normal, Infernal), rangs S/A/B/C par secteur, records.
- **Premier lancement guidé** (version 1.3.0) : un seul gros bouton à l’accueil (« Jouer » ou « Continuer », avec le secteur visé), deux touchers avant de jouer (« Jouer », puis « Passer » qui saute l’intro et le briefing d’un coup), puis une main fantôme sous le vaisseau qui montre le glisser. Le secteur attend ce premier geste ; ensuite la main ne revient plus (drapeau `guided` de la sauvegarde v3).
- **Résultats vivants** : huit surtitres de victoire qui varient, une phrase qui nomme l’exploit (ou, en cas de défaite, pourquoi et la règle à retenir), les lignes qui arrivent en file toutes les 300 ms et la prochaine récompense en dernier ; « Réessayer » relance en un toucher.
- **Revoir la partie** : depuis l'écran de résultats, la dernière partie est rejouée telle quelle (victoire ou défaite), sans rien changer à la sauvegarde.

## Appli Android

APK installable (Capacitor), plein écran et en portrait, icône (l’Étincelle devant la Nébuleuse Corail) et écran de démarrage tirés des illustrations du jeu. L’APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevnova/releases/latest/download/kevnova.apk> (l’ouvrir, puis autoriser l’installation).

- Bouton retour : il met la partie en pause (une deuxième fois, elle reprend), revient à l’écran précédent dans les menus (comme Échap), laisse les dialogues ouverts (bouton « Passer ») et ne quitte l’appli que depuis l’écran titre.
- Quand l’appli passe derrière, la partie se met en pause et le son se coupe.
- Tout est embarqué, polices comprises : l’appli marche hors ligne (pas de service worker dans l’appli).

La CI (`.github/workflows/android.yml`) construit l’APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : réglages, secteurs, hangar, dialogue, vaisseau piloté au doigt, pause, arrière-plan, téléphone couché, « Abandonner ») puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevnova` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Commandes

| | Clavier | Manette | Tactile |
|---|---|---|---|
| Bouger | Flèches, ZQSD ou WASD | Stick ou croix | Glisser n'importe où (déplacement relatif, le doigt ne cache jamais le vaisseau) |
| Précision (lent, tir resserré, cœur visible) | Maj | LB / RB / X | Bouton PRÉCIS |
| Nova | X, C ou Espace | A / B | Bouton NOVA |
| Pause / reprendre | Échap ou P | Start | Bouton ❚❚ |
| Menus et dialogues | Flèches, Entrée, Échap (Tab pour le bouton pause) | Croix, A valide / fait avancer, B revient, Start passe le dialogue | Toucher |

Le tir est automatique.

**Accessibilité** : tous les écrans se pilotent au clavier, à la manette et au doigt (zones de toucher d'au moins 44 px). Les lecteurs d'écran reçoivent le titre de chaque écran et chaque réplique de dialogue en entier (région `aria-live`) ; interrupteurs, choix de vaisseau, d'amélioration et de difficulté annoncent leur état (`aria-pressed`). Dans le hangar, le focus reste sur le bouton choisi.

## Technique

- **TypeScript strict**, modules séparés par responsabilité (`core`, `data`, `sim`, `render`, `audio`, `input`, `ui`, `save`, `meta`, `game`). ESLint interdit les fichiers de plus de 400 lignes.
- **Simulation déterministe** à pas fixe (60 Hz), sans aucune dépendance au DOM : même graine + mêmes commandes = même partie.
- **Rejeu déterministe** (`src/sim/replay.ts`) : chaque partie enregistre ses commandes (7 octets par image, quantifiées avant d'être jouées) ; rejouées sur la même graine, elles redonnent exactement la même partie, vérifiée par une empreinte FNV-1a de tout l'état. `window.__kevnova.replay()` renvoie le rejeu de la partie en cours ; le bouton « Revoir la partie » s'en sert. Cinq **parties de référence** (`tests/fixtures/rejeux-reference.json.gz`) sont rejouées à chaque CI : si l'équilibrage ou un motif change, même involontairement, le test le signale (régénération volontaire : `npm run rejeux:reference`).
- **Pilote automatique** (`src/sim/bot.ts`) qui prédit les balles et choisit la manœuvre la plus sûre. Il joue toute la campagne dans les tests.
- **Perf mobile** : aucune allocation dans la boucle chaude (balles en tableaux typés, objets, tirs, ennemis et tous les événements recyclés, salves mémorisées, HUD sans chaîne reconstruite, caches de sprites sans clé construite par appel), mesuré par un test qui compte les octets alloués par image dans V8 et par un profil mémoire du rendu dans Chromium (~10 Ko/image pendant un boss, surtout des nombres à virgule passés au canvas), canvas plafonné à 2× le devicePixelRatio, pause automatique et son coupé quand l'onglet est caché (le séquenceur ne rattrape jamais d'un coup les notes manquées), pause quand le téléphone passe en paysage (la consigne « Tourne ton téléphone » cache alors le terrain), sprites pré-réduits à la taille d'écran, balles allongées pré-tournées (32 orientations), HUD dessiné dans le canvas, résolution adaptative si l'appareil passe sous 60 i/s.
- **Sauvegarde versionnée et robuste** : enveloppe avec empreinte FNV-1a, copie de secours automatique, migrations (v1 → v2 → v3), réparation des champs invalides, refus des versions futures, aucun plantage si le stockage est plein ou interdit.
- **Audio 100 % synthétisé** (Web Audio) : effets et musiques générées par séquenceur, aucun fichier audio.
- **Illustrations** peintes générées avec Codex à partir d'un ADN de style verrouillé (`art/ecrire_prompts.py`), converties en WebP (`tools/assets.py`).

## Tests

```bash
npm ci
npm run check   # types + lint + tests unitaires avec couverture + build + bout en bout
PW_PORT=5741 npm run e2e   # bout en bout sur un autre port (machine partagée)
```

- **Tests unitaires (Vitest)** : RNG, motifs de tir (identiques au bit près pour une graine), hitbox et frôlement au pixel près, score et Nova, toutes les phases des 5 boss, apparition de chaque ennemi prévu, réserves d'ennemis et d'événements, parties de référence, rejeu (le bot joue chaque secteur en enregistrant, le rejeu sans bot le termine à l'identique), **allocations par image** (sonde V8 + garde statique : ni `new`, ni closure, ni tableau temporaire dans les fonctions appelées à chaque image), trajectoires, combat, frôlement, boss et phases, objets, sauvegarde (corruption, secours, migrations), hangar et progression, données du jeu, budget de performance, et **la campagne complète jouée par le bot** (3 vaisseaux × 5 secteurs × 2 difficultés).
- **Tests de bout en bout (Playwright)** : le bot finit les 5 secteurs dans un vrai navigateur jusqu'à l'écran de fin, une partie jouée dans Chromium se rejoue dans Node avec la même empreinte, « Revoir la partie » (même empreinte, sauvegarde inchangée, pause, défaite, mobile), octets alloués par image par le rendu, stockage interdit et sauvegarde corrompue, boutons tactiles réels (Nova, Précis, pause), pause en arrière-plan, pause au passage en paysage, son coupé onglet caché, DPR plafonné, clavier et pause, hangar et sauvegarde après rechargement, réglages, cadence pendant un boss, glisser tactile et bouton Nova sur téléphone.
- **Grille top 10** (`e2e/grille-mobile.spec.ts` sur Pixel 7, `e2e/grille.spec.ts` au clavier) : bouton principal d'au moins 240 × 52 px centré entre 72 et 79 % de la hauteur, deux touchers avant de jouer, premier glisser guidé en moins de 10 s (la main ne prend aucun toucher et ne revient pas), contrastes d'au moins 4,5:1, cibles d'au moins 44 px, résultats en file. Tests unitaires `tests/guide.test.ts`, `tests/praise.test.ts` et `tests/palette.test.ts` (contrastes et simulation de daltonisme, ΔE ≥ 10 entre or, magenta et cyan).
- **Captures de référence** de l'interface (8 écrans × bureau et Pixel 7, `e2e/captures/`, canvas caché) : après un changement visuel voulu, `npx playwright test captures --update-snapshots` puis relire les images.
- **Clavier, manette et lecteurs d'écran** (`e2e/clavier-manette.spec.ts`, fausse manette injectée) et **zones de toucher** mesurées sur Pixel 7.
- **Perf mobile mesurée** (`e2e/perf-mobile.spec.ts`) : Pixel 7 émulé, processeur ralenti ×4, boss final à vitesse réelle : calcul JavaScript médian ~1 à 4 ms par image, résolution adaptative déclenchée. (Le Chromium des tests dessine le canvas en logiciel : la cadence y est bien plus basse que sur un vrai téléphone.)
- **CI GitHub Actions** bloquante : rien n'est publié sur GitHub Pages si une étape échoue.

Options d'URL pour les démos et les tests : `?bot=1` (pilote automatique), `?speed=8` (accéléré), `?stage=forge` (secteur direct), `?seed=42`, `?fresh=1` (partie neuve).

## À décider par Kevin

Repérés pendant les tests, laissés tels quels parce que ce sont des choix de jeu ou d'interface :

- **Positions arrondies au pixel** pour le dessin (net mais plus saccadé) ou non (actuel, plus fluide).
- **Partager une partie par code** (le rejeu existe déjà, il manque l'écran pour l'exporter et l'importer).
- **Aide des touches dans la pause** sur téléphone : elle montre le clavier, inutile au doigt.
- **Score de campagne** : il n'est pas sauvegardé ; recharger la page en cours de campagne le remet à zéro.
- **Intro puis briefing** : au premier lancement, l'introduction et le briefing du secteur 1 forment un seul dialogue (un « Passer » saute les deux), sans passer par le hangar. Les textes n'ont pas changé ; les raccourcir ou déplacer l'intro après le premier geste reste un choix de Kevin.
- **Hangar sur petit téléphone** (375 × 667 et moins) : l'écran défile, le bouton « Décoller » est sous la ligne de flottaison. Le compacter changerait la mise en page.
- **Téléphone en paysage** : le jeu demande de tourner le téléphone (portrait seulement) ; un vrai mode paysage serait une autre mise en page.

---
Kevin Creations
