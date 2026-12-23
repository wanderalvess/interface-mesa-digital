// Ajustes de um canal (EQ de 5 bandas, gate e compressor) em unidades de gente (Hz, dB, ms) <-> valores da mesa.
// Espelha painel/servidor/presets.py (para_parametros e de_parametros), para o app direto, que não tem servidor.
// O teste ajustesCanal.test.ts confere que dá os mesmos números do servidor para todos os presets de fábrica.
// Por construção só toca EQ, gate e compressor: nunca ganho, fader, pan, mute, 48 V nem envios.
import type { AjustesCanal } from "../api/tipos";
import { hzDaMesa, valorDeHz } from "./eq";
import { idCanal, idEqCanal } from "./ids";

export interface Escrita {
  id: number;
  valor: number;
}

const NUM_BANDAS = 5;
// Faixas do protocolo (painel/servidor/protocolo.py). Valor fora da faixa é limitado, nunca enviado como veio.
const FREQ_MIN = 20;
const FREQ_MAX = 20000;
const Q_MIN = 10;
const Q_MAX = 1000;
const GATE_MAX = 80;
const COMP_RATIO_MAX_NUMERICO = 5999;
const COMP_RATIO_INFINITO = 4000; // ∞ no firmware 1.0.3 (era 6000 na 1.0.2)
const ATTACK_MIN = 10;
const ATTACK_MAX = 1000;
const RELEASE_MIN = 100;
const RELEASE_MAX = 20000;
const GANHO_MIN = 1080;
const GANHO_MAX = 1320;

/** Tudo zerado: EQ reto, gate e compressor desligados e sem efeito. Igual a AJUSTES_NEUTROS de painel/servidor/presets.py (o teste confere). */
export const AJUSTES_NEUTROS: AjustesCanal = {
  eq: [100, 400, 1000, 3000, 10000].map((freq_hz) => ({ freq_hz, ganho_db: 0, q: 1 })),
  gate: { ligado: false, threshold_db: -80 },
  compressor: { ligado: false, threshold_db: 0, ratio: 1, ratio_infinito: false, attack_ms: 10, release_ms: 500, ganho_db: 0 },
  corta_graves_sugerido_hz: null,
};

const limitar = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
const inteiro = (v: number): number => (Number.isFinite(v) ? Math.round(v) : 0);

/**
 * (id, valor) na ordem de escrita: primeiro os valores, por último liga/desliga (igual ao servidor).
 * Valores fora da faixa da mesa são limitados para dentro dela (um arquivo importado pode trazer qualquer coisa).
 */
export function paraEscritas(canal: number, a: AjustesCanal): Escrita[] {
  const e: Escrita[] = [];
  a.eq.slice(0, NUM_BANDAS).forEach((banda, i) => {
    const b = i + 1;
    e.push({ id: idEqCanal(canal, "freq", b), valor: valorDeHz(limitar(inteiro(banda.freq_hz), FREQ_MIN, FREQ_MAX)) });
    e.push({ id: idEqCanal(canal, "ganho", b), valor: limitar(inteiro(500 + banda.ganho_db * 10), 380, 620) });
    e.push({ id: idEqCanal(canal, "q", b), valor: limitar(inteiro(banda.q * 100), Q_MIN, Q_MAX) });
  });
  e.push({ id: idCanal(canal, "gate_threshold"), valor: limitar(inteiro(-a.gate.threshold_db), 0, GATE_MAX) });
  const c = a.compressor;
  const mag = limitar(inteiro(-c.threshold_db * 10), 0, 600);
  e.push({ id: idCanal(canal, "comp_threshold"), valor: mag <= 0 ? 0 : 0x8000 | mag });
  e.push({ id: idCanal(canal, "comp_ratio"), valor: c.ratio_infinito ? COMP_RATIO_INFINITO : limitar(inteiro(c.ratio * 100), 100, COMP_RATIO_MAX_NUMERICO) });
  e.push({ id: idCanal(canal, "comp_attack"), valor: limitar(inteiro(c.attack_ms * 10), ATTACK_MIN, ATTACK_MAX) });
  e.push({ id: idCanal(canal, "comp_release"), valor: limitar(inteiro(c.release_ms * 10), RELEASE_MIN, RELEASE_MAX) });
  e.push({ id: idCanal(canal, "comp_ganho"), valor: limitar(inteiro(1200 + c.ganho_db * 10), GANHO_MIN, GANHO_MAX) });
  e.push({ id: idCanal(canal, "gate"), valor: a.gate.ligado ? 1 : 0 });
  e.push({ id: idCanal(canal, "compressor"), valor: c.ligado ? 1 : 0 });
  return e;
}

