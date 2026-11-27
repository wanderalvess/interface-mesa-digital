import { useRef, useState } from "preact/hooks";
import { api } from "../api/rest";
import type { AjustesCanal, Preset } from "../api/tipos";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { confirmar } from "../componentes/Confirmacao";
import { Modal } from "../componentes/Modal";
import { mensagemDe, useCarga } from "../componentes/useCarga";
import { agruparPorCategoria, lerArquivo, nomeDoArquivo, paraArquivo, resumoPreset } from "../dominio/presets";
import { mostrarAviso } from "../estado/avisos";
import { estadoLido } from "../estado/mesa";

interface Desfazer {
  nome: string;
  anterior: AjustesCanal | null;
}

function baixar(nome: string, conteudo: string): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SalvarComoPreset({ c, aoFechar, aoSalvar }: { c: number; aoFechar: () => void; aoSalvar: (p: Preset) => void }) {
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState("Meus");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const salvar = async () => {
    setOcupado(true);
    setErro("");
    try {
      const { ajustes } = await api.ajustesDoCanal(c);
      const r = await api.salvarPreset({ nome: nome.trim(), categoria: categoria.trim() || "Meus", descricao: `Salvo a partir do CH ${c}.`, ajustes });
      mostrarAviso(`Preset "${r.preset.nome}" salvo.`, "sucesso");
      aoSalvar(r.preset);
    } catch (e) {
      setErro(mensagemDe(e, "Não foi possível salvar o preset."));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      aberto
      titulo={`Salvar o CH ${c} como preset`}
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" ocupado={ocupado} disabled={!nome.trim()} onClick={() => void salvar()}>
            Salvar preset
          </Botao>
        </>
      }
    >
      <p class="suave">Guarda o EQ, o gate e o compressor deste canal como estão agora. Volume, ganho e 48 V não entram.</p>
      <CampoTexto rotulo="Nome do preset" value={nome} maxLength={40} placeholder="ex.: Voz do pastor" onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
      <CampoTexto rotulo="Categoria" value={categoria} maxLength={30} onInput={(e) => setCategoria((e.target as HTMLInputElement).value)} />
      {erro && (
        <p class="login-erro" role="alert">
          {erro}
        </p>
      )}
    </Modal>
  );
}

