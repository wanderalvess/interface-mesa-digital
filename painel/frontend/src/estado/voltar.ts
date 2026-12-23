import { mostrarAviso } from "./avisos";
import { irPara, telaAtual, telaInicial } from "./roteador";
import { usuario } from "./sessao";
import { sairTelaCheia, telaCheia } from "./telaCheia";
import type { Tela } from "../dominio/permissoes";

/**
 * Botão (ou gesto) Voltar do Android, no app. Sem isto o Android fecha o app em qualquer tela, no meio do culto.
 * Ordem: fecha a janela ou o menu de cima; sai da tela cheia; volta para a tela anterior; na tela inicial avisa e só sai
 * no segundo toque. `MainActivity` chama `window.__voltarDoApp()`: true = tratado aqui; false = pode sair.
 */
export const JANELA_PARA_SAIR_MS = 2500;
const MAX_HISTORICO = 30;

interface Camada {
  fechar: () => void;
}
const camadas: Camada[] = [];

/** Janela ou menu que o Voltar deve fechar antes de trocar de tela. Devolve a função que a retira da pilha. */
export function abrirCamada(fechar: () => void): { retirar: () => void; noTopo: () => boolean } {
  const camada: Camada = { fechar };
  camadas.push(camada);
  return {
    retirar: () => {
      const i = camadas.indexOf(camada);
      if (i >= 0) camadas.splice(i, 1);
    },
    noTopo: () => camadas[camadas.length - 1] === camada,
  };
}

let historico: Tela[] = [];
let sairAte = 0;

export function voltar(agora: number = Date.now()): boolean {
  const topo = camadas[camadas.length - 1];
  if (topo) {
    topo.fechar();
    return true;
  }
  if (telaCheia.peek()) {
    void sairTelaCheia();
    return true;
  }
  if (usuario.peek() === null) return false; // tela de conectar ou de entrar: não há para onde voltar
  const anterior = historico[historico.length - 1];
  if (anterior) {
    const resto = historico.slice(0, -1);
    irPara(anterior);
    historico = resto; // a tela de onde se saiu não entra no caminho
    return true;
  }
  if (telaAtual.peek() !== telaInicial()) {
    irPara(telaInicial());
    historico = [];
    return true;
  }
  if (agora < sairAte) {
    sairAte = 0;
    return false;
  }
  sairAte = agora + JANELA_PARA_SAIR_MS;
  mostrarAviso("Toque em Voltar de novo para sair do app.", "info", JANELA_PARA_SAIR_MS);
  return true;
}

/** Guarda por onde a pessoa passou e deixa o Android chamar o Voltar daqui. */
export function ligarVoltar(janela: Window = window): () => void {
  let atual = telaAtual.peek();
  const semTela = telaAtual.subscribe((t) => {
    if (t === atual) return;
    sairAte = 0; // andou pelo app: o aviso de saída perde a vez
    // Já passou por esta tela: volta ao ponto em que estava nela, para Mixer > Canal > Mixer não virar um vaivém.
    const i = historico.indexOf(t);
    if (i >= 0) historico = historico.slice(0, i);
    else historico = [...historico, atual].slice(-MAX_HISTORICO);
    atual = t;
  });
  const semUsuario = usuario.subscribe(() => {
    historico = []; // entrou ou saiu: o caminho de outro perfil não vale
  });
  const alvo = janela as Window & { __voltarDoApp?: () => boolean };
  alvo.__voltarDoApp = () => voltar();
  return () => {
    semTela();
    semUsuario();
    historico = [];
    sairAte = 0;
    delete alvo.__voltarDoApp;
  };
}
