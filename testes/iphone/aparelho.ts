// O aparelho onde o site é usado. No Mac do GitHub, um iPhone simulado pela Apple, tocado pela tela com o AXe
// (github.com/cameroncooke/AXe): o Safari não sabe que é um teste. Fora do Mac, um ensaio no Chromium.
import { execFile } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { setTimeout as esperar } from 'node:timers/promises';
import { promisify } from 'node:util';

export interface Lugar {
  x: number;
  y: number;
}
/** Lugares em pontos da tela do aparelho. */
export interface Aparelho {
  nome: string;
  abrir: (endereco: string) => Promise<void>;
  tocar: (p: Lugar) => Promise<void>;
  arrastar: (de: Lugar, ate: Lugar) => Promise<void>;
  pinca: (centro: Lugar, raio: number, escala: number) => Promise<void>;
  digitar: (texto: string) => Promise<void>;
  captura: (arquivo: string) => Promise<void>;
  aparencia: (qual: 'light' | 'dark') => Promise<void>;
  /** Tudo o que está escrito na tela, inclusive nos menus do aparelho. */
  escrito: () => Promise<string>;
  /** Fecha o navegador: a página some com tudo o que estiver aberto por cima dela. */
  fecharNavegador: () => Promise<void>;
  /** Passa para o próximo campo, como a tecla Tab de um teclado. */
  proximoCampo: () => Promise<void>;
  /** Gestos que a ferramenta largou no meio, até agora. */
  tropecos: () => number;
  /** Se a ferramenta de toque quebrou, desliga e liga o aparelho. Os croquis continuam nele. Diz se precisou. */
  consertar: () => Promise<boolean>;
  fechar: () => Promise<void>;
}

const rodar = async (programa: string, a: string[], prazo = 120_000): Promise<string> =>
  (await promisify(execFile)(programa, a, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: prazo })).stdout;
const xy = (p: Lugar) => [String(Math.round(p.x)), String(Math.round(p.y))] as const;

