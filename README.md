# itacroqui

Editor de croquis para laudos periciais, em português do Brasil. Feito para quem não usa CAD: escolha o
local, arraste os símbolos, digite as medidas e cole a imagem no Word.

**Site:** https://victorchavespc.github.io/itacroqui/

- Funciona no computador, no tablet e no celular.
- Os croquis ficam só no seu aparelho. Não há servidor, login nem coleta de dados.
- O arquivo `.croqui` serve para backup e para trocar croquis entre peritos.
- A medida aferida no local nunca se confunde com a medida calculada pelo desenho.

Ferramenta independente, sem vínculo com nenhuma instituição.

## Incluir ou trocar símbolos

Os símbolos são arquivos SVG em `biblioteca`. Veja como fazer em
[`biblioteca/LEIA-ME.md`](biblioteca/LEIA-ME.md).

## Desenvolvimento

Requer Node 22 ou mais novo.

```
npm install
npm run dev         # abre o site em desenvolvimento
npm run verificar   # confere o código e os cálculos
npm run e2e         # monta croquis no navegador
```

As decisões do projeto estão em [`CLAUDE.md`](CLAUDE.md).

**Este repositório é público. Não envie dados, fotos ou croquis de casos reais.**
