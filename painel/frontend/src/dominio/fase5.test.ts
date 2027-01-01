import { describe, expect, it } from "vitest";
import { bandaDesligada, caminhoCurva, dbDoY, dbParaGanho, freqComBit, freqDoX, ganhoEqEm, geqTextoDb, hzDaMesa, hzTexto, valorDeHz, xDaFreq, yDoDb } from "./eq";
import { atualizarMedidor, estourou, medidorVazio, nivelDaFonte, nivelTexto } from "./medidores";
import { bancosDeCanais, canaisVisiveis, faseTexto, opcoesPorTela, panTexto, permissaoDoCampo, podeAbrirCanal, podeNoCanalTela, quantosPorTela, rotuloBanco, tamanhoBanco } from "./mixer";
import { permissoesPadraoDoPapel } from "./perfis";

const P = permissoesPadraoDoPapel;

describe("EQ", () => {
  it("no centro da banda o ganho é o da banda; longe dela tende a zero", () => {
    const b = [{ b: 1, f: 1000, gDb: 6, q: 1 }];
    expect(ganhoEqEm(1000, b)).toBeCloseTo(6, 5);
    expect(Math.abs(ganhoEqEm(20, b))).toBeLessThan(0.1);
    expect(ganhoEqEm(1000, [])).toBe(0);
  });

  it("banda desligada (bit 15) não entra na curva; corta-graves derruba abaixo do HP", () => {
    expect(ganhoEqEm(1000, [{ b: 1, f: 1000, gDb: 6, q: 1, desligada: true }])).toBe(0);
    expect(ganhoEqEm(40, [], 80)).toBeCloseTo(-24, 5);
    expect(ganhoEqEm(100, [], 80)).toBe(0);
    expect(ganhoEqEm(20000, [], 20, 10000)).toBeCloseTo(-24, 5);
  });

  it("escala log de frequência ida e volta", () => {
    expect(xDaFreq(20, 600)).toBe(0);
    expect(xDaFreq(20000, 600)).toBeCloseTo(600, 5);
    expect(xDaFreq(632, 600)).toBeCloseTo(300, 0);
    for (const f of [50, 100, 1000, 5000]) expect(Math.abs(freqDoX(xDaFreq(f, 1000), 1000) - f) / f).toBeLessThan(0.01);
  });

  it("escala de dB ida e volta; 0 dB no meio", () => {
    expect(yDoDb(0, 10, 190)).toBe(100);
    expect(dbDoY(yDoDb(7.5, 10, 190), 10, 190)).toBeCloseTo(7.5, 5);
  });

  it("ganho da banda: 500 = 0 dB, limitado a ±12 dB", () => {
    expect(dbParaGanho(0)).toBe(500);
    expect(dbParaGanho(6.3)).toBe(563);
    expect(dbParaGanho(40)).toBe(620);
    expect(dbParaGanho(-40)).toBe(380);
  });

  it("frequência da banda: abaixo de 100 Hz = bit 15 + décimos de Hz; HP/LP ainda preservam o bit antigo", () => {
    expect(valorDeHz(80)).toBe(33568);
    expect(valorDeHz(400)).toBe(400);
    expect(hzDaMesa(33568)).toBe(80);
    expect(hzDaMesa(400)).toBe(400);
    expect(freqComBit(1000, 0x8000 | 400)).toBe(0x8000 | 1000);
    expect(freqComBit(1000, 400)).toBe(1000);
    expect(freqComBit(5, undefined)).toBe(20);
    expect(bandaDesligada(0x8000 | 400)).toBe(true);
    expect(bandaDesligada(undefined)).toBe(false);
  });

  it("textos em dB e Hz", () => {
    expect(geqTextoDb(500)).toBe("0,0");
    expect(geqTextoDb(515)).toBe("+1,5");
    expect(geqTextoDb(470)).toBe("−3,0");
    expect(hzTexto(80)).toBe("80 Hz");
    expect(hzTexto(1000)).toBe("1 kHz");
    expect(hzTexto(3557)).toBe("3,6 kHz");
  });

  it("curva começa em M e tem os pontos pedidos", () => {
    const d = caminhoCurva([], 300, 10, 190, 20, 20000, 10);
    expect(d.startsWith("M0.0 100.0")).toBe(true);
    expect(d.split("L")).toHaveLength(11);
  });
});

describe("medidores", () => {
  it("nível em dB na escala do app original (−30 a +14), nunca em %", () => {
    expect(nivelTexto(0)).toBe("Sem sinal");
    expect(nivelTexto(1)).toBe("+14 dB");
    expect(nivelTexto(0.5)).toBe("−8 dB");
    expect(nivelTexto(0.5)).not.toMatch(/%/);
  });

  it("pico segura 2 s e estourou acende ao chegar no topo", () => {
    let m = atualizarMedidor(medidorVazio(), 0.8, 0);
    expect(m.pico).toBe(0.8);
    m = atualizarMedidor(m, 0.2, 1000);
    expect(m.pico).toBe(0.8); // ainda segura
    m = atualizarMedidor(m, 0.2, 2500);
    expect(m.pico).toBe(0.2); // soltou depois de 2 s
    m = atualizarMedidor(m, 1, 3000);
    expect(estourou(m, 4000)).toBe(true);
    expect(estourou(m, 5100)).toBe(false);
  });

  it("lê canal, DIGI (maior lado) e valores ruins viram 0", () => {
    const msg = { canais: { "3": 0.4, "4": "x" }, digi: [0.2, 0.7] };
    expect(nivelDaFonte(msg, "3")).toBe(0.4);
    expect(nivelDaFonte(msg, "4")).toBe(0);
    expect(nivelDaFonte(msg, "9")).toBe(0);
    expect(nivelDaFonte(msg, "digi")).toBe(0.7);
    expect(nivelDaFonte(msg, "digi_l")).toBe(0.2);
    expect(nivelDaFonte({ canais: { "1": 3 } }, "1")).toBe(1);
    expect(nivelDaFonte(null, "1")).toBe(0);
  });
});

