// Ajuda curta, aparência do site, uso sem internet e atalhos do teclado.
import { useState } from 'react';
import { Escolha } from '../comum/campos.tsx';
import { Icone } from '../comum/Icone.tsx';
import { voltar } from '../comum/rota.ts';
import { mudarTema, type Tema, useTema } from '../comum/tema.ts';
import { atualizarSite, useSemInternet } from '../semInternet/ligar.ts';

const TEMAS: readonly (readonly [Tema, string])[] = [
  ['auto', 'Do aparelho'],
  ['claro', 'Clara'],
  ['escuro', 'Escura'],
];

const PASSOS: readonly (readonly [string, string])[] = [
  ['Comece pela base', 'Cômodo, via ou veículo prontos, ou a foto da planta. Digite as medidas que você tirou no local.'],
  ['Coloque os objetos', 'Em Símbolos, escolha a figura. Arraste para o lugar, puxe a alça para girar e use as ações para mudar posição, cor ou etiqueta.'],
  ['Marque os vestígios', 'Os números seguem a ordem e a legenda se escreve sozinha. Em Amarrar, digite as distâncias e o vestígio vai para o lugar.'],
  ['Exporte', 'Copie a imagem, salve em PNG ou gere o PDF em A4. No Word, a imagem tem 16 cm de largura.'],
];

const ATALHOS: readonly (readonly [string, string])[] = [
  ['Ctrl + Z', 'desfazer'],
  ['Ctrl + Y', 'refazer'],
  ['Ctrl + D', 'duplicar'],
  ['Ctrl + S', 'salvar agora'],
  ['Delete', 'excluir'],
  ['Setas', 'mover um pouco; com Shift, dez vezes mais'],
  ['Esc', 'largar a ferramenta'],
  ['V', 'selecionar'],
  ['S', 'símbolos'],
  ['M', 'medida'],
  ['P', 'parede'],
  ['L', 'linha'],
  ['T', 'texto'],
  ['G', 'grade'],
  ['0', 'ver o desenho inteiro'],
];

export function Ajuda() {
  const tema = useTema();
  const semInternet = useSemInternet((s) => s.pronto);
  const [atualizando, setAtualizando] = useState(false);
  return (
    <div className="tela">
      <header className="topo">
        <button className="so-icone" aria-label="Voltar" onClick={() => voltar('/')}>
          <Icone nome="voltar" />
        </button>
        <h1>Ajuda e aparência</h1>
      </header>
      <div className="coluna ajuda-do-site">
        <Escolha rotulo="Aparência" opcoes={TEMAS} valor={tema} aoMudar={mudarTema} />
        <section className="arquivo">
          <h2>Como fazer um croqui</h2>
          <ol>
            {PASSOS.map(([titulo, texto]) => (
              <li key={titulo}>
                <b>{titulo}.</b> {texto}
              </li>
            ))}
          </ol>
        </section>
        <section className="arquivo">
          <h2>Medidas</h2>
          <ul>
            <li>
              <b>4,20 m</b>: medida no local e digitada por você.
            </li>
            <li>
              <b>4,20 m*</b>: digitada, mas vinda de planta, fabricante ou terceiro. A fonte sai no rodapé.
            </li>
            <li>
              <b>
                <i>≈ 4,20 m</i>
              </b>
              : calculada pelo desenho, em linha tracejada. Só aparece no croqui com escala.
            </li>
          </ul>
        </section>
        <section className="arquivo">
          <h2>Seus croquis</h2>
          <p>Ficam só neste aparelho: não há cadastro nem servidor. O arquivo .croqui guarda uma cópia e serve para levar o croqui a outro aparelho ou a outro Perito.</p>
        </section>
        <section className="arquivo">
          <h2>Uso sem internet</h2>
          <p>{semInternet ? 'Pronto: o site abre neste aparelho mesmo sem sinal.' : 'Abra o site uma vez com internet e espere alguns segundos. Depois ele abre sem sinal.'}</p>
          <button
            className="secundario"
            disabled={atualizando}
            onClick={() => {
              setAtualizando(true);
              void atualizarSite();
            }}
          >
            <Icone nome="refazer" /> Atualizar o site
          </button>
        </section>
        <section className="arquivo so-computador">
          <h2>Atalhos do teclado</h2>
          <dl>
            {ATALHOS.map(([tecla, oQue]) => (
              <div key={tecla}>
                <dt>
                  <kbd>{tecla}</kbd>
                </dt>
                <dd>{oQue}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="nota">Versão {__VERSAO__}. Código aberto, com símbolos próprios.</p>
      </div>
    </div>
  );
}
