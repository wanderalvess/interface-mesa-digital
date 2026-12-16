// IDs dos parâmetros da mesa. A fonte da verdade é painel/servidor/protocolo.py:
// `npm run gerar` copia os IDs para api/gerado/ids-protocolo.json e o teste Python
// test_front_gerado_atualizado.py falha se a cópia ficar velha. Nada de IDs digitados à mão.
import ids from "../api/gerado/ids-protocolo.json";

type Canal = Record<string, number[]>;
const canal = ids.canal as Canal;
const aux = ids.aux as unknown as Canal;
const geqAux = ids.aux.geq as number[][];
const dca = ids.dca as Canal;
const muteGroup = ids.mute_group as Canal;
const fx = ids.fx as unknown as {
  fader: number[];
  mute: number[];
  aux: number[][];
  tipo: number[];
  p1: number[];
  p2: number[];
  peq_bypass: number[];
  peq_hp: number[];
  peq_lp: number[];
  hp_modo: number[];
  lp_modo: number[];
  peq_freq: number[][];
  peq_ganho: number[][];
  peq_q: number[][];
};

function pegar(lista: number[] | undefined, n: number, nome: string): number {
  const v = lista?.[n - 1];
  if (v === undefined) throw new Error(`ID inexistente: ${nome} ${n}`);
  return v;
}

/**
 * `tipo` do canal: fader, mute, pan, ganho, fase, 48v, main_l, main_r, fx1, fx2, atraso, solo, gate,
 * gate_threshold, gate_attack, gate_decay, gate_hold, compressor, comp_ratio, comp_attack, comp_release, comp_threshold, comp_ganho,
 * hp_freq, lp_freq, hp_modo, lp_modo, eq_bypass, aux1..aux8 ou eq_{tipo,freq,ganho,q}_{1..5}.
 */
export const idCanal = (c: number, tipo: string): number => pegar(canal[tipo], c, `canal.${tipo}`);
export const idEnvioAux = (c: number, k: number): number => idCanal(c, `aux${k}`);

export type CampoAux = "master_fader" | "mute" | "solo" | "comp_on" | "comp_ratio" | "comp_attack" | "comp_release" | "comp_threshold" | "comp_ganho";
export const idAux = (k: number, campo: CampoAux): number => pegar(aux[campo], k, `aux.${campo}`);

export type CampoDca = "liga" | "fader" | "mask_baixa" | "mask_alta";
export const idDca = (k: number, campo: CampoDca): number => pegar(dca[campo], k, `dca.${campo}`);

export type CampoMuteGroup = "ativar" | "mask_baixa" | "mask_alta" | "mask_aux";
export const idMuteGroup = (k: number, campo: CampoMuteGroup): number => pegar(muteGroup[campo], k, `mute_group.${campo}`);

/** DIGI estéreo: lado 0 = L, 1 = R. */
export const idDigiFader = (lado: 0 | 1): number => pegar(ids.digi.fader, lado + 1, "digi.fader");
export const idDigiMute = (lado: 0 | 1): number => pegar(ids.digi.mute, lado + 1, "digi.mute");
/** Envio do DIGI (lado 0 = L, 1 = R) para o AUX k (1–8). */
export const idDigiEnvioAux = (lado: 0 | 1, k: number): number => pegar(ids.digi.aux[lado], k, "digi.aux");
/** Envio do DIGI para o MAIN. */
export const idDigiEnvioMain = (lado: 0 | 1): number => pegar(ids.digi.main, lado + 1, "digi.main");

/** Processamento do DIGI (gate, compressor, EQ, HP/LP): o ID do lado L; o do R é o par em `espelhoDigi`. */
const digiProc = ids.digi.proc as unknown as Record<string, number[]>;
export const idDigiProc = (tipo: string): number => pegar(digiProc[tipo], 1, `digi.proc.${tipo}`);
/** ID do L -> ID do R. O app original grava os dois lados no mesmo quadro; `definir` repete a escrita no par. */
export const espelhoDigi: ReadonlyMap<number, number> = new Map(Object.values(digiProc).map((par) => [par[0]!, par[1]!] as const));

/** Retorno FX n (1 ou 2). */
export const idFxFader = (n: number): number => pegar(fx.fader, n, "fx.fader");
export const idFxMute = (n: number): number => pegar(fx.mute, n, "fx.mute");
export const idFxTipo = (n: number): number => pegar(fx.tipo, n, "fx.tipo");
export const idFxP1 = (n: number): number => pegar(fx.p1, n, "fx.p1");
export const idFxP2 = (n: number): number => pegar(fx.p2, n, "fx.p2");
export const idFxPeqBypass = (n: number): number => pegar(fx.peq_bypass, n, "fx.peq_bypass");
export const idFxPeqHp = (n: number): number => pegar(fx.peq_hp, n, "fx.peq_hp");
export const idFxPeqLp = (n: number): number => pegar(fx.peq_lp, n, "fx.peq_lp");
export const idFxPeqHpModo = (n: number): number => pegar(fx.hp_modo, n, "fx.hp_modo");
export const idFxPeqLpModo = (n: number): number => pegar(fx.lp_modo, n, "fx.lp_modo");
export const idFxPeq = (n: number, campo: "freq" | "ganho" | "q", banda: number): number =>
  pegar(fx[`peq_${campo}`][n - 1], banda, `fx${n}.peq_${campo}`);
