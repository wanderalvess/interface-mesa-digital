import { signal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { Evolucao } from "../componentes/Evolucao";
import { CampoTexto } from "../componentes/CampoTexto";
import { SeletorTema } from "../componentes/SeletorTema";
import { mostrarAviso } from "../estado/avisos";
import { iniciarTempoReal, sair } from "../estado/controlador";
import { demoDireto, ipDireto, ipValido, ativarModoDireto } from "../estado/modoDireto";
import { telaAcesa, mudarTelaAcesa, telaAcesaSuportada } from "../estado/telaAcesa";
import { formatarQuando, limparRegistros, registros } from "../mesaDireta/auditoria";
import {
  adicionarPerfil,
  definirPinDoPerfil,
  mudarPoliticaPin,
  PAPEIS_LOCAIS,
  politicaPin,
  POLITICAS_PIN,
  perfilAtivo,
  perfis,
  pinValido,
  removerPerfil,
  type PapelLocal,
} from "../mesaDireta/perfis";

declare const __VERSAO_APP__: string;
const VERSAO = typeof __VERSAO_APP__ !== "undefined" ? __VERSAO_APP__ : "desenvolvimento";

/** Função fixa: o foco vai ao campo uma vez, quando ele aparece. */
function focarAoAparecer(el: HTMLInputElement | null): void {
  el?.focus();
}

const ipTexto = signal(ipDireto.peek());
const novoNome = signal("");
const novoPapel = signal<PapelLocal>("basico");
const novoPin = signal("");
const pinEditando = signal<{ id: string; pin: string } | null>(null);

function tentar(acao: () => void, sucesso?: string): void {
  try {
    acao();
    if (sucesso) mostrarAviso(sucesso, "sucesso", 2500);
  } catch (e) {
    mostrarAviso(e instanceof Error ? e.message : String(e), "erro", 5000);
  }
}

function rotuloDoPapel(papel: string): string {
  return PAPEIS_LOCAIS.find((p) => p.id === papel)?.rotulo ?? papel;
}

function Mesa() {
  const mudou = ipTexto.value.trim() !== ipDireto.value;
  const valido = ipValido(ipTexto.value);
  return (
    <section class="cartao">
      <h2>Mesa</h2>
      {demoDireto.value ? (
        <p class="suave">Você está na demonstração: o endereço só vale quando conectar de verdade.</p>
      ) : (
        <p class="suave">Endereço da mesa na rede. Ao salvar, o app reconecta.</p>
      )}
      <CampoTexto
        rotulo="Endereço da mesa"
        value={ipTexto.value}
        inputMode="decimal"
        autocomplete="off"
        placeholder="172.14.45.1"
        onInput={(e) => (ipTexto.value = (e.target as HTMLInputElement).value)}
      />
      {!valido && ipTexto.value !== "" && <p class="suave">Use quatro números de 0 a 255 separados por ponto.</p>}
      <Botao
        variante="primario"
        disabled={!valido || !mudou}
        onClick={() => {
          ativarModoDireto(ipTexto.value);
          if (!demoDireto.value) iniciarTempoReal();
          mostrarAviso("Endereço salvo.", "sucesso", 2500);
        }}
      >
        Salvar e reconectar
      </Botao>
    </section>
  );
}

function Perfis() {
  const lista = perfis.value;
  const ativo = perfilAtivo.value;
  const editando = pinEditando.value;
  return (
    <section class="cartao">
      <h2>Perfis e PIN</h2>
      <p class="suave">Os perfis ficam guardados neste aparelho. O PIN evita que alguém mexa sem querer; não é uma proteção contra quem tem acesso ao aparelho.</p>
      <ul class="perfis-lista" aria-label="Perfis do aparelho">
        {lista.map((p) => (
          <li key={p.id} class="perfil-linha">
            <span>
              <strong>{p.nome}</strong>
              <span class="suave"> · {rotuloDoPapel(p.papel)} · {p.pin ? "com PIN" : "sem PIN"}{p.id === ativo.id ? " · você" : ""}</span>
            </span>
            {editando?.id === p.id ? (
              <span class="perfil-acoes">
                <span class="campo-caixa">
                  <input
                    class="campo-entrada"
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    aria-label={`Novo PIN de ${p.nome}`}
                    value={editando.pin}
                    ref={focarAoAparecer}
                    onInput={(e) => (pinEditando.value = { id: p.id, pin: (e.target as HTMLInputElement).value.replace(/\D/g, "") })}
                  />
                </span>
                <Botao
                  variante="primario"
                  disabled={!pinValido(editando.pin)}
                  onClick={() => {
                    tentar(() => definirPinDoPerfil(p.id, editando.pin), "PIN salvo.");
                    pinEditando.value = null;
                  }}
                >
                  Salvar
                </Botao>
                <Botao onClick={() => (pinEditando.value = null)}>Cancelar</Botao>
              </span>
            ) : (
              <span class="perfil-acoes">
                <Botao aria-label={`${p.pin ? "Trocar" : "Definir"} PIN de ${p.nome}`} onClick={() => (pinEditando.value = { id: p.id, pin: "" })}>
                  {p.pin ? "Trocar PIN" : "Definir PIN"}
                </Botao>
                {p.pin && (
                  <Botao aria-label={`Tirar PIN de ${p.nome}`} onClick={() => tentar(() => definirPinDoPerfil(p.id, null), "PIN retirado.")}>
                    Tirar PIN
                  </Botao>
                )}
                <Botao variante="perigo" aria-label={`Remover ${p.nome}`} disabled={p.papel === "admin" && lista.filter((x) => x.papel === "admin").length === 1} onClick={() => tentar(() => removerPerfil(p.id), "Perfil removido.")}>
                  Remover
                </Botao>
              </span>
            )}
          </li>
        ))}
      </ul>

      <h3>Novo perfil</h3>
      <form
        class="login-campos"
        onSubmit={(e) => {
          e.preventDefault();
          tentar(() => {
            adicionarPerfil(novoNome.value, novoPapel.value, novoPin.value || undefined);
            novoNome.value = "";
            novoPin.value = "";
          }, "Perfil criado.");
        }}
      >
        <CampoTexto rotulo="Nome" value={novoNome.value} maxLength={24} autocomplete="off" onInput={(e) => (novoNome.value = (e.target as HTMLInputElement).value)} />
        <label class="campo">
          <span class="campo-rotulo">Tipo</span>
          <span class="campo-caixa">
          <select class="campo-entrada" value={novoPapel.value} onChange={(e) => (novoPapel.value = (e.target as HTMLSelectElement).value as PapelLocal)}>
            {PAPEIS_LOCAIS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.rotulo} ({p.detalhe})
              </option>
            ))}
          </select>
          </span>
        </label>
        <CampoTexto
          rotulo="PIN (opcional, 4 a 8 números)"
          type="password"
          inputMode="numeric"
          maxLength={8}
          autocomplete="off"
          value={novoPin.value}
          onInput={(e) => (novoPin.value = (e.target as HTMLInputElement).value.replace(/\D/g, ""))}
        />
        <Botao
          type="submit"
          disabled={!novoNome.value.trim() || (novoPin.value !== "" && !pinValido(novoPin.value))}
        >
          Criar perfil
        </Botao>
      </form>
    </section>
  );
}

