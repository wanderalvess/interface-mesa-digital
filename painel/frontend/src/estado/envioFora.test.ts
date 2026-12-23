import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(m: { tipo: string; id: number; valor: number; pre?: number }) => boolean>(() => true));
const conexao = vi.hoisted(() => ({ aberta: true }));
vi.mock("./controlador", () => ({ enviar: enviarFalso, conexaoAberta: () => conexao.aberta, AVISO_SEM_CONEXAO: "sem conexão" }));

import { idEnvioAux } from "../dominio/ids";
import { limparEstado, mesaLida } from "../testes/util";
import { definir, definirPrePos } from "./comandos";
import { ESPERA_ECO_MS, recarregarEnviosFora, reporEnvio, situacaoDoEnvio, tirarEnvio } from "./envioFora";
import { aplicarMensagemMesa, estadoLido, ipMesa, resetarMesa, valorDe } from "./mesa";
import { modoDireto } from "./modoDireto";

const A1 = idEnvioAux(3, 1);
const A2 = idEnvioAux(3, 2);
const PRE = 0x8000;
const daMesa = (id: number, valor: number) => aplicarMensagemMesa({ tipo: "mudanca", id, valor });
const enviados = () => enviarFalso.mock.calls.map(([m]) => m);
const passar = (ms: number) => vi.advanceTimersByTime(ms);

beforeEach(() => {
  vi.useFakeTimers();
  conexao.aberta = true;
  localStorage.clear();
  limparEstado();
  modoDireto.value = false;
  ipMesa.value = "10.0.0.1";
  recarregarEnviosFora();
  enviarFalso.mockClear();
  mesaLida();
});
afterEach(() => vi.useRealTimers());

describe("tirar e repor um envio", () => {
  it.each([
    ["POST", 0],
    ["PRE", PRE],
  ])("em %s: grava o mínimo e depois o nível de antes, sem mandar nem apagar o PRE/POST", (_nome, bit) => {
    valorDe(A1).value = 1080 | bit;
    expect(tirarEnvio([A1])).toBe(true);
    expect(valorDe(A1).value).toBe(bit);
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 1080 });
    passar(ESPERA_ECO_MS + 10);
    expect(reporEnvio([A1])).toBe(true);
    expect(valorDe(A1).value).toBe(1080 | bit);
    expect(situacaoDoEnvio([A1]).estado).toBe("aberto");
    // Só o nível, sem o campo `pre`: o servidor e o app direto mantêm o bit que a mesa tem (o servidor recusa valor com o bit 15).
    expect(enviados()).toEqual([
      { tipo: "definir", id: A1, valor: 0 },
      { tipo: "definir", id: A1, valor: 1080 },
    ]);
  });

  it("trocar PRE/POST com o canal fora continua fora, e repor respeita a escolha nova", () => {
    valorDe(A1).value = 1000;
    tirarEnvio([A1]);
    passar(ESPERA_ECO_MS + 10);
    definirPrePos(A1, true);
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 1000 });
    reporEnvio([A1]);
    expect(valorDe(A1).value).toBe(1000 | PRE);
  });

  it("movimento do fader que ainda estava na fila não sai depois do mínimo", () => {
    valorDe(A1).value = 900;
    definir(A1, 950);
    definir(A1, 1000); // fica na fila
    tirarEnvio([A1]);
    passar(500);
    expect(enviados().at(-1)).toEqual({ tipo: "definir", id: A1, valor: 0 });
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 1000 });
  });

  it("envio já no mínimo ou ainda não lido: não há o que tirar nem repor", () => {
    expect(situacaoDoEnvio([A1]).estado).toBe("sem_leitura");
    expect(tirarEnvio([A1])).toBe(false);
    valorDe(A1).value = PRE; // PRE com nível 0
    expect(situacaoDoEnvio([A1]).estado).toBe("minimo");
    expect(tirarEnvio([A1])).toBe(false);
    expect(reporEnvio([A1])).toBe(false);
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it("sem conexão não finge que tirou nem perde o nível guardado", () => {
    valorDe(A1).value = 900;
    conexao.aberta = false;
    expect(tirarEnvio([A1])).toBe(false);
    expect(situacaoDoEnvio([A1]).estado).toBe("aberto");
    conexao.aberta = true;
    tirarEnvio([A1]);
    conexao.aberta = false;
    expect(reporEnvio([A1])).toBe(false);
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 900 });
  });
});

