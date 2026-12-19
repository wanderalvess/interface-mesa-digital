import { signal } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { ConfiguracoesGuardadas } from "./ConfiguracoesGuardadas";
import { ModalCatalogo } from "./sistema/Catalogo";
import { ModalInterface } from "./sistema/Interface";
import { ModalFone } from "./sistema/Fone";
import { confirmar } from "../componentes/Confirmacao";
import { entregarArquivo } from "../componentes/entregarArquivo";

import { GRUPOS, lerBackup, montarBackup, nomeDoArquivoDeBackup, restaurarBackup, resumoDoBackup, type ArquivoDeBackup } from "../dominio/backupApp";
import { Evolucao } from "../componentes/Evolucao";
import { LinhaFirmware } from "../componentes/LinhaFirmware";
import { CampoTexto } from "../componentes/CampoTexto";
import { SeletorTema } from "../componentes/SeletorTema";
import { mostrarAviso } from "../estado/avisos";
import { iniciarTempoReal, sair } from "../estado/controlador";
import { demoDireto, ipDireto, ipValido, ativarModoDireto } from "../estado/modoDireto";
import { telaAcesa, mudarTelaAcesa, telaAcesaSuportada } from "../estado/telaAcesa";
import { ListaAlteracoes } from "../componentes/ListaAlteracoes";
import { limparRegistros, registros } from "../mesaDireta/auditoria";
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
      <LinhaFirmware />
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

async function removerComPergunta(id: string, nome: string): Promise<void> {
  const ok = await confirmar({ titulo: `Remover o perfil "${nome}"?`, texto: "Ele some deste aparelho, com o PIN dele. A mesa não muda.", confirmar: "Remover perfil", perigo: true });
  if (ok) tentar(() => removerPerfil(id), "Perfil removido.");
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
                <Botao variante="perigo" aria-label={`Remover ${p.nome}`} disabled={p.papel === "admin" && lista.filter((x) => x.papel === "admin").length === 1} onClick={() => void removerComPergunta(p.id, p.nome)}>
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
                {p.rotulo}
              </option>
            ))}
          </select>
          </span>
        </label>
        <p class="suave">{PAPEIS_LOCAIS.find((p) => p.id === novoPapel.value)?.detalhe}</p>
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

async function limparComPergunta(quantos: number): Promise<void> {
  const ok = await confirmar({
    titulo: "Limpar o registro de alterações?",
    texto: `${quantos === 1 ? "O registro" : `Os ${quantos} registros`} deste aparelho some${quantos === 1 ? "" : "m"} e não dá para desfazer. Se quiser guardar, exporte antes. A mesa não muda.`,
    confirmar: "Limpar registro",
    perigo: true,
  });
  if (ok) limparRegistros();
}

