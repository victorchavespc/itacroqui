# itacroqui

Site para peritos criminais desenharem croquis de laudos periciais, em português do Brasil.
O usuário não sabe usar CAD: em 5 minutos, sem tutorial, sai um croqui pronto para o Word.

O dono do projeto acompanha e testa **só pelo celular**. Escreva para ele em português, sem jargão.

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
- Sinalização, veículo e marca comprida entram alinhados com a pista e inteiros dentro dela, sem passar do meio-fio nem
  cobrir canteiro ou ilha. É só o ponto de partida: o Perito gira e arrasta para onde quiser.

**Armazenamento**
- IndexedDB com salvamento automático. O Safari pode apagar os dados de um site que fica sete dias de
  uso do navegador sem ser aberto: por isso o site pode ser instalado na Tela de Início desde a fase 1
  e lembra de fazer backup.
- Arquivo `.croqui`: zip com `croqui.json` e a pasta `imagens/`. O campo `versao` permite migrar.
  Croqui salvo numa fase precisa abrir nas seguintes: `src/dominio/formato.ts` migra e `testes/exemplos` guarda um
  croqui de cada versão. A fase 2 grava a versão 2.
- Foto enviada vira uma cópia reduzida e sem metadados (GPS, aparelho, data).

**Interface**
- No máximo 8 ferramentas visíveis por vez, sempre com ícone e nome: 6 no celular, 8 no computador. Mudam com o tipo do
  croqui: na via entra Ponto fixo no lugar de Parede; no veículo, Texto.
- Com um objeto selecionado, a barra de ferramentas dá lugar às ações dele.
- Uma linha de ajuda acima da barra diz sempre o próximo passo.

**Técnica**
- iPhone com iOS 15.4 em diante. O `tsconfig.json` acusa métodos de lista mais novos (`toSorted`, `findLast`),
  mas não acusa `ctx.roundRect` nem `structuredClone`: não usar.
- O site publicado leva uma política de segurança (em `vite.config.ts`) que barra qualquer endereço de fora e
  proíbe `eval`. Em desenvolvimento ela não existe: conferir no site pronto (`npm run e2e` já faz isso).

## Fases

1. Editor, local interno, vestígios, cotas, salvar, PNG. **(pronta)**
2. Vias, veículos, calibração de foto, amarração de vestígio, tabela para o Word. **(em teste pelo dono)**
3. Corpo, trajetória de disparo (mostrar as telas antes de programar), área externa, PDF, offline.

Fora do escopo: 3D, IA, contas de usuário, colaboração em tempo real, geração do laudo.

Ao fim de cada fase: abrir o pull request, dizer o que tocar no GitHub para publicar, passar o link do
site com um roteiro curto de teste e **parar** para o dono testar.

## Estrutura

- `src/dominio`: cálculos puros, sem tela. Tudo aqui tem teste em `testes/unidade`.
- `src/desenho`: desenha o croqui num canvas (tela, miniatura e exportação).
- `src/biblioteca`: lê `biblioteca/manifest.json` e transforma SVG em traço.
- `src/armazenamento`: IndexedDB, arquivo `.croqui` e fotos.
- `src/exportacao`: PNG com 300 dpi, copiar, baixar, compartilhar.
- `src/editor`: palco, ferramentas, gestos e painéis.
- `src/comum`: campos, ícones, avisos, endereço das telas e tamanho da tela.
- `src/telas`: início, novo croqui, exportar.
- `testes/exemplos`: croquis salvos em fases anteriores, sem dado de caso real.
- `testes/e2e`: croquis montados no navegador. Um ponto do desenho é achado na tela por `data-origem`, em `.mesa`.
- `biblioteca`: símbolos e cômodos prontos, embutidos no site na publicação (nenhum símbolo é buscado
  depois, então nenhum falta na imagem por causa da internet). Como incluir: `biblioteca/LEIA-ME.md`.

Nomes do domínio em português (parede, vestigio, cota, folha), no código e na interface.

## Comandos

- `npm run dev`: abre o site em desenvolvimento.
- `npm test`: testes dos cálculos.
- `npm run e2e`: monta croquis no navegador, em tela de celular e de computador.
- `npm run verificar`: lint, tipos, testes e build. Rodar antes de cada push.

`@playwright/test` fica fixo na versão 1.63.0, a que funciona com o navegador já instalado no ambiente
do Claude. Lá só existe o Chromium; o WebKit (motor do Safari) roda no GitHub Actions.

O site é publicado em `https://victorchavespc.github.io/itacroqui/` quando algo entra na `main`.