/** Cartão de presets da tela do canal. Só aparece para quem pode mexer em EQ e dinâmica do canal. */
export function PresetsCanal({ c }: { c: number }) {
  const carga = useCarga(() => api.presets());
  const [escolhido, setEscolhido] = useState("fabrica-voz-masculina");
  const [aplicando, setAplicando] = useState(false);
  const [desfazer, setDesfazer] = useState<Desfazer | null>(null);
  const [salvando, setSalvando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const lido = estadoLido.value;

  const fabrica = carga.dados?.fabrica ?? [];
  const meus = carga.dados?.meus ?? [];
  const todos = [...fabrica, ...meus];
  const preset = todos.find((p) => p.id === escolhido) ?? todos[0];

  const aplicar = async (alvo: Preset) => {
    const ok = await confirmar({
      titulo: `Aplicar "${alvo.nome}" no CH ${c}?`,
      texto: "Troca agora o EQ, o gate e o compressor deste canal. Volume, ganho e 48 V não mudam. Dá para desfazer logo em seguida.",
      confirmar: "Aplicar",
    });
    if (!ok) return;
    setAplicando(true);
    try {
      const r = await api.aplicarAjustes(c, alvo.ajustes);
      setDesfazer({ nome: alvo.nome, anterior: r.anterior });
      mostrarAviso(`Preset "${alvo.nome}" aplicado no CH ${c}.`, "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível aplicar o preset."), "erro", 6000);
    } finally {
      setAplicando(false);
    }
  };

  const voltar = async () => {
    if (!desfazer?.anterior) return;
    setAplicando(true);
    try {
      await api.aplicarAjustes(c, desfazer.anterior);
      mostrarAviso(`CH ${c} voltou ao que era antes de "${desfazer.nome}".`, "sucesso");
      setDesfazer(null);
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível desfazer."), "erro", 6000);
    } finally {
      setAplicando(false);
    }
  };

  const excluir = async (alvo: Preset) => {
    const ok = await confirmar({ titulo: `Excluir o preset "${alvo.nome}"?`, texto: "Ele some para todo mundo. Os canais não mudam.", confirmar: "Excluir", perigo: true });
    if (!ok) return;
    try {
      await api.excluirPreset(alvo.id);
      mostrarAviso(`Preset "${alvo.nome}" excluído.`, "sucesso");
      setEscolhido("fabrica-voz-masculina");
      carga.recarregar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível excluir."), "erro");
    }
  };

  const importar = async (f: File | undefined) => {
    if (!f) return;
    try {
      const novo = lerArquivo(await f.text());
      const r = await api.salvarPreset(novo);
      mostrarAviso(`Preset "${r.preset.nome}" importado.`, "sucesso");
      setEscolhido(r.preset.id);
      carga.recarregar();
    } catch (e) {
      mostrarAviso(e instanceof Error && !("status" in e) ? e.message : mensagemDe(e, "Não foi possível importar."), "erro", 6000);
    } finally {
      if (arquivo.current) arquivo.current.value = "";
    }
  };

  return (
    <section class="cartao" aria-labelledby={`titulo-presets-${c}`}>
      <header class="cartao-cabecalho">
        <h2 id={`titulo-presets-${c}`}>Presets</h2>
      </header>
      <p class="suave">Pontos de partida para EQ, gate e compressor. Ajuste ouvindo depois. Não mexem no volume, no ganho nem no 48 V.</p>

      {carga.erro && <p role="alert">{carga.erro}</p>}
      {carga.carregando && !carga.dados && <p class="suave">Carregando presets…</p>}

      {preset && (
        <>
          <label class="campo-rotulo" for={`preset-${c}`}>
            Escolher preset
          </label>
          <select id={`preset-${c}`} class="seletor" value={preset.id} onChange={(e) => setEscolhido((e.target as HTMLSelectElement).value)}>
            {agruparPorCategoria(fabrica).map(([cat, lista]) => (
              <optgroup key={cat} label={cat}>
                {lista.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </optgroup>
            ))}
            {meus.length > 0 && (
              <optgroup label="Meus presets">
                {meus.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} ({p.categoria})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {preset.descricao && <p class="suave">{preset.descricao}</p>}
          <ul class="presets-resumo">
            {resumoPreset(preset.ajustes).map((linha) => (
              <li key={linha}>{linha}</li>
            ))}
          </ul>
          <div class="linha">
            <Botao variante="primario" ocupado={aplicando} disabled={!lido} onClick={() => void aplicar(preset)}>
              Aplicar no CH {c}
            </Botao>
            {!preset.fabrica && (
              <>
                <Botao onClick={() => baixar(nomeDoArquivo(preset), paraArquivo(preset))}>Exportar</Botao>
                <Botao variante="perigo" onClick={() => void excluir(preset)}>
                  Excluir
                </Botao>
              </>
            )}
          </div>
        </>
      )}

      {desfazer && (
        <div class="faixa-desfazer" role="status">
          {desfazer.anterior ? (
            <>
              <span>
                "{desfazer.nome}" aplicado no CH {c}.
              </span>
              <Botao ocupado={aplicando} onClick={() => void voltar()}>
                Desfazer
              </Botao>
            </>
          ) : (
            <span>"{desfazer.nome}" aplicado. Não dá para desfazer: o painel ainda não tinha lido o EQ e a dinâmica deste canal.</span>
          )}
        </div>
      )}

      <div class="linha">
        <Botao disabled={!lido} onClick={() => setSalvando(true)}>
          Salvar o CH {c} como preset
        </Botao>
        <Botao onClick={() => arquivo.current?.click()}>Importar arquivo</Botao>
        <input
          ref={arquivo}
          type="file"
          accept=".json,application/json"
          class="so-leitor"
          tabIndex={-1}
          aria-label="Arquivo de preset para importar"
          onChange={(e) => void importar((e.target as HTMLInputElement).files?.[0])}
        />
      </div>

      {salvando && (
        <SalvarComoPreset
          c={c}
          aoFechar={() => setSalvando(false)}
          aoSalvar={(p) => {
            setSalvando(false);
            setEscolhido(p.id);
            carga.recarregar();
          }}
        />
      )}
    </section>
  );
}
