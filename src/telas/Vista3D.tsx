// Vista ilustrativa em 3D. Não entra no croqui: serve para apresentar o local e tirar uma foto.
import { useEffect, useMemo, useRef, useState } from 'react';
import { avisar } from '../comum/avisos.ts';
import { CampoLista, Escolha, Interruptor } from '../comum/campos.tsx';
import { Icone } from '../comum/Icone.tsx';
import { voltar } from '../comum/rota.ts';
import { AMBIENTE } from '../desenho/ambiente.ts';
import { LARGURA_MM } from '../dominio/escala.ts';
import { doTipo } from '../dominio/tipos.ts';
import { lugarDoMotorista, type PontoDeVista } from '../dominio/volumes.ts';
import { useEditor } from '../editor/estado.ts';
import { nomeDeArquivo } from '../exportacao/entrega.ts';
import { comResolucao } from '../exportacao/png.ts';
import type { Ajustes } from '../tres/cena.ts';
import { AVISO_DA_VISTA, LENTES, type Vista, Visor } from '../tres/visor.ts';
import { salvarArquivo } from './arquivos.ts';

const TAMANHOS = { hd: [1920, 1080, 'Full HD'], '4k': [3840, 2160, '4K'], a4: [3508, 2480, 'A4 deitado'] } as const;
type Tamanho = keyof typeof TAMANHOS;

const ajuda = (dedo: boolean): Record<Vista, string> => ({
  cima: dedo ? 'Arraste para mover e aproxime com dois dedos.' : 'Arraste para mover. A roda do mouse aproxima.',
  inclinada: dedo ? 'Arraste para girar, use dois dedos para mover e aproximar.' : 'Arraste para girar. A roda do mouse aproxima, e o botão direito move.',
  olhos: `${dedo ? 'Toque' : 'Clique'} no chão para ir até lá. Arraste para olhar em volta.`,
  volante: 'Do lugar de quem dirige, com o veículo onde está no croqui. Arraste para olhar em volta.',
});

const INICIAIS: Ajustes = { paredesInteiras: false, nomes: true, textos: false, sombras: true, luz: 210 };

