export type EstadoConexao =
  | "conectado" // painel e mesa ok
  | "mesa_fora" // o painel responde, mas a mesa não
  | "painel_fora" // este aparelho perdeu o painel (Wi-Fi, PC desligado…)
  | "reconectando" // tentando falar com o painel
  | "demonstracao"; // simulador, sem mesa de verdade

const ROTULOS: Record<EstadoConexao, string> = {
  conectado: "Mesa conectada",
  mesa_fora: "Mesa não encontrada",
  painel_fora: "Sem conexão com o painel",
  reconectando: "Procurando o painel…",
  demonstracao: "Modo demonstração",
};

export function rotuloConexao(estado: EstadoConexao): string {
  return ROTULOS[estado];
}

/** Resultado da consulta pública (/api/info + /api/mesa/modo-demo) que a tela de login faz antes de entrar. */
export type ConsultaPublica =
  | { tipo: "inicial" } // ainda não respondeu
  | { tipo: "erro" } // o painel não respondeu
  | { tipo: "ok"; conectado: boolean; demo: boolean };

export function estadoDeConsulta(c: ConsultaPublica): EstadoConexao {
  if (c.tipo === "inicial") return "reconectando";
  if (c.tipo === "erro") return "painel_fora";
  if (c.demo) return "demonstracao";
  return c.conectado ? "conectado" : "mesa_fora";
}

export interface EntradaConexao {
  /** Estado do WebSocket com o painel. */
  ws: "parado" | "conectando" | "aberto" | "reconectando";
  mesaConectada: boolean;
  modoDemo: boolean;
}

/** Junta o que sabemos num único estado para o selo da tela. */
export function estadoDeConexao(e: EntradaConexao): EstadoConexao {
  if (e.ws === "conectando") return "reconectando";
  if (e.ws !== "aberto") return e.ws === "reconectando" ? "painel_fora" : "reconectando";
  if (e.modoDemo) return "demonstracao";
  return e.mesaConectada ? "conectado" : "mesa_fora";
}
