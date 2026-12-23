import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";
import { useCarga } from "../../componentes/useCarga";
import { alvoAjuda } from "../../estado/ajuda";
import {
  CELULAR,
  carregarCulto,
  carregarGuia,
  carregarMesa,
  carregarProblemas,
  carregarRede,
  casaComBusca,
  tipoDoSelo,
} from "../../dominio/ajudaConteudo";
import { filtrarGlossario } from "../../dominio/glossario";

function Carregando<T>({ carga, children }: { carga: { dados: T | null; erro: string }; children: (d: T) => ComponentChildren }) {
  if (carga.erro) return <p class="msg-erro">Não foi possível carregar este assunto.</p>;
  if (!carga.dados) return <p class="suave" role="status">Carregando…</p>;
  return <>{children(carga.dados)}</>;
}

export function Nada({ busca }: { busca: string }) {
  return (
    <p class="suave" role="status">
      Nada encontrado para “{busca}”. Tente outra palavra, como microfonia, ganho ou Wi-Fi.
    </p>
  );
}

function Lista({ itens }: { itens: string[] }) {
  return (
    <ol class="ajuda-passos">
      {itens.map((p, i) => (
        <li key={i}>{p}</li>
      ))}
    </ol>
  );
}

function Item({ id, titulo, selo, aberto, children }: { id?: string; titulo: string; selo?: ComponentChildren; aberto?: boolean; children: ComponentChildren }) {
  return (
    <details class="ajuda-item cartao" id={id ? `ajuda-${id}` : undefined} open={aberto}>
      <summary>
        <span class="ajuda-item-titulo">{titulo}</span>
        {selo}
      </summary>
      <div class="ajuda-item-corpo">{children}</div>
    </details>
  );
}