export default function Vista3D() {
  const croqui = useEditor((s) => s.croqui)!;
  const dedo = useEditor((s) => s.dedo);
  const lugar = useRef<HTMLDivElement>(null);
  const visor = useRef<Visor | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [vista, setVista] = useState<Vista>('inclinada');
  const [qual, setQual] = useState('');
  const [aberto, setAberto] = useState(false);
  const [lente, setLente] = useState('35');
  const [tamanho, setTamanho] = useState<Tamanho>('hd');
  const [ajustes, setAjustes] = useState(INICIAIS);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    try {
      visor.current = new Visor(lugar.current!, croqui, INICIAIS);
    } catch (erro) {
      console.error(erro);
      setFalhou(true);
    }
    // A vista volta ao começo quando o croqui muda; os botões acompanham.
    setVista('inclinada');
    return () => {
      visor.current?.destruir();
      visor.current = null;
    };
  }, [croqui]);

  const veiculos = useMemo(
    () =>
      [...doTipo(croqui.elementos, 'simbolo'), ...doTipo(croqui.elementos, 'vestigio')].flatMap((e) => {
        const lugar = e.simbolo === null ? null : lugarDoMotorista({ ...e, simbolo: e.simbolo });
        if (!lugar) return [];
        const nome = AMBIENTE.simbolo(e.simbolo!)?.nome ?? 'Veículo';
        const marca = e.tipo === 'vestigio' ? String(e.numero) : e.etiqueta?.texto;
        return [{ id: e.id, nome: marca ? `${marca}: ${nome}` : nome, lugar }];
      }),
    [croqui],
  );
  const temParede = croqui.elementos.some((e) => e.tipo === 'parede');

  const ver = (v: Vista, daqui?: PontoDeVista) => {
    setVista(v);
    visor.current?.ver(v, daqui);
  };
  const aoVolante = (id: string) => {
    const v = veiculos.find((x) => x.id === id) ?? veiculos[0];
    if (!v) return;
    setQual(v.id);
    ver('volante', v.lugar);
  };
  const mudar = (campos: Partial<Ajustes>) => {
    const novos = { ...ajustes, ...campos };
    setAjustes(novos);
    visor.current?.ajustar(novos);
  };

  const fotografar = async () => {
    const v = visor.current;
    if (!v) return;
    setOcupado(true);
    try {
      const [l0, h0] = TAMANHOS[tamanho];
      const f = Math.min(1, v.maiorFoto / l0);
      const [l, h] = [Math.round(l0 * f), Math.round(h0 * f)];
      const foto = v.foto(l, h);
      const png = await new Promise<Blob | null>((pronto) => foto.toBlob(pronto, 'image/png'));
      foto.width = foto.height = 0;
      if (!png) throw new Error('sem imagem');
      const bytes = comResolucao(new Uint8Array(await png.arrayBuffer()), (l * 25.4) / LARGURA_MM);
      const salvou = await salvarArquivo(new Blob([bytes], { type: 'image/png' }), nomeDeArquivo(`${croqui.titulo} 3D`, 'png'));
      if (salvou) avisar({ texto: 'Foto salva. Ela entra no Word com 16 cm de largura.' });
    } catch (erro) {
      console.error(erro);
      avisar({ texto: 'Não consegui tirar a foto. Tente um tamanho menor.', erro: true });
    }
    setOcupado(false);
  };

  return (
    <div className="vista3d">
      <header className="topo">
        <button className="so-icone" aria-label="Voltar" onClick={() => voltar(`/croqui/${croqui.id}`)}>
          <Icone nome="voltar" />
        </button>
        <h1>Vista em 3D</h1>
        <button className="principal curto" disabled={ocupado || falhou} onClick={() => void fotografar()}>
          <Icone nome="foto" tamanho={20} /> Salvar foto
        </button>
      </header>
      <div className="cena" ref={lugar}>
        {falhou && <p className="caixa alerta">Este aparelho ou navegador não consegue mostrar a vista 3D.</p>}
        {!falhou && <p className="aviso-da-vista">{AVISO_DA_VISTA}</p>}
      </div>
      <div className="controles">
        <p className="ajuda-da-vista" role="status">
          {ajuda(dedo)[vista]}
        </p>
        <div className="chips fila" role="group" aria-label="De onde olhar">
          <button aria-pressed={vista === 'inclinada'} onClick={() => ver('inclinada')}>
            Inclinada
          </button>
          <button aria-pressed={vista === 'cima'} onClick={() => ver('cima')}>
            De cima
          </button>
          <button aria-pressed={vista === 'olhos'} onClick={() => ver('olhos')}>
            Altura dos olhos
          </button>
          {veiculos.length > 0 && (
            <button aria-pressed={vista === 'volante'} onClick={() => aoVolante(qual)}>
              De quem dirige
            </button>
          )}
        </div>
        {vista === 'volante' && veiculos.length > 1 && <CampoLista rotulo="Veículo" opcoes={veiculos.map((v) => [v.id, v.nome] as const)} valor={qual} aoMudar={aoVolante} />}
        <button className="discreto" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
          <Icone nome={aberto ? 'fechar' : 'mais'} tamanho={20} /> {aberto ? 'Fechar ajustes' : 'Ajustes da vista e da foto'}
        </button>
        {aberto && (
          <div className="ajustes">
            {vista !== 'cima' && (
              <Escolha
                rotulo="Lente"
                opcoes={LENTES.map((l) => [String(l), `${l} mm`] as const)}
                valor={lente}
                aoMudar={(l) => {
                  setLente(l);
                  visor.current?.usarLente(LENTES.find((x) => String(x) === l)!);
                }}
              />
            )}
            <Escolha rotulo="Tamanho da foto" opcoes={(Object.keys(TAMANHOS) as Tamanho[]).map((t) => [t, TAMANHOS[t][2]] as const)} valor={tamanho} aoMudar={setTamanho} />
            <label className="campo">
              <span>Lado da luz</span>
              <input type="range" min={0} max={360} step={15} value={ajustes.luz} onChange={(e) => mudar({ luz: Number(e.target.value) })} />
            </label>
            <div>
              {temParede && <Interruptor rotulo="Paredes inteiras" ligado={ajustes.paredesInteiras} aoMudar={(paredesInteiras) => mudar({ paredesInteiras })} />}
              <Interruptor rotulo="Números e etiquetas" ligado={ajustes.nomes} aoMudar={(nomes) => mudar({ nomes })} />
              <Interruptor rotulo="Medidas e textos no piso" ligado={ajustes.textos} aoMudar={(textos) => mudar({ textos })} />
              <Interruptor rotulo="Sombras" detalhe="Só dão volume: não mostram a hora nem o sol do local" ligado={ajustes.sombras} aoMudar={(sombras) => mudar({ sombras })} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
