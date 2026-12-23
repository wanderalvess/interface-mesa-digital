// Quem pode ver/fazer o quê. Porta do app.js antigo (perfilPodeVer, perfilSomenteLeitura,
// viewInicialDoPerfil). Isto só decide o que aparece na tela: o servidor valida tudo de novo.

export type Lista = "*" | number[];

export interface Permissoes {
  master?: boolean;
  canais?: Lista;
  retornos?: Lista;
  equalizador?: boolean;
  dinamica?: boolean;
  preamp?: boolean;
  mute_groups?: boolean;
  cenas_salvar?: boolean;
  cenas_carregar?: boolean;
  ajustes_canal?: boolean;
  admin?: boolean;
}

export type Tela =
  | "inicio"
  | "mixer"
  | "simples"
  | "canal"
  | "retornos"
  | "meu_retorno"
  | "digifx"
  | "media"
  | "pads"
  | "config"
  | "cenas"
  | "sistema"
  | "eq_saida"
  | "eq_canal"
  | "medicao"
  | "ajuda"
  | "grupos";

/**
 * Telas escondidas de todos por enquanto (pedido de 2026-12-23): somem do menu, do Início, dos atalhos e do endereço.
 * Para voltar com "Volume e mute", tire "simples" daqui; o voluntário volta a abrir nela.
 */
export const TELAS_ESCONDIDAS: ReadonlyArray<Tela | string> = ["simples"];

/** Ordem em que a tela inicial do perfil é escolhida. */
const ORDEM_INICIAL: Tela[] = ["mixer", "retornos", "meu_retorno", "digifx", "grupos", "cenas", "media"];

const temLista = (l: Lista | undefined): boolean => l === "*" || (Array.isArray(l) && l.length > 0);

/** Voluntário: só sobe, desce e muta canais. A tela Simples é a inicial dele, quando não está escondida. */
export function perfilSimples(perms: Permissoes, admin: boolean): boolean {
  if (admin) return false;
  return (
    temLista(perms.canais) &&
    !temLista(perms.retornos) &&
    perms.master !== true &&
    perms.mute_groups !== true &&
    perms.cenas_carregar !== true &&
    perms.cenas_salvar !== true &&
    perms.equalizador !== true &&
    perms.dinamica !== true &&
    perms.preamp !== true &&
    perms.ajustes_canal !== true
  );
}

export function ehAdmin(papel: string | undefined, perms: Permissoes): boolean {
  return papel === "admin" || perms.admin === true;
}

/** Perfil que não pode mexer em nada: abre o mixer só para olhar. */
export function perfilSomenteLeitura(perms: Permissoes, admin: boolean): boolean {
  if (admin) return false;
  return (
    !temLista(perms.retornos) &&
    !temLista(perms.canais) &&
    perms.master !== true &&
    perms.mute_groups !== true &&
    perms.cenas_carregar !== true &&
    perms.cenas_salvar !== true &&
    perms.equalizador !== true &&
    perms.dinamica !== true &&
    perms.preamp !== true
  );
}

/**
 * Quem cuida de um retorno só (o músico) usa a tela "Meu retorno"; quem cuida de vários (operador, administrador) usa "Retornos".
 * Ninguém vê as duas: elas mostram a mesma mix e, juntas no menu, confundiam.
 */
export function cuidaDeUmRetornoSo(perms: Permissoes, admin: boolean): boolean {
  return !admin && perms.master !== true && Array.isArray(perms.retornos) && perms.retornos.length === 1;
}

export function perfilPodeVer(tela: Tela | string, perms: Permissoes, admin: boolean): boolean {
  if (TELAS_ESCONDIDAS.includes(tela)) return false;
  if (tela === "meu_retorno") return cuidaDeUmRetornoSo(perms, admin);
  if (admin) return true;
  const temRetorno = temLista(perms.retornos);
  const temCanais = temLista(perms.canais);
  switch (tela) {
    case "mixer": return temCanais || perms.master === true || perfilSomenteLeitura(perms, admin);
    case "simples": return perfilSimples(perms, admin);
    case "canal": return temCanais;
    case "retornos": return temRetorno && !cuidaDeUmRetornoSo(perms, admin);
    case "eq_saida": return perms.master === true && perms.equalizador === true;
    case "eq_canal": return temCanais; // sem a permissão do EQ, só para ver
    case "digifx": return perms.master === true;
    case "grupos": return perms.master === true || perms.mute_groups === true;
    case "cenas": return perms.cenas_carregar === true || perms.cenas_salvar === true;
    case "media": return perms.master === true;
    case "pads": return perms.master === true;
    case "config": return false; // só o administrador, que já passou pelo "if (admin)" acima
    case "medicao": return false; // só o administrador, que já passou pelo "if (admin)" acima
    default: return true;
  }
}

/** Primeira tela que o perfil pode usar (leitura e voluntário abrem no mixer; músico no retorno). */
export function telaInicialDoPerfil(perms: Permissoes, admin: boolean): Tela {
  if (perfilPodeVer("simples", perms, admin) && perfilSimples(perms, admin)) return "simples";
  for (const t of ORDEM_INICIAL) if (perfilPodeVer(t, perms, admin)) return t;
  return "sistema";
}

/** Canal liberado para este perfil? */
export function podeNoCanal(perms: Permissoes, canal: number): boolean {
  const l = perms.canais;
  return l === "*" || (Array.isArray(l) && l.includes(canal));
}

export function podeNoRetorno(perms: Permissoes, aux: number): boolean {
  const l = perms.retornos;
  return l === "*" || (Array.isArray(l) && l.includes(aux));
}