function Sessao() {
  return (
    <section class="cartao">
      <h2>Sessão</h2>
      <p class="suave">Por padrão o app fica conectado no perfil escolhido até você tocar em Sair. Se preferir, peça o PIN de novo:</p>
      <div class="abas abas-segmento" role="group" aria-label="Pedir o PIN de novo">
        {POLITICAS_PIN.map((o) => (
          <button key={o.id} type="button" class="aba" aria-pressed={politicaPin.value === o.id} onClick={() => mudarPoliticaPin(o.id)}>
            {o.rotulo}
          </button>
        ))}
      </div>
    </section>
  );
}

const mostrarTodos = signal(false);
const POR_PAGINA = 30;

function RegistroDeAlteracoes() {
  const todos = registros.value;
  const recentes = [...todos].reverse();
  const visiveis = mostrarTodos.value ? recentes : recentes.slice(0, POR_PAGINA);
  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <h2>Registro de alterações</h2>
        <span class="suave">{todos.length === 0 ? "vazio" : `${todos.length} registros`}</span>
      </header>
      <p class="suave">Quem mexeu em quê e quando. Fica só neste aparelho (guarda os últimos 500).</p>
      {visiveis.length === 0 ? (
        <p class="suave">Ainda não há alterações registradas.</p>
      ) : (
        <ul class="registro-lista" aria-label="Alterações registradas">
          {visiveis.map((r, i) => (
            <li key={`${r.t}-${i}`}>
              <span class="registro-quando">{formatarQuando(r.t)}</span>
              <strong>{r.quem}</strong>
              <span>{r.acao}</span>
            </li>
          ))}
        </ul>
      )}
      <div class="perfil-acoes">
        {recentes.length > POR_PAGINA && (
          <Botao onClick={() => (mostrarTodos.value = !mostrarTodos.value)}>{mostrarTodos.value ? "Mostrar só as últimas" : `Mostrar tudo (${recentes.length})`}</Botao>
        )}
        <Botao variante="perigo" disabled={todos.length === 0} onClick={limparRegistros}>
          Limpar registro
        </Botao>
      </div>
    </section>
  );
}

