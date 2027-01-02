import { useMemo, useState } from "preact/hooks";
import { ErroApi } from "../api/rest";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { confirmar } from "../componentes/Confirmacao";
import { IconeInstrumento } from "../componentes/IconeInstrumento";
import { mensagemDe } from "../componentes/useCarga";
import { useCamada } from "../componentes/useCamada";
import {
  ITENS,
  MODELOS,
  PASSOS,
  comCanal,
  comLinha,
  comQuantidades,
  familiasPresentes,
  fontes,
  gerarCena,
  gruposDe,
  respostasVazias,
  retornosDe,
  rotuloDaFamilia,
  sugerirLinhas,
  temPreset,
  textoCanais,
  totalDeFontes,
  type CenaDoAssistente,
  type Familia,
  type Fonte,
  type Respostas,
} from "../dominio/assistenteCena";
import { motivoMesaNaoPronta } from "../dominio/cenas";
import { CANAIS } from "../dominio/grupos";
import { assistenteAberto, esquecerRespostas, guardarRespostas, respostas } from "../estado/assistenteCena";
import { mostrarAviso } from "../estado/avisos";
import { fonteCenas } from "../estado/cenasLocal";
import { enviar } from "../estado/controlador";
import { estadoLido, lerValor, mesaConectada, nomeDado, nomes, rotuloDoAux } from "../estado/mesa";
import { admin } from "../estado/sessao";
import { salvarVisualDoCanal } from "../estado/visualCanais";

type Mudar = (r: Respostas) => void;
const NUMEROS = Array.from({ length: CANAIS }, (_, i) => i + 1);
const valorDoSelect = (e: Event): string => (e.currentTarget as HTMLSelectElement).value;

function PassoPalco({ r, mudar, protegidos }: { r: Respostas; mudar: Mudar; protegidos: number[] }) {
  const total = totalDeFontes(r.quantidades);
  const trocar = (q: Respostas["quantidades"]) => mudar(comQuantidades(r, q, protegidos));
  return (
    <>
      <p class="suave">Escolha um modelo ou monte com os botões. Depois você pode mudar tudo.</p>
      <div class="assistente-modelos" role="group" aria-label="Modelos prontos">
        {MODELOS.map((m) => {
          const igual = ITENS.every((i) => (m.quantidades[i.id] ?? 0) === (r.quantidades[i.id] ?? 0));
          return (
            <button key={m.id} type="button" class="aba" aria-pressed={igual} onClick={() => trocar({ ...m.quantidades })}>
              {m.rotulo}
            </button>
          );
        })}
      </div>
      <ul class="assistente-itens">
        {ITENS.map((i) => {
          const n = r.quantidades[i.id] ?? 0;
          return (
            <li key={i.id}>
              <span class="assistente-item-nome">
                <strong>{i.rotulo}</strong>
                {i.dica && <small class="suave">{i.dica}</small>}
              </span>
              <span class="assistente-contador">
                <Botao aria-label={`Tirar ${i.rotulo}`} disabled={n === 0} onClick={() => trocar({ ...r.quantidades, [i.id]: n - 1 })}>
                  −
                </Botao>
                <output aria-label={`${i.rotulo}: quantidade`}>{n}</output>
                <Botao aria-label={`Pôr ${i.rotulo}`} disabled={n >= i.max || total >= CANAIS} onClick={() => trocar({ ...r.quantidades, [i.id]: n + 1 })}>
                  +
                </Botao>
              </span>
            </li>
          );
        })}
      </ul>
      <p role="status">
        <strong>
          {total} de {CANAIS} canais
        </strong>
        {total >= CANAIS && " · a mesa está cheia"}
      </p>
    </>
  );
}

