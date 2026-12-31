# itacroqui

Site para peritos criminais desenharem croquis de laudos periciais, em português do Brasil.
O usuário não sabe usar CAD: em 5 minutos, sem tutorial, sai um croqui pronto para o Word.

O dono do projeto acompanha e testa **só pelo celular**, e não tem iPhone. Escreva para ele em português, sem jargão.
Quem mais usa o site está no **Windows 11, no Chrome ou no Edge**: é ali que cada mudança precisa ser testada primeiro.

## Regras que não podem ser quebradas

1. **Repositório público.** Nunca incluir dados de casos reais: nem em exemplo, nem em teste, nem em
   captura de tela, nem em mensagem de commit.
2. **Coordenadas em metros, nunca em pixels.** Vale para tudo o que é gravado no croqui.
3. **Medida calculada nunca aparece como aferida.** A calculada não é gravada: é refeita ao mostrar.
   Só o que o Perito digitou fica gravado, com as casas decimais que ele digitou.
4. **O número digitado pelo Perito não muda sozinho.** Se não bater com o desenho, o site avisa e
   oferece ajustar o desenho.
5. **Sem calibração não há barra de escala nem medida calculada.** Entra o aviso
   "Croqui ilustrativo, sem escala", que não pode ser desligado.
6. **Escala gráfica, não numérica.** A imagem é redimensionada no Word.
7. **Não inferir dinâmica, autoria ou trajetória.** O site só desenha o que o Perito informar.
   Nomes de símbolos são neutros: "Mancha", não "Mancha de sangue".
8. **Sem servidor, login, telemetria ou serviço pago.** Nenhum dado sai do aparelho. Fontes e
   símbolos vão junto com o site; nada é buscado de outro endereço.
9. **Símbolos em SVG original.** Não baixar imagens da internet.

## Decisões aprovadas

**Escala e medidas**
- Cômodo pronto sem as medidas reais digitadas sai "sem escala".
- Para ter escala, **cada cômodo** precisa de uma medida digitada em cada direção. A medida de um cômodo não
  vale para o cômodo ao lado. Divisória (uma parede só, apoiada em outras) não precisa.
- Quem desenha as paredes à mão confirma a escala no aviso "Pôr o croqui em escala?".
- São três origens de medida: **aferida** (medida no local e digitada), **informada** (digitada, mas
  vinda de planta, fabricante ou terceiro; exige a fonte, que vai para a legenda) e **calculada**
  (tirada do desenho).
- Na imagem: aferida em linha contínua, `4,20 m`; informada com asterisco, `4,20 m*`, e a fonte no
  rodapé; calculada em linha tracejada, itálico e `≈`. As diferenças valem em preto e branco.
- Medida aferida ou informada que não bate com o desenho além da tolerância (2% ou 1 mm na imagem,
  o que for maior) tira a barra de escala até ser resolvida.
- Informada sem fonte sai como "fonte a indicar". Medida sem valor aparece só no editor, nunca na imagem.
- Corrigir a medida de um cômodo leva o cômodo encostado inteiro, sem mudar o tamanho dele.
- Cômodo encostado em outro, pronto ou desenhado à mão, tem as próprias quatro paredes: a do meio é desenhada pelos
  dois, uma sobre a outra. A medida dele conta da face de fora da parede em comum.
- A cópia de uma parede ou medida vem **sem** a medida digitada: ninguém aferiu a cópia.
- A medida digitada na parede é a **interna**, a que a trena mede. A espessura cresce para fora.
- Formato: vírgula decimal e espaço antes da unidade (`4,20 m`), como pede a norma. O espaço não quebra de linha.
- Foto em perspectiva não pode ser calibrada por dois pontos: fica sem escala, mesmo com medida digitada sobre ela.
- Calibrar é digitar a primeira medida sobre a imagem: ela muda a imagem de tamanho. As medidas seguintes são conferidas
  com ela. Parede traçada sobre imagem calibrada não precisa de medida própria. A medida da calibração pode ser
  escondida na imagem.
