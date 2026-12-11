import { useEffect, useRef, useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { confirmar } from "../componentes/Confirmacao";
import { Modal } from "../componentes/Modal";
import { entregarArquivo } from "../componentes/entregarArquivo";

import { mensagemDe } from "../componentes/useCarga";
import {
  MAX_PASSOS, MODELOS, comCenaPrimeiro, dbParaEnvio, dbParaFader, descreverPasso, lerDb, macroDeJson, macroParaJson, problemaDaMacro,
  type Macro, type MacroNova, type Passo,
} from "../dominio/macros";
import { mostrarAviso } from "../estado/avisos";
import { fonteMacros } from "../estado/macrosLocal";
import { cenas as cenasGuardadas, mesaConectada, modoDemo, nomeDoAux, nomeDoCanal } from "../estado/mesa";
import { admin } from "../estado/sessao";

type TipoNovo = Passo["tipo"];
const CANAIS = Array.from({ length: 24 }, (_, i) => i + 1);

/** Linha para montar um passo novo. Valores em dB, como no resto do painel. */
function NovoPasso({ aoAdicionar, cenas }: { aoAdicionar: (p: Passo) => void; cenas: string[] }) {
  const [cena, setCena] = useState("");
  const [tipo, setTipo] = useState<TipoNovo>("mute");
  const [canal, setCanal] = useState(1);
  const [aux, setAux] = useState(1);
  const [grupo, setGrupo] = useState(1);
  const [ligado, setLigado] = useState(true);
  const [db, setDb] = useState("0");
  const [erro, setErro] = useState("");

  const adicionar = () => {
    setErro("");
    const n = lerDb(db);
    if ((tipo === "fader" || tipo === "envio") && n === null) return setErro("Digite o nível em dB, por exemplo -10.");
    if (tipo === "cena") {
      const nome = cena || cenas[0];
      if (!nome) return setErro("Ainda não há cena guardada. Salve uma na lista acima.");
      return aoAdicionar({ tipo, cena: nome });
    }
    if (tipo === "mute") aoAdicionar({ tipo, canal, ligado });
    else if (tipo === "fader") aoAdicionar({ tipo, canal, valor: dbParaFader(n ?? 0) });
    else if (tipo === "envio") aoAdicionar({ tipo, canal, aux, valor: dbParaEnvio(n ?? 0) });
    else if (tipo === "mute_group") aoAdicionar({ tipo, grupo, ligado });
    else aoAdicionar({ tipo: "silenciar_tudo" });
  };
  const num = (set: (n: number) => void) => (e: Event) => set(Number((e.currentTarget as HTMLSelectElement).value));
  return (
    <div class="macro-novo-passo">
      <select class="seletor" aria-label="Tipo de passo" value={tipo} onChange={(e) => setTipo((e.currentTarget as HTMLSelectElement).value as TipoNovo)}>
        <option value="mute">Mutar / abrir canal</option>
        <option value="fader">Fader do canal</option>
        <option value="envio">Envio para retorno</option>
        <option value="mute_group">Grupo de mute</option>
        <option value="silenciar_tudo">Silenciar tudo</option>
        <option value="cena">Carregar cena</option>
      </select>
      {tipo === "cena" && (
        <select class="seletor" aria-label="Cena" value={cena || cenas[0] || ""} onChange={(e) => setCena((e.currentTarget as HTMLSelectElement).value)}>
          {cenas.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      )}
      {(tipo === "mute" || tipo === "fader" || tipo === "envio") && (
        <select class="seletor" aria-label="Canal" value={canal} onChange={num(setCanal)}>
          {CANAIS.map((c) => <option key={c} value={c}>{nomeDoCanal(c)}</option>)}
        </select>
      )}
      {tipo === "envio" && (
        <select class="seletor" aria-label="Retorno" value={aux} onChange={num(setAux)}>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((a) => <option key={a} value={a}>{nomeDoAux(a)}</option>)}
        </select>
      )}
      {tipo === "mute_group" && (
        <select class="seletor" aria-label="Grupo" value={grupo} onChange={num(setGrupo)}>
          {[1, 2, 3, 4].map((g) => <option key={g} value={g}>Grupo {g}</option>)}
        </select>
      )}
      {(tipo === "mute" || tipo === "mute_group") && (
        <select class="seletor" aria-label="Ação" value={ligado ? "1" : "0"} onChange={(e) => setLigado((e.currentTarget as HTMLSelectElement).value === "1")}>
          <option value="1">{tipo === "mute" ? "Mutar" : "Ativar"}</option>
          <option value="0">{tipo === "mute" ? "Abrir" : "Desativar"}</option>
        </select>
      )}
      {(tipo === "fader" || tipo === "envio") && (
        <input class="entrada-texto" aria-label="Nível em dB" inputMode="decimal" value={db} onInput={(e) => setDb((e.currentTarget as HTMLInputElement).value)} size={6} />
      )}
      <Botao onClick={adicionar}>Adicionar passo</Botao>
      {erro && <p class="msg-erro" role="alert">{erro}</p>}
    </div>
  );
}

function Editor({ inicial, id, cenas, aoFechar, aoSalvar }: { inicial: MacroNova; id: string | null; cenas: string[]; aoFechar: () => void; aoSalvar: () => void }) {
  const [m, setM] = useState<MacroNova>(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const salvar = async () => {
    const p = problemaDaMacro(m);
    if (p) return setErro(p);
    setOcupado(true);
    setErro("");
    try {
      if (id) await fonteMacros().editarMacro(id, { ...m, nome: m.nome.trim() });
      else await fonteMacros().criarMacro({ ...m, nome: m.nome.trim() });
      mostrarAviso("Macro salva.", "sucesso");
      aoSalvar();
    } catch (e) {
      setErro(mensagemDe(e, "Não foi possível salvar a macro."));
      setOcupado(false);
    }
  };
  const mover = (i: number, d: number) =>
    setM((a) => {
      const l = [...a.passos];
      const j = i + d;
      if (j < 0 || j >= l.length) return a;
      [l[i], l[j]] = [l[j]!, l[i]!];
      return { ...a, passos: comCenaPrimeiro(l) };
    });
  return (
    <Modal
      aberto
      titulo={id ? "Editar macro" : "Nova macro"}
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={() => void salvar()}>Salvar macro</Botao>
        </>
      }
    >
      <CampoTexto rotulo="Nome" value={m.nome} maxLength={40} onInput={(e) => setM({ ...m, nome: (e.currentTarget as HTMLInputElement).value })} />
      <CampoTexto rotulo="Descrição (opcional)" value={m.descricao} maxLength={200} onInput={(e) => setM({ ...m, descricao: (e.currentTarget as HTMLInputElement).value })} />
      <h3>Passos, na ordem em que acontecem</h3>
      {m.passos.length === 0 && <p class="suave">Nenhum passo ainda.</p>}
      <ol class="macro-passos">
        {m.passos.map((p, i) => (
          <li key={i}>
            <span>{descreverPasso(p, nomeDoCanal, nomeDoAux)}</span>
            <Botao aria-label={`Subir passo ${i + 1}`} disabled={i === 0 || p.tipo === "cena" || m.passos[i - 1]?.tipo === "cena"} onClick={() => mover(i, -1)}>↑</Botao>
            <Botao aria-label={`Descer passo ${i + 1}`} disabled={i === m.passos.length - 1 || p.tipo === "cena"} onClick={() => mover(i, 1)}>↓</Botao>
            <Botao variante="perigo" aria-label={`Remover passo ${i + 1}`} onClick={() => setM({ ...m, passos: m.passos.filter((_, k) => k !== i) })}>Remover</Botao>
          </li>
        ))}
      </ol>
      {m.passos.length < MAX_PASSOS && <NovoPasso cenas={cenas} aoAdicionar={(p) => setM((a) => ({ ...a, passos: comCenaPrimeiro([...a.passos, p]) }))} />}
      <p class="suave">Macros não mexem em 48 V nem no ganho do pré, de propósito. Faders sobem em rampa.</p>
      <p class="suave">"Carregar cena" é sempre o primeiro passo (uma cena por macro) e aplica a cena inteira, menos os canais protegidos. Se a cena mudar o 48 V de algum canal, a macro não roda: carregue a cena pela lista acima.</p>
      {erro && <p class="msg-erro" role="alert">{erro}</p>}
    </Modal>
  );
}

/** Macros: um toque, vários comandos. Todos executam; só o administrador cria e edita. */
export function Macros() {
  const [lista, setLista] = useState<Macro[]>([]);
  const [desfazer, setDesfazer] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ id: string | null; macro: MacroNova } | null>(null);
  const [ocupado, setOcupado] = useState("");
  const arquivo = useRef<HTMLInputElement>(null);
  const pronta = mesaConectada.value || modoDemo.value;

  const carregar = async () => {
    try {
      const r = await fonteMacros().macros();
      setLista(r.macros ?? []);
      setDesfazer(r.desfazer ?? null);
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível ler as macros."), "erro");
    }
  };
  useEffect(() => void carregar(), []);

  const executar = async (m: Macro) => {
    const cena = m.passos.find((p) => p.tipo === "cena");
    if (cena && cena.tipo === "cena") {
      const ok = await confirmar({
        titulo: `Executar "${m.nome}"?`,
        texto: `Esta macro carrega a cena "${cena.cena}": volumes, mutes e envios mudam para o que a cena guarda (os faders sobem aos poucos).`,
        confirmar: "Executar",
      });
      if (!ok) return;
    }
    setOcupado(m.id);
    try {
      const r = await fonteMacros().executarMacro(m.id);
      mostrarAviso(`Macro "${r.executada}" executada (${r.comandos} comandos).`, "sucesso");
      await carregar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível executar a macro."), "erro");
    } finally {
      setOcupado("");
    }
  };
  const desfazerUltima = async () => {
    try {
      const r = await fonteMacros().desfazerMacro();
      mostrarAviso(`Macro "${r.desfeita}" desfeita.`, "sucesso");
      await carregar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível desfazer."), "erro");
    }
  };
  const excluir = async (m: Macro) => {
    if (!(await confirmar({ titulo: "Excluir macro?", texto: `A macro "${m.nome}" será apagada.`, confirmar: "Excluir", perigo: true }))) return;
    try {
      await fonteMacros().excluirMacro(m.id);
      await carregar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível excluir."), "erro");
    }
  };
  const exportar = async (m: Macro) => {
    if ((await entregarArquivo(`macro-${m.nome.replace(/[^\w-]+/g, "_")}.json`, macroParaJson(m))) === "falhou") mostrarAviso("Não foi possível exportar a macro.", "erro");
  };
  const importar = async (f: File | null) => {
    if (!f) return;
    const m = macroDeJson(await f.text());
    if (!m) return mostrarAviso("Arquivo de macro inválido.", "erro");
    setEditor({ id: null, macro: m });
    if (arquivo.current) arquivo.current.value = "";
  };

  return (
    <section class="macros" aria-labelledby="titulo-macros">
      <header class="tela-cabecalho">
        <h2 id="titulo-macros">Macros</h2>
        <p class="suave">Um toque faz vários comandos, como mutar todos os microfones. Se algum passo não for permitido ao seu perfil, nada é feito.</p>
      </header>
      {desfazer && (
        <Botao class="botao-largo" onClick={() => void desfazerUltima()}>
          Desfazer "{desfazer}"
        </Botao>
      )}
      {lista.length === 0 && <p class="vazio">Nenhuma macro criada.</p>}
      <ul class="lista-cenas">
        {lista.map((m) => (
          <li key={m.id} class="cena">
            <div class="cena-info">
              <strong>{m.nome}</strong>
              <small class="suave">{m.descricao || `${m.passos.length} passo(s)`}</small>
            </div>
            <div class="cena-acoes">
              <Botao variante="primario" disabled={!pronta} ocupado={ocupado === m.id} onClick={() => void executar(m)}>Executar</Botao>
              {admin.value && (
                <>
                  <Botao onClick={() => setEditor({ id: m.id, macro: m })}>Editar</Botao>
                  <Botao onClick={() => exportar(m)}>Exportar</Botao>
                  <Botao variante="perigo" aria-label={`Excluir macro ${m.nome}`} onClick={() => void excluir(m)}>Excluir</Botao>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {admin.value && (
        <>
          <Botao class="botao-largo" onClick={() => setEditor({ id: null, macro: { nome: "", descricao: "", passos: [] } })}>+ Nova macro</Botao>
          <p class="suave">Modelos:</p>
          <div class="cena-acoes">
            {MODELOS.map((t) => (
              <Botao key={t.nome} onClick={() => setEditor({ id: null, macro: { nome: t.nome, descricao: t.descricao, passos: t.passos } })}>{t.nome}</Botao>
            ))}
            <Botao onClick={() => arquivo.current?.click()}>Importar de arquivo…</Botao>
            <input ref={arquivo} class="visualmente-oculto" tabIndex={-1} type="file" accept=".json,application/json" aria-label="Importar macro" onChange={(e) => void importar((e.currentTarget as HTMLInputElement).files?.[0] ?? null)} />
          </div>
        </>
      )}
      {editor && (
        <Editor
          cenas={cenasGuardadas.value.map((c) => c.nome)}
          inicial={editor.macro}
          id={editor.id}
          aoFechar={() => setEditor(null)}
          aoSalvar={() => {
            setEditor(null);
            void carregar();
          }}
        />
      )}
    </section>
  );
}
