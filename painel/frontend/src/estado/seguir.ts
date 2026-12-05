import { effect } from "@preact/signals";
import { mostrarAviso } from "./avisos";
import { canalSelecionado } from "./canal";
import { enviar, estadoWs } from "./controlador";
import { seguindo } from "./espelho";
import { minhaConexao, operadorSaiu, posicaoRecebida } from "./mesa";
import { modoDireto } from "./modoDireto";
import { irPara, telaAtual } from "./roteador";
import { telaParaSeguir } from "../dominio/seguir";

export function iniciarSeguir(id: string, usuario: string): void {
  if (!enviar({ tipo: "espelhar", ativo: true, id })) return;
  seguindo.value = { id, usuario };
}

export function pararSeguir(): void {
  seguindo.value = null;
  enviar({ tipo: "espelhar", ativo: false });
}

let desligar: Array<() => void> = [];
let atraso: ReturnType<typeof setTimeout> | undefined;

/** Liga, uma vez ao iniciar: avisa onde este aparelho está e navega junto com quem se está seguindo. */
export function ligarSeguir(): void {
  desligar.forEach((f) => f());
  desligar = [
    // 1) Avisa a tela e o canal (só se não está seguindo, para ninguém formar fila de seguidores).
    effect(() => {
      const tela = telaAtual.value;
      const canal = canalSelecionado.value;
      const aberto = estadoWs.value === "aberto";
      const seguir = seguindo.value !== null;
      if (!aberto || seguir || modoDireto.peek()) return;
      clearTimeout(atraso);
      atraso = setTimeout(() => enviar({ tipo: "posicao", tela, canal }), 200);
    }),
    // 2) Quem segue vai para onde o outro foi (só telas que o perfil pode abrir; o roteador cuida disso).
    effect(() => {
      const p = posicaoRecebida.value;
      const alvo = seguindo.peek();
      if (!p || !alvo || p.id !== alvo.id) return;
      const tela = telaParaSeguir(p.tela);
      if (tela) irPara(tela);
      canalSelecionado.value = p.canal;
    }),
    // 3) O aparelho seguido saiu: volta ao controle normal.
    effect(() => {
      const s = operadorSaiu.value;
      const alvo = seguindo.peek();
      if (!s || !alvo || s.id !== alvo.id) return;
      pararSeguir();
      mostrarAviso(`${alvo.usuario || "O aparelho"} saiu. Você voltou ao controle normal.`, "info", 5000);
    }),
    // 4) Conexão caiu: o servidor esquece quem segue, então aqui também.
    effect(() => {
      if (estadoWs.value !== "aberto" && seguindo.peek()) seguindo.value = null;
    }),
  ];
}

/** Só para os testes. */
export function reiniciarSeguir(): void {
  desligar.forEach((f) => f());
  desligar = [];
  clearTimeout(atraso);
  seguindo.value = null;
  minhaConexao.value = "";
}