- Via: cada medida que define a forma (larguras, raio, ilha, anel) precisa ser digitada para haver escala. O comprimento
  não: é só um recorte. Com alguma medida digitada, calçada ou acostamento sem medida não é desenhado.
- Medidas de veículo são totais, de ponta a ponta: a largura conta retrovisores e guidão.
- Triangulação tem duas posições possíveis, e coordenadas têm quatro: mostrar todas e deixar o Perito tocar na certa.
- Vestígio amarrado vai sozinho para o lugar e não é arrastado. Isso só acontece com o desenho em escala; sem escala,
  o marcador fica onde o Perito pôs e as distâncias saem só na tabela.
- Distâncias impossíveis, ou lugar ainda não escolhido, tiram a barra de escala e as linhas da amarração.
- As distâncias da amarração não dão escala ao croqui.
- Pontos fixos levam letras (A, B...), grudam em cantos, meio-fio e símbolos, e saem na legenda.
- A trena encosta nos cantos do veículo e nas pontas da marca comprida. As pontas têm o nome do lado da folha, nunca
  "início" e "fim".

**Vestígios**
- Numeração automática, com opção de **travar** ou digitar os números, para bater com as plaquetas
  das fotografias e com a ficha de acompanhamento.
- Um objeto, como um veículo, pode ser numerado: entra na legenda e na tabela e pode ser amarrado.
- Tabela para o Word: nº, descrição e amarração, em Arial 10, com os pontos fixos embaixo.
- Etiqueta (V1, V2...) identifica o veículo no desenho e na legenda e não se mistura com o número dos vestígios. Nas vias
  ela entra sozinha; depois disso nunca muda sozinha. Quem recebe número perde a etiqueta.
- A descrição da etiqueta junta só o que o Perito escolheu: nome, cor e posição.
- Tombado, capotado, cor e ocupantes são escolha do Perito. "Sítio de colisão" é uma marca que ele põe; o site nunca a calcula.
- Vestígio pequeno (estojo, projétil) usa tamanho mínimo no papel. Quando isso acontece em croqui com
  escala, o rodapé avisa que o símbolo está ampliado.

**Desenho e exportação**
- Objetos ficam em metros; texto, marcador, cota e espessura de linha, em **milímetros de papel**.
  Assim o croqui fica legível num quarto ou numa rodovia.
- A folha branca do editor é o que sai no Word. Ela cresce sozinha para caber o desenho.
- Um único código desenha a tela e a imagem exportada (`src/desenho`).
- PNG com 1890 px de largura e 300 dpi gravados no arquivo (16 cm no Word). Ao **copiar**, o navegador tira os
  300 dpi: a imagem colada pode entrar em outro tamanho, e a tela avisa.
- Título abaixo do desenho, `Croqui 01:` em negrito. Título e legenda podem ser desligados.
- Sem brasão nem nome de instituição.
- Três estilos, escolhidos em Exportar: técnico (o padrão), realista e à mão. Mudam só a aparência: lugares, medidas e
  avisos são os mesmos. As cores realistas ficam em `data-real` nos SVG.
- Fundo transparente e quadriculado são opções da imagem, desligadas de início. Alta definição tem mais pontos nos mesmos
  16 cm, com limite de 16 milhões de pontos por causa do iPhone.
- PDF em A4 escrito aqui mesmo (`src/exportacao/pdf.ts`), sem biblioteca: dados do caso que o Perito preencheu, imagem com
  16 cm (ou o que couber) e a tabela de vestígios. Letra Helvetica, que todo leitor tem.
- No iPhone o PDF vai pelo menu do aparelho ("Salvar em Arquivos"): baixado, ele toma o lugar do site. No site instalado na
  Tela de Início, as imagens também (`salvarArquivo`, em `src/telas/arquivos.ts`).
- Os dados do caso ficam no aparelho e no arquivo `.croqui`, e só saem no PDF.
- Quadriculado: o lado é em metros. Grudar nas linhas é opção à parte.
- Girar o desenho inteiro não muda medida nenhuma. É recusado quando há vestígio medido pela horizontal da folha.
- Sinalização, veículo e marca comprida entram alinhados com a pista e inteiros dentro dela, sem passar do meio-fio nem
  cobrir canteiro ou ilha. É só o ponto de partida: o Perito gira e arrasta para onde quiser.

