import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta: a API serve o build do site (como em produção) e o
 * navegador percorre os fluxos principais. Precisam do banco com o seed
 * (`npm run db:reset -w @pf/api`) e do build (`npm run build`).
 *
 *   npm run e2e
 *
 * Com E2E_BASE_URL, usa um servidor já no ar em vez de subir um; com
 * PW_CHROME_PATH, usa o Chrome instalado. `e2e/mundo.spec.ts` só roda com
 * E2E_WORLD=1, depois de `npm run e2e:seed-world -w @pf/api` (dados de teste).
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3333';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    launchOptions: {
      // Chrome instalado na máquina, em vez do baixado pelo Playwright (opcional)
      executablePath: process.env.PW_CHROME_PATH || undefined,
      // WebGL por software: o globo funciona em máquinas sem placa de vídeo (CI)
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  projects: [
    {
      name: 'computador',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testIgnore: /acessibilidade/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'npm run start -w @pf/api',
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          WEB_DIST: resolve('apps/web/dist'),
          REPLAY_AUTOPLAY: 'false',
          LIVE_PROVIDER: '',
        },
      },
});
