import { useEffect, useState } from "preact/hooks";
import { api } from "../api/rest";
import type { MusicoMonitor, PedidoMonitor } from "../api/tipos";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { mensagemDe, useCarga } from "../componentes/useCarga";
import { TOTAL_AUX } from "../dominio/retornos";
import { mostrarAviso } from "../estado/avisos";
import { pedidosPendentes } from "../estado/monitor";
import { rotuloDoAux } from "../estado/mesa";

/** Primeiro AUX que ninguém está usando (para sugerir ao aprovar). */
export function auxSugerido(musicos: Pick<MusicoMonitor, "aux">[]): number {
  const usados = new Set(musicos.map((m) => m.aux));
  for (let k = 1; k <= TOTAL_AUX; k++) if (!usados.has(k)) return k;
  return 1;
}

function minutosDesde(segundos: number, agora: number): string {
  const min = Math.max(0, Math.floor((agora / 1000 - segundos) / 60));
  return min === 0 ? "agora" : min === 1 ? "há 1 minuto" : `há ${min} minutos`;
}

function LinhaPedido({ p, musicos, aoMudar }: { p: PedidoMonitor; musicos: MusicoMonitor[]; aoMudar: () => void }) {
  const [aux, setAux] = useState(auxSugerido(musicos));
  const [ocupado, setOcupado] = useState(false);
  const ocupante = musicos.find((m) => m.aux === aux);

  const responder = async (aprovar: boolean) => {
    setOcupado(true);
    try {
      if (aprovar) await api.monitorAprovar(p.id, aux);
      else await api.monitorRecusar(p.id);
      mostrarAviso(aprovar ? `${p.nome} entrou no ${rotuloDoAux(aux)}.` : `Pedido de ${p.nome} recusado.`, "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível responder ao pedido."), "erro");
    } finally {
      setOcupado(false);
      aoMudar();
    }
  };

  return (
    <li class="monitor-linha">
      <div>
        <strong>{p.nome}</strong>
        <small class="suave"> · pediu {minutosDesde(p.criado_em, Date.now())}</small>
      </div>
      <div class="linha">
        <label class="so-leitor" for={`aux-${p.id}`}>
          Retorno de {p.nome}
        </label>
        <select id={`aux-${p.id}`} class="seletor" value={aux} onChange={(e) => setAux(Number((e.target as HTMLSelectElement).value))}>
          {Array.from({ length: TOTAL_AUX }, (_, i) => i + 1).map((k) => (
            <option key={k} value={k}>
              {rotuloDoAux(k)}
              {musicos.some((m) => m.aux === k) ? " (em uso)" : ""}
            </option>
          ))}
        </select>
        <Botao variante="primario" ocupado={ocupado} onClick={() => void responder(true)}>
          Aprovar
        </Botao>
        <Botao variante="fantasma" disabled={ocupado} onClick={() => void responder(false)}>
          Recusar
        </Botao>
      </div>
      {ocupante && <small class="suave">O {rotuloDoAux(aux)} já é de {ocupante.nome}: os dois vão mexer na mesma mix.</small>}
    </li>
  );
}

/** Cartão do operador: código para os músicos, pedidos esperando e quem já está conectado. */
export function MonitorPessoal() {
  const carga = useCarga(() => api.monitorPainel(), 5000);
  const dados = carga.dados;

  // Chegou pedido novo (aviso pelo WebSocket): atualiza na hora, sem esperar os 5 s.
  const pendentes = pedidosPendentes.value;
  useEffect(() => {
    carga.recarregar();
  }, [pendentes]);

  const trocar = async () => {
    const ok = await confirmar({
      titulo: "Trocar o código?",
      texto: "Quem já entrou continua. Pedidos novos vão precisar do código novo.",
      confirmar: "Trocar código",
    });
    if (!ok) return;
    try {
      await api.monitorTrocarCodigo();
      carga.recarregar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível trocar o código."), "erro");
    }
  };

  const encerrar = async (m: MusicoMonitor) => {
    const ok = await confirmar({ titulo: `Encerrar o acesso de ${m.nome}?`, texto: `O celular de ${m.nome} sai do ${rotuloDoAux(m.aux)} na hora. A mix do retorno não muda.`, confirmar: "Encerrar acesso", perigo: true });
    if (!ok) return;
    try {
      await api.monitorEncerrar(m.id);
      mostrarAviso(`Acesso de ${m.nome} encerrado.`, "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível encerrar."), "erro");
    } finally {
      carga.recarregar();
    }
  };

  return (
    <section class="cartao monitor-pessoal" aria-labelledby="titulo-monitor">
      <h2 id="titulo-monitor" class="so-leitor">
        Músicos no celular
      </h2>
      <p class="suave">Cada músico ajusta o próprio retorno pelo celular: ele abre o painel, toca em "Sou músico", digita o nome e este código, e você aprova aqui.</p>
      {carga.erro && <p role="alert">{carga.erro}</p>}
      {dados && (
        <>
          <div class="monitor-codigo">
            <span class="suave">Código de acesso</span>
            <strong aria-label={`Código ${dados.codigo.split("").join(" ")}`}>{dados.codigo}</strong>
            <Botao variante="fantasma" onClick={() => void trocar()}>
              Trocar código
            </Botao>
          </div>

          <h3>Pedindo para entrar</h3>
          {dados.pedidos.length === 0 ? (
            <p class="suave">Ninguém esperando.</p>
          ) : (
            <ul class="monitor-lista">
              {dados.pedidos.map((p) => (
                <LinhaPedido key={p.id} p={p} musicos={dados.musicos} aoMudar={carga.recarregar} />
              ))}
            </ul>
          )}

          <h3>Conectados</h3>
          {dados.musicos.length === 0 ? (
            <p class="suave">Nenhum músico conectado.</p>
          ) : (
            <ul class="monitor-lista">
              {dados.musicos.map((m) => (
                <li key={m.id} class="monitor-linha">
                  <div>
                    <strong>{m.nome}</strong> <span class="etiqueta">{rotuloDoAux(m.aux)}</span>
                    <small class="suave"> · desde {new Date(m.desde * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small>
                  </div>
                  <Botao variante="perigo" onClick={() => void encerrar(m)}>
                    Encerrar acesso
                  </Botao>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
