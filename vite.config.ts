import { execSync } from 'node:child_process';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

// A versão aparece no rodapé da tela inicial, para saber no celular qual publicação está no ar.
function versao(): string {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'local';
  }
}

// O próprio navegador impede que qualquer dado saia para outro endereço ou que algo de fora seja carregado.
const POLITICA = [
  "default-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const politica: Plugin = {
  name: 'politica-de-seguranca',
  // Só no site publicado: em desenvolvimento o Vite precisa de um script embutido na página.
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLITICA }, injectTo: 'head-prepend' }],
};

export default defineConfig({
  // Caminho relativo: funciona no GitHub Pages (/itacroqui/) e em qualquer pasta.
  base: './',
  plugins: [react(), politica],
  define: { __VERSAO__: JSON.stringify(versao()) },
  // iPhone com iOS 15.4 em diante.
  build: { target: ['safari15.4', 'chrome100', 'firefox100'], chunkSizeWarningLimit: 900 },
  test: { include: ['testes/unidade/**/*.test.ts'], environment: 'node' },
});
