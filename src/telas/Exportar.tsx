// Conferir a imagem e levar para o Word.
import { useEffect, useRef, useState } from 'react';
import { avisar } from '../comum/avisos.ts';
import { CampoTexto, Escolha, Interruptor } from '../comum/campos.tsx';
import { FolhaPronta } from '../comum/FolhaPronta.tsx';
import { FormDados } from '../comum/FormDados.tsx';
import { Icone } from '../comum/Icone.tsx';
import { ir, voltar } from '../comum/rota.ts';
import { temVestigio } from '../desenho/rodape.ts';
import { dadosPreenchidos } from '../dominio/dados.ts';
import { temEscala } from '../dominio/medidas.ts';
import { TITULOS, tabelaDeVestigios, tabelaEmHtml, tabelaEmTexto } from '../dominio/tabela.ts';
import { type Croqui, doTipo, type EstiloDaImagem } from '../dominio/tipos.ts';
import { apararFolha, gravar, mudar, useEditor } from '../editor/estado.ts';
import { salvarAgora } from '../editor/salvamento.ts';
import { compartilhar, copiarImagem, copiarTabela, nomeDeArquivo, podeCompartilhar, podeCopiarImagem } from '../exportacao/entrega.ts';
import { gerarPdf } from '../exportacao/pdf.ts';
import { gerarPng } from '../exportacao/png.ts';
import { salvarArquivo, salvarBackup } from './arquivos.ts';

/**
 * Deixa a imagem pronta enquanto a pessoa confere. O iPhone só aceita copiar e compartilhar no instante do
 * toque; esperar a imagem ficar pronta depois dele seria tarde.
 */
function usePng(croqui: Croqui, alta: boolean): () => Promise<Blob> {
  const pronta = useRef<{ croqui: Croqui; alta: boolean; png: Promise<Blob> } | null>(null);
  const pegar = () => {
    if (pronta.current?.croqui !== croqui || pronta.current.alta !== alta) {
      const png = gerarPng(croqui, { alta });
      png.catch(() => (pronta.current = null));
      pronta.current = { croqui, alta, png };
    }
    return pronta.current.png;
  };
  useEffect(() => {
    const espera = setTimeout(pegar, 350);
    return () => clearTimeout(espera);
  }, [croqui, alta]);
  return pegar;
}

const ESTILOS: readonly (readonly [EstiloDaImagem, string])[] = [
  ['tecnico', 'Técnico'],
  ['realista', 'Realista'],
  ['mao', 'À mão'],
];