export async function iphone(modelo: string, sistema: string): Promise<Aparelho> {
  const simctl = (...a: string[]) => rodar('xcrun', ['simctl', ...a], 600_000);
  const { devices } = JSON.parse(await simctl('list', 'devices', 'available', '-j')) as { devices: Record<string, { name: string; udid: string }[]> };
  const lista = Object.entries(devices).flatMap(([chave, ds]) => {
    const versao = /iOS-(\d+)-(\d+)/.exec(chave)?.slice(1).join('.') ?? '';
    return ds.map((d) => ({ udid: d.udid, modelo: d.name, versao }));
  });
  const achado = lista.filter((d) => d.modelo === modelo && d.versao.startsWith(sistema)).pop();
  if (!achado) throw new Error(`Não há ${modelo} com iOS ${sistema}. Há: ${lista.map((d) => `${d.modelo} ${d.versao}`).join('; ')}`);
  const { udid } = achado;
  const axe = (...a: string[]) => rodar('axe', [...a, '--udid', udid]);
  /** Repete só quando o AXe garante que nada chegou à tela. Na dúvida segue: quem diz se o toque valeu é a página. */
  let [tropecos, gestos, recusas] = [0, 0, 0];
  let quebrou = false;
  const dedo = async (...a: string[]): Promise<void> => {
    gestos++;
    const comeco = Date.now();
    for (let vez = 1; ; vez++) {
      // Uma vez sim, outra não, pede o motivo detalhado da recusa.
      const detalhado = vez % 2 === 0;
      try {
        return void (await rodar('axe', [...(detalhado ? ['--output', 'json'] : []), ...a, '--udid', udid, ...(detalhado ? ['--verbose'] : [])], 40_000));
      } catch (e) {
        const { message = '', stdout = '', stderr = '' } = e as { message?: string; stdout?: string; stderr?: string };
        const motivo = `${stdout} ${stderr || message}`.replace(/\s+/g, ' ').trim();
        if (vez <= 4) console.log(`  AXe ${a[0]} (${vez}): ${motivo.slice(0, 700)}`);
        // Quando não sabe se o dedo saiu da tela, o AXe trava até alguém conferir e apagar esta anotação. Quem confere é
        // o próprio roteiro: a página registra cada toque.
        const trava = /delete (\/\S+\.quarantine\.json)/.exec(motivo)?.[1];
        if (trava) await rm(trava, { force: true });
        else if (/Some input may have been sent|"cleanup":"(uncertain|release)|"enqueuedEventCount":[1-9]/.test(motivo)) {
          tropecos++;
          return;
        }
        // Recusa sempre vem explicada: sem explicação nenhuma, o programa caiu ou não respondeu.
        // Recusa que não acaba também é defeito da ferramenta, e religar o aparelho resolve.
        if (/could not establish simulator input/i.test(motivo) || !`${stdout}${stderr}`.trim() || vez === 30 || Date.now() - comeco > 150_000) {
          quebrou = true;
          tropecos++;
          throw new Error(`a ferramenta de toque quebrou: ${motivo.slice(0, 300)}`, { cause: e });
        }
        recusas++;
        if (!trava && !detalhado && !/No input was sent|busy/i.test(motivo)) throw new Error(`AXe ${a[0]} (${vez} vezes): ${motivo.slice(0, 300)}`, { cause: e });
        // Logo em seguida a máquina ainda está quente, e o toque passa mais fácil.
        await esperar(vez < 6 ? 200 : 1500);
      }
    }
  };
  const ligar = async () => {
    await simctl('boot', udid).catch(() => '');
    await simctl('bootstatus', udid, '-b');
  };
  await ligar();
  // Português do Brasil, para o corretor e os menus serem os de quem usa, e o teclado na tela, que é o que tapa a página.
  for (const a of [
    ['-g', 'AppleLanguages', '-array', 'pt-BR'],
    ['-g', 'AppleLocale', '-string', 'pt_BR'],
    ['-g', 'AppleKeyboards', '-array', 'pt_BR@sw=QWERTY;hw=Automatic', 'emoji@sw=Emoji'],
    ['com.apple.Preferences', 'AutomaticMinimizationEnabled', '-bool', 'false'],
    ['com.apple.keyboard.preferences', 'DidShowContinuousPathIntroduction', '-bool', 'true'],
  ])
    await simctl('spawn', udid, 'defaults', 'write', ...a).catch((e: unknown) => console.log(`  ajuste ${a[1]} recusado: ${String(e).slice(0, 200)}`));
  await rodar('defaults', ['write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false']).catch(() => '');
  await simctl('shutdown', udid);
  await ligar();
  await rodar('open', ['-a', 'Simulator']).catch((e: unknown) => console.log(`  a janela do simulador não abriu: ${String(e).slice(0, 200)}`));
  return {
    nome: `${modelo}, iOS ${achado.versao}`,
    abrir: async (endereco) => {
      // O iPhone simulado recém-ligado passa minutos arrumando a casa e recusa pedidos.
      for (let vez = 1; ; vez++) {
        try {
          return void (await simctl('openurl', udid, endereco));
        } catch (e) {
          if (vez === 8) throw e;
          await esperar(5000);
        }
      }
    },
    tocar: (p) => dedo('tap', '-x', xy(p)[0], '-y', xy(p)[1]),
    arrastar: (de, para) => dedo('draw', xy(de).join(','), xy(para).join(','), '--duration', '1'),
    pinca: (c, raio, escala) => dedo('gesture', 'pinch', '-x', xy(c)[0], '-y', xy(c)[1], '--radius', String(raio), '--scale', String(escala)),
    digitar: (texto) => dedo('type', texto),
    captura: async (arquivo) => void (await simctl('io', udid, 'screenshot', arquivo)),
    aparencia: async (qual) => void (await simctl('ui', udid, 'appearance', qual)),
    escrito: () => axe('describe-ui'),
    fecharNavegador: async () => void (await simctl('terminate', udid, 'com.apple.mobilesafari')),
    proximoCampo: () => dedo('key', '43'),
    tropecos: () => tropecos,
    consertar: async () => {
      if (!quebrou) return false;
      console.log('  a ferramenta de toque quebrou: desligando e ligando o aparelho');
      await rodar('pkill', ['-x', 'axe']).catch(() => '');
      await simctl('shutdown', udid).catch(() => '');
      await ligar();
      await esperar(20_000);
      quebrou = false;
      return true;
    },
    fechar: async () => {
      console.log(`AXe: ${gestos} gestos, ${recusas} recusas, ${tropecos} largados no meio`);
      await simctl('shutdown', udid);
    },
  };
}

export async function ensaio(): Promise<Aparelho> {
  const { chromium, devices } = await import('@playwright/test');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ ...devices['iPhone SE (3rd gen)']!, deviceScaleFactor: 1, permissions: ['clipboard-write'] });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  const dedos = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: Lugar[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints.map((d, id) => ({ ...d, id })) });
  const mover = async (quadros: Lugar[][]) => {
    await dedos('touchStart', ...quadros[0]!);
    for (const q of quadros.slice(1)) await dedos('touchMove', ...q);
    await dedos('touchEnd');
  };
  const passos = Array.from({ length: 13 }, (_, i) => i / 12);
  return {
    nome: 'ensaio no Chromium',
    abrir: async (endereco) => void (await p.goto(endereco)),
    tocar: (l) => p.touchscreen.tap(Math.round(l.x), Math.round(l.y)),
    arrastar: (de, ate) => mover(passos.map((t) => [{ x: de.x + (ate.x - de.x) * t, y: de.y + (ate.y - de.y) * t }])),
    pinca: (m, raio, escala) => mover(passos.map((t) => [-1, 1].map((s) => ({ x: m.x + s * raio * (1 + (escala - 1) * t), y: m.y })))),
    digitar: (texto) => p.keyboard.type(texto),
    captura: async (path) => void (await p.screenshot({ path })),
    aparencia: (colorScheme) => p.emulateMedia({ colorScheme }),
    escrito: () => p.locator('body').innerText(),
    fecharNavegador: async () => void (await p.goto('about:blank')),
    proximoCampo: () => p.keyboard.press('Tab'),
    tropecos: () => 0,
    consertar: async () => false,
    fechar: () => b.close(),
  };
}
