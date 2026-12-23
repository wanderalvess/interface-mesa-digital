import { useEffect, useState } from "preact/hooks";
import { SECOES_DA_AJUDA, secaoAjuda } from "../estado/ajuda";
import { SecaoAtalhos } from "./ajuda/Atalhos";
import { SecaoCelular, SecaoCulto, SecaoGlossario, SecaoGuia, SecaoMesa, SecaoProblemas, SecaoRede } from "./ajuda/Secoes";

/** Ajuda: os guias e o glossário abrem aqui dentro do painel, no mesmo layout da tela Sistema (assuntos ao lado, texto embaixo). */
export function Ajuda() {
  const [busca, setBusca] = useState("");
  const ativa = secaoAjuda.value;
  const atual = SECOES_DA_AJUDA.find((s) => s.id === ativa) ?? (SECOES_DA_AJUDA[0] as (typeof SECOES_DA_AJUDA)[number]);
  // ao trocar de assunto a busca recomeça, para não parecer que o assunto novo está vazio
  useEffect(() => setBusca(""), [ativa]);

  return (
    <section class="tela tela-fixa tela-ajuda" aria-labelledby="titulo-ajuda">
      <header class="tela-cabecalho">
        <h1 id="titulo-ajuda">Ajuda</h1>
      </header>

      <div class="sistema-layout">
        <nav class="sistema-nav" role="tablist" aria-label="Assuntos da ajuda" aria-orientation="vertical">
          {SECOES_DA_AJUDA.map((s) => (
            <button key={s.id} type="button" role="tab" class="sistema-nav-item" aria-selected={atual.id === s.id} onClick={() => (secaoAjuda.value = s.id)}>
              <span class="item-titulo">{s.rotulo}</span>
              <span class="item-sub">{s.descricao}</span>
            </button>
          ))}
        </nav>

        <div class="sistema-painel ajuda-painel" role="tabpanel" aria-label={atual.rotulo}>
          <div class="ajuda-busca">
            <input class="entrada-texto" type="search" aria-label={`Buscar em ${atual.rotulo}`} placeholder={`Buscar em ${atual.rotulo.toLowerCase()}`} value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />
            {busca.trim() !== "" && (
              <button type="button" class="botao botao-fantasma ajuda-limpar" onClick={() => setBusca("")}>
                Limpar
              </button>
            )}
          </div>
          <div class="ajuda-corpo">
            {atual.id === "rede" && <SecaoRede busca={busca} />}
            {atual.id === "culto" && <SecaoCulto busca={busca} />}
            {atual.id === "problemas" && <SecaoProblemas busca={busca} />}
            {atual.id === "guia" && <SecaoGuia busca={busca} />}
            {atual.id === "mesa" && <SecaoMesa busca={busca} />}
            {atual.id === "celular" && <SecaoCelular busca={busca} />}
            {atual.id === "atalhos" && <SecaoAtalhos busca={busca} />}
            {atual.id === "glossario" && <SecaoGlossario busca={busca} />}
          </div>
        </div>
      </div>
    </section>
  );
}
