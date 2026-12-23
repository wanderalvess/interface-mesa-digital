// Barreira de permissão do app direto. No servidor do PC quem recusa é a api.py (validar_permissao_parametro e
// _ws_negado); aqui não há servidor, então o transporte confere antes de falar com a mesa. A tela já esconde ou apaga
// os controles: isto existe para que "ver" nunca vire "mexer". Cobre os ajustes dos canais 1 a 24 e as medições.
import ids from "../api/gerado/ids-protocolo.json";
import type { MensagemCliente, Usuario } from "../api/tipos";
import { ehAdmin, podeNoCanal, podeNoRetorno, type Permissoes } from "../dominio/permissoes";
import { ID_CANAL_SELECIONADO } from "./quadros";

const doCanal = new Map<number, { canal: number; tipo: string }>();
for (const [tipo, lista] of Object.entries(ids.canal as Record<string, number[]>)) lista.forEach((id, i) => doCanal.set(id, { canal: i + 1, tipo }));
for (const [tipo, mapa] of [["hiz", ids.hiz], ["origem", ids.origem]] as Array<[string, Record<string, number>]>) {
  for (const [c, id] of Object.entries(mapa)) doCanal.set(id, { canal: Number(c), tipo });
}
const doGeqInsert = new Set<number>([...ids.geq_insert.canal, ...(ids.geq_insert.bancos as number[][]).flat()]);

const PREAMP = new Set(["48v", "ganho", "fase", "hiz", "origem"]);
const AJUSTES = new Set(["pan", "atraso", "main_l", "main_r", "fx1", "fx2"]);
const FILTROS = new Set(["hp_freq", "lp_freq", "hp_modo", "lp_modo"]);

/** Mesmas regras (e mesma ordem) do servidor para um parâmetro de canal. */
function podeTipo(p: Permissoes, canal: number, tipo: string): boolean {
  if (/^aux\d$/.test(tipo)) return podeNoRetorno(p, Number(tipo.slice(3)));
  if (!podeNoCanal(p, canal)) return false;
  if (AJUSTES.has(tipo)) return p.ajustes_canal === true;
  if (PREAMP.has(tipo)) return p.preamp === true;
  if (tipo.startsWith("eq_") || FILTROS.has(tipo)) return p.equalizador === true;
  if (tipo.startsWith("comp") || tipo.startsWith("gate")) return p.dinamica === true;
  return true;
}

/** Por que o perfil não pode dar este comando; null se pode. */
export function recusaDoPerfil(msg: MensagemCliente, usuario: Usuario): string | null {
  const p = usuario.permissoes;
  if (ehAdmin(usuario.papel, p)) return null;
  switch (msg.tipo) {
    case "definir": {
      const alvo = doCanal.get(msg.id);
      if (alvo) return podeTipo(p, alvo.canal, alvo.tipo) ? null : `Seu perfil não pode mudar este ajuste do CH ${alvo.canal}.`;
      if (doGeqInsert.has(msg.id)) return p.master === true ? null : "Seu perfil não pode mudar o GEQ do canal.";
      if (msg.id === ID_CANAL_SELECIONADO) return "O canal selecionado da mesa só muda pelas medições.";
      return null;
    }
    case "eq_canal_zerar_ganhos":
      return podeTipo(p, msg.canal, "eq_ganho_1") ? null : "Seu perfil não pode mudar o equalizador deste canal.";
    // Medir grava na mesa o canal selecionado: quem só vê não pode pedir.
    case "rta_mesa":
      return podeTipo(p, msg.canal, "eq_ganho_1") ? null : "Seu perfil não pode medir este canal.";
    case "gr_mesa":
      return podeTipo(p, msg.canal, "gate") ? null : "Seu perfil não pode medir o gate e o compressor deste canal.";
    default:
      return null;
  }
}
