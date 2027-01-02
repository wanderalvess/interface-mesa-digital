import { cleanup, render, screen, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../estado/controlador", () => ({ enviar: () => true, conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão", renomearAux: async () => {}, renomearGrupo: async () => {}, definirSoloAux: () => {} }));

import { ListaNumerada } from "../componentes/ListaNumerada";
import { nomeEm, rotuloEm } from "../dominio/nomes";
import { canalSelecionado } from "../estado/canal";
import { auxNaLista, canalNaLista, nomeDado, nomes, rotuloDoAux, rotuloDoCanal, rotuloDoGrupo, rotuloDoLado, rotuloDoPar } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Canal } from "./Canal";
import { CopiarParaCanais } from "./CopiarParaCanais";
import { DigiFx } from "./DigiFx";
import { EditorDeVisao } from "./EditorDeVisao";
import { GeradorSinal } from "./GeradorSinal";
import { Grupos } from "./Grupos";
import { MeuRetorno } from "./MeuRetorno";
import { FaixaDetalhada, FaixaMedidores } from "./MixerDetalhado";
import { ModalFone } from "./sistema/Fone";
import { ModalRoteamento } from "./sistema/Roteamento";

const NOMES = { "1": "Bumbo", "2": "Canal 2", aux1: "Bateria", aux4: "Ministra", dca1: "Cozinha", mute1: "Banda", master: "Nave", master_l: "Caixas" };
const textoDe = (e: Element | null | undefined): string => (e?.textContent ?? "").replace(/\s+/g, " ").trim();

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("admin");
  canalSelecionado.value = 1;
  nomes.value = { ...NOMES };
});
afterEach(cleanup);

describe("rótulo: o que a mesa chama + o nome dado", () => {
  it("mostra os dois; sem nome, só o da mesa", () => {
    expect([rotuloDoCanal(1), rotuloDoCanal(3), rotuloDoCanal(25)]).toEqual(["CH 1 (Bumbo)", "CH 3", "DIGI"]);
    expect([rotuloDoAux(1), rotuloDoAux(2)]).toEqual(["AUX 1 (Bateria)", "AUX 2"]);
    expect([rotuloDoGrupo("dca", 1), rotuloDoGrupo("mute", 1), rotuloDoGrupo("dca", 2)]).toEqual(["DCA 1 (Cozinha)", "Grupo de mute 1 (Banda)", "DCA 2"]);
    expect([canalNaLista(1), canalNaLista(3), auxNaLista(4)]).toEqual(["1 (Bumbo)", "3", "4 (Ministra)"]);
  });

  it('o "Canal 2" que o servidor guarda de fábrica não é nome', () => {
    expect(nomeDado("2")).toBe("");
    expect(rotuloDoCanal(2)).toBe("CH 2");
    expect(nomeEm({ "2": "canal 3" }, "2")).toBe("canal 3"); // mas o nome de outro canal é
    expect([nomeEm({ aux1: "AUX 1" }, "aux1"), nomeEm({ master: "Master" }, "master"), nomeEm({ dca1: "  " }, "dca1")]).toEqual(["", "", ""]);
    expect(rotuloEm({}, "AUX 1", "aux1")).toBe("AUX 1");
  });

  it("o lado da saída sem nome usa o da saída; o par junta os dois retornos", () => {
    expect([rotuloDoLado("l"), rotuloDoLado("r")]).toEqual(["Master L (Caixas)", "Master R (Nave)"]);
    expect([rotuloDoPar(1), rotuloDoPar(3)]).toEqual(["AUX 1 & 2 (Bateria)", "AUX 5 & 6"]);
    nomes.value = { aux1: "Palco E", aux2: "Palco D" };
    expect(rotuloDoPar(1)).toBe("AUX 1 & 2 (Palco E / Palco D)");
  });
});