function PassoCanais({ r, mudar, protegidos }: { r: Respostas; mudar: Mudar; protegidos: number[] }) {
  const lista = fontes(r);
  const donoDe = new Map(lista.map((f) => [f.canal, f]));
  return (
    <>
      <p class="suave">
        Confira onde cada cabo está ligado. Se escolher um canal ocupado, os dois trocam de lugar. Marque 48 V só para microfone condensador ou caixa direta (DI) ativa: o app não liga, só lembra você.
      </p>
      <ul class="assistente-canais">
        {lista.map((f) => (
          <li key={f.chave}>
            <IconeInstrumento id={f.icone} tamanho={22} />
            <input
              class="entrada-texto"
              type="text"
              aria-label={`Nome de ${f.nome}`}
              value={r.linhas.find((l) => l.chave === f.chave)?.nome ?? f.nome}
              maxLength={30}
              onInput={(e) => mudar(comLinha(r, f.chave, { nome: (e.currentTarget as HTMLInputElement).value }))}
            />
            <select class="seletor" aria-label={`Canal de ${f.nome}`} value={String(f.canal)} onChange={(e) => mudar(comCanal(r, f.chave, Number(valorDoSelect(e))))}>
              {NUMEROS.map((c) => {
                const dono = donoDe.get(c);
                return (
                  <option key={c} value={String(c)}>
                    CH {c}
                    {dono ? (dono.chave !== f.chave ? ` (${dono.nome})` : "") : nomeDado(String(c)) && ` · hoje: ${nomeDado(String(c))}`}
                    {protegidos.includes(c) ? " (cadeado)" : ""}
                  </option>
                );
              })}
            </select>
            <button type="button" class="botao botao-alternar" aria-pressed={f.precisa48} aria-label={`${f.nome}: precisa de 48 V`} onClick={() => mudar(comLinha(r, f.chave, { precisa48: !f.precisa48 }))}>
              48 V: {f.precisa48 ? "sim" : "não"}
            </button>
          </li>
        ))}
      </ul>
      {r.canaisEditados && (
        <p>
          <Botao onClick={() => mudar({ ...r, canaisEditados: false, linhas: sugerirLinhas(r.quantidades, [], protegidos) })}>Voltar à sugestão</Botao>
        </p>
      )}
    </>
  );
}