/** Nº, descrição e amarração, prontos para colar no laudo. */
function Tabela({ croqui }: { croqui: Croqui }) {
  const tabela = tabelaDeVestigios(croqui);
  const copiar = () =>
    copiarTabela(tabelaEmHtml(tabela), tabelaEmTexto(tabela)).then(
      () => avisar({ texto: 'Tabela copiada. Cole no Word.' }),
      (erro: unknown) => {
        console.error(erro);
        avisar({ texto: 'Este navegador não deixou copiar a tabela.', erro: true });
      },
    );
  return (
    <section className="arquivo">
      <h2>Tabela de vestígios</h2>
      <div className="tabela">
        <table>
          <thead>
            <tr>
              {TITULOS.map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tabela.linhas.map((l) => (
              <tr key={l.numero}>
                <td>{l.numero}</td>
                <td>{l.descricao}</td>
                <td>{l.amarracao}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {tabela.notas.map((n) => (
        <p key={n} className="nota">
          {n}
        </p>
      ))}
      <button className="secundario" onClick={copiar}>
        <Icone nome="tabela" /> Copiar tabela
      </button>
    </section>
  );
}

export function Exportar() {
  const croqui = useEditor((s) => s.croqui)!;
  const [alta, setAlta] = useState(false);
  const png = usePng(croqui, alta);
  const [ocupado, setOcupado] = useState(false);
  useEffect(apararFolha, []);

  const { saida } = croqui;
  const mudarSaida = (campos: Partial<Croqui['saida']>) => gravar({ ...croqui, saida: { ...saida, ...campos } });
  const nome = nomeDeArquivo(croqui.titulo, 'png');
  const copia = podeCopiarImagem();
  const temAmarracao = doTipo(croqui.elementos, 'vestigio').some((v) => v.amarracao);

  const fazer = (acao: () => Promise<unknown>, falha: string) => async () => {
    setOcupado(true);
    try {
      await acao();
    } catch (erro) {
      console.error(erro);
      avisar({ texto: falha, erro: true });
    }
    setOcupado(false);
  };
  const copiar = fazer(async () => {
    await copiarImagem(png());
    avisar({ texto: 'Imagem copiada. Cole no Word e confira a largura: 16 cm.' });
  }, 'Este navegador não deixou copiar a imagem. Use Salvar PNG.');
  const salvar = fazer(async () => salvarArquivo(await png(), nome), 'Não consegui gerar a imagem. Tente de novo.');
  const salvarPdf = fazer(async () => salvarArquivo(await gerarPdf(croqui), nomeDeArquivo(croqui.titulo, 'pdf')), 'Não consegui gerar o PDF. Tente de novo.');
  const enviar = fazer(async () => compartilhar(await png(), nome), 'Não consegui compartilhar. Use Salvar PNG.');
  const guardar = fazer(async () => {
    await salvarAgora();
    await salvarBackup([croqui.id]);
  }, 'Não consegui salvar o arquivo. Tente de novo.');

  return (
    <div className="tela">
      <header className="topo">
        <button className="so-icone" aria-label="Voltar ao desenho" onClick={() => voltar(`/croqui/${croqui.id}`)}>
          <Icone nome="voltar" />
        </button>
        <h1>Exportar</h1>
      </header>
      <div className="coluna exportar">
        <div className="previa">
          <FolhaPronta croqui={croqui} descricao={`Imagem do croqui: ${croqui.titulo}`} />
        </div>
        <div className="opcoes">
          {!temEscala(croqui) && (
            <div className="caixa">
              <Icone nome="escala" />
              <div>
                <p>Sai com o aviso “Croqui ilustrativo, sem escala”.</p>
                <button
                  className="discreto"
                  onClick={() => {
                    mudar({ painel: 'escala' });
                    voltar(`/croqui/${croqui.id}`);
                  }}
                >
                  Ver o que falta para ter escala
                </button>
              </div>
            </div>
          )}
          <Escolha rotulo="Estilo da imagem" opcoes={ESTILOS} valor={saida.estilo} aoMudar={(estilo) => mudarSaida({ estilo })} />
          <div className="botoes-de-saida">
            {copia && (
              <button className="principal" disabled={ocupado} onClick={copiar}>
                <Icone nome="duplicar" /> Copiar imagem
              </button>
            )}
            <button className={copia ? 'secundario' : 'principal'} disabled={ocupado} onClick={salvar}>
              <Icone nome="salvar" /> Salvar PNG
            </button>
            <button className="secundario" disabled={ocupado} onClick={salvarPdf}>
              <Icone nome="pdf" /> Salvar PDF
            </button>
            {podeCompartilhar('image/png', nome) && (
              <button className="secundario" disabled={ocupado} onClick={enviar}>
                <Icone nome="compartilhar" /> Compartilhar
              </button>
            )}
          </div>
          <p className="nota">O arquivo PNG entra no Word com 16 cm de largura e 300 dpi. A imagem colada pode entrar em outro tamanho: ajuste para 16 cm.</p>
          <CampoTexto rotulo="Título" valor={croqui.titulo} semQuebra aoMudar={(titulo) => gravar({ ...croqui, titulo: titulo.trim() })} />
          <div>
            <Interruptor rotulo="Título na imagem" ligado={saida.titulo} aoMudar={(titulo) => mudarSaida({ titulo })} />
            {temVestigio(croqui) && <Interruptor rotulo="Legenda na imagem" ligado={saida.legenda} aoMudar={(legenda) => mudarSaida({ legenda })} />}
            {temAmarracao && <Interruptor rotulo="Linhas da amarração" ligado={saida.amarracao} aoMudar={(amarracao) => mudarSaida({ amarracao })} />}
            <Interruptor rotulo="Preto e branco" ligado={saida.pretoBranco} aoMudar={(pretoBranco) => mudarSaida({ pretoBranco })} />
            <Interruptor rotulo="Quadriculado" ligado={saida.grade} aoMudar={(grade) => mudarSaida({ grade })} />
            <Interruptor rotulo="Fundo transparente" detalhe="Só no PNG" ligado={saida.transparente} aoMudar={(transparente) => mudarSaida({ transparente })} />
            <Interruptor rotulo="Alta definição" detalhe="Arquivo maior, para ampliar ou imprimir em banner" ligado={alta} aoMudar={setAlta} />
          </div>
          <details className="arquivo" open={dadosPreenchidos(croqui.dados).length > 0 || undefined}>
            <summary>Dados do caso, para o PDF</summary>
            <p className="nota">Opcional. O que você preencher sai no alto da folha A4, junto com a tabela de vestígios. Fica só neste aparelho e no arquivo .croqui.</p>
            <FormDados dados={croqui.dados} aoMudar={(dados) => gravar({ ...croqui, dados })} />
          </details>
          {temVestigio(croqui) && <Tabela croqui={croqui} />}
          <section className="arquivo">
            <h2>Vista em 3D</h2>
            <p>Mostra o croqui de cima, de lado ou na altura dos olhos. É ilustrativa: as alturas não foram medidas.</p>
            <button className="secundario" onClick={() => ir(`/croqui/${croqui.id}/3d`)}>
              <Icone nome="cubo" /> Ver em 3D
            </button>
          </section>
          <section className="arquivo">
            <h2>Arquivo .croqui</h2>
            <p>Guarda o croqui para editar depois, em outro aparelho ou com outro Perito.</p>
            <button className="secundario" disabled={ocupado} onClick={guardar}>
              <Icone nome="pasta" /> Salvar arquivo .croqui
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