export function SecaoRede({ busca }: { busca: string }) {
  const carga = useCarga(carregarRede);
  return (
    <Carregando carga={carga}>
      {(d) => {
        const passos = d.passos.filter((p) => casaComBusca(busca, p.titulo, p.texto));
        const dicas = d.dicas.filter((p) => casaComBusca(busca, p.titulo, p.texto));
        const sem = d.sem_roteador.filter((p) => casaComBusca(busca, p.titulo, p.texto));
        const teste = casaComBusca(busca, d.teste_cobertura.titulo, d.teste_cobertura.texto);
        if (!passos.length && !dicas.length && !sem.length && !teste) return <Nada busca={busca} />;
        return (
          <>
            {!busca && <p class="ajuda-intro">{d.introducao}</p>}
            {passos.length > 0 && (
              <section class="cartao">
                <h2>Primeiros passos</h2>
                <ol class="ajuda-numerada">
                  {passos.map((p) => (
                    <li key={p.n}>
                      <span class="ajuda-numero" aria-hidden="true">{p.n}</span>
                      <div>
                        <strong>{p.titulo}</strong>
                        <p class="suave">{p.texto}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {dicas.length > 0 && (
              <section class="ajuda-grupo-itens">
                <h2>Dicas para o sinal ficar bom</h2>
                {dicas.map((p) => (
                  <Item key={p.titulo} titulo={p.titulo}>
                    <p>{p.texto}</p>
                  </Item>
                ))}
              </section>
            )}
            {sem.length > 0 && (
              <section class="ajuda-grupo-itens">
                <h2>Sem roteador</h2>
                {sem.map((p) => (
                  <Item key={p.titulo} titulo={p.titulo}>
                    <p>{p.texto}</p>
                  </Item>
                ))}
              </section>
            )}
            {teste && (
              <section class="cartao">
                <h2>{d.teste_cobertura.titulo}</h2>
                <p>{d.teste_cobertura.texto}</p>
              </section>
            )}
          </>
        );
      }}
    </Carregando>
  );
}

export function SecaoCulto({ busca }: { busca: string }) {
  const carga = useCarga(carregarCulto);
  return (
    <Carregando carga={carga}>
      {(d) => {
        const tarefas = d.tarefas.filter((t) => casaComBusca(busca, t.titulo, t.intro, t.passos.join(" "), t.aviso));
        if (!tarefas.length) return <Nada busca={busca} />;
        return (
          <section class="ajuda-grupo-itens">
            {tarefas.map((t) => (
              <Item key={t.id} id={t.id} titulo={t.titulo} aberto={Boolean(busca) && tarefas.length <= 3}>
                <p class="suave">{t.intro}</p>
                <Lista itens={t.passos} />
                {t.aviso && <p class="ajuda-aviso">{t.aviso}</p>}
              </Item>
            ))}
          </section>
        );
      }}
    </Carregando>
  );
}

export function SecaoProblemas({ busca }: { busca: string }) {
  const carga = useCarga(carregarProblemas);
  return (
    <Carregando carga={carga}>
      {(d) => {
        const itens = d.perguntas.filter((q) => casaComBusca(busca, q.titulo, q.passos.join(" ")));
        if (!itens.length) return <Nada busca={busca} />;
        return (
          <>
            <section class="ajuda-grupo-itens">
              {itens.map((q) => (
                <Item key={q.id} id={q.id} titulo={q.titulo} aberto={busca ? itens.length <= 3 : q.aberto_padrao}>
                  <Lista itens={q.passos} />
                </Item>
              ))}
            </section>
            {!busca && (
              <section class="cartao">
                <h2>{d.suporte.titulo}</h2>
                <p class="suave">{d.suporte.texto}</p>
              </section>
            )}
          </>
        );
      }}
    </Carregando>
  );
}

export function SecaoGuia({ busca }: { busca: string }) {
  const carga = useCarga(carregarGuia);
  const dados = carga.dados;
  // vindo de um atalho (ex.: Sistema → modo emergência): abre o item e rola até ele
  useEffect(() => {
    const alvo = alvoAjuda.value;
    if (!dados || !alvo) return;
    const el = document.getElementById(`ajuda-${alvo}`) as HTMLDetailsElement | null;
    if (!el) return;
    el.open = true;
    el.scrollIntoView?.({ block: "start" });
    alvoAjuda.value = null;
  }, [dados]);
  const irParaCategoria = (id: string) => document.getElementById(`ajuda-cat-${id}`)?.scrollIntoView?.({ block: "start" });
  return (
    <Carregando carga={carga}>
      {(d) => {
        const achados = d.entradas.filter((e) => casaComBusca(busca, e.nome, e.o_que_e, e.serve, e.faixa, e.cuidado, e.painel, e.tela, e.busca));
        if (!achados.length) return <Nada busca={busca} />;
        const abrirTodos = Boolean(busca) && achados.length <= 6;
        return (
          <>
            <p class="suave ajuda-contagem" role="status">
              {busca ? `${achados.length} ${achados.length === 1 ? "resultado" : "resultados"}` : `${d.entradas.length} itens, por assunto`}
            </p>
            {!busca && (
              <nav class="ajuda-atalhos" aria-label="Ir para o assunto">
                {d.categorias.map((c) => (
                  <button key={c.id} type="button" class="ajuda-atalho" onClick={() => irParaCategoria(c.id)}>
                    {c.nome}
                  </button>
                ))}
              </nav>
            )}
            {d.categorias.map((c) => {
              const dela = achados.filter((e) => e.cat === c.id);
              if (!dela.length) return null;
              return (
                <section key={c.id} class="ajuda-grupo-itens" id={`ajuda-cat-${c.id}`}>
                  <h2>{c.nome}</h2>
                  {!busca && <p class="suave">{c.texto}</p>}
                  {dela.map((e) => (
                    <Item key={e.id} id={e.id} titulo={e.nome} aberto={abrirTodos} selo={<span class={`ajuda-selo ajuda-selo-${tipoDoSelo(e.painel)}`}>{e.painel}</span>}>
                      <dl class="ajuda-campos">
                        {([["O que é", e.o_que_e], ["Para que serve na igreja", e.serve], ["Faixa e unidade", e.faixa], ["Cuidado", e.cuidado], ["Onde fica", e.tela]] as const).map(([rotulo, texto]) =>
                          texto ? (
                            <div key={rotulo} class={rotulo === "Cuidado" ? "ajuda-campo ajuda-campo-cuidado" : "ajuda-campo"}>
                              <dt>{rotulo}</dt>
                              <dd>{texto}</dd>
                            </div>
                          ) : null,
                        )}
                      </dl>
                    </Item>
                  ))}
                </section>
              );
            })}
          </>
        );
      }}
    </Carregando>
  );
}

export function SecaoMesa({ busca }: { busca: string }) {
  const carga = useCarga(carregarMesa);
  return (
    <Carregando carga={carga}>
      {(d) => {
        const conexoes = d.conexoes.filter((x) => casaComBusca(busca, x.nome, x.tag, x.texto));
        const telas = d.telas.filter((x) => casaComBusca(busca, x.nome, x.texto));
        const palavras = d.palavras.filter((x) => casaComBusca(busca, x.nome, x.texto));
        if (!conexoes.length && !telas.length && !palavras.length) return <Nada busca={busca} />;
        return (
          <>
            {!busca && <p class="ajuda-intro">{d.introducao}</p>}
            {conexoes.length > 0 && (
              <section class="cartao">
                <h2>Entradas e saídas</h2>
                <dl class="glossario">
                  {conexoes.map((x) => (
                    <div key={x.nome} class="glossario-item">
                      <dt>
                        {x.nome} {x.tag && <span class="etiqueta">{x.tag}</span>}
                      </dt>
                      <dd>{x.texto}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {telas.length > 0 && (
              <section class="cartao">
                <h2>Telas da mesa</h2>
                <dl class="glossario">
                  {telas.map((x) => (
                    <div key={x.nome} class="glossario-item">
                      <dt>{x.nome}</dt>
                      <dd>{x.texto}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {palavras.length > 0 && (
              <section class="cartao">
                <h2>Palavras da mesa</h2>
                <dl class="glossario">
                  {palavras.map((x) => (
                    <div key={x.nome} class="glossario-item">
                      <dt>{x.nome}</dt>
                      <dd>{x.texto}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </>
        );
      }}
    </Carregando>
  );
}

export function SecaoCelular({ busca }: { busca: string }) {
  const blocos: Array<{ titulo: string; itens: readonly string[]; numerada: boolean }> = [
    { titulo: "Antes de começar", itens: CELULAR.antes, numerada: false },
    { titulo: "Android (Chrome)", itens: CELULAR.android, numerada: true },
    { titulo: "iPhone (Safari)", itens: CELULAR.iphone, numerada: true },
    { titulo: "O que esperar", itens: CELULAR.esperar, numerada: false },
  ];
  const filtrados = blocos.filter((b) => casaComBusca(busca, b.titulo, b.itens.join(" ")));
  if (!filtrados.length) return <Nada busca={busca} />;
  return (
    <>
      {!busca && <p class="ajuda-intro">{CELULAR.intro}</p>}
      {filtrados.map((b) => (
        <section class="cartao" key={b.titulo}>
          <h2>{b.titulo}</h2>
          {b.numerada ? (
            <Lista itens={[...b.itens]} />
          ) : (
            <ul class="ajuda-marcas">
              {b.itens.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

export function SecaoGlossario({ busca }: { busca: string }) {
  const grupos = filtrarGlossario(busca);
  if (!grupos.length) return <Nada busca={busca} />;
  return (
    <>
      {grupos.map((g) => (
        <section class="cartao ajuda-grupo" key={g.titulo} aria-label={g.titulo}>
          <h2>{g.titulo}</h2>
          <dl class="glossario">
            {g.termos.map((t) => (
              <div key={t.termo} class="glossario-item">
                <dt>{t.termo}</dt>
                <dd>{t.explicacao}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
