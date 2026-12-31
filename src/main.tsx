import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow/500-italic.css';
import './estilo.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { garantirEstilo } from './comum/carga.ts';
import { esperarConvite } from './comum/instalar.ts';
import { acompanharTela, confirmarAoTocarFora } from './comum/tela.ts';
import { segurarArquivoSolto } from './comum/soltar.ts';
import { ligarTema } from './comum/tema.ts';
import { carregarFontes } from './desenho/ambiente.ts';
import { ligarUsoSemInternet } from './semInternet/ligar.ts';

ligarTema();
esperarConvite();
acompanharTela();
confirmarAoTocarFora();
segurarArquivoSolto();
const raiz = document.getElementById('raiz')!;
void garantirEstilo().then(async (inteiro) => {
  if (!inteiro) {
    raiz.textContent = 'O site não carregou inteiro. Confira a internet e abra a página de novo.';
    return;
  }
  // O tamanho dos textos entra na conta da folha: as fontes precisam chegar antes do primeiro desenho.
  await carregarFontes();
  createRoot(raiz).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
ligarUsoSemInternet();
