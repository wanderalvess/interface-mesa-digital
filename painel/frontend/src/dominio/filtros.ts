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

// Tipo e inclinação do HP/LP do canal (confirmado na mesa real, CH24): um valor só por filtro = 2*tipo + base.
// HP: base 8 (12 dB) ou 20 (24 dB); LP: base 9 (12 dB) ou 21 (24 dB).
export const TIPOS_FILTRO = ["Butterworth", "Bessel", "Linkwitz-Riley"] as const;
export const INCLINACOES_FILTRO = [12, 24] as const;
export type InclinacaoFiltro = (typeof INCLINACOES_FILTRO)[number];
const baseModo = (hp: boolean, inclinacao: InclinacaoFiltro): number => (hp ? 8 : 9) + (inclinacao === 24 ? 12 : 0);

/** Valor válido do tipo/inclinação (undefined se for um valor que a mesa não usa). */
export function modoValido(valor: number | undefined, hp: boolean): boolean {
  if (valor === undefined) return false;
  return [12, 24].some((i) => {
    const d = valor - baseModo(hp, i as InclinacaoFiltro);
    return d >= 0 && d <= 4 && d % 2 === 0;
  });
}
export const inclinacaoDoModo = (valor: number, hp: boolean): InclinacaoFiltro => (valor >= baseModo(hp, 24) ? 24 : 12);
/** 0 = Butterworth, 1 = Bessel, 2 = Linkwitz-Riley. */
export const tipoDoModo = (valor: number, hp: boolean): number => (valor - baseModo(hp, inclinacaoDoModo(valor, hp))) / 2;
export const modoParaMesa = (tipo: number, inclinacao: InclinacaoFiltro, hp: boolean): number => 2 * tipo + baseModo(hp, inclinacao);
export const textoTipoFiltro = (tipo: number): string => TIPOS_FILTRO[tipo] ?? "—";
export const textoInclinacaoFiltro = (inclinacao: InclinacaoFiltro): string => `${inclinacao} dB`;
