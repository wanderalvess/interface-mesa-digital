import { signal } from "@preact/signals";
import { atalhoDaTecla, proximoCanal, TELAS_COM_TECLA, type Atalho } from "../dominio/atalhos";
import { idCanal } from "../dominio/ids";
import { canaisVisiveis } from "../dominio/mixer";
import { podeNoCanal } from "../dominio/permissoes";
import { abrirAjuda } from "./ajuda";
import { mostrarAviso } from "./avisos";
import { canalSelecionado } from "./canal";
import { definir, valorDeMute } from "./comandos";
import { estadoLido, lerValor, nomeDoCanal } from "./mesa";
import { irPara, telaAtual, telasVisiveis } from "./roteador";
import { admin, permissoes, somenteLeitura, usuario } from "./sessao";

// Atalhos de teclado do computador. Um ouvinte só, ligado pelo App; as telas não tratam tecla nenhuma.

const CHAVE_MUTE = "atalhos_mute";
function ler(): boolean {
  try {
    return localStorage.getItem(CHAVE_MUTE) === "1";
  } catch {
    return false;
  }
}

/** A tecla M muta e abre o canal escolhido? Desligado de fábrica: esbarrar numa tecla no culto calaria um microfone. */
export const mutePorTecla = signal<boolean>(ler());

export function escolherMutePorTecla(ligado: boolean): void {
  mutePorTecla.value = ligado;
  try {
    localStorage.setItem(CHAVE_MUTE, ligado ? "1" : "0");
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}

/** O que o mixer está mostrando, para as setas andarem pelos canais e pelos bancos certos. */
export interface AtalhosDoMixer {
  /** Canais por onde a seta anda (os liberados, ou os da visão aberta). */
  lista: number[];
  /** Canais que aparecem agora. */
  naTela: number[];
  /** Traz o canal para a tela (troca de banco se precisar). */
  mostrar: (c: number) => void;
  trocarBanco: (passo: 1 | -1) => void;
}
let doMixer: AtalhosDoMixer | null = null;

/** O mixer avisa o que mostra a cada pintura; devolve a função que desfaz ao sair da tela. */
export function registrarMixer(m: AtalhosDoMixer): () => void {
  doMixer = m;
  return () => {
    if (doMixer === m) doMixer = null;
  };
}

/** Canais em jogo na tela atual. Fora do Mixer, do Canal e do EQ do canal ninguém vê o canal escolhido: null. */
function canaisDaTela(): { lista: number[]; naTela: number[]; atual: number } | null {
  const escolhido = canalSelecionado.peek();
  if (telaAtual.peek() === "mixer") return doMixer && { lista: doMixer.lista, naTela: doMixer.naTela, atual: escolhido };
  if (telaAtual.peek() !== "canal" && telaAtual.peek() !== "eq_canal") return null;
  const lista = canaisVisiveis(permissoes.peek(), admin.peek());
  // mesma regra dessas telas: canal escolhido que o perfil não vê vira o primeiro
  const atual = lista.includes(escolhido) ? escolhido : lista[0];
  return atual === undefined ? null : { lista, naTela: [atual], atual };
}

function mutar(): boolean {
  const ctx = canaisDaTela();
  if (!ctx) return false;
  if (!mutePorTecla.peek()) {
    mostrarAviso("A tecla M está desligada. Para usar, ligue em Ajuda > Atalhos de teclado.", "info", 4000);
    return true;
  }
  const c = ctx.atual;
  if (!ctx.naTela.includes(c)) {
    mostrarAviso("O canal escolhido não está na tela. Use as setas ← e → para escolher.", "aviso", 4000);
    return true;
  }
  const mute = lerValor(idCanal(c, "mute"));
  if (!estadoLido.peek() || mute === undefined || somenteLeitura.peek() || !(admin.peek() || podeNoCanal(permissoes.peek(), c))) return false;
  const mutado = mute === 0; // na mesa, 0 = mutado
  definir(idCanal(c, "mute"), valorDeMute(!mutado));
  if (lerValor(idCanal(c, "mute")) === mute) return true; // sem conexão: o aviso já apareceu
  const nome = nomeDoCanal(c);
  mostrarAviso(`${nome === `CH ${c}` ? nome : `CH ${c} (${nome})`}: ${mutado ? "aberto" : "mutado"}`, mutado ? "sucesso" : "aviso", 2500);
  return true;
}

/** Faz o que a tecla pede. Devolve false se não havia o que fazer (a tecla segue para o navegador). */
function executar(a: Atalho): boolean {
  switch (a.tipo) {
    case "ajuda":
      abrirAjuda("atalhos");
      return true;
    case "tela": {
      const t = telasComTecla()[a.posicao - 1];
      if (!t) return false;
      irPara(t.id);
      return true;
    }
    case "banco":
      if (telaAtual.peek() !== "mixer" || !doMixer) return false;
      doMixer.trocarBanco(a.passo);
      return true;
    case "canal": {
      const ctx = canaisDaTela();
      const c = ctx && proximoCanal(ctx.lista, ctx.naTela, ctx.atual, a.passo);
      if (!c) return false;
      canalSelecionado.value = c;
      if (telaAtual.peek() === "mixer") doMixer?.mostrar(c);
      return true;
    }
    case "mute":
      return mutar();
  }
}

/** Telas que têm tecla: as primeiras do menu de quem está usando. */
export const telasComTecla = () => telasVisiveis.value.slice(0, TELAS_COM_TECLA);

/** Onde se digita ou se escolhe: nenhum atalho vale. */
const CAMPO = 'input:not([type="range"], [type="checkbox"], [type="radio"], [type="button"]), textarea, select, [contenteditable]:not([contenteditable="false"])';
/** Usa as setas para si: fader, equalizador gráfico, opções em bolinha, tocador de áudio. */
const DONO_DAS_SETAS = 'input, [role="slider"], [role="radiogroup"], audio, video';
/** Janela, folha de telas ou menu aberto. */
const JANELA = '[role="dialog"], [role="menu"], [role="listbox"]';

export function aoTeclar(e: KeyboardEvent): void {
  if (!usuario.peek() || e.defaultPrevented || e.isComposing) return;
  const atalho = atalhoDaTecla({ key: e.key, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, altGr: e.getModifierState("AltGraph") });
  if (!atalho) return;
  // tecla segurada só vale para andar pelos canais; o mute nunca repete
  if (e.repeat && atalho.tipo !== "canal") return;
  const alvo = e.target instanceof Element ? e.target : null;
  if (alvo?.closest(CAMPO)) return;
  if ((atalho.tipo === "canal" || atalho.tipo === "banco") && alvo?.closest(DONO_DAS_SETAS)) return;
  if (document.querySelector(JANELA)) return;
  if (executar(atalho)) e.preventDefault();
}

export function ligarAtalhos(): () => void {
  document.addEventListener("keydown", aoTeclar);
  return () => document.removeEventListener("keydown", aoTeclar);
}
