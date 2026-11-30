import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.PW_CHROMIUM || undefined;
/**
 * Sous Linux, Chromium arrondit la largeur des lettres selon le réglage de lissage de la machine (fontconfig) :
 * d'une machine à l'autre les textes changent de largeur et les captures de référence divergent (CI : retours
 * à la ligne différents dans le hangar). Sans ce lissage, les métriques ne dépendent plus de la machine.
 */
const args = ['--font-render-hinting=none'];
/** Port du serveur de prévisualisation (PW_PORT pour éviter les collisions sur une machine partagée). */
const port = Number(process.env.PW_PORT) || 4173;

export default defineConfig({
  testDir: 'e2e',
  // Captures de référence sans suffixe de plateforme (Linux en local comme en CI).
  snapshotPathTemplate: '{testDir}/captures/{projectName}/{arg}{ext}',
  // Petite tolérance : l'anticrénelage des polices varie d'une version de Chromium à l'autre.
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.2 } },
  timeout: 240_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'off',
    launchOptions: { executablePath, args },
  },
  projects: [
    { name: 'bureau', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, launchOptions: { executablePath, args } }, testIgnore: /mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: { executablePath, args } }, testMatch: /mobile/ },
  ],
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    // Machine partagée : jamais le serveur d'un autre projet resté sur le port (waitState vérifie aussi window.__kevnova).
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
