import { signal } from "@preact/signals";
import { irPara } from "./roteador";

/** Assuntos da tela Ajuda (os guias abrem dentro do painel, sem sair dele). */
export type SecaoAjuda = "rede" | "culto" | "problemas" | "guia" | "mesa" | "celular" | "atalhos" | "glossario";

export const SECOES_DA_AJUDA: ReadonlyArray<{ id: SecaoAjuda; rotulo: string; descricao: string }> = [
  { id: "rede", rotulo: "Rede e Wi-Fi", descricao: "Ligar, conectar e abrir o painel; cabo, roteador e sinal" },
  { id: "culto", rotulo: "Passo a passo do culto", descricao: "Subir o pastor, mutar, retorno do músico, trocar de cena" },
  { id: "problemas", rotulo: "Problemas comuns", descricao: "Não conecta, microfonia, estalo, Wi-Fi caindo" },
  { id: "guia", rotulo: "Guia de referência", descricao: "O que cada botão e campo faz, com os cuidados" },
  { id: "mesa", rotulo: "A mesa por dentro", descricao: "Entradas, saídas e o que cada botão da mesa faz" },
  { id: "celular", rotulo: "No celular", descricao: "Deixar um ícone do painel na tela inicial" },
  { id: "atalhos", rotulo: "Atalhos de teclado", descricao: "No computador: trocar de tela, de canal e mutar sem o mouse" },
  { id: "glossario", rotulo: "Glossário", descricao: "O que significam RTA, gate, RT60 e outras siglas" },
];

export const secaoAjuda = signal<SecaoAjuda>("culto");
/** id de um item do guia a abrir e rolar até ele (some depois de usado). */
export const alvoAjuda = signal<string | null>(null);

export function abrirAjuda(secao: SecaoAjuda, alvo: string | null = null): void {
  secaoAjuda.value = secao;
  alvoAjuda.value = alvo;
  irPara("ajuda");
}