**Vista em 3D** (pedida pelo dono depois da fase 2)
- É ilustrativa: ninguém mediu as alturas. O aviso "Vista 3D ilustrativa, sem escala. Alturas não medidas." fica na tela e
  dentro da foto, e não pode ser desligado.
- Não tem animação nem movimento: mostra o que está no croqui, parado, onde o Perito pôs.
- Corpo e pessoas são bonecos de uma cor só, sem rosto, ferimento ou sexo.
- "De quem dirige" só vale para veículo em pé. A luz é só para dar volume: não representa a hora.
- O three.js só é carregado ao abrir a vista.

**Armazenamento**
- IndexedDB com salvamento automático. O Safari pode apagar os dados de um site que fica sete dias de
  uso do navegador sem ser aberto: por isso o site pode ser instalado na Tela de Início desde a fase 1
  e lembra de fazer backup.
- Arquivo `.croqui`: zip com `croqui.json` e a pasta `imagens/`. O campo `versao` permite migrar.
  Croqui salvo numa fase precisa abrir nas seguintes: `src/dominio/formato.ts` migra e `testes/exemplos` guarda um
  croqui de cada versão. A fase 2 grava a versão 2; hoje se grava a versão 3.
- Uso sem internet: `src/semInternet/sw.js` guarda só os arquivos do site. Com internet abre sempre a versão publicada; se a
  rede demorar mais de 3,5 s, abre a guardada. Os croquis não passam por ali.
- Internet ruim na abertura (`src/comum/carga.ts`): letra que não chega é trocada pela do aparelho, folha de estilo que falha é
  pedida de novo, e o que não chegar mesmo vira um aviso na tela. O site nunca fica parado sem explicação.
- Foto enviada vira uma cópia reduzida e sem metadados (GPS, aparelho, data).

**Interface**
- No máximo 8 ferramentas visíveis por vez, sempre com ícone e nome: 6 no celular, 8 no computador. Mudam com o tipo do
  croqui: na via entra Ponto fixo no lugar de Parede; no veículo, Texto.
- Com um objeto selecionado, a barra de ferramentas dá lugar às ações dele.
- Uma linha de ajuda acima da barra diz sempre o próximo passo.
- Mouse comum não rola para o lado: com mouse, fila que não cabe passa para a linha de baixo (`@media (pointer: fine)`). A ajuda
  fala de clique e roda do mouse a quem usa mouse, e de toque a quem usa o dedo.
- Arquivo arrastado da pasta para o site nunca tira o croqui da tela (`src/comum/soltar.ts`). Na escolha da base, a foto solta
  começa o croqui.
- Aparência clara, escura ou a do aparelho, em Ajuda. A folha é sempre branca. As cores do site são variáveis no começo de
  `src/estilo.css`.

**Técnica**
- iPhone com iOS 15.4 em diante. O `tsconfig.json` acusa métodos de lista mais novos (`toSorted`, `findLast`),
  mas não acusa `ctx.roundRect` nem `structuredClone`: não usar.
- Defeitos que só o Safari mostrou: `fieldset` abre um vão (usar `Grupo`, de `src/comum/campos.tsx`); o corretor do
  teclado troca a busca e engole o toque seguinte (campo curto leva `SEM_CORRETOR`); área com `overflow: hidden` ainda
  rola sozinha e leva o desenho embora (`clip`, em `src/estilo.css`); fechar o teclado com o dedo ainda no botão faz a página
  descer e o clique cair noutro campo (`confirmarAoTocarFora`, em `src/comum/tela.ts`, espera o clique).
- O site publicado leva uma política de segurança (em `vite.config.ts`) que barra qualquer endereço de fora e
  proíbe `eval`. Em desenvolvimento ela não existe: conferir no site pronto (`npm run e2e` já faz isso).

## Fases

