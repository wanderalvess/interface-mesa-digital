import { computed, signal } from "@preact/signals";
import { perfilPodeVer, telaInicialDoPerfil, type Tela } from "../dominio/permissoes";
import { modoDireto } from "./modoDireto";
import { admin, permissoes, usuario } from "./sessao";

/** Telas do menu, na ordem em que aparecem. (Canal e EQ do canal abrem a partir do mixer.) */
export const TELAS_MENU: ReadonlyArray<{ id: Tela; rotulo: string }> = [
  { id: "inicio", rotulo: "Início" },
  { id: "simples", rotulo: "Volume e mute" },
  { id: "mixer", rotulo: "Mixer" },
  { id: "retornos", rotulo: "Retornos" },
  { id: "meu_retorno", rotulo: "Meu retorno" },
  { id: "digifx", rotulo: "DIGI e FX" },
  { id: "eq_saida", rotulo: "EQ Saída" },
  { id: "grupos", rotulo: "Grupos" },
  { id: "cenas", rotulo: "Cenas" },
  { id: "media", rotulo: "Mídia" },
  { id: "pads", rotulo: "Pads" },
  { id: "medicao", rotulo: "Medição" },
  { id: "sistema", rotulo: "Sistema" },
  { id: "config", rotulo: "Configurações" },
  { id: "ajuda", rotulo: "Ajuda" },
];

const TODAS: Tela[] = [...TELAS_MENU.map((t) => t.id), "canal", "eq_canal"];

export const telaAtual = signal<Tela>("mixer");

/** O perfil atual pode abrir esta tela? (Sistema é de todos.) */
/** No modo direto (sem o PC) estas telas não existem: dependem do servidor, do áudio do PC ou de vários usuários. */
// A Medição no modo direto só faz o RTA (microfone do próprio aparelho); o sweep continua exigindo o PC.
export const TELAS_SO_COM_SERVIDOR: ReadonlyArray<Tela> = ["cenas", "meu_retorno", "sistema"];

export function podeAbrir(tela: Tela): boolean {
  if (tela === "config" && !modoDireto.value) return false; // as configurações do aparelho só existem no app direto
  if (modoDireto.value && TELAS_SO_COM_SERVIDOR.includes(tela)) return false;
  return tela === "sistema" || tela === "inicio" || tela === "ajuda" || perfilPodeVer(tela, permissoes.value, admin.value);
}

/** Telas que aparecem no menu para o perfil atual. */
export const telasVisiveis = computed(() => TELAS_MENU.filter((t) => podeAbrir(t.id)));

export function telaInicial(): Tela {
  return telaInicialDoPerfil(permissoes.value, admin.value);
}

/** Abre a tela. Se o perfil não pode, cai na tela inicial dele (nunca numa tela proibida). */
export function irPara(tela: Tela): Tela {
  const destino = podeAbrir(tela) ? tela : telaInicial();
  telaAtual.value = destino;
  sincronizarEndereco?.(destino); // mesmo que a tela não mude, o endereço pedido pode estar errado
  return destino;
}

let sincronizarEndereco: ((tela: Tela) => void) | null = null;

/** Tela pedida pelo endereço (#/mixer). Desconhecida = null. */
export function telaDoHash(hash: string): Tela | null {
  const nome = hash.replace(/^#\/?/, "");
  return (TODAS as string[]).includes(nome) ? (nome as Tela) : null;
}

let pedida: Tela | null = null;

/** Tela que o endereço pedia ao abrir a página (ex.: #/cenas), para abrir depois que a sessão carregar. */
export function telaPedidaPeloEndereco(): Tela | null {
  return pedida;
}

/** Liga o endereço da página (#/tela) ao roteador, nos dois sentidos. */
export function ligarHash(janela: Window = window): () => void {
  // Antes de entrar não se sabe o que o perfil pode ver: guarda o pedido e só abre depois do login.
  pedida = telaDoHash(janela.location.hash);
  let primeira = true;
  const doEndereco = () => {
    const t = telaDoHash(janela.location.hash);
    if (!t) return;
    pedida = t;
    if (!usuario.value) return;
    const aberta = irPara(t);
    if (aberta !== t) janela.location.hash = `#/${aberta}`;
  };
  const aoMudarTela = telaAtual.subscribe((t) => {
    if (primeira) {
      primeira = false; // o valor inicial ("mixer") não pode apagar o endereço pedido
      return;
    }
    const novo = `#/${t}`;
    if (janela.location.hash !== novo) janela.location.hash = novo;
  });
  sincronizarEndereco = (t) => {
    const novo = `#/${t}`;
    if (janela.location.hash !== novo) janela.location.hash = novo;
  };
  janela.addEventListener("hashchange", doEndereco);
  doEndereco();
  return () => {
    aoMudarTela();
    sincronizarEndereco = null;
    janela.removeEventListener("hashchange", doEndereco);
  };
}
