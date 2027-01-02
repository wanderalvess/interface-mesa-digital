import { entregarArquivo } from "../componentes/entregarArquivo";
import { useRef, useState } from "preact/hooks";
import { api } from "../api/rest";
import type { Preset } from "../api/tipos";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { confirmar } from "../componentes/Confirmacao";
import { Modal } from "../componentes/Modal";
import { mensagemDe, useCarga } from "../componentes/useCarga";
import { agruparPorCategoria, combinaComBusca, lerArquivo, mesclarAjustes, nomeDoArquivo, paraArquivo, PARTES_DO_PRESET, resumoPreset, type ParteDoPreset } from "../dominio/presets";
import { mostrarAviso } from "../estado/avisos";
import { guardarDesfazerPreset, presetsParaDesfazer } from "../estado/canal";
import { estadoLido, rotuloDoCanal } from "../estado/mesa";
import { modoDireto } from "../estado/modoDireto";
import { presetsLocal } from "../estado/presetsLocal";

/** No app direto não há servidor do PC: os presets vêm do código e os do usuário ficam neste aparelho. */
const fonte = () => (modoDireto.peek() ? presetsLocal : api);


function baixar(nome: string, conteudo: string): void {
  void entregarArquivo(nome, conteudo);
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
      const { ajustes } = await fonte().ajustesDoCanal(c);
      const r = await fonte().salvarPreset({ nome: nome.trim(), categoria: categoria.trim() || "Meus", descricao: `Salvo a partir do ${rotuloDoCanal(c)}.`, ajustes });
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
      titulo={`Salvar o ${rotuloDoCanal(c)} como preset`}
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

/** Aba Presets da tela do canal: escolher e aplicar, salvar e importar. Só aparece para quem pode mexer em EQ e dinâmica do canal. */
export function PresetsCanal({ c }: { c: number }) {
  const carga = useCarga(() => fonte().presets());
  const [escolhido, setEscolhido] = useState("fabrica-voz-masculina");
  const [aplicando, setAplicando] = useState(false);
  const desfazer = presetsParaDesfazer.value[c] ?? null;
  const [salvando, setSalvando] = useState(false);
  const [busca, setBusca] = useState("");
  const [parte, setParte] = useState<ParteDoPreset>("tudo");
  const arquivo = useRef<HTMLInputElement>(null);
  const lido = estadoLido.value;

  const fabricaTodos = carga.dados?.fabrica ?? [];
  const meusTodos = carga.dados?.meus ?? [];
  const fabrica = fabricaTodos.filter((p) => combinaComBusca(p, busca));
  const meus = meusTodos.filter((p) => combinaComBusca(p, busca));
  const todos = [...fabrica, ...meus];
  // Só vale o que está à vista na lista: com a busca, texto e Aplicar nunca ficam em um preset escondido.
  const preset = todos.find((p) => p.id === escolhido) ?? todos[0];

  const buscar = (texto: string) => {
    setBusca(texto);
    const achados = [...fabricaTodos, ...meusTodos].filter((p) => combinaComBusca(p, texto));
    if (achados[0] && !achados.some((p) => p.id === escolhido)) setEscolhido(achados[0].id); // e continua nele ao limpar a busca
  };

  const aplicar = async (alvo: Preset) => {
    const oque = parte === "eq" ? "o EQ" : parte === "dinamica" ? "o gate e o compressor" : "o EQ, o gate e o compressor";
    const ok = await confirmar({
      titulo: `Aplicar "${alvo.nome}" no ${rotuloDoCanal(c)}?`,
      texto: `Troca agora ${oque} deste canal. Volume, ganho e 48 V não mudam. Dá para desfazer logo em seguida.`,
      confirmar: "Aplicar",
    });
    if (!ok) return;
    setAplicando(true);
    try {
      // aplicar só uma parte: o resto fica como o canal está agora
      const ajustes = parte === "tudo" ? alvo.ajustes : mesclarAjustes((await fonte().ajustesDoCanal(c)).ajustes, alvo.ajustes, parte);
      const r = await fonte().aplicarAjustes(c, ajustes);
      guardarDesfazerPreset(c, { nome: alvo.nome, anterior: r.anterior });
      mostrarAviso(`Preset "${alvo.nome}" aplicado no ${rotuloDoCanal(c)}.`, "sucesso");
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
      await fonte().aplicarAjustes(c, desfazer.anterior);
      mostrarAviso(`${rotuloDoCanal(c)} voltou ao que era antes de "${desfazer.nome}".`, "sucesso");
      guardarDesfazerPreset(c, null);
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
      await fonte().excluirPreset(alvo.id);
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
      const r = await fonte().salvarPreset(novo);
      mostrarAviso(`Preset "${r.preset.nome}" importado.`, "sucesso");
      setBusca("");
      setEscolhido(r.preset.id);
      carga.recarregar();
    } catch (e) {
      mostrarAviso(e instanceof Error && !("status" in e) ? e.message : mensagemDe(e, "Não foi possível importar."), "erro", 6000);
    } finally {
      if (arquivo.current) arquivo.current.value = "";
    }
  };

  return (
    <>
      <section class="cartao" aria-labelledby={`titulo-presets-${c}`}>
        <header class="cartao-cabecalho">
          <h2 id={`titulo-presets-${c}`}>Aplicar um preset</h2>
        </header>
        <p class="suave">O canal só muda ao tocar em Aplicar. Volume, ganho e 48 V ficam como estão.</p>

        {carga.erro && <p role="alert">{carga.erro}</p>}
        {carga.carregando && !carga.dados && <p class="suave">Carregando presets…</p>}

        {carga.dados && (
          <>
            <div class="preset-escolha">
              <CampoTexto rotulo="Buscar preset" value={busca} placeholder="nome, instrumento ou categoria" onInput={(e) => buscar((e.target as HTMLInputElement).value)} />
              <div class="campo">
                <label class="campo-rotulo" for={`preset-${c}`}>
                  Escolher preset
                </label>
                <select id={`preset-${c}`} class="seletor" value={preset?.id ?? ""} disabled={!preset} onChange={(e) => setEscolhido((e.target as HTMLSelectElement).value)}>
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
              </div>
            </div>
            {!preset && <p class="suave">{busca ? `Nenhum preset com “${busca}”.` : "Nenhum preset."}</p>}
          </>
        )}

        {preset && (
          <>
            {preset.descricao && <p class="suave">{preset.descricao}</p>}
            <div class="abas abas-segmento preset-partes" role="group" aria-label="O que aplicar do preset">
              {PARTES_DO_PRESET.map((o) => (
                <button key={o.id} type="button" class="aba" aria-pressed={parte === o.id} onClick={() => setParte(o.id)}>
                  {o.rotulo}
                </button>
              ))}
            </div>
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
                  "{desfazer.nome}" aplicado no {rotuloDoCanal(c)}.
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

        {preset && (
          <ul class="presets-resumo">
            {resumoPreset(preset.ajustes).map((linha) => (
              <li key={linha}>{linha}</li>
            ))}
          </ul>
        )}
      </section>

      <section class="cartao" aria-labelledby={`titulo-salvar-preset-${c}`}>
        <header class="cartao-cabecalho">
          <h2 id={`titulo-salvar-preset-${c}`}>Salvar e importar</h2>
        </header>
        <p class="suave">Gostou do som deste canal? Salve o EQ, o gate e o compressor dele para usar em outro canal. Os seus aparecem no fim da lista, em “Meus presets”.</p>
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
              setBusca("");
              setEscolhido(p.id);
              carga.recarregar();
            }}
          />
        )}
      </section>
    </>
  );
}
