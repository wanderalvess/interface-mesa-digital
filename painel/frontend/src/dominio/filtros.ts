// HP e LP (regra confirmada na mesa real em 2026-12-14, CH24, lendo o app original). Não há chave liga/desliga:
// o HP usa a codificação das bandas do EQ e 32964 (19,6 Hz) quer dizer "desligado"; o LP fica ligado até 20000 Hz e
// 20600 quer dizer "desligado". Mesmos valores de fábrica nos canais, AUX, FX e Master.
import { HP_CANAL_FREQ_MAX, HP_CANAL_FREQ_MIN, HP_DESLIGADO, LP_DESLIGADO } from "../mesaDireta/quadros";
import { hzDaMesa, valorDeHz } from "./eq";

export const HP_MIN = HP_CANAL_FREQ_MIN;
export const HP_MAX = HP_CANAL_FREQ_MAX;
export const LP_MIN = 1000;
export const LP_MAX = 20000;
export { HP_DESLIGADO, LP_DESLIGADO };

/** O HP atua quando a frequência guardada é de pelo menos 19,7 Hz (o desligado de fábrica é 19,6 Hz). */
export const hpLigado = (v: number | undefined): boolean => v !== undefined && hzDaMesa(v) >= 19.7;
export const lpLigado = (v: number | undefined): boolean => v !== undefined && v <= 20000;

export const hpHz = (v: number): number => Math.max(HP_MIN, Math.min(HP_MAX, hzDaMesa(v)));
export const lpHz = (v: number): number => Math.max(LP_MIN, Math.min(LP_MAX, v));

export const hpParaMesa = (hz: number): number => valorDeHz(Math.max(HP_MIN, Math.min(HP_MAX, hz)));
export const lpParaMesa = (hz: number): number => Math.round(Math.max(LP_MIN, Math.min(LP_MAX, hz)));

/** Texto do filtro: "desligado", "100 Hz", "25 Hz", "8 kHz". */
export function textoFiltro(v: number | undefined, hp: boolean): string {
  if (v === undefined) return "—";
  if (hp ? !hpLigado(v) : !lpLigado(v)) return "desligado";
  const hz = hzDaMesa(v);
  if (hz >= 1000) return `${(hz / 1000).toFixed(1).replace(".", ",").replace(",0", "")} kHz`;
  return `${String(Number(hz.toFixed(1))).replace(".", ",")} Hz`;
}