function RegistroDeAlteracoes() {
  const todos = registros.value;
  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <h2>Registro de alterações</h2>
        <span class="suave">{todos.length === 0 ? "vazio" : `${todos.length} registros`}</span>
      </header>
      <p class="suave">Quem mexeu em quê e quando. Fica só neste aparelho (guarda os últimos 500).</p>
      <ListaAlteracoes
        registros={[...todos].reverse()}
        acoes={
          <Botao variante="perigo" disabled={todos.length === 0} onClick={() => void limparComPergunta(todos.length)}>
            Limpar registro
          </Botao>
        }
      />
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

/** Explica, no app direto, como os outros aparelhos entram. O painel do PC tem a versão com endereços na tela Sistema. */
function OutrosAparelhos() {
  return (
    <section class="cartao" aria-labelledby="titulo-outros">
      <h2 id="titulo-outros">Outros aparelhos</h2>
      <p class="suave">Quantos aparelhos a mesa aceita juntos depende da versão dela. Na 1.0.3, dois já funcionaram ao mesmo tempo nos nossos testes; nas anteriores, quem entra tira o outro. Há dois jeitos de usar mais de um aparelho:</p>
      <h3>Direto na mesa, pelo app</h3>
      <ol class="passos-reconectar">
        <li>Instale o app Mesa Digital no outro celular ou tablet e ligue-o na mesma rede da mesa (Wi-Fi ou cabo).</li>
        <li>Na primeira tela do app, digite o endereço da mesa ({ipDireto.value}) e toque em Conectar.</li>
        <li>Se um dos aparelhos cair quando o outro conectar, use um de cada vez: toque em Sair no que estava usando antes de conectar o outro.</li>
      </ol>
      <h3>Vários ao mesmo tempo, pelo computador</h3>
      <ol class="passos-reconectar">
        <li>No computador ligado à mesa, abra o programa Mesa Digital. Só ele fala com a mesa.</li>
        <li>Nos celulares e tablets, abra o navegador e digite o endereço que o programa mostra na tela Sistema, em “Como conectar” (algo como http://192.168.1.50:8000).</li>
        <li>Cada pessoa entra com o seu usuário e vê só o que o perfil dela permite.</li>
      </ol>
      <p class="suave">Misturar os dois jeitos também depende da versão da mesa: nas anteriores à 1.0.3, com o app direto conectado o computador perde a conexão, e vice-versa.</p>
    </section>
  );
}

/** Modo do mixer, tamanho dos elementos e catálogo visual (no painel do PC ficam na tela Sistema). */
function AparenciaDoMixer() {
  const [aberto, setAberto] = useState<"interface" | "catalogo" | null>(null);
  return (
    <section class="cartao">
      <h2>Aparência</h2>
      <SeletorTema />
      <div class="perfil-acoes">
        <Botao onClick={() => setAberto("interface")}>Aparência do mixer</Botao>
        <Botao onClick={() => setAberto("catalogo")}>Catálogo visual</Botao>
      </div>
      <p class="suave">Modo Normal, Analógico ou Palco, tamanho dos botões e das letras e trava do volume do canal mutado. Fica salvo neste aparelho.</p>
      {aberto === "interface" && <ModalInterface aoFechar={() => setAberto(null)} />}
      {aberto === "catalogo" && <ModalCatalogo aoFechar={() => setAberto(null)} />}
    </section>
  );
}

/** Fone e solo (modo de solo, limpar solos, PRE/POST do fone): no painel do PC fica na tela Sistema, que o app não tem. */
function FoneESolo() {
  const [aberto, setAberto] = useState(false);
  return (
    <section class="cartao" aria-labelledby="titulo-fone-solo">
      <h2 id="titulo-fone-solo">Fone e solo</h2>
      <p class="suave">Modo de solo (um por vez ou vários juntos), limpar todos os solos e o que o fone escuta, antes ou depois do volume, em cada fonte.</p>
      <Botao onClick={() => setAberto(true)}>Abrir Fone e solo</Botao>
      {aberto && <ModalFone aoFechar={() => setAberto(false)} />}
    </section>
  );
}

/** Backup do app: tudo o que está guardado neste aparelho num arquivo, e a volta. */
function BackupDoApp() {
  const campo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<ArquivoDeBackup | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [substituir, setSubstituir] = useState(false);

  const exportar = async () => {
    const b = montarBackup(localStorage, VERSAO);
    if (Object.keys(b.itens).length === 0) return mostrarAviso("Ainda não há nada guardado neste aparelho para o backup.", "aviso");
    const nome = nomeDoArquivoDeBackup();
    const texto = JSON.stringify(b, null, 1);
    const r = await entregarArquivo(nome, texto);
    if (r === "falhou") return mostrarAviso("Não foi possível gerar o arquivo de backup.", "erro");
    if (r === "baixado") mostrarAviso(`Backup salvo em ${nome}. Guarde o arquivo fora deste aparelho.`, "sucesso", 6000);
  };

  const abrir = async (f: File | null) => {
    if (campo.current) campo.current.value = "";
    if (!f) return;
    const b = lerBackup(await f.text());
    if (!b) return mostrarAviso("Este arquivo não é um backup do app.", "erro");
    const resumo = resumoDoBackup(b);
    if (resumo.length === 0) return mostrarAviso("O backup está vazio.", "aviso");
    setArquivo(b);
    setMarcados(resumo.map((r) => r.grupo.id));
    setSubstituir(false);
  };

  const restaurar = async () => {
    if (!arquivo || marcados.length === 0) return;
    if (substituir) {
      const ok = await confirmar({ titulo: "Substituir o que está neste aparelho?", texto: "Nos itens marcados, o que existe hoje neste aparelho é apagado e fica só o que veio no arquivo.", confirmar: "Substituir", perigo: true });
      if (!ok) return;
    }
    try {
      restaurarBackup(arquivo, marcados, substituir ? "substituir" : "juntar", localStorage);
    } catch {
      return mostrarAviso("Não foi possível gravar neste aparelho (sem espaço).", "erro");
    }
    mostrarAviso("Backup restaurado. O app vai recarregar. A mesa não foi alterada.", "sucesso");
    setTimeout(() => location.reload(), 1200);
  };

  const resumo = arquivo ? resumoDoBackup(arquivo) : [];
  return (
    <section class="cartao" aria-labelledby="titulo-backup-app">
      <h2 id="titulo-backup-app">Backup do app</h2>
      <p class="suave">
        Guarda num arquivo o que está neste aparelho: {GRUPOS.map((g) => g.rotulo.toLowerCase()).join("; ")}. Serve para não perder nada se o aparelho quebrar e para levar tudo a outro tablet ou celular. Perfis e PINs não entram.
      </p>
      <div class="perfil-acoes">
        <Botao variante="primario" onClick={() => void exportar()}>Fazer backup</Botao>
        <Botao onClick={() => campo.current?.click()}>Restaurar de um arquivo…</Botao>
        <input ref={campo} class="visualmente-oculto" tabIndex={-1} type="file" accept=".json,application/json" aria-label="Arquivo de backup" onChange={(e) => void abrir((e.currentTarget as HTMLInputElement).files?.[0] ?? null)} />
      </div>
      {arquivo && (
        <div class="backup-app-previa">
          <h3>O que restaurar{arquivo.criado ? ` (backup de ${new Date(arquivo.criado).toLocaleDateString("pt-BR")})` : ""}</h3>
          {resumo.map(({ grupo, quantos }) => (
            <label key={grupo.id} class="copia-opcao">
              <input type="checkbox" checked={marcados.includes(grupo.id)} onChange={() => setMarcados((m) => (m.includes(grupo.id) ? m.filter((x) => x !== grupo.id) : [...m, grupo.id]))} />
              <span>
                <strong>{grupo.rotulo}</strong> <span class="suave">({quantos}) {grupo.descricao}</span>
              </span>
            </label>
          ))}
          <label class="copia-opcao">
            <input type="checkbox" checked={substituir} onChange={() => setSubstituir(!substituir)} />
            <span>
              <strong>Substituir o que já existe</strong> <span class="suave">Desmarcado, o app só acrescenta o que falta e mantém o que você já tem.</span>
            </span>
          </label>
          <div class="perfil-acoes">
            <Botao variante="primario" disabled={marcados.length === 0} onClick={() => void restaurar()}>Restaurar</Botao>
            <Botao variante="fantasma" onClick={() => setArquivo(null)}>Cancelar</Botao>
          </div>
          <p class="suave">Restaurar só muda o que está guardado no aparelho. A mesa não recebe nenhum comando.</p>
        </div>
      )}
    </section>
  );
}

type SecaoConfig = "mesa" | "acesso" | "registro" | "sobre";
const SECOES: ReadonlyArray<{ id: SecaoConfig; rotulo: string }> = [
  { id: "mesa", rotulo: "Mesa" },
  { id: "acesso", rotulo: "Acesso" },
  { id: "registro", rotulo: "Registro" },
  { id: "sobre", rotulo: "Sobre" },
];
const secaoConfig = signal<SecaoConfig>("mesa");

/** Configurações do app direto (só administrador), em abas: mesa e tela, acesso, registro e sobre. */
export function Configuracoes() {
  const ativa = secaoConfig.value;
  return (
    <section class="tela" aria-labelledby="titulo-config">
      <header class="tela-cabecalho">
        <h1 id="titulo-config">Configurações</h1>
        <p class="suave">Ajustes deste aparelho.</p>
      </header>
      <div class="abas config-abas" role="tablist" aria-label="Seções das configurações">
        {SECOES.map((sec) => (
          <button key={sec.id} type="button" role="tab" class="aba" aria-selected={ativa === sec.id} onClick={() => (secaoConfig.value = sec.id)}>
            {sec.rotulo}
          </button>
        ))}
      </div>
      {ativa === "mesa" && (
        <div class="config-grade">
          <Mesa />
          <AparenciaDoMixer />
          <FoneESolo />
          <ConfiguracoesGuardadas />
          <BackupDoApp />
          <TelaAcesa />
          <OutrosAparelhos />
        </div>
      )}
      {ativa === "acesso" && (
        <div class="config-grade">
          <Sessao />
          <Perfis />
        </div>
      )}
      {ativa === "registro" && <div class="config-grade config-grade-unica"><RegistroDeAlteracoes /></div>}
      {ativa === "sobre" && (
        <div class="config-grade">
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
          <section class="cartao config-evolucao">
            <h2>Evolução</h2>
            <p class="suave">O que já está disponível em cada versão e o que vem a seguir.</p>
            <Evolucao />
          </section>
        </div>
      )}
    </section>
  );
}
