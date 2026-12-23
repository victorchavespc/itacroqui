import { execSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// A versão aparece no rodapé da tela inicial, para saber no celular qual publicação está no ar.
function versao(): string {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'local';
  }
}

export default defineConfig({
  // Caminho relativo: funciona no GitHub Pages (/itacroqui/) e em qualquer pasta.
  base: './',
  plugins: [react()],
  define: { __VERSAO__: JSON.stringify(versao()) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['testes/unidade/**/*.test.ts'], environment: 'node' },
});