export const idFxEnvioAux = (n: number, a: number): number => pegar(fx.aux[n - 1], a, `fx${n}.aux`);

export const idEqCanal = (c: number, campo: "tipo" | "freq" | "ganho" | "q", banda: number): number => idCanal(c, `eq_${campo}_${banda}`);

/** GEQ do retorno (15 bandas). */
export const idGeqAux = (k: number, banda: number): number => pegar(geqAux[k - 1], banda, `aux${k}.geq`);
/** EQ paramétrico do retorno: HP, LP e 7 bandas (freq, ganho, Q). */
export const idHpAux = (k: number): number => pegar(aux.hp, k, "aux.hp");
export const idLpAux = (k: number): number => pegar(aux.lp, k, "aux.lp");
export const idHpModoAux = (k: number): number => pegar(aux.hp_modo, k, "aux.hp_modo");
export const idLpModoAux = (k: number): number => pegar(aux.lp_modo, k, "aux.lp_modo");
const peqAux = ids.aux as unknown as Record<string, number[][]>;
export const idPeqAux = (k: number, campo: "freq" | "ganho" | "q", banda: number): number =>
  pegar(peqAux[`peq_${campo}`]?.[k - 1], banda, `aux${k}.peq_${campo}`);
export const idGeqAuxOn = (k: number): number => pegar(aux.geq_on, k, "aux.geq_on");

/** Hi-Z e origem (entrada analógica ou retorno USB) só existem nos canais 1 e 2. */
export const idHiz = (c: number): number | undefined => (ids.hiz as Record<string, number>)[String(c)];
export const idOrigem = (c: number): number | undefined => (ids.origem as Record<string, number>)[String(c)];

type LadoEq = { bypass: number; delay: number; hp: number; lp: number; hp_modo: number; lp_modo: number; freq: number[]; ganho: number[]; q: number[] };
const eqMaster = ids.eq_master as Record<"l" | "r", LadoEq>;
/** EQ da saída principal: lado "l" ou "r". */
export const idEqMaster = (lado: "l" | "r", campo: "bypass" | "delay" | "hp" | "lp" | "hp_modo" | "lp_modo"): number => eqMaster[lado][campo];
export const idEqMasterBanda = (lado: "l" | "r", campo: "freq" | "ganho" | "q", banda: number): number => pegar(eqMaster[lado][campo], banda, `eq_master.${campo}`);

/** GEQ da saída principal (15 bandas, L e R). */
export const idGeqMaster = (lado: "l" | "r", banda: number): number => pegar(ids.geq_master[lado], banda, `geq_master.${lado}`);
export const IDS_GEQ_MASTER_ON: number[] = ids.geq_master.on;

/** Compressor da saída (L e R). `campo`: on, ratio, attack, release, threshold, gain. */
export const idsCompSaida = (campo: "on" | "ratio" | "attack" | "release" | "threshold" | "gain"): number[] => ids.comp_saida[campo];

export const ID_MEDIA_MODO: number = ids.media.modo;
export const ID_MASTER = ids.master;

/** LINK L&R do master na mesa (16 = ligado). Só leitura: a escrita ainda não foi confirmada na mesa. */
export const ID_LINK_MAIN = 0x0bf0;

/**
 * Roteamento (SYSTEM > INPUT e OUTPUT da mesa, confirmado em 2026-12-15).
 * INPUT é indexado pelo canal LÓGICO (valor = canal físico, 0 = nenhum); OUTPUT, pela saída FÍSICA (valor = canal lógico, 0 = nenhum).
 */
const roteamento = (ids as unknown as { roteamento: { entrada: number[]; saida: number[] } }).roteamento;
export const TOTAL_ROTEAMENTO_ENTRADAS = roteamento.entrada.length;
export const TOTAL_ROTEAMENTO_SAIDAS = roteamento.saida.length;
export const idRoteEntrada = (logico: number): number => pegar(roteamento.entrada, logico, "roteamento.entrada");
export const idRoteSaida = (fisica: number): number => pegar(roteamento.saida, fisica, "roteamento.saida");
/** Posição (1..n) do ID dentro da tabela de roteamento, ou 0 se não for de roteamento. Serve para o valor de fábrica (identidade). */
export const posicaoNoRoteamento = (id: number): number => {
  const i = roteamento.entrada.indexOf(id);
  return i >= 0 ? i + 1 : roteamento.saida.indexOf(id) + 1;
};
