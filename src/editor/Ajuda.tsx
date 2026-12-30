// Uma linha que diz sempre o próximo passo.
import { presoPelaAmarracao } from '../dominio/acompanhar.ts';
import { podeMexer } from '../dominio/tipos.ts';
import { lugaresParaEscolher, selecionados } from './acoes.ts';
import { type EstadoDoEditor, useEditor } from './estado.ts';
import { telaLarga } from './vista.ts';

export function textoDaAjuda(e: EstadoDoEditor): string {
  const { croqui, ferramenta, inicio, dedo, varios, selecao } = e;
  if (!croqui) return '';
  const toque = dedo ? 'Toque' : 'Clique';
  switch (ferramenta) {
    case 'parede':
      return inicio ? `${toque} onde a parede termina.` : `${toque} onde a parede começa.`;
    case 'medida':
      return inicio ? `${toque} no segundo ponto.` : `${toque} no primeiro ponto da medida. Ela gruda em cantos e vestígios.`;
    case 'ponto-fixo':
      return `${toque} no ponto fixo: canto de parede, poste, meio-fio.`;
    case 'calibrar':
      if (e.painel === 'editar') return 'Digite a distância real entre os dois pontos.';
      return inicio ? `${toque} no segundo ponto da imagem.` : `${toque} no primeiro ponto da imagem, bem em cima dele.`;
    case 'linha':
    case 'seta':
    case 'seta-curva':
    case 'muro':
    case 'cerca':
    case 'defensa':
    case 'pneu':
    case 'sulco':
      return inicio ? `${toque} onde termina.` : `${toque} onde começa, ou arraste de um ponto ao outro.`;
    case 'retangulo':
    case 'elipse':
      return inicio ? `${toque} no canto oposto.` : 'Arraste de um canto ao outro.';
    case 'livre':
      return `${dedo ? 'Desenhe com o dedo' : 'Desenhe segurando o botão do mouse'}. Para terminar, ${toque.toLowerCase()} em Selecionar.`;
    case 'selecionar':
      break;
  }
  if (lugaresParaEscolher(e)?.escolhido === null) return `${toque} no lugar certo do vestígio, no desenho.`;
  if (e.painel === 'amarrar') return 'Marque os pontos fixos e digite as distâncias que você mediu.';
  const escolhidos = selecionados(e);
  if (varios && selecao.length < 2) return `${toque} em cada objeto que quer juntar.`;
  if (escolhidos.length > 1) return `${escolhidos.length} objetos escolhidos. Arraste para mover todos juntos.`;
  const x = escolhidos[0];
  if (!x) {
    if (croqui.elementos.length === 0 && (croqui.tipo === 'via' || croqui.tipo === 'veiculo')) return `${toque} em Símbolos para começar.`;
    if (croqui.elementos.length === 0) return `${toque} em Parede para desenhar o cômodo, ou em Símbolos.`;
    return dedo ? 'Toque em um objeto para mover ou editar. Use dois dedos para aproximar.' : 'Clique em um objeto para mover ou editar. Use a roda do mouse para aproximar.';
  }
  if (!podeMexer(croqui, x)) return x.travado ? `Está travado. ${toque} em Destravar para mexer.` : 'A camada está travada. Destrave em Camadas.';
  const formulario = telaLarga() ? 'Use o painel ao lado' : `${toque} em Editar`;
  switch (x.tipo) {
    case 'parede':
      return x.medida.tipo === 'calculada' ? `${formulario} para digitar a medida interna da parede.` : 'A medida digitada vale. Para mudar o tamanho, edite a medida.';
    case 'abertura':
      return 'Arraste ao longo da parede. Virar muda o lado que abre.';
    case 'vestigio':
      if (presoPelaAmarracao(croqui, x)) return 'Está no lugar que as distâncias dizem. Para mudar, toque em Amarrar.';
      return `Arraste até o lugar certo. ${formulario} para escrever a descrição.`;
    case 'via':
      return `Puxe as pontas para mostrar mais ou menos da via. ${formulario} para as medidas.`;
    case 'referencia':
      return `Arraste até o ponto exato. ${formulario} para dizer o que ele é.`;
    case 'cota':
      return x.medida.tipo === 'calculada' ? `${formulario} para digitar a medida. Arraste para afastar a linha.` : 'Arraste para afastar a linha, ou puxe as pontas.';
    case 'linha':
      return x.livre ? 'Arraste para mover.' : `Arraste para mover, ou puxe os pontos. ${formulario} para fazer curva.`;
    case 'norte':
      return 'Puxe a bolinha para apontar o norte.';
    default:
      return 'Arraste até o lugar certo. A bolinha com a seta gira.';
  }
}

export function Ajuda() {
  const texto = useEditor(textoDaAjuda);
  return (
    <p className="ajuda" role="status">
      {texto}
    </p>
  );
}