describe("par de AUX linkado", () => {
  it("tira os dois lados e devolve cada um no seu nível e no seu PRE/POST", () => {
    valorDe(A1).value = 1100;
    valorDe(A2).value = 700 | PRE;
    tirarEnvio([A1, A2]);
    expect([valorDe(A1).value, valorDe(A2).value]).toEqual([0, PRE]);
    passar(ESPERA_ECO_MS + 10);
    reporEnvio([A1, A2]);
    expect([valorDe(A1).value, valorDe(A2).value]).toEqual([1100, 700 | PRE]);
  });

  it("um lado já no mínimo continua no mínimo ao repor", () => {
    valorDe(A1).value = 0;
    valorDe(A2).value = 700;
    tirarEnvio([A1, A2]);
    passar(ESPERA_ECO_MS + 10);
    expect(situacaoDoEnvio([A1, A2])).toEqual({ estado: "fora", nivel: 700 });
    reporEnvio([A1, A2]);
    expect([valorDe(A1).value, valorDe(A2).value]).toEqual([0, 700]);
  });

  it("alguém sobe só um dos lados: o que estava guardado dos dois é descartado", () => {
    valorDe(A1).value = 1100;
    valorDe(A2).value = 1100;
    tirarEnvio([A1, A2]);
    passar(ESPERA_ECO_MS + 10);
    daMesa(A2, 600);
    daMesa(A2, 0);
    expect(situacaoDoEnvio([A1, A2]).estado).toBe("minimo");
  });

  it("par separado depois de tirar: cada lado tem o seu nível e o seu botão", () => {
    valorDe(A1).value = 1100;
    valorDe(A2).value = 700;
    tirarEnvio([A1, A2]);
    passar(ESPERA_ECO_MS + 10);
    reporEnvio([A1]);
    expect(valorDe(A2).value).toBe(0);
    expect(situacaoDoEnvio([A2])).toEqual({ estado: "fora", nivel: 700 });
  });
});

describe("mudança por outro caminho", () => {
  beforeEach(() => {
    valorDe(A1).value = 1080;
    tirarEnvio([A1]);
  });

  it("outro aparelho, cena, macro ou a mesa subiu o envio: o nível velho some e não volta nunca", () => {
    passar(ESPERA_ECO_MS + 10);
    daMesa(A1, 500 | PRE);
    expect(situacaoDoEnvio([A1]).estado).toBe("aberto");
    expect(reporEnvio([A1])).toBe(false);
    expect(valorDe(A1).value).toBe(500 | PRE);
    daMesa(A1, 0);
    expect(situacaoDoEnvio([A1]).estado).toBe("minimo");
    recarregarEnviosFora();
    expect(situacaoDoEnvio([A1]).estado).toBe("minimo");
  });

  it("eco atrasado do valor antigo, logo depois de tirar, não apaga o nível guardado", () => {
    daMesa(A1, 1080);
    daMesa(A1, 0);
    passar(ESPERA_ECO_MS + 10);
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 1080 });
  });

  it("subiu dentro da espera e continuou alto: descarta quando a espera acaba", () => {
    daMesa(A1, 800);
    passar(ESPERA_ECO_MS + 10);
    daMesa(A1, 0);
    expect(situacaoDoEnvio([A1]).estado).toBe("minimo");
  });

  it("subiu enquanto este aparelho estava fechado: ao ler a mesa de novo, descarta", () => {
    resetarMesa();
    recarregarEnviosFora();
    valorDe(A1).value = 640;
    estadoLido.value = true;
    valorDe(A1).value = 0;
    expect(situacaoDoEnvio([A1]).estado).toBe("minimo");
  });
});

describe("onde o nível fica guardado", () => {
  const recarregar = () => {
    resetarMesa();
    recarregarEnviosFora();
  };

  it("sobrevive a recarregar a página", () => {
    valorDe(A1).value = 1080;
    tirarEnvio([A1]);
    recarregar();
    valorDe(A1).value = 0;
    estadoLido.value = true;
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 1080 });
  });

  it("cada mesa tem os seus níveis", () => {
    valorDe(A1).value = 1080;
    tirarEnvio([A1]);
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: false, ip_mesa: "10.0.0.2" });
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true, estado_lido: true, ip_mesa: "10.0.0.2" });
    expect(situacaoDoEnvio([A1]).estado).toBe("minimo");
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: false, ip_mesa: "10.0.0.1" });
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 1080 });
  });

  it.each([true, false])("demonstração (modo direto: %s) não mexe no que é da mesa e não deixa nada para trás", (direto) => {
    modoDireto.value = direto;
    valorDe(A1).value = 1080;
    tirarEnvio([A1]);
    passar(ESPERA_ECO_MS + 10);
    aplicarMensagemMesa({ tipo: "estado_inicial", conectado: true, estado_lido: true, modo_demo: true, estado: { [A1]: 900, [A2]: 700 } });
    expect(situacaoDoEnvio([A1]).estado).toBe("aberto");
    tirarEnvio([A2]);
    expect(situacaoDoEnvio([A2]).estado).toBe("fora");
    recarregar(); // sai da demonstração
    aplicarMensagemMesa({ tipo: "estado_inicial", conectado: true, estado_lido: true, modo_demo: false, estado: { [A1]: 0, [A2]: 0 } });
    expect(situacaoDoEnvio([A1])).toEqual({ estado: "fora", nivel: 1080 });
    expect(situacaoDoEnvio([A2]).estado).toBe("minimo");
    aplicarMensagemMesa({ tipo: "modo_demo", ativo: true });
    expect(situacaoDoEnvio([A2]).estado).toBe("minimo");
  });

  it("conteúdo guardado estragado é ignorado", () => {
    localStorage.setItem("retornos_envios_fora", JSON.stringify({ "mesa:10.0.0.1": [{ [A1]: 5000 }, { x: 3 }, null, [1]] }));
    recarregarEnviosFora();
    valorDe(A1).value = 0;
    expect(situacaoDoEnvio([A1]).estado).toBe("minimo");
  });
});