describe("os nomes aparecem onde antes só havia o número", () => {
  it("tela do canal: envios para AUX e saída, e os grupos", () => {
    render(<Canal />);
    const envio = screen.getByLabelText("Envio do CH 1 para AUX 1 (Bateria)").closest(".linha-fader");
    expect(textoDe(envio)).toContain("AUX 1Bateria");
    expect(screen.getByLabelText("Envio do CH 1 para MAIN L (Caixas)")).toBeTruthy();
    expect(screen.getByLabelText("Envio do CH 1 para MAIN R (Nave)")).toBeTruthy();
    expect(screen.getByLabelText("Envio do CH 1 para AUX 2")).toBeTruthy();
    expect(textoDe(screen.getByRole("group", { name: "DCA deste canal" }))).toBe("DCA 1CozinhaDCA 2DCA 3DCA 4");
    expect(textoDe(screen.getByRole("group", { name: "Grupos de mute deste canal" }))).toContain("Mute 1Banda");
  });

  it("Mixer: envios da Detalhada e faixa de medidores", () => {
    render(<FaixaDetalhada c={1} />);
    const envios = screen.getByRole("group", { name: "Envios do canal 1" });
    expect(textoDe(envios)).toBe("1Bateria—2—3—4Ministra—5—6—7—8—FX1—FX2—LCaixas—RNave—");
    cleanup();
    render(<FaixaMedidores comDigi />);
    expect(textoDe(screen.getByRole("group", { name: /Medidores/ }))).toMatch(/^AUX 1Bateria.*AUX 4Ministra.*M LCaixas.*M RNave/);
  });

  it("DIGI e FX: envios para os retornos", () => {
    render(<DigiFx />);
    for (const quem of ["DIGI", "FX1", "FX2"]) expect(textoDe(screen.getByRole("group", { name: `Envios do ${quem} para os AUX` }))).toContain("AUX 1Bateria");
  });

  it("Meu retorno: título e lista de escolha", () => {
    render(<MeuRetorno />);
    expect(textoDe(screen.getByRole("heading", { level: 1 }))).toBe("AUX 1 · Bateria");
    const lista = screen.getByRole("combobox", { name: "Escolher retorno" });
    expect(within(lista).getAllByRole("option").slice(0, 4).map(textoDe)).toEqual(["AUX 1 (Bateria)", "AUX 2", "AUX 3", "AUX 4 (Ministra)"]);
  });

  it("Grupos de mute: os AUX do grupo", async () => {
    render(<Grupos />);
    screen.getByRole("tab", { name: /mute/i }).click();
    const extras = await screen.findByRole("group", { name: "DIGI, FX e AUX do grupo de mute 1" });
    expect(textoDe(extras)).toBe("DIGIFX1FX2AUX 1BateriaAUX 2AUX 3AUX 4MinistraAUX 5AUX 6AUX 7AUX 8");
  });

  it("gerador de sinal, fone e roteamento", () => {
    render(<GeradorSinal />);
    for (const d of ["AUX 1 (Bateria)", "AUX 2", "Master L (Caixas)", "Master R (Nave)"]) expect(screen.getByLabelText(d)).toBeTruthy();
    cleanup();
    render(<ModalFone aoFechar={() => {}} />);
    for (const d of [/^CH 1 \(Bumbo\): /, /^CH 2: /, /^AUX 1 \(Bateria\): /, /^MAIN L \(Caixas\): /]) expect(screen.getByRole("button", { name: d })).toBeTruthy();
    cleanup();
    render(<ModalRoteamento aoFechar={() => {}} />);
    expect(textoDe(document.querySelector(".rota-linha .rota-dono"))).toBe("CH 1Bumbo"); // o número físico continua escrito
  });

  it("grades de canais: copiar para vários, visões e permissões", () => {
    render(<CopiarParaCanais origem={3} aoFechar={() => {}} />);
    expect(textoDe(screen.getByRole("button", { name: "Canal 1 Bumbo" }))).toBe("1Bumbo");
    cleanup();
    render(<EditorDeVisao canaisLiberados={[1, 2]} aoFechar={() => {}} aoSalvar={() => {}} />);
    expect(textoDe(screen.getByRole("button", { name: "Canal 1 Bumbo" }))).toBe("1Bumbo");
    cleanup();
    render(<ListaNumerada titulo="Retornos (AUX):" total={8} rotuloItem="Retorno" nomeDe={(n) => nomeDado(`aux${n}`)} valor={[1]} aoMudar={() => {}} />);
    expect(textoDe(screen.getByRole("button", { name: "Retorno 1 Bateria" }))).toBe("1Bateria");
    expect(textoDe(screen.getByRole("button", { name: "Retorno 2" }))).toBe("2");
  });
});

describe("sem nomes dados, tudo continua como antes", () => {
  it("só o que a mesa chama, sem linha vazia embaixo", () => {
    nomes.value = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [String(i + 1), `Canal ${i + 1}`]));
    render(<Canal />);
    expect(screen.getByLabelText("Envio do CH 1 para AUX 1")).toBeTruthy();
    expect(document.querySelector(".rotulo-nome-dado, .envios-com-nome")).toBeNull();
    cleanup();
    render(<FaixaDetalhada c={1} />);
    expect(document.querySelector(".det-envio-dado, .det-envios-com-nome")).toBeNull();
    cleanup();
    render(<DigiFx />);
    expect(document.querySelector(".det-envio-dado, .det-envios-com-nome")).toBeNull();
    cleanup();
    render(<CopiarParaCanais origem={3} aoFechar={() => {}} />);
    expect(document.querySelector(".canal-grupo-nome")).toBeNull();
  });
});
