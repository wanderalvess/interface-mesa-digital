import { useEffect, useState } from "preact/hooks";
import { api } from "../api/rest";
import type { RespostaProcuraMesa } from "../api/tipos";
import { Botao } from "../componentes/Botao";
import { ComoConectar } from "../componentes/ComoConectar";
import { mensagemDe } from "../componentes/useCarga";
import { classeDaEtiqueta, descricaoDoAchado, eDeOutroModelo, etiquetaDoAchado, mensagemNadaAchado } from "../dominio/descoberta";
import { mostrarAviso } from "../estado/avisos";
import { conexao, iniciarTempoReal } from "../estado/controlador";
import { ipMesa, modoDemo } from "../estado/mesa";
import { fecharOnboarding } from "../estado/onboarding";
import { irPara, telaInicial } from "../estado/roteador";
import { ModalConectarMesa } from "./sistema/Pequenos";

type Passo = "mesa" | "aparelhos";

function PassoMesa({ aoSeguir }: { aoSeguir: () => void }) {
  const [busca, setBusca] = useState<RespostaProcuraMesa | null>(null);
  const [procurando, setProcurando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [manual, setManual] = useState(false);
  const conectada = conexao.value === "conectado";

  const procurar = async () => {
    setProcurando(true);
    try {
      setBusca(await api.procurarMesa());
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível procurar a mesa."), "erro");
    } finally {
      setProcurando(false);
    }
  };
  useEffect(() => {
    void procurar();
  }, []);

  const usar = async (ip: string) => {
    setOcupado(true);
    try {
      await api.conectarMesa(ip, false);
      ipMesa.value = ip;
      mostrarAviso(`Mesa configurada em ${ip}.`, "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível usar este endereço."), "erro");
    } finally {
      setOcupado(false);
    }
  };

  const ativarDemo = async () => {
    setOcupado(true);
    try {
      const r = await api.definirModoDemo(true);
      modoDemo.value = r.modo_demo;
      iniciarTempoReal();
      mostrarAviso("Modo Demonstração ativado: uma mesa virtual para você conhecer o painel.", "sucesso", 5000);
      aoSeguir();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível ativar o Modo Demonstração."), "erro");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <h2>Conectar à mesa</h2>
      {conectada || modoDemo.value ? (
        <p class="msg-ok" role="status">
          <strong>{modoDemo.value ? "Modo Demonstração ativo." : "Mesa conectada!"}</strong> Tudo certo por aqui.
        </p>
      ) : (
        <p class="suave">O painel precisa falar com a mesa pela rede (cabo ou Wi-Fi). Vamos procurar.</p>
      )}

      {procurando && (
        <p role="status" aria-live="polite">
          🔎 Procurando a mesa na rede… (até 20 segundos)
        </p>
      )}

      {!procurando && busca && busca.achados.length > 0 && (
        <ul class="lista-achados" aria-label="Mesas encontradas">
          {busca.achados.map((a) => (
            <li key={a.ip} class={`achado${a.confirmada ? " achado-confirmado" : ""}`}>
              <div>
                <strong>{a.ip}</strong>
                <small class="suave"> · {descricaoDoAchado(a)}</small>
                <div class={classeDaEtiqueta(a)}>{etiquetaDoAchado(a)}</div>
              </div>
              {!a.conectada && !eDeOutroModelo(a) && (
                <Botao variante="primario" ocupado={ocupado} onClick={() => void usar(a.ip)}>
                  Usar esta mesa
                </Botao>
              )}
            </li>
          ))}
        </ul>
      )}

      {!procurando && busca && busca.achados.length === 0 && !conectada && !modoDemo.value && <p class="msg-erro">{mensagemNadaAchado(busca.redes)}</p>}

      <div class="linha onb-acoes-meio">
        <Botao ocupado={procurando} onClick={() => void procurar()}>
          Procurar de novo
        </Botao>
        <Botao onClick={() => setManual(true)}>Digitar o IP da mesa</Botao>
        {!modoDemo.value && (
          <Botao ocupado={ocupado} onClick={() => void ativarDemo()}>
            Entrar no modo demonstração
          </Botao>
        )}
      </div>
      {!conectada && !modoDemo.value && (
        <p class="suave">Sem a mesa por perto? Dá para conectar depois (tela Sistema) ou conhecer o painel no modo demonstração, com uma mesa virtual.</p>
      )}

      <div class="onb-rodape">
        <Botao variante="fantasma" onClick={aoSeguir}>
          {conectada || modoDemo.value ? "Continuar" : "Conectar depois"}
        </Botao>
      </div>
      {manual && <ModalConectarMesa aoFechar={() => setManual(false)} />}
    </>
  );
}

/** Passo a passo opcional que aparece depois de criar o PIN. Pode ser pulado a qualquer momento. */
export function Onboarding() {
  const [passo, setPasso] = useState<Passo>("mesa");
  const concluir = () => {
    fecharOnboarding();
    irPara(telaInicial());
  };
  return (
    <div class="onb" role="dialog" aria-modal="true" aria-labelledby="onb-titulo">
      <div class="onb-caixa">
        <header class="onb-topo">
          <span id="onb-titulo" class="onb-passo">
            Configuração inicial · passo {passo === "mesa" ? 1 : 2} de 2
          </span>
          <button type="button" class="link" onClick={concluir}>
            Pular tudo
          </button>
        </header>
        <div class="onb-corpo">
          {passo === "mesa" ? (
            <PassoMesa aoSeguir={() => setPasso("aparelhos")} />
          ) : (
            <>
              <h2>Como abrir o painel nos aparelhos</h2>
              <ComoConectar />
              <div class="onb-rodape">
                <Botao variante="fantasma" onClick={() => setPasso("mesa")}>
                  Voltar
                </Botao>
                <Botao variante="primario" onClick={concluir}>
                  Concluir
                </Botao>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
