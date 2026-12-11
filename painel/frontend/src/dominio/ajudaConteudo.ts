// Conteúdo dos guias de ajuda. Os textos vivem em painel/web/ajuda/conteudo/*.json (os mesmos da ajuda offline)
// e são carregados só quando a pessoa abre o assunto, para não pesar na primeira tela.

export interface DadosRede {
  introducao: string;
  passos: Array<{ n: number; titulo: string; texto: string }>;
  dicas: Array<{ titulo: string; texto: string }>;
  sem_roteador: Array<{ titulo: string; texto: string }>;
  teste_cobertura: { titulo: string; texto: string };
}
export interface DadosCulto {
  tarefas: Array<{ id: string; titulo: string; intro: string; passos: string[]; aviso?: string }>;
}
export interface DadosProblemas {
  perguntas: Array<{ id: string; titulo: string; aberto_padrao?: boolean; passos: string[] }>;
  suporte: { titulo: string; texto: string };
}
export interface DadosGuia {
  categorias: Array<{ id: string; nome: string; texto: string }>;
  entradas: Array<{ id: string; cat: string; nome: string; o_que_e?: string; serve?: string; faixa?: string; cuidado?: string; painel: string; tela?: string; busca?: string }>;
}
export interface DadosMesa {
  introducao: string;
  conexoes: Array<{ nome: string; tag?: string; texto: string }>;
  telas: Array<{ nome: string; texto: string }>;
  palavras: Array<{ nome: string; texto: string }>;
}

export const carregarRede = (): Promise<DadosRede> => import("../../../web/ajuda/conteudo/rede.json").then((m) => m.default as unknown as DadosRede);
export const carregarCulto = (): Promise<DadosCulto> => import("../../../web/ajuda/conteudo/passos.json").then((m) => m.default as unknown as DadosCulto);
export const carregarProblemas = (): Promise<DadosProblemas> => import("../../../web/ajuda/conteudo/problemas.json").then((m) => m.default as unknown as DadosProblemas);
export const carregarGuia = (): Promise<DadosGuia> => import("../../../web/ajuda/conteudo/guia.json").then((m) => m.default as unknown as DadosGuia);
export const carregarMesa = (): Promise<DadosMesa> => import("../../../web/ajuda/conteudo/mesa.json").then((m) => m.default as unknown as DadosMesa);

/** Minúsculas e sem acento, para a busca achar "microfonia" ou "Microfonía". */
export function normalizar(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Todas as palavras digitadas precisam aparecer no texto. Busca vazia casa com tudo. */
export function casaComBusca(busca: string, ...textos: Array<string | undefined>): boolean {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  if (termos.length === 0) return true;
  const alvo = normalizar(textos.filter(Boolean).join(" "));
  return termos.every((t) => alvo.includes(t));
}

/** Cor do selo "o painel controla / só mostra / só no app original". */
export function tipoDoSelo(painel: string): "sim" | "parte" | "leitura" | "app" {
  if (painel.startsWith("Só no app")) return "app";
  if (painel.includes("só mostra")) return "leitura";
  if (painel.includes("em parte")) return "parte";
  return "sim";
}

export const CELULAR = {
  intro: "Não precisa instalar nada da loja. O painel abre no navegador do celular, e dá para deixar um ícone na tela inicial para abrir com um toque.",
  antes: [
    "O celular precisa estar no mesmo Wi-Fi do computador do painel (veja Rede e Wi-Fi).",
    "O computador do painel precisa estar ligado e com o painel aberto. Sem ele, o celular não controla a mesa.",
    "Pergunte ao administrador o endereço (algo como http://192.168.1.50:8000/novo/). Em Sistema, no cartão “Endereço para celulares e tablets”, ele aparece pronto.",
  ],
  android: [
    "Abra o endereço do painel no Chrome e entre com seu usuário ou PIN.",
    "Toque nos três pontinhos (canto superior direito).",
    "Toque em Adicionar à tela inicial (ou Instalar app, se aparecer) e confirme.",
    "Pronto: o ícone Mesa AXIOS fica na tela inicial.",
  ],
  iphone: [
    "Abra o endereço no Safari (outros navegadores não criam o ícone).",
    "Toque no botão Compartilhar (quadrado com seta para cima).",
    "Role e toque em Adicionar à Tela de Início, depois em Adicionar.",
  ],
  esperar: [
    "Como o painel roda na rede da igreja (sem https), o celular pode abrir o ícone com a barra do navegador em cima. Para ganhar espaço, use o botão Tela cheia no cabeçalho do painel.",
    "Se o endereço do computador mudar (roteador reiniciado), o ícone deixa de abrir. Apague-o e adicione de novo com o endereço novo.",
    "No celular deitado a tela fica baixa; a Tela cheia também resolve.",
    "Músicos que só ajustam o próprio retorno não precisam de ícone: basta abrir o endereço e escolher Sou músico.",
  ],
} as const;
