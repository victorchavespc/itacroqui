// Mostra a folha como ela sai na imagem, na largura que houver.
import { useEffect, useRef, useState } from 'react';
import { folhaEmCanvas } from '../desenho/folha.ts';
import { aoAbrirImagem } from '../desenho/imagens.ts';
import type { Croqui } from '../dominio/tipos.ts';

export function FolhaPronta({ croqui, descricao }: { croqui: Croqui; descricao: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [largura, setLargura] = useState(0);
  const [aberta, setAberta] = useState(0);

  useEffect(() => {
    const observador = new ResizeObserver(([e]) => setLargura(Math.round(e!.contentRect.width)));
    observador.observe(caixa.current!);
    return () => observador.disconnect();
  }, []);
  useEffect(() => aoAbrirImagem(() => setAberta((n) => n + 1)), []);

  useEffect(() => {
    if (!largura || !tela.current) return;
    const nova = folhaEmCanvas(croqui, Math.round(largura * Math.min(3, devicePixelRatio || 1)), { transparente: croqui.saida.transparente });
    tela.current.width = nova.width;
    tela.current.height = nova.height;
    tela.current.getContext('2d')!.drawImage(nova, 0, 0);
  }, [croqui, largura, aberta]);

  return (
    <div className={croqui.saida.transparente ? 'folha-pronta vazada' : 'folha-pronta'} ref={caixa}>
      <canvas ref={tela} role="img" aria-label={descricao} />
    </div>
  );
}