function TelaAcesa() {
  useEffect(() => {
    // o travamento some sozinho quando o app vai para segundo plano; pede de novo ao voltar
    const voltou = () => {
      if (document.visibilityState === "visible" && telaAcesa.value) void mudarTelaAcesa(true);
    };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, []);
  return (
    <section class="cartao">
      <h2>Tela</h2>
      <div class="linha">
        <button
          type="button"
          role="switch"
          class="interruptor"
          aria-checked={telaAcesa.value}
          aria-label="Manter a tela acesa"
          disabled={!telaAcesaSuportada()}
          onClick={() => void mudarTelaAcesa(!telaAcesa.value)}
        >
          <span />
        </button>
        <span>Manter a tela acesa enquanto o app está aberto</span>
      </div>
      {!telaAcesaSuportada() && <p class="suave">Este aparelho não permite travar a tela acesa pelo app.</p>}
    </section>
  );
}

/** Configurações do app direto (só administrador): mesa, aparência, perfis e PIN, tela e versão. */
export function Configuracoes() {
  return (
    <section class="tela" aria-labelledby="titulo-config">
      <header class="tela-cabecalho">
        <h1 id="titulo-config">Configurações</h1>
        <p class="suave">Ajustes deste aparelho.</p>
      </header>
      <Mesa />
      <section class="cartao">
        <h2>Aparência</h2>
        <SeletorTema />
      </section>
      <TelaAcesa />
      <Sessao />
      <Perfis />
      <RegistroDeAlteracoes />
      <section class="cartao">
        <h2>Evolução</h2>
        <p class="suave">O que já está disponível em cada versão e o que vem a seguir.</p>
        <details>
          <summary>Ver a evolução</summary>
          <Evolucao />
        </details>
      </section>
      <section class="cartao">
        <h2>Sobre</h2>
        <p>
          Versão do app: <strong>{VERSAO}</strong>
        </p>
        <p class="suave">Nomes dos canais e dos retornos se mudam na própria tela do canal ou do retorno.</p>
        <Botao variante="perigo" onClick={() => sair()}>
          Sair
        </Botao>
      </section>
    </section>
  );
}
