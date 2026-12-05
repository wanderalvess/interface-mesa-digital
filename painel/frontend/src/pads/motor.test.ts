import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { frequenciaDaNota, ganhoDoVolume, MotorPads } from "./motor";

/** AudioContext mínimo para contar nós criados e conferir as rampas, sem tocar nada. */
function criarContextoFalso() {
  const oscs: Array<{ frequency: { value: number }; detune: { value: number }; type: string; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
  const ganhos: Array<{ gain: { value: number; setValueAtTime: ReturnType<typeof vi.fn>; linearRampToValueAtTime: ReturnType<typeof vi.fn>; cancelScheduledValues: ReturnType<typeof vi.fn>; setTargetAtTime: ReturnType<typeof vi.fn> }; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }> = [];
  const noFalso = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const ctx = {
    currentTime: 10,
    sampleRate: 1000,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createGain: () => {
      const g = { ...noFalso(), gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() } };
      ganhos.push(g);
      return g;
    },
    createOscillator: () => {
      const o = { ...noFalso(), frequency: { value: 0 }, detune: { value: 0 }, type: "sine", start: vi.fn(), stop: vi.fn() };
      oscs.push(o);
      return o;
    },
    createBiquadFilter: () => ({ ...noFalso(), type: "", frequency: { value: 0 }, Q: { value: 0 } }),
    createConvolver: () => ({ ...noFalso(), buffer: null }),
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  return { ctx: ctx as unknown as AudioContext, oscs, ganhos, falso: ctx };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("notas e volume", () => {
  it("lá da oitava 4 é 440 Hz e dó da oitava 4 é 261,63 Hz", () => {
    expect(frequenciaDaNota(9, 4)).toBeCloseTo(440, 5);
    expect(frequenciaDaNota(0, 4)).toBeCloseTo(261.63, 1);
    expect(frequenciaDaNota(12, 3)).toBeCloseTo(frequenciaDaNota(0, 4), 5);
  });

  it("o volume tem teto baixo e curva suave", () => {
    expect(ganhoDoVolume(0)).toBe(0);
    expect(ganhoDoVolume(1)).toBe(0.5);
    expect(ganhoDoVolume(0.5)).toBeLessThan(0.15);
    expect(ganhoDoVolume(5)).toBe(0.5);
  });
});

describe("MotorPads", () => {
  it("toca um tom: acorde aberto (fundamental e quinta), cada parcial com 2 osciladores desafinados", () => {
    const { ctx, oscs } = criarContextoFalso();
    const m = new MotorPads(() => ctx);
    m.tocar(0, 4); // dó
    expect(m.notaAtiva).toBe(0);
    const freqs = oscs.filter((o) => o.type === "sawtooth").map((o) => Math.round(o.frequency.value * 100) / 100);
    expect(freqs).toContain(65.41); // dó 2
    expect(freqs).toContain(196); // sol 3 (quinta)
    expect(oscs.filter((o) => o.type === "sawtooth").length).toBe(10);
    expect(oscs.some((o) => o.detune.value < 0) && oscs.some((o) => o.detune.value > 0)).toBe(true);
    expect(oscs.every((o) => o.start.mock.calls.length === 1)).toBe(true);
  });

  it("tocar o mesmo tom de novo não cria vozes novas", () => {
    const { ctx, oscs } = criarContextoFalso();
    const m = new MotorPads(() => ctx);
    m.tocar(3, 4);
    const n = oscs.length;
    m.tocar(3, 4);
    expect(oscs.length).toBe(n);
  });

  it("trocar de tom cruza as vozes: a antiga sai em fade e para só depois", () => {
    const { ctx, oscs } = criarContextoFalso();
    const m = new MotorPads(() => ctx);
    m.tocar(0, 2);
    const primeira = [...oscs];
    m.tocar(7, 2);
    expect(m.notaAtiva).toBe(7);
    expect(oscs.length).toBeGreaterThan(primeira.length);
    for (const o of primeira) expect(o.stop).toHaveBeenCalledWith(10 + 2 + 0.1);
  });

  it("parar apaga a nota ativa e agenda o fim das fontes", () => {
    const { ctx, oscs } = criarContextoFalso();
    const m = new MotorPads(() => ctx);
    m.tocar(5, 4);
    m.parar(3);
    expect(m.notaAtiva).toBeNull();
    for (const o of oscs) expect(o.stop).toHaveBeenCalledWith(10 + 3 + 0.1);
    m.parar(3); // parar parado não faz nada nem falha
  });

  it("fade fora da faixa é limitado (1 a 10 s) e tom inválido é recusado", () => {
    const { ctx, oscs } = criarContextoFalso();
    const m = new MotorPads(() => ctx);
    m.tocar(1, 99);
    m.parar(0);
    for (const o of oscs) expect(o.stop).toHaveBeenCalledWith(10 + 1 + 0.1);
    expect(() => m.tocar(12, 4)).toThrow();
    expect(() => m.tocar(-1, 4)).toThrow();
  });

  it("o volume muda o ganho geral sem estalo (rampa curta)", () => {
    const { ctx, ganhos } = criarContextoFalso();
    const m = new MotorPads(() => ctx);
    m.tocar(0, 4);
    m.definirVolume(1);
    const usouRampa = ganhos.some((g) => g.gain.setTargetAtTime.mock.calls.some((c: number[]) => c[0] === 0.5));
    expect(usouRampa).toBe(true);
  });
});
