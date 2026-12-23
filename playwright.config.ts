import { defineConfig, devices } from '@playwright/test';

const celular = devices['iPhone 14'];
const computador = { viewport: { width: 1280, height: 760 } };

export default defineConfig({
  testDir: 'testes/e2e',
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  expect: { timeout: 6000 },
  use: { baseURL: 'http://localhost:4173', locale: 'pt-BR', timezoneId: 'America/Bahia', actionTimeout: 8000, trace: 'off' },
  projects: [
    { name: 'celular', use: { ...celular, browserName: 'chromium' } },
    { name: 'computador', use: { ...devices['Desktop Chrome'], ...computador } },
    // O motor do Safari só existe no GitHub Actions.
    ...(process.env.CI
      ? [
          { name: 'iphone', use: { ...celular } },
          { name: 'safari', use: { ...devices['Desktop Safari'], ...computador } },
        ]
      : []),
  ],
  // Testa o site como ele é publicado, com a política de segurança ligada.
  webServer: {
    command: 'npx vite build --logLevel warn && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
