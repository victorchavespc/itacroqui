// Barra de ferramentas. Com algo selecionado, dá lugar ao que se pode fazer com ele. Nunca passa de 8 botões.
import { Icone, type NomeDoIcone } from '../comum/Icone.tsx';
import type { Elemento } from '../dominio/tipos.ts';
import {
  abrirAmarracao,
  abrirPainel,
  agrupar,
  colocarTexto,
  desagrupar,
  duplicar,
  excluir,
  girar,
  pronto,
  selecionados,
  selecionarComodo,
  travar,
  usarFerramenta,
  virarAbertura,
} from './acoes.ts';
import { type EstadoDoEditor, mudar, useEditor } from './estado.ts';

interface Botao {
  icone: NomeDoIcone;
  nome: string;
  fazer: () => void;
  aceso?: boolean;
}

function ferramentas(e: EstadoDoEditor, larga: boolean): Botao[] {
  const { ferramenta, painel } = e;
  const desenhando = !['selecionar', 'medida', 'ponto-fixo', 'calibrar'].includes(ferramenta) && !(ferramenta === 'parede' && e.croqui?.tipo !== 'via' && e.croqui?.tipo !== 'veiculo');
  const tipo = e.croqui?.tipo;
  // Cada tipo de croqui tem à mão o que mais usa; o resto fica em Mais.
  const propria: Botao =
    tipo === 'via'
      ? { icone: 'ponto-fixo', nome: 'Ponto fixo', fazer: () => usarFerramenta('ponto-fixo'), aceso: ferramenta === 'ponto-fixo' }
      : { icone: 'parede', nome: 'Parede', fazer: () => usarFerramenta('parede'), aceso: ferramenta === 'parede' };
  const texto: Botao = { icone: 'texto', nome: 'Texto', fazer: () => colocarTexto() };
  const lista: Botao[] = [
    { icone: 'selecionar', nome: 'Selecionar', fazer: pronto, aceso: ferramenta === 'selecionar' && (painel === null || painel === 'lista' || painel === 'camadas') },
    ...(tipo === 'via' || tipo === 'veiculo' ? [] : [propria]),
    { icone: 'simbolos', nome: 'Símbolos', fazer: () => abrirPainel('simbolos'), aceso: painel === 'simbolos' },
    { icone: 'vestigio', nome: 'Vestígio', fazer: () => abrirPainel('vestigio'), aceso: painel === 'vestigio' },
    { icone: 'medida', nome: 'Medida', fazer: () => usarFerramenta('medida'), aceso: ferramenta === 'medida' },
    ...(tipo === 'via' ? [propria] : tipo === 'veiculo' ? [texto] : []),
  ];
  if (larga) {
    if (tipo !== 'veiculo') lista.push(texto);
    lista.push({ icone: 'desenho', nome: 'Desenho', fazer: () => abrirPainel('desenho'), aceso: desenhando || painel === 'desenho' });
  }
  const noMais = painel === 'mais' || painel === 'calibrar' || ferramenta === 'calibrar' || (ferramenta === 'ponto-fixo' && tipo !== 'via') || painel === 'escala' || painel === 'comodo' || painel === 'grade' || painel === 'girar' || painel === 'dados' || (!larga && (desenhando || painel === 'desenho'));
  lista.push({ icone: 'mais', nome: 'Mais', fazer: () => abrirPainel('mais'), aceso: noMais });
  return lista;
}

const editar: Botao = { icone: 'desenho', nome: 'Editar', fazer: () => mudar({ painel: 'editar' }) };
const fim: Botao = { icone: 'pronto', nome: 'Pronto', fazer: pronto, aceso: true };

function acoes(escolhidos: readonly Elemento[], larga: boolean): Botao[] {
  const travados = escolhidos.every((e) => e.travado);
  const trava: Botao = { icone: travados ? 'destravar' : 'travar', nome: travados ? 'Destravar' : 'Travar', fazer: travar };
  const apaga: Botao = { icone: 'excluir', nome: 'Excluir', fazer: () => excluir() };
  const gira: Botao = { icone: 'girar', nome: 'Girar', fazer: () => girar() };
  const copia: Botao = { icone: 'duplicar', nome: 'Duplicar', fazer: duplicar };
  // No computador o formulário já está aberto ao lado.
  const inicio = larga ? [] : [editar];

  if (escolhidos.length > 1) {
    const juntos = escolhidos[0]!.grupo !== undefined && escolhidos.every((e) => e.grupo === escolhidos[0]!.grupo);
    const grupo: Botao = juntos ? { icone: 'desagrupar', nome: 'Separar', fazer: desagrupar } : { icone: 'agrupar', nome: 'Agrupar', fazer: agrupar };
    return travados ? [trava, fim] : [gira, copia, grupo, trava, apaga, fim];
  }
  const e = escolhidos[0]!;
  if (e.travado) return [trava, fim];
  switch (e.tipo) {
    case 'parede':
      return [...inicio, { icone: 'comodo', nome: 'Cômodo', fazer: selecionarComodo }, copia, trava, apaga, fim];
    case 'abertura':
      return [...inicio, { icone: 'virar', nome: 'Virar', fazer: virarAbertura }, copia, trava, apaga, fim];
    case 'cota':
    case 'referencia':
      return [...inicio, trava, apaga, fim];
    case 'vestigio': {
      const amarra: Botao = { icone: 'amarrar', nome: 'Amarrar', fazer: () => abrirAmarracao(e.id) };
      // Só o número não tem lado para girar. No celular, travar o que tem desenho fica no formulário.
      if (e.simbolo === null) return [...inicio, amarra, copia, trava, apaga, fim];
      return [...inicio, amarra, gira, copia, ...(larga ? [trava] : []), apaga, fim];
    }
    case 'norte':
    case 'imagem':
      return [...inicio, gira, trava, apaga, fim];
    default:
      return [...inicio, gira, copia, trava, apaga, fim];
  }
}

export function Barra({ larga }: { larga: boolean }) {
  const estado = useEditor();
  const escolhidos = selecionados(estado);
  const comSelecao = escolhidos.length > 0 && estado.ferramenta === 'selecionar' && !(estado.varios && escolhidos.length < 2);
  const botoes = comSelecao ? acoes(escolhidos, larga) : ferramentas(estado, larga);
  return (
    <div className={larga ? 'barra em-pe' : 'barra'} role="toolbar" aria-label={comSelecao ? 'O que fazer com a seleção' : 'Ferramentas'}>
      {botoes.map((b) => (
        <button key={b.nome} className={b.aceso ? 'aceso' : undefined} aria-pressed={comSelecao ? undefined : (b.aceso ?? false)} onClick={b.fazer}>
          <Icone nome={b.icone} />
          {b.nome}
        </button>
      ))}
    </div>
  );
}