describe("mixer", () => {
  it("quantas faixas cabem: PC 24, tablet 8, celular 4", () => {
    expect(tamanhoBanco(1400)).toBe(24);
    expect(tamanhoBanco(1000)).toBe(8);
    expect(tamanhoBanco(768)).toBe(8); // tablet em pé
    expect(tamanhoBanco(699)).toBe(6);
    expect(tamanhoBanco(400)).toBe(6);
  });

  it("quantos canais a pessoa pode escolher: só o que cabe na tela e faz diferença", () => {
    expect(opcoesPorTela("detalhada", 1440, 24)).toEqual([4, 8]);
    expect(opcoesPorTela("geral", 1440, 24)).toEqual([4, 8, 12, 24]);
    expect(opcoesPorTela("geral", 820, 24)).toEqual([4, 8, 12]); // tablet em pé
    expect(opcoesPorTela("geral", 390, 24)).toEqual([4, 6]); // celular em pé
    expect(opcoesPorTela("deitado", 844, 24)).toEqual([4, 8, 12, 24]);
    expect(opcoesPorTela("geral", 1440, 6)).toEqual([4, 8]); // 6 canais liberados: 8 já mostra todos
    expect(opcoesPorTela("geral", 1440, 3)).toEqual([4]); // nada a escolher
  });

  it("quantidade que vale: a escolhida se couber; senão a de fábrica, sem passar da maior opção", () => {
    expect(quantosPorTela(4, 24, [4, 8, 12, 24])).toBe(4);
    expect(quantosPorTela(undefined, 24, [4, 8, 12, 24])).toBe(24);
    expect(quantosPorTela(24, 6, [4, 6])).toBe(6); // escolheu 24 no PC e abriu no celular
    expect(quantosPorTela(undefined, 24, [4, 8])).toBe(8);
  });

  it("canais visíveis por perfil: leitura vê todos (só olhar), músico nenhum", () => {
    expect(canaisVisiveis(P("leitura"), false)).toHaveLength(24);
    expect(canaisVisiveis(P("basico"), false)).toHaveLength(24);
    expect(canaisVisiveis(P("musico"), false)).toEqual([]);
    expect(canaisVisiveis({ canais: [3, 5] }, false)).toEqual([3, 5]);
    expect(canaisVisiveis({}, true)).toHaveLength(24);
  });

  it("bancos e rótulos", () => {
    const b = bancosDeCanais([1, 2, 3, 4, 5, 6], 4);
    expect(b).toEqual([[1, 2, 3, 4], [5, 6]]);
    expect(rotuloBanco(b[1]!)).toBe("5–6");
    expect(rotuloBanco([7])).toBe("7");
    expect(bancosDeCanais([1, 2], 24)).toEqual([[1, 2]]);
  });

  it("pan e fase", () => {
    expect(panTexto(100)).toBe("C");
    expect(panTexto(0)).toBe("L 100");
    expect(panTexto(150)).toBe("R 50");
    expect(faseTexto(1)).toBe("Fase: normal (+)");
    expect(faseTexto(0)).toBe("Fase: invertida (−)");
  });

  it("voluntário só tem volume no canal; operador tem tudo", () => {
    const v = podeNoCanalTela(P("basico"), false, 3);
    expect([v.volume, v.preamp, v.ajustes, v.eq, v.dinamica, v.master, v.aux(1)]).toEqual([true, false, false, false, false, false, false]);
    expect([v.verEq, v.verDinamica]).toEqual([true, true]); // vê, sem mexer
    const o = podeNoCanalTela(P("operador"), false, 3);
    expect([o.volume, o.preamp, o.ajustes, o.eq, o.dinamica, o.master, o.aux(8)]).toEqual([true, true, true, true, true, true, true]);
    const fora = podeNoCanalTela({ canais: [1] }, false, 3);
    expect([fora.volume, fora.verEq, fora.verDinamica]).toEqual([false, false, false]);
  });

  it("leitura não abre a tela do canal; quem tem canais abre", () => {
    expect(podeAbrirCanal(P("leitura"), false)).toBe(false);
    expect(podeAbrirCanal(P("basico"), false)).toBe(true);
    expect(podeAbrirCanal(P("musico"), false)).toBe(false);
    expect(podeAbrirCanal({}, true)).toBe(true);
  });

  it("colar respeita a permissão de cada campo", () => {
    expect(permissaoDoCampo("ganho")).toBe("preamp");
    expect(permissaoDoCampo("fase")).toBe("preamp");
    expect(permissaoDoCampo("pan")).toBe("ajustes");
    expect(permissaoDoCampo("atraso")).toBe("ajustes");
    expect(permissaoDoCampo("comp_ratio")).toBe("dinamica");
    expect(permissaoDoCampo("eq")).toBe("eq");
  });
});
