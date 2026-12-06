// Evolução do painel e do app: o que já está disponível, o que está disponível mas falta conferir na mesa
// e o que vem a seguir. Texto escrito à mão (sem nada de rede) para aparecer também no app direto.

export type EstadoEvolucao = "disponivel" | "conferir" | "proximo";

export interface ItemEvolucao {
  texto: string;
  estado: EstadoEvolucao;
}

export interface VersaoEvolucao {
  versao: string;
  data: string;
  titulo: string;
  itens: ItemEvolucao[];
}

export const ROTULO_ESTADO: Record<EstadoEvolucao, string> = {
  disponivel: "Disponível",
  conferir: "Disponível, falta conferir na mesa",
  proximo: "A seguir",
};

export const EVOLUCAO: ReadonlyArray<VersaoEvolucao> = [
  {
    versao: "1.9.0",
    data: "2026-12-06",
    titulo: "Atraso da saída, compressor da saída e gate completo",
    itens: [
      { estado: "conferir", texto: "Atraso da saída principal (0 a 10,0 ms) com botões −1, −0,1, +0,1, +1 e Zerar, em L e R juntos ou separados." },
      { estado: "conferir", texto: "Compressor da saída: limiar, ataque, liberação e ganho agora se ajustam na tela EQ Saída (a razão continua só de leitura)." },
      { estado: "conferir", texto: "Gate do canal: ataque, espera (hold) e decaimento (decay) na tela do canal, em Dinâmica." },
      { estado: "disponivel", texto: "DIGI esquerdo e direito conferidos na mesa: cada lado do medidor mostra o seu próprio nível." },
      { estado: "disponivel", texto: "Seção Evolução (esta tela): o que mudou em cada versão e o que vem a seguir." },
    ],
  },
  {
    versao: "1.8.0",
    data: "2026-12-05",
    titulo: "App Android e Modo Simples",
    itens: [
      { estado: "conferir", texto: "App Android que fala direto com a mesa, sem o PC, com perfis, PIN e registro de alterações." },
      { estado: "disponivel", texto: "Modo Simples para voluntários: mutar e mexer no volume em botões grandes." },
      { estado: "disponivel", texto: "Mixer com visões personalizadas, cor e ícone por canal, e copiar EQ, gate e compressor entre canais." },
      { estado: "disponivel", texto: "Cenas com canais protegidos, macros e backup completo em um arquivo." },
      { estado: "disponivel", texto: "Seis temas, fonte própria, QR Code do endereço e seguir outro aparelho." },
    ],
  },
  {
    versao: "A seguir",
    data: "",
    titulo: "Em planejamento",
    itens: [
      { estado: "proximo", texto: "Corta-graves (HPF) e corta-agudos (LPF) do canal editáveis." },
      { estado: "proximo", texto: "Efeitos (FX), TAP TEMPO e cenas gravadas na própria mesa." },
      { estado: "proximo", texto: "Roteamento (entradas, saídas e USB) com trava de segurança." },
      { estado: "proximo", texto: "Atualização de firmware pelo painel, só depois de existir forma de recuperação." },
      { estado: "proximo", texto: "Calibrar os medidores acima de −11 dB com a mesa." },
    ],
  },
];
