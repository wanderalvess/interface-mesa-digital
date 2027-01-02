import { NumeroDoCanal } from "../componentes/NumeroDoCanal";
import { IconeCadeado, IconeCadeadoAberto } from "../componentes/Icones";
import { mensagemDe } from "../componentes/useCarga";
import { alternarProtegido } from "../dominio/protecao";
import { mostrarAviso } from "../estado/avisos";
import { fonteCenas } from "../estado/cenasLocal";
import { nomeDoCanal } from "../estado/mesa";
import { admin } from "../estado/sessao";

const CANAIS = Array.from({ length: 24 }, (_, i) => i + 1);

/** Cadeado por canal: canal protegido não muda quando uma cena é carregada. Só o administrador mexe. */
export function ProtecaoDeCanais({ protegidos, aoMudar }: { protegidos: number[]; aoMudar: (c: number[]) => void }) {
  const eAdmin = admin.value;
  if (!eAdmin && protegidos.length === 0) return null;
  const alternar = async (c: number) => {
    const novos = alternarProtegido(protegidos, c);
    try {
      const r = await fonteCenas().definirProtecaoCenas(novos);
      aoMudar(r.canais);
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível mudar a proteção."), "erro");
    }
  };
  return (
    <section class="cartao" aria-labelledby="titulo-protecao">
      <header class="cartao-cabecalho">
        <div>
          <h2 id="titulo-protecao">Canais protegidos</h2>
          <span class="suave">Um canal protegido não muda ao carregar cena (volume, mute, EQ e envios ficam como estão).{eAdmin ? "" : " Só o administrador altera."}</span>
        </div>
      </header>
      <div class="protecao-grade">
        {CANAIS.map((c) => {
          const preso = protegidos.includes(c);
          return (
            <button
              key={c}
              type="button"
              class="botao botao-alternar protecao-canal"
              aria-pressed={preso}
              aria-label={`Canal ${c} ${nomeDoCanal(c)}: ${preso ? "protegido" : "livre"}`}
              disabled={!eAdmin}
              onClick={() => void alternar(c)}
            >
              <NumeroDoCanal c={c}>{preso ? <IconeCadeado tamanho={16} /> : <IconeCadeadoAberto tamanho={16} />}</NumeroDoCanal>
            </button>
          );
        })}
      </div>
    </section>
  );
}
