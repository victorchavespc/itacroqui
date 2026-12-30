import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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

// Marca desta publicação. A página e a cópia para uso sem internet precisam ter a mesma.
const MARCA = `${versao()}-${Date.now().toString(36)}`;

const semInternet: Plugin = {
  name: 'uso-sem-internet',
  apply: 'build',
  writeBundle({ dir }) {
    const arquivos = readdirSync(dir!, { recursive: true, encoding: 'utf8' })
      .map((a) => a.replaceAll('\\', '/'))
      // A letra em .woff é só para navegador antigo demais para o site.
      .filter((a) => statSync(join(dir!, a)).isFile() && a !== 'sw.js' && !a.endsWith('.woff'))
      .sort();
    const modelo = readFileSync('src/semInternet/sw.js', 'utf8');
    writeFileSync(
      join(dir!, 'sw.js'),
      modelo.replace('__ARQUIVOS__', JSON.stringify(arquivos.map((a) => `./${a}`))).replace('__MARCA__', MARCA),
    );
  },
};

export default defineConfig({
  // Caminho relativo: funciona no GitHub Pages (/itacroqui/) e em qualquer pasta.
  base: './',
  plugins: [react(), politica, semInternet],
  define: { __VERSAO__: JSON.stringify(versao()), __MARCA__: JSON.stringify(MARCA) },
  // iPhone com iOS 15.4 em diante.
  build: { target: ['safari15.4', 'chrome100', 'firefox100'], chunkSizeWarningLimit: 1300 },
  test: { include: ['testes/unidade/**/*.test.ts'], environment: 'node' },
});
