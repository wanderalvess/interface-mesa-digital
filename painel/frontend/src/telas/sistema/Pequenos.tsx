import { useEffect, useState } from "preact/hooks";
import { api } from "../../api/rest";
import type { RespostaProcuraMesa, RespostaTesteMesa } from "../../api/tipos";
import { Botao } from "../../componentes/Botao";
import { Evolucao } from "../../componentes/Evolucao";
import { textoFirmware } from "../../dominio/firmware";
import { CampoTexto } from "../../componentes/CampoTexto";
import { Modal } from "../../componentes/Modal";
import { mensagemDe, useCarga } from "../../componentes/useCarga";
import { classeDaEtiqueta, descricaoDoAchado, etiquetaDoAchado, mensagemNadaAchado, podeUsarComUmToque, resumoDaBusca } from "../../dominio/descoberta";
import { rotuloPapel } from "../../dominio/perfis";
import { mostrarAviso } from "../../estado/avisos";
import { ipMesa } from "../../estado/mesa";

/** Aparelhos que estão usando o painel agora (atualiza a cada 5 s enquanto aberto). */
export function ModalConectados({ aoFechar }: { aoFechar: () => void }) {
  const carga = useCarga(() => api.conectados(), 5000);
  const d = carga.dados;
  return (
    <Modal aberto titulo="Aparelhos conectados" aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      {d && <p class="suave">{`${d.total} de ${d.limite} aparelhos em uso agora`}</p>}
      {carga.erro && <p class="msg-erro">Não foi possível carregar: {carga.erro}</p>}
      {d && d.aparelhos.length === 0 && <p>Nenhum aparelho conectado.</p>}
      <ul class="lista-usuarios">
        {d?.aparelhos.map((a, i) => (
          <li key={`${a.ip}-${i}`} class="usuario">
            <span class="ponto-ok" aria-hidden="true" />
            <div class="usuario-info">
              <strong>{a.usuario || "Sem nome"}</strong>
              <small>{`${a.ip || "IP desconhecido"} · tela: ${a.tela || "—"} · desde ${(a.desde || "").replace("T", " ")}`}</small>
            </div>
            <span class="chip-papel">{rotuloPapel(a.papel)}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

/** Mostra o CHANGELOG (markdown simples) como títulos e listas, sem os símbolos # e -. */
function NotasDeVersao({ texto }: { texto: string }) {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim() !== "");
  const blocos: Array<{ titulo: string; itens: string[] }> = [];
  for (const l of linhas) {
    const t = l.trim();
    if (/^##\s+/.test(t)) blocos.push({ titulo: t.replace(/^##\s+/, ""), itens: [] });
    else if (/^#\s+/.test(t)) continue;
    else if (/^[-*]\s+/.test(t)) {
      if (blocos.length === 0) blocos.push({ titulo: "", itens: [] });
      (blocos[blocos.length - 1] as { itens: string[] }).itens.push(t.replace(/^[-*]\s+/, "").replace(/\*\*/g, ""));
    }
  }
  if (blocos.length === 0) return <pre class="notas">{texto}</pre>;
  return (
    <div class="notas-versao">
      {blocos.map((b, i) => (
        <section key={`${b.titulo}-${i}`}>
          {b.titulo && <h3>{b.titulo}</h3>}
          <ul>{b.itens.map((it, j) => <li key={j}>{it}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}

/**
 * Novidades: a Evolução em linguagem de quem usa (com onde cada coisa funciona). O CHANGELOG técnico fica recolhido no
 * fim, para quem mantém o painel.
 */
export function ModalNovidades({ aoFechar }: { aoFechar: () => void }) {
  const carga = useCarga(() => api.novidades());
  return (
    <Modal aberto titulo="Novidades" aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      {carga.dados && <p class="suave">Versão do painel: {carga.dados.versao_painel || "—"}</p>}
      <Evolucao />
      <details class="notas-tecnicas">
        <summary>Histórico técnico (para quem mantém o painel)</summary>
        {carga.erro && <p class="msg-erro">Não foi possível carregar o histórico técnico.</p>}
        {carga.dados && (carga.dados.texto ? <NotasDeVersao texto={carga.dados.texto} /> : <p>Sem notas de versão.</p>)}
      </details>
    </Modal>
  );
}

/** Endereços conhecidos da mesa da igreja: cabo de rede (LAN fixa) e o Wi-Fi que a própria mesa cria. */
export const ENDERECOS_CONHECIDOS: ReadonlyArray<{ ip: string; rotulo: string }> = [
  { ip: "192.168.1.1", rotulo: "Cabo de rede" },
  { ip: "172.14.45.1", rotulo: "Wi-Fi da própria mesa" },
];

/** Endereço da mesa: testar e usar. Só o administrador chega aqui. */
export function ModalConectarMesa({ aoFechar, procurarAoAbrir = false }: { aoFechar: () => void; procurarAoAbrir?: boolean }) {
  const [ip, setIp] = useState(ipMesa.value);
  const [teste, setTeste] = useState<RespostaTesteMesa | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [procurando, setProcurando] = useState(false);
  const [busca, setBusca] = useState<RespostaProcuraMesa | null>(null);

  const procurar = async () => {
    setProcurando(true);
    setErro("");
    setTeste(null);
    try {
      setBusca(await api.procurarMesa());
    } catch (e) {
      setBusca(null);
      setErro(mensagemDe(e, "Não foi possível procurar a mesa."));
    } finally {
      setProcurando(false);
    }
  };

  useEffect(() => {
    if (procurarAoAbrir) void procurar();
  }, []);

  const executar = async (apenasTestar: boolean, endereco?: string) => {
    const alvo = (endereco ?? ip).trim();
    if (!alvo) return;
    setOcupado(true);
    setErro("");
    try {
      const r = await api.conectarMesa(alvo, apenasTestar);
      if (apenasTestar) setTeste(r);
      else {
        ipMesa.value = alvo;
        mostrarAviso(`Endereço da mesa atualizado para ${alvo}.`, "sucesso");
        aoFechar();
      }
    } catch (e) {
      setTeste(null);
      setErro(mensagemDe(e, "Não foi possível falar com o painel."));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      aberto
      titulo="Conectar à mesa"
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao ocupado={ocupado} onClick={() => void executar(true)}>
            Testar conexão
          </Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={() => void executar(false)}>
            Usar esta mesa
          </Botao>
        </>
      }
    >
      <div class="formulario">
        <div class="procura-mesa">
          <Botao variante="primario" ocupado={procurando} onClick={() => void procurar()}>
            {procurando ? "Procurando… (até 20 s)" : "Procurar a mesa na rede"}
          </Botao>
          <p class="suave">Acha a mesa sozinho, sem digitar o endereço. Só olha a rede local e não atrapalha quem já está usando a mesa.</p>
          {busca && (
            <div role="status" aria-live="polite">
              {busca.achados.length === 0 ? (
                <p class="msg-erro">{mensagemNadaAchado(busca.redes)}</p>
              ) : (
                <>
                  <p class="suave">{resumoDaBusca(busca.achados, busca.tempo_s)}</p>
                  <ul class="lista-achados">
                    {busca.achados.map((a) => (
                      <li key={a.ip} class={`achado${a.confirmada ? " achado-confirmado" : ""}`}>
                        <div>
                          <strong>{a.ip}</strong>
                          <small class="suave"> · {descricaoDoAchado(a)}</small>
                          <div class={classeDaEtiqueta(a)}>{etiquetaDoAchado(a)}</div>
                        </div>
                        {!a.conectada &&
                          (podeUsarComUmToque(a) ? (
                            <Botao variante="primario" ocupado={ocupado} aria-label={`Usar a mesa ${a.ip}`} onClick={() => void executar(false, a.ip)}>
                              Usar esta mesa
                            </Botao>
                          ) : (
                            <Botao aria-label={`Escolher ${a.ip}`} onClick={() => setIp(a.ip)}>
                              Escolher
                            </Botao>
                          ))}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
        <CampoTexto rotulo="Endereço IP da mesa" value={ip} inputMode="decimal" onInput={(e) => setIp((e.target as HTMLInputElement).value)} />
        <p class="suave">A mesa responde na porta 8088. PC e mesa precisam estar no mesmo roteador.</p>
        <div class="linha">
          {ENDERECOS_CONHECIDOS.map((e) => (
            <Botao key={e.ip} variante="fantasma" onClick={() => setIp(e.ip)}>
              {e.rotulo}: {e.ip}
            </Botao>
          ))}
        </div>
        {teste && (
          <p role="status" class={teste.mesa_encontrada ? "msg-ok" : "msg-erro"}>
            {teste.mesa_encontrada
              ? `Mesa encontrada: ${teste.modelo} · firmware ${textoFirmware(teste.firmware)} · resposta em ${teste.tempo_resposta_ms} ms`
              : `Mesa não respondeu. Confira se está ligada e no mesmo roteador. (${teste.mensagem})`}
          </p>
        )}
        {erro && (
          <p class="msg-erro" role="alert">
            {erro}
          </p>
        )}
      </div>
    </Modal>
  );
}