function PassoRetornos({ r, mudar }: { r: Respostas; mudar: Mudar }) {
  const lista = fontes(r);
  const destinos = retornosDe(r);
  const familias = familiasPresentes(lista);
  return (
    <>
      <p class="suave">
        Retorno é a caixa ou o fone de quem está no palco. Quem usa o retorno se ouve mais alto e os outros mais baixo, tudo em volume baixo para começar. Em "Não mexer", o retorno fica como está.
      </p>
      <div class="assistente-campos">
        {destinos.map((d, i) => (
          <label key={i} class="assistente-campo">
            <span>
              <strong>AUX {i + 1}</strong>
              {nomeDado(`aux${i + 1}`) && <small class="suave">{nomeDado(`aux${i + 1}`)}</small>}
            </span>
            <select class="seletor" aria-label={`Quem usa o AUX ${i + 1}`} value={d} onChange={(e) => mudar({ ...r, retornos: destinos.map((x, j) => (j === i ? valorDoSelect(e) : x)) })}>
              <option value="">Não mexer</option>
              <option value="todos">Palco todo</option>
              {familias.map((f) => (
                <option key={f} value={f}>
                  {rotuloDaFamilia(f)}
                </option>
              ))}
              <optgroup label="Uma pessoa só">
                {lista.map((f) => (
                  <option key={f.chave} value={`fonte:${f.chave}`}>
                    {f.nome}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        ))}
      </div>
    </>
  );
}

function PassoGrupos({ r, mudar }: { r: Respostas; mudar: Mudar }) {
  const lista = fontes(r);
  const grupos = gruposDe(r);
  const familias = familiasPresentes(lista);
  const marcar = (campo: "usarDca" | "usarMute", rotulo: string, texto: string) => (
    <label class="capacidade assistente-opcao">
      <input type="checkbox" checked={r[campo]} onChange={(e) => mudar({ ...r, [campo]: (e.currentTarget as HTMLInputElement).checked })} />
      <span>
        <strong>{rotulo}</strong> {texto}
      </span>
    </label>
  );
  return (
    <>
      <p class="suave">Um grupo junta canais parecidos para você mexer em todos de uma vez, na tela Grupos.</p>
      <div>
        {marcar("usarDca", "Volume em grupo (DCA):", "um fader sobe e desce o grupo todo.")}
        {marcar("usarMute", "Mudo em grupo:", "um botão silencia o grupo todo.")}
      </div>
      {(r.usarDca || r.usarMute) && (
        <div class="assistente-campos">
          {grupos.map((g, i) => (
            <label key={i} class="assistente-campo">
              <span>
                <strong>Grupo {i + 1}</strong>
              </span>
              <select class="seletor" aria-label={`Quem fica no grupo ${i + 1}`} value={g} onChange={(e) => mudar({ ...r, grupos: grupos.map((x, j) => (j === i ? (valorDoSelect(e) as Familia | "") : x)) })}>
                <option value="">Não mexer</option>
                {familias.map((f) => (
                  <option key={f} value={f}>
                    {rotuloDaFamilia(f)} ({lista.filter((x) => x.familia === f).length})
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
    </>
  );
}

const textoGrupo = (g: CenaDoAssistente["grupos"][number]): string =>
  `${g.dca && g.mute ? "DCA e grupo de mute" : g.dca ? "DCA" : "Grupo de mute"} ${g.numero}: ${rotuloDaFamilia(g.familia)} (${textoCanais(g.canais)})`;

function PassoResumo({ r, mudar, cena }: { r: Respostas; mudar: Mudar; cena: CenaDoAssistente }) {
  const porCanal = [...cena.fontes].sort((a, b) => a.canal - b.canal);
  return (
    <>
      <p class="assistente-destaque">
        <strong>A mesa não muda agora.</strong> A cena fica guardada em Cenas e só vale quando você tocar em Carregar.
      </p>
      <CampoTexto rotulo="Nome da cena" value={r.nome} maxLength={35} placeholder="Ex.: Culto de domingo" onInput={(e) => mudar({ ...r, nome: (e.target as HTMLInputElement).value })} />
      {cena.avisos.length > 0 && (
        <section class="assistente-bloco assistente-aviso">
          <h3>Confira</h3>
          <ul>
            {cena.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>
      )}
      <section class="assistente-bloco">
        <h3>48 V</h3>
        {cena.precisam48.length === 0 ? (
          <p>Nenhum canal marcado. A cena nunca liga nem desliga o 48 V.</p>
        ) : (
          <>
            <p>A cena não liga o 48 V. Com o canal mudo, ligue você mesmo na tela do canal, só se o microfone for condensador ou a caixa direta (DI) for ativa:</p>
            <ul>
              {cena.precisam48.map(({ fonte, ligado }) => (
                <li key={fonte.chave}>
                  CH {fonte.canal} · {fonte.nome}
                  {ligado === undefined ? "" : ligado ? " (já está ligado)" : " (desligado agora)"}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section class="assistente-bloco">
        <h3>O que muda ao carregar</h3>
        <ul>
          <li>Os 24 canais ficam mudos.</li>
          <li>Nos canais do palco, o volume vai para o mínimo e o EQ, o gate e o compressor recebem um ponto de partida:</li>
        </ul>
        <ul class="assistente-lista-canais">
          {porCanal.map((f: Fonte) => (
            <li key={f.chave}>
              <strong>CH {f.canal}</strong> {f.nome} <span class="suave">{temPreset(f) ? "ajuste pronto" : "sem ajuste (neutro)"}</span>
            </li>
          ))}
        </ul>
        <ul>
          {cena.retornos.map((x) => (
            <li key={x.aux}>
              {rotuloDoAux(x.aux)}: {x.rotulo}, começando baixo.
            </li>
          ))}
          {cena.grupos.map((g) => (
            <li key={g.numero}>{textoGrupo(g)}.</li>
          ))}
        </ul>
      </section>
      <section class="assistente-bloco">
        <h3>O que não muda</h3>
        <p>
          O volume geral (Master), o volume dos retornos, o ganho de entrada, o 48 V, os efeitos, a mídia e as ligações da mesa ficam como estão. {cena.soMudos.length > 0 && `Nos canais fora do palco (${textoCanais(cena.soMudos).replace(/^cana(l|is) /, "")}), só o mudo muda.`}
        </p>
      </section>
      {admin.value && (
        <label class="capacidade assistente-opcao">
          <input type="checkbox" checked={r.aplicarVisual} onChange={(e) => mudar({ ...r, aplicarVisual: (e.currentTarget as HTMLInputElement).checked })} />
          <span>
            <strong>Pôr também os nomes, ícones e cores nos canais.</strong> Vale só no app, a mesa não recebe. Os nomes de agora desses canais serão trocados logo ao salvar.
          </span>
        </label>
      )}
    </>
  );
}

/** Nome, ícone e cor nos canais do palco. Só no app: a mesa não guarda nada disto. */
async function aplicarVisual(lista: readonly Fonte[]): Promise<void> {
  for (const f of lista) {
    if (!enviar({ tipo: "renomear_canal", canal: f.canal, nome: f.nome })) throw new Error("Sem conexão.");
    await salvarVisualDoCanal(f.canal, { icone: f.icone });
  }
}

export function AssistenteCena({ protegidos, aoSalvar }: { protegidos: number[]; aoSalvar: () => Promise<void> }) {
  const r = respostas.value ?? respostasVazias();
  const [ocupado, setOcupado] = useState(false);
  const conectada = mesaConectada.value;
  const lido = estadoLido.value;
  const total = totalDeFontes(r.quantidades);
  const passo = total === 0 ? 0 : r.passo;
  const ultimo = PASSOS.length - 1;
  const cena = useMemo(() => (passo === ultimo ? gerarCena(r, { ler: lerValor, protegidos, nome: nomeDado }) : null), [r, passo, protegidos, conectada, lido, nomes.value]);
  const motivo = motivoMesaNaoPronta("salvar", conectada, lido);

  const irAoPasso = (p: number) => {
    guardarRespostas({ ...r, passo: p });
    document.getElementById("titulo-assistente")?.scrollIntoView?.({ block: "end" });
  };

  // Voltar do Android: um passo para trás e, no primeiro, fecha (as respostas ficam guardadas)
  useCamada(true, () => (passo > 0 ? irAoPasso(passo - 1) : (assistenteAberto.value = false)));

  const recomecar = async () => {
    const ok = await confirmar({ titulo: "Começar de novo?", texto: "As respostas do assistente são apagadas. A mesa e as cenas guardadas não mudam.", confirmar: "Começar de novo", perigo: true });
    if (ok) guardarRespostas(respostasVazias());
  };

  const salvar = async () => {
    const nome = r.nome.trim();
    if (!nome) return;
    const comVisual = r.aplicarVisual && admin.peek();
    setOcupado(true);
    try {
      // Gera de novo na hora de salvar: a mesa pode ter mudado enquanto a pessoa lia o resumo.
      const pronta = gerarCena(r, { ler: lerValor, protegidos, nome: nomeDado });
      if (comVisual) {
        const ok = await confirmar({ titulo: "Trocar nomes, ícones e cores?", texto: `${pronta.fontes.length === 1 ? "1 canal recebe" : `${pronta.fontes.length} canais recebem`} nome, ícone e cor novos no app. A mesa não muda.`, confirmar: "Trocar e salvar" });
        if (!ok) return;
      }
      const enviarCena = (substituir: boolean) => fonteCenas().importarCena({ nome, valores: pronta.valores, nomes_canais: {}, substituir, doAssistente: true });
      try {
        await enviarCena(false);
      } catch (e) {
        if (!(e instanceof ErroApi) || e.status !== 409) throw e;
        const ok = await confirmar({ titulo: `Substituir a cena "${nome}"?`, texto: "Já existe uma cena com esse nome. A nova fica no lugar dela.", confirmar: "Substituir", perigo: true });
        if (!ok) return;
        await enviarCena(true);
      }
      esquecerRespostas();
      assistenteAberto.value = false;
      mostrarAviso(`Cena "${nome}" criada, com tudo mudo. A mesa não mudou: toque em Carregar quando quiser usar.`, "sucesso", 7000);
      if (comVisual) {
        try {
          await aplicarVisual(pronta.fontes);
        } catch (e) {
          mostrarAviso(mensagemDe(e, "A cena foi salva, mas os nomes, ícones e cores não foram todos trocados."), "erro");
        }
      }
      await aoSalvar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível salvar a cena."), "erro");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section class="tela tela-assistente" aria-labelledby="titulo-assistente">
      <header class="tela-cabecalho assistente-topo">
        <h1 id="titulo-assistente">Montar cena</h1>
        {total > 0 && (
          <Botao variante="fantasma" onClick={() => void recomecar()}>
            Recomeçar
          </Botao>
        )}
        <Botao variante="fantasma" onClick={() => (assistenteAberto.value = false)}>
          Fechar
        </Botao>
      </header>
      <ol class="assistente-passos" aria-label="Passos">
        {PASSOS.map((p, i) => (
          <li key={p}>
            <button type="button" aria-current={i === passo ? "step" : undefined} disabled={i > 0 && total === 0} onClick={() => irAoPasso(i)}>
              <span aria-hidden="true">{i + 1}</span> {p}
            </button>
          </li>
        ))}
      </ol>
      <section class="cartao assistente-corpo" aria-label={PASSOS[passo]}>
        <h2>{["O que vai ter no palco?", "Em que canal está cada um?", "Quem usa cada retorno?", "Quais grupos montar?", "Confira antes de salvar"][passo]}</h2>
        {passo === 0 && <PassoPalco r={r} mudar={guardarRespostas} protegidos={protegidos} />}
        {passo === 1 && <PassoCanais r={r} mudar={guardarRespostas} protegidos={protegidos} />}
        {passo === 2 && <PassoRetornos r={r} mudar={guardarRespostas} />}
        {passo === 3 && <PassoGrupos r={r} mudar={guardarRespostas} />}
        {passo === ultimo && cena && <PassoResumo r={r} mudar={guardarRespostas} cena={cena} />}
      </section>
      <footer class="assistente-rodape">
        {passo === ultimo && motivo && <p class="assistente-motivo">{motivo} Suas respostas ficam guardadas.</p>}
        {passo > 0 && <Botao onClick={() => irAoPasso(passo - 1)}>Voltar</Botao>}
        {passo < ultimo ? (
          <Botao variante="primario" disabled={total === 0} onClick={() => irAoPasso(passo + 1)}>
            Avançar
          </Botao>
        ) : (
          <Botao variante="primario" ocupado={ocupado} disabled={!r.nome.trim() || motivo !== null} onClick={() => void salvar()}>
            Salvar cena
          </Botao>
        )}
      </footer>
    </section>
  );
}
