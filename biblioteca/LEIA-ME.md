# Biblioteca de símbolos

Cada desenho é um arquivo desta pasta, e a lista deles está em [`manifest.json`](manifest.json).
Trocar ou incluir uma imagem não exige mexer no código do site.

## Trocar um desenho

Substitua o arquivo por outro com o **mesmo nome**. Se as medidas reais mudarem, corrija `largura` e
`altura` no `manifest.json`.

## Incluir um desenho novo

1. No GitHub, abra a pasta da categoria (por exemplo, `biblioteca/sala`) e toque em
   **Add file › Upload files**. Envie o arquivo `.svg` (ou `.png`).
2. Abra o `manifest.json`, toque no lápis e acrescente uma linha na lista `simbolos`:

   ```json
   {"id": "ventilador", "nome": "Ventilador", "categoria": "sala", "arquivo": "sala/ventilador.svg", "largura": 0.4, "altura": 0.4, "palavras": ["hélice"]},
   ```

3. Salve com **Commit changes**. Em cerca de dois minutos o site está atualizado.

As linhas são separadas por vírgula, menos a última. Se houver erro nessa linha, o site ignora só o
símbolo dela. Se o arquivo inteiro ficar inválido, a publicação falha e o site continua na versão
anterior.

## Campos

| Campo | Para que serve |
| --- | --- |
| `id` | Nome interno, sem espaço nem acento. **Não mude depois**: os croquis salvos usam esse nome. |
| `nome` | O que aparece na tela. |
| `categoria` | Uma das categorias do começo do `manifest.json`. |
| `arquivo` | Caminho a partir desta pasta. |
| `largura`, `altura` | Tamanho real, em **metros** (`0.8` é 80 cm). |
| `encaixe` | Só para o que entra em parede: `porta` (abre para dentro do cômodo) ou `janela` (ocupa a espessura da parede). |
| `vestigio` | `true` para receber número e entrar na legenda. |
| `descricao` | Texto da legenda. Sem ele, vale o `nome`. |
| `minimoMm` | Menor tamanho na imagem, em milímetros, para o que ficaria pequeno demais. |
| `proporcional` | `true` para largura e altura mudarem juntas. |
| `medir` | Onde a trena encosta para amarrar o vestígio, além do centro: `cantos` (veículo) ou `pontas` (marca comprida). |
| `naVia` | Como o símbolo entra quando é posto sobre uma via: `ao-longo`, `atravessado` ou `de-borda-a-borda` (estica até a largura da pista). |
| `espelhavel` | `false` quando espelhar mudaria o significado (lado direito e esquerdo). |
| `palavras` | Outras palavras que acham o símbolo na busca. |
| `pintavel` | `true` para poder receber cor. As partes pintadas são marcadas no arquivo (veja abaixo). |
| `etiqueta` | Letra da etiqueta que identifica o objeto na legenda, como o `V` de V1. |
| `familia`, `variante` | O mesmo objeto em outra posição: `hatch` normal, tombado e capotado têm a mesma `familia`, e a `variante` é o nome da posição. A lista mostra só o primeiro. |
| `escrito` | Aceita um texto curto no meio do desenho, como o número da placa de velocidade: `{"rotulo": "Velocidade na placa", "exemplo": "60", "tamanho": 0.42}`. |

## Vias e veículos prontos

Também estão no `manifest.json`, em listas próprias:

- `vias`: cada linha é uma via da tela "Via pública e trânsito". A forma é calculada pelas medidas (`forma`, `largura`,
  `raio`, `ilha`...), sem arquivo de desenho.
- `veiculos`: cada linha junta as cinco vistas de um veículo. As vistas são símbolos comuns, com o `id` do veículo e o nome
  da vista: `carro-superior`, `carro-lateral-esquerda`, `carro-lateral-direita`, `carro-frente` e `carro-traseira`. O
  veículo só aparece na tela se as cinco existirem.

## Cuidados

- **Nada copiado da internet.** Só desenho próprio.
- **Nada de caso real.** Este repositório é público.
- **Nomes neutros**, que só descrevem: "Mancha", não "Mancha de sangue".
- Vista de cima, com as costas do móvel no alto do desenho: é o lado que encosta na parede.
- Desenhe só em preto, branco e cinza: o croqui precisa valer impresso sem cor.

## Cores

As cores não mudam o desenho em preto e branco. Elas entram por marcas dentro do arquivo `.svg`, que valem para a peça e
para tudo o que estiver dentro dela:

- `data-pintura="sim"`: esta peça recebe a cor que o Perito escolher (com `pintavel` no `manifest.json`).
- `data-real="#c62828"` e `data-real-linha="#ffffff"`: cor do fundo e da linha no estilo Realista.

## Vista em 3D

Veículos em 3D são montados a partir das vistas de cima e de lado. Os outros objetos com altura estão em
`src/tres/local.ts`. Símbolo que não está lá aparece desenhado no piso.

O site desenha todas as linhas com a mesma espessura no papel, seja qual for o tamanho do símbolo. A
linha principal é a do `stroke-width` escrito na primeira linha do arquivo; as mais finas são
proporcionais a ela. Arquivos com texto, degradê ou recorte também funcionam, mas sem esse ajuste.
