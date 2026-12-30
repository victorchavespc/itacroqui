// Ícones em traço, feitos para o itacroqui.
const TRACOS = {
  selecionar: 'M6 3.5l5.2 15.5 2.6-6.4 6.4-2.6z',
  parede: 'M3 7h18v10H3zM3 12h18M9 7v5M15 7v5M6 12v5M12 12v5M18 12v5',
  simbolos: 'M5.5 11V8a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2M18 18v2',
  vestigio: 'M9 4h6l4.5 16h-15zM10.6 11.2l1.9-1.4v6.4',
  medida: 'M3 6v12M21 6v12M3 12h18M6.5 8.5L3 12l3.5 3.5M17.5 8.5L21 12l-3.5 3.5',
  mais: 'M5 12h.01M12 12h.01M19 12h.01',
  texto: 'M5 7V4.5h14V7M12 4.5v15M9 19.5h6',
  desenho: 'M4 20l1-4.2L15.8 5l3.2 3.2L8.2 19zM13.6 7.2l3.2 3.2',
  voltar: 'M15 5l-7 7 7 7',
  desfazer: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4',
  refazer: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h4',
  exportar: 'M12 15V3.5M7.5 8L12 3.5 16.5 8M5 13v7h14v-7',
  girar: 'M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5',
  virar: 'M12 3.5v17M9 7L3.5 17.5H9zM15 7l5.5 10.5H15z',
  comodo: 'M14 20h6V4H4v16h4M8 20v-7a7 7 0 0 1 7 7',
  duplicar: 'M8.5 8.5H20V20H8.5zM15.5 8.5V4H4v11.5h4.5',
  travar: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  destravar: 'M6 11h12v9H6zM9 11V7.5a3 3 0 0 1 5.8-1',
  excluir: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  pronto: 'M5 12.5l4.5 4.5L19 7.5',
  pasta: 'M3 6h6l2 2.5h10V19H3z',
  salvar: 'M12 3.5V15M7.5 10.5L12 15l4.5-4.5M5 20h14',
  tabela: 'M4 5h16v14H4zM4 10h16M10 5v14',
  busca: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.4 15.4L20 20',
  camadas: 'M12 3.5l9 5-9 5-9-5zM3 13l9 5 9-5',
  alerta: 'M12 4l9 16H3zM12 10v4.5M12 17.2v.1',
  foto: 'M4 7.5h4l1.6-2.5h4.8L16 7.5h4V19H4zM12 9.8a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z',
  novo: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  curva: 'M4 19C6 8 14 5 20 5M14.5 4L20 5l-2.6 5',
  muro: 'M3 8h18v8H3zM9 8v8M15 8v8',
  cerca: 'M3 12h18M6 9v6M18 9v6M10 10l4 4M14 10l-4 4',
  defensa: 'M3 9h18v6H3zM3 12h18M7 9v6M17 9v6',
  pneu: 'M7 21C7 13 10 8 15 3M12 21c0-7 2.5-11.5 7-16',
  sulco: 'M4 20C7 12 10 9 20 5M4 15C7 9 11 6 17 4M8 21c2-6 5-9 13-12',
  grade: 'M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.3 4v16M14.7 4v16',
  limpar: 'M8.5 19.500L3.5 14.5 14 4l6 6-9.5 9.500zM9 9l6 6M12 19.500h8.5',
  dados: 'M6 3.500h9L19 8v12.500H6zM9 9h4M9 13h7M9 17h7',
  cubo: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.5 8-4.500M12 12v9',
  ajuda: 'M12 3.500a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.5 9.500a2.5 2.5 0 1 1 3.5 2.300c-.7.3-1 .8-1 1.700M12 16.700v.1',
  pdf: 'M6 3.500h9L19 8v12.500H6zM15 3.500V8h4M9 13l3 3.5 3-3.500M12 9.500v7',
  tudo: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  menu: 'M12 5h.01M12 12h.01M12 19h.01',
  fechar: 'M6 6l12 12M18 6L6 18',
  linha: 'M5 19L19 5',
  seta: 'M5 19L19 5M10.5 5H19v8.5',
  livre: 'M3.5 16.5c3-9 6-11 7-8s-3 8.5 0 8.5 4-9.5 6.5-9.5 1.5 6 3.5 6',
  retangulo: 'M4 6h16v12H4z',
  elipse: 'M12 5.5c5 0 8.5 2.9 8.5 6.5s-3.5 6.5-8.5 6.5S3.5 15.6 3.5 12 7 5.5 12 5.5z',
  norte: 'M12 3l5.5 17.5-5.5-3.5-5.5 3.5z',
  lista: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  escala: 'M3 8.5h18v7H3zM7.5 8.5v3.5M12 8.5v3.5M16.5 8.5v3.5',
  varios: 'M4 8V4h4M12 4h4M20 4v3M4 12v4M4 20h4M12 11l8.5 3.2-3.7 1.6-1.6 3.7z',
  agrupar: 'M4 4h7v7H4zM13 13h7v7h-7zM11 7.5h5.5V13',
  desagrupar: 'M4 4h7v7H4zM13 13h7v7h-7zM15 4.5l4 4M19 4.5l-4 4',
  visivel: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  oculto: 'M4 4l16 16M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.3 7.6A16.6 16.6 0 0 0 2.5 12S6 18.5 12 18.5a9.5 9.5 0 0 0 4-.9M10 10a3 3 0 0 0 4 4',
  cima: 'M12 19V5M6 11l6-6 6 6',
  baixo: 'M12 5v14M6 13l6 6 6-6',
  frente: 'M9 9h11v11H9zM5.5 15H4V4h11v1.5',
  tras: 'M4 4h11v11H4zM18.5 9H20v11H9v-1.5',
  compartilhar:
    'M8.5 10.7l7-3.9M8.5 13.3l7 3.9M6 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM18 2.7a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM18 15.7a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
  via: 'M7 3L3 21M17 3l4 18M12 4v3.5M12 10.5v3.5M12 17v3.5',
  'ponto-fixo': 'M5 3.5h10v9H5zM10 12.5V20M7 20.5h6M10 6v4M8 8h4',
  amarrar: 'M4.5 19.5L14 7.5M19.5 19.5L14 7.5M4.5 19.5h.01M19.5 19.5h.01M14 3.8a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z',
  calibrar: 'M4 5h16v14H4zM8 14.5l8-5M7 12.8l2 3.4M15 7.8l2 3.4',
  aparelho: 'M7 3h10v18H7zM11 18h2',
} as const;

export type NomeDoIcone = keyof typeof TRACOS;

const PONTOS = new Set<NomeDoIcone>(['mais', 'menu']);

export function Icone({ nome, tamanho = 24 }: { nome: NomeDoIcone; tamanho?: number }) {
  return (
    <svg className={PONTOS.has(nome) ? 'icone pontos' : 'icone'} width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden="true">
      <path d={TRACOS[nome]} />
    </svg>
  );
}
