// O site pronto no Chrome e no Edge do Windows. NAVEGADOR escolhe qual; sem ele, é um ensaio no Chromium.
import { defineConfig } from '@playwright/test';
import base from '../../playwright.config.ts';

const channel = process.env.NAVEGADOR;
const navegador = { browserName: 'chromium', ...(channel ? { channel } : {}) } as const;
// O que sobra para a página, tirando as abas e a barra de tarefas.
const telas = {
  // Notebook simples, 1366x768.
  notebook: { viewport: { width: 1366, height: 633 }, deviceScaleFactor: 1 },
  // Full HD com a ampliação que o Windows sugere em notebook, 125% ou 150%.
  'full-hd-125': { viewport: { width: 1536, height: 730 }, deviceScaleFactor: 1.25 },
  'full-hd-150': { viewport: { width: 1280, height: 585 }, deviceScaleFactor: 1.5 },
};

export default defineConfig({
  ...base,
  testDir: '..',
  outputDir: '../../test-results',
  projects: [
    ...Object.entries(telas).map(([name, tela]) => ({ name, testMatch: 'e2e/*.spec.ts', use: { ...navegador, ...tela } })),
    // Com janela de verdade e um de cada vez: a área de transferência do Windows é uma só.
    ...Object.entries(telas).map(([name, tela]) => ({
      name: `janela-${name}`,
      testMatch: 'windows/*.spec.ts',
      workers: 1,
      use: { ...navegador, ...tela, headless: process.platform !== 'win32' },
    })),
  ],
  webServer: { ...base.webServer!, cwd: '../..' },
} as Parameters<typeof defineConfig>[0]);
