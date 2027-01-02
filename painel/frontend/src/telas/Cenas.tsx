import { useEffect, useRef, useState } from "preact/hooks";
import { ErroApi } from "../api/rest";
import type { Cena } from "../api/tipos";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { confirmar } from "../componentes/Confirmacao";
import { Modal } from "../componentes/Modal";
import { entregarArquivo } from "../componentes/entregarArquivo";

import { mensagemDe } from "../componentes/useCarga";
import { canais48vDoErro, cenaDeArquivo, motivoMesaNaoPronta, nomeDoArquivoDeCena, podeCarregarCena, podeSalvarCena, textoAviso48v } from "../dominio/cenas";
import { abrirAssistente, assistenteAberto, respostas } from "../estado/assistenteCena";
import { fecharAviso, mostrarAviso } from "../estado/avisos";
import { fonteCenas } from "../estado/cenasLocal";
import { modoDireto } from "../estado/modoDireto";
import { canalNaLista, cenaAtiva, cenas, estadoLido, mesaConectada } from "../estado/mesa";
import { admin, permissoes } from "../estado/sessao";
import { AssistenteCena } from "./AssistenteCena";
import { Macros } from "./Macros";
import { ProtecaoDeCanais } from "./ProtecaoDeCanais";

type Dialogo = { tipo: "carregar" | "renomear"; cena: string } | { tipo: "nova" } | { tipo: "48v"; cena: string; canais: number[] } | null;

function NomeDaCena({ titulo, rotuloBotao, inicial, aoFechar, aoConfirmar }: { titulo: string; rotuloBotao: string; inicial: string; aoFechar: () => void; aoConfirmar: (nome: string) => Promise<void> }) {
  const [nome, setNome] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: Event) => {
    e.preventDefault();
    const limpo = nome.trim();
    if (!limpo) return;
    setOcupado(true);
    await aoConfirmar(limpo);
    setOcupado(false);
  };
  return (
    <Modal
      aberto
      titulo={titulo}
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" ocupado={ocupado} disabled={!nome.trim()} onClick={enviar}>
            {rotuloBotao}
          </Botao>
        </>
      }
    >
      <form class="formulario" onSubmit={enviar}>
        {titulo === "Salvar nova cena" && (
          <p class="suave">
            {modoDireto.value
              ? "Guarda os ajustes atuais que o app lê da mesa (faders, mutes, pan, ganho, EQ, envios e outros). Carregar leva alguns segundos, e os faders sobem aos poucos. O 48 V não entra: ele fica como estiver."
              : "Guarda os ajustes atuais que o painel lê da mesa (faders, mutes, pan, ganho, 48 V, EQ, envios e outros). Ao carregar, os faders sobem em cerca de 3 s e o resto muda na hora; o 48 V muda pela sequência segura."}
          </p>
        )}
        <CampoTexto rotulo="Nome da cena" value={nome} maxLength={35} onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
      </form>
    </Modal>
  );
}

function Confirma48v({ cena, canais, aoFechar, aoCarregar }: { cena: string; canais: number[]; aoFechar: () => void; aoCarregar: () => void }) {
  const [ok, setOk] = useState(false);
  return (
    <Modal
      aberto
      titulo="Confirmar 48 V?"
      aoFechar={aoFechar}
      fecharAoClicarFora={false}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="perigo" disabled={!ok} onClick={aoCarregar}>
            Carregar mesmo assim
          </Botao>
        </>
      }
    >
      <p>
        Cena <strong>{cena}</strong>.
      </p>
      <p>{textoAviso48v(canais, canalNaLista)}</p>
      <label class="capacidade">
        <input type="checkbox" checked={ok} onChange={(e) => setOk((e.target as HTMLInputElement).checked)} />
        <span>Confirmo que são condensador</span>
      </label>
    </Modal>
  );
}