/** IDs que um preset escreve neste canal. */
export const idsDoCanal = (canal: number): number[] => paraEscritas(canal, AJUSTES_NEUTROS).map((x) => x.id);

export type ParteDinamica = "gate" | "compressor";
/** O que o "Voltar ao neutro" troca em cada parte, com o liga/desliga na frente. O resto (tempos do gate, detector, sidechain) fica como está. */
const CAMPOS_NEUTROS: Record<ParteDinamica, readonly string[]> = {
  gate: ["gate", "gate_threshold"],
  compressor: ["compressor", "comp_threshold", "comp_ratio", "comp_attack", "comp_release", "comp_ganho"],
};

/** Escritas que põem só o gate, ou só o compressor, no neutro. A primeira desliga. */
export function escritasNeutras(canal: number, parte: ParteDinamica): Escrita[] {
  const todas = paraEscritas(canal, AJUSTES_NEUTROS);
  return CAMPOS_NEUTROS[parte].map((campo) => todas.find((e) => e.id === idCanal(canal, campo))!);
}

/** Lê os ajustes atuais do canal a partir do que a mesa já informou. `null` se algum valor ainda não chegou. */
export function deLeitura(canal: number, ler: (id: number) => number | undefined): AjustesCanal | null {
  const falta = idsDoCanal(canal).some((id) => ler(id) === undefined);
  if (falta) return null;
  const v = (id: number): number => ler(id) as number;
  const eq = [];
  for (let b = 1; b <= NUM_BANDAS; b++) {
    eq.push({
      freq_hz: limitar(Math.round(hzDaMesa(v(idEqCanal(canal, "freq", b)))), FREQ_MIN, FREQ_MAX),
      ganho_db: limitar((v(idEqCanal(canal, "ganho", b)) - 500) / 10, -12, 12),
      q: limitar(v(idEqCanal(canal, "q", b)) / 100, Q_MIN / 100, Q_MAX / 100),
    });
  }
  const thrComp = v(idCanal(canal, "comp_threshold"));
  const ratio = v(idCanal(canal, "comp_ratio"));
  return {
    eq,
    gate: { ligado: v(idCanal(canal, "gate")) === 1, threshold_db: limitar(-v(idCanal(canal, "gate_threshold")), -GATE_MAX, 0) },
    compressor: {
      ligado: v(idCanal(canal, "compressor")) === 1,
      threshold_db: limitar(thrComp & 0x8000 ? -((thrComp & 0x7fff) / 10) : 0, -60, 0),
      ratio: limitar(ratio / 100, 1, COMP_RATIO_MAX_NUMERICO / 100),
      ratio_infinito: ratio >= COMP_RATIO_INFINITO, // 1.0.3: 4000 = ∞ (1.0.2: 6000)
      attack_ms: limitar(v(idCanal(canal, "comp_attack")) / 10, ATTACK_MIN / 10, ATTACK_MAX / 10),
      release_ms: limitar(v(idCanal(canal, "comp_release")) / 10, RELEASE_MIN / 10, RELEASE_MAX / 10),
      ganho_db: limitar((v(idCanal(canal, "comp_ganho")) - 1200) / 10, -12, 12),
    },
    corta_graves_sugerido_hz: null,
  };
}