1. Editor, local interno, vestígios, cotas, salvar, PNG. **(pronta)**
2. Vias, veículos, calibração de foto, amarração de vestígio, tabela para o Word. **(pronta)**
   Depois dela, a pedido do dono, entrou o que o site CroquiTec tem: posições, cores e etiquetas de veículos, animais, muro,
   cerca, estilos, quadriculado, PDF, 3D, aparência escura e uso sem internet. Só as funções: nenhum desenho, texto ou código
   de lá. **(em teste pelo dono)**
3. Corpo, trajetória de disparo (mostrar as telas antes de programar), área externa.

Fora do escopo: IA, contas de usuário, colaboração em tempo real, geração do laudo.

Ao fim de cada fase: abrir o pull request, dizer o que tocar no GitHub para publicar, passar o link do
site com um roteiro curto de teste e **parar** para o dono testar.

## Estrutura

- `src/dominio`: cálculos puros, sem tela. Tudo aqui tem teste em `testes/unidade`.
- `src/desenho`: desenha o croqui num canvas (tela, miniatura e exportação).
- `src/biblioteca`: lê `biblioteca/manifest.json` e transforma SVG em traço.
- `src/armazenamento`: IndexedDB, arquivo `.croqui` e fotos.
- `src/exportacao`: PNG com 300 dpi, PDF, copiar, baixar, compartilhar.
- `src/tres`: vista em 3D. O que é cálculo puro está em `src/dominio/volumes.ts`.
- `src/semInternet`: uso sem internet. Só existe no site pronto, não em desenvolvimento.
- `src/editor`: palco, ferramentas, gestos e painéis.
- `src/comum`: campos, ícones, avisos, endereço das telas e tamanho da tela.
- `src/telas`: início, novo croqui, exportar, vista em 3D, ajuda.
- `testes/exemplos`: croquis salvos em fases anteriores, sem dado de caso real.
- `testes/e2e`: croquis montados no navegador. Um ponto do desenho é achado na tela por `data-origem`, em `.mesa`.
- `testes/windows`: roda os roteiros de `testes/e2e` no Chrome e no Edge do Windows, em três tamanhos de tela (notebook de 1366 e
  Full HD a 125% e 150%), e confere a área de transferência do Windows, de onde o Word cola.
- `testes/iphone`: o mesmo roteiro num iPhone simulado pela Apple (toque pela ferramenta AXe, num Mac do GitHub) e, como
  ensaio, no Chromium. O toque às vezes é recusado pela ferramenta, não pelo site: ler o registro antes de concluir.
- `biblioteca`: símbolos e cômodos prontos, embutidos no site na publicação (nenhum símbolo é buscado
  depois, então nenhum falta na imagem por causa da internet). Como incluir: `biblioteca/LEIA-ME.md`.

Nomes do domínio em português (parede, vestigio, cota, folha), no código e na interface.

## Comandos

- `npm run dev`: abre o site em desenvolvimento.
- `npm test`: testes dos cálculos.
- `npm run e2e`: monta croquis no navegador, em tela de celular e de computador.
- `npx playwright test -c testes/windows/playwright.config.ts`: ensaia aqui o que o fluxo "Windows" roda no GitHub a cada envio
  a um ramo `claude/`, em Windows 11 e Windows Server, com `NAVEGADOR=chrome` e `msedge`. As janelas (`janela-*`) levam
  `--workers=1`: duas ao mesmo tempo copiam uma por cima da outra.
- `node testes/iphone/simulador.ts ensaio`, depois de `npx vite build`: ensaia aqui o roteiro do iPhone. No GitHub é o fluxo
  "iPhone simulado", que só roda quando alguém pede, em duas metades por aparelho, de quase uma hora cada.
- `npm run verificar`: lint, tipos, testes e build. Rodar antes de cada push.

`@playwright/test` fica fixo na versão 1.63.0, a que funciona com o navegador já instalado no ambiente
do Claude. Lá só existe o Chromium; o WebKit (motor do Safari) roda no GitHub Actions.

O site é publicado em `https://victorchavespc.github.io/itacroqui/` quando algo entra na `main`.