export function Cenas() {
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [protegidos, setProtegidos] = useState<number[]>([]);
  const eAdmin = admin.value;
  const pode = permissoes.value;
  const carregar = podeCarregarCena(pode, eAdmin);
  const salvar = podeSalvarCena(pode, eAdmin);
  const lista: Cena[] = cenas.value;
  const ativa = cenaAtiva.value;

  // Atualiza ao abrir (o servidor também avisa por WebSocket quando algo muda).
  useEffect(() => {
    fonteCenas().cenas().then(
      (r) => {
        cenas.value = r.cenas;
        if (r.cena_ativa) cenaAtiva.value = r.cena_ativa;
      },
      () => undefined,
    );
    fonteCenas().protecaoCenas().then(
      (r) => setProtegidos(r.canais ?? []),
      () => undefined,
    );
  }, []);

  const recarregarLista = async () => {
    const r = await fonteCenas().cenas();
    cenas.value = r.cenas;
    cenaAtiva.value = r.cena_ativa || "";
  };

  const campoArquivo = useRef<HTMLInputElement>(null);
  const exportarCena = async (nome: string) => {
    try {
      const arq = await fonteCenas().exportarCena(nome);
      if ((await entregarArquivo(nomeDoArquivoDeCena(nome), JSON.stringify(arq, null, 2))) === "falhou") mostrarAviso("Não foi possível exportar a cena.", "erro");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível exportar a cena."), "erro");
    }
  };
  const importarCena = async (f: File | null) => {
    if (campoArquivo.current) campoArquivo.current.value = "";
    if (!f) return;
    const cena = cenaDeArquivo(await f.text());
    if (!cena) return mostrarAviso("Este arquivo não é uma cena exportada pelo painel.", "erro");
    const enviar = (substituir: boolean) => fonteCenas().importarCena({ ...cena, substituir });
    try {
      let r;
      try {
        r = await enviar(false);
      } catch (e) {
        if (!(e instanceof ErroApi) || e.status !== 409) throw e;
        const ok = await confirmar({ titulo: `Substituir a cena "${cena.nome}"?`, texto: "Já existe uma cena com esse nome. A do arquivo fica no lugar dela.", confirmar: "Substituir", perigo: true });
        if (!ok) return;
        r = await enviar(true);
      }
      await recarregarLista();
      mostrarAviso(`Cena "${r.nome}" importada (${r.ajustes} ajustes${r.descartados ? `; ${r.descartados} que não foram reconhecidos ficaram de fora` : ""}). A mesa não mudou: carregue a cena quando quiser.`, "sucesso", 6000);
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível importar a cena."), "erro");
    }
  };

  const exigirMesa = (acao: "carregar" | "salvar"): boolean => {
    const motivo = motivoMesaNaoPronta(acao, mesaConectada.value, estadoLido.value);
    if (motivo) mostrarAviso(motivo, "aviso");
    return motivo === null;
  };

  const pedirCarregar = (nome: string) => {
    if (exigirMesa("carregar")) setDialogo({ tipo: "carregar", cena: nome });
  };

  const executarCarregar = async (nome: string, confirmar48v: boolean) => {
    setDialogo(null);
    const andamento = mostrarAviso(`Carregando a cena "${nome}"… Espere terminar antes de mexer.`, "info", 0);
    try {
      const r = await fonteCenas().carregarCena(nome, confirmar48v);
      cenaAtiva.value = nome;
      const fixos = r?.canais_preservados ?? [];
      mostrarAviso(`Cena "${nome}" carregada.${fixos.length ? ` Canais protegidos ficaram como estavam: ${fixos.join(", ")}.` : ""}`, "sucesso");
    } catch (e) {
      const canais = e instanceof ErroApi ? canais48vDoErro(e.status, e.corpo) : null;
      if (canais) setDialogo({ tipo: "48v", cena: nome, canais });
      else mostrarAviso(mensagemDe(e, "Erro ao carregar cena."), "erro");
    } finally {
      fecharAviso(andamento);
    }
  };

  const salvarComo = async (nome: string) => {
    if (!exigirMesa("salvar")) return;
    try {
      await fonteCenas().salvarCena(nome);
      cenaAtiva.value = nome;
      mostrarAviso(`Cena "${nome}" salva.`, "sucesso");
      setDialogo(null);
      await recarregarLista();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Erro ao salvar cena."), "erro");
    }
  };

  const renomear = async (antigo: string, novo: string) => {
    try {
      await fonteCenas().renomearCena(antigo, novo);
      if (cenaAtiva.value === antigo) cenaAtiva.value = novo;
      mostrarAviso(`Cena renomeada para "${novo}".`, "sucesso");
      setDialogo(null);
      await recarregarLista();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Erro ao renomear cena."), "erro");
    }
  };

  const excluir = async (nome: string) => {
    const ok = await confirmar({
      titulo: "Excluir cena?",
      texto: `Tem certeza de que deseja excluir a cena "${nome}"? Esta ação não pode ser desfeita e os ajustes desta cena serão apagados.`,
      confirmar: "Excluir",
      perigo: true,
    });
    if (!ok) return;
    try {
      await fonteCenas().excluirCena(nome);
      if (cenaAtiva.value === nome) cenaAtiva.value = "";
      mostrarAviso(`Cena "${nome}" excluída.`, "sucesso");
      await recarregarLista();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Erro ao excluir cena."), "erro");
    }
  };

  if (salvar && assistenteAberto.value) return <AssistenteCena protegidos={protegidos} aoSalvar={recarregarLista} />;

  return (
    <section class="tela" aria-labelledby="titulo-cenas">
      <header class="tela-cabecalho">
        <h1 id="titulo-cenas">Cenas</h1>
        <p class="suave">
          {modoDireto.value
            ? "Uma cena guarda o que o app lê da mesa e fica neste aparelho. Carregar leva alguns segundos: primeiro mudam os mutes e os ajustes, depois os faders sobem aos poucos. A cena não mexe no 48 V, no Hi-Z nem no roteamento: esses ficam como estiverem."
            : "Uma cena guarda tudo o que o painel lê da mesa. Ao carregar, os faders sobem em cerca de 3 s e o resto muda na hora; o 48 V passa pela sequência segura. Se a cena liga o 48 V, o painel pergunta antes se são microfones condensador."}
        </p>
      </header>

      {lista.length === 0 && (
        <p class="vazio">{salvar ? "Nenhuma cena encontrada. Use o botão abaixo para salvar a posição atual." : "Nenhuma cena encontrada."}</p>
      )}
      <ul class="lista-cenas">
        {lista.map((c) => {
          const emUso = c.nome === ativa;
          return (
            <li key={c.nome} class={`cena${emUso ? " cena-ativa" : ""}`}>
              <div class="cena-info">
                <strong>{c.nome}</strong>
                <small class="suave">{c.meta || "Cena salva"}</small>
              </div>
              {emUso && <span class="etiqueta etiqueta-ativa">Em uso</span>}
              <div class="cena-acoes">
                {carregar && (
                  <Botao variante={emUso ? undefined : "primario"} onClick={() => pedirCarregar(c.nome)}>
                    {emUso ? "Carregar de novo" : "Carregar"}
                  </Botao>
                )}
                {emUso && salvar && (
                  <Botao
                    onClick={async () => {
                      const ok = await confirmar({ titulo: `Salvar alterações em "${c.nome}"?`, texto: "A cena será regravada com os ajustes de agora.", confirmar: "Salvar" });
                      if (ok) await salvarComo(c.nome);
                    }}
                  >
                    Salvar alterações
                  </Botao>
                )}
                {salvar && <Botao onClick={() => setDialogo({ tipo: "renomear", cena: c.nome })}>Renomear</Botao>}
                {salvar && <Botao aria-label={`Exportar cena ${c.nome}`} onClick={() => void exportarCena(c.nome)}>Exportar</Botao>}
                {!emUso && salvar && (
                  <Botao variante="perigo" aria-label={`Excluir cena ${c.nome}`} onClick={() => void excluir(c.nome)}>
                    Excluir
                  </Botao>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {salvar && (
        <Botao
          variante="primario"
          class="botao-largo"
          onClick={() => {
            if (exigirMesa("salvar")) setDialogo({ tipo: "nova" });
          }}
        >
          + Salvar posição atual como nova cena
        </Botao>
      )}
      {salvar && (
        <p class="linha suave">
          <Botao onClick={abrirAssistente}>{respostas.value ? "Continuar a cena que comecei" : "Montar cena com ajuda"}</Botao>
          <span>Diga o que vai ter no palco e receba uma cena pronta, com tudo mudo. A mesa não muda até você carregar.</span>
        </p>
      )}
      {salvar && (
        <p class="linha suave">
          <Botao onClick={() => campoArquivo.current?.click()}>Importar cena de arquivo…</Botao>
          <span>Para trazer uma cena de outro aparelho ou do painel do PC. Importar só guarda a cena; a mesa não muda até você carregar.</span>
          <input ref={campoArquivo} class="visualmente-oculto" tabIndex={-1} type="file" accept=".json,application/json" aria-label="Importar cena" onChange={(e) => void importarCena((e.currentTarget as HTMLInputElement).files?.[0] ?? null)} />
        </p>
      )}

      {dialogo?.tipo === "carregar" && (
        <Modal
          aberto
          titulo={`Carregar: ${dialogo.cena}?`}
          aoFechar={() => setDialogo(null)}
          acoes={
            <>
              <Botao variante="fantasma" onClick={() => setDialogo(null)}>
                Cancelar
              </Botao>
              <Botao variante="primario" onClick={() => void executarCarregar(dialogo.cena, false)}>
                Carregar cena
              </Botao>
            </>
          }
        >
          {dialogo.cena === ativa && <p>O que mudou desde que a cena foi salva será desfeito.</p>}
          <p>{modoDireto.value ? "Leva alguns segundos: primeiro mudam os mutes e os ajustes, depois os faders sobem aos poucos." : "Os faders sobem em cerca de 3 s e o resto muda na hora."} Confira se o palco está pronto.</p>
          {protegidos.length > 0 && (
            <p>
              <strong>{protegidos.length === 1 ? "1 canal protegido fica" : `${protegidos.length} canais protegidos ficam`} como {protegidos.length === 1 ? "está" : "estão"}:</strong> {protegidos.map(canalNaLista).join(", ")}.
            </p>
          )}
        </Modal>
      )}
      {dialogo?.tipo === "48v" && (
        <Confirma48v cena={dialogo.cena} canais={dialogo.canais} aoFechar={() => setDialogo(null)} aoCarregar={() => void executarCarregar(dialogo.cena, true)} />
      )}
      {dialogo?.tipo === "nova" && <NomeDaCena titulo="Salvar nova cena" rotuloBotao="Salvar cena" inicial="" aoFechar={() => setDialogo(null)} aoConfirmar={salvarComo} />}
      {dialogo?.tipo === "renomear" && (
        <NomeDaCena titulo="Renomear cena" rotuloBotao="Salvar nome" inicial={dialogo.cena} aoFechar={() => setDialogo(null)} aoConfirmar={(n) => renomear((dialogo as { cena: string }).cena, n)} />
      )}

      <ProtecaoDeCanais protegidos={protegidos} aoMudar={setProtegidos} />
      <Macros />
    </section>
  );
}
