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
    versao: "1.9.5",
    data: "2026-12-06",
    titulo: "Ajuda legível",
    itens: [{ estado: "disponivel", texto: "A tela Ajuda mostra as explicações do glossário em texto normal, sem passar da tela." }],
  },
  {
    versao: "1.9.4",
    data: "2026-12-06",
    titulo: "Configurações em abas, RTA no tablet e presets no app",
    itens: [
      { estado: "disponivel", texto: "Configurações organizadas em abas (Mesa, Acesso, Registro, Sobre) e com a explicação de como outros aparelhos se conectam." },
      { estado: "disponivel", texto: "O teclado do celular não cobre mais os campos do editor de Visão." },
      { estado: "disponivel", texto: "Medição: RTA no próprio aparelho (tablet) usando o microfone dele." },
      { estado: "disponivel", texto: "Tela Ajuda com glossário e busca dos termos." },
      { estado: "disponivel", texto: "Presets de canal funcionam também no app direto, sem o painel." },
    ],
  },
  {
    versao: "1.9.3",
    data: "2026-12-06",
    titulo: "Histórico atualizado",
    itens: [{ estado: "disponivel", texto: "Esta seção e o histórico de versões passaram a descrever também a 1.9.1 e a 1.9.2." }],
  },
  {
    versao: "1.9.2",
    data: "2026-12-06",
    titulo: "Escritas conferidas na mesa e faixas corretas",
    itens: [
      { estado: "disponivel", texto: "Atraso da saída, compressor da saída e gate do canal 24 conferidos escrevendo na mesa pelo painel: a mesa guardou exatamente o esperado." },
      { estado: "disponivel", texto: "Faixas corrigidas conforme o app original: gate com ataque de 3 a 200 ms e decaimento de ×2 a ×32; compressor da saída com ataque até 1000 ms, liberação até 5000 ms e ganho de 0 a +20 dB." },
      { estado: "disponivel", texto: "GEQ da saída no celular em pé: as 15 bandas cabem na tela, sem rolar para o lado." },
      { estado: "proximo", texto: "Calibrar os medidores acima de −11 dB e medir os degraus do decaimento do gate." },
    ],
  },
  {
    versao: "1.9.1",
    data: "2026-12-06",
    titulo: "Tela Início renovada",
    itens: [
      { estado: "disponivel", texto: "O Início mostra se a saída principal (Master) está aberta ou mutada, com botão Mutar/Desmutar para quem tem permissão." },
      { estado: "disponivel", texto: "A ajuda ficou recolhida no fim da tela Início." },
    ],
  },
  {
    versao: "1.9.0",
    data: "2026-12-06",
    titulo: "Atraso da saída, compressor da saída e gate completo",
    itens: [
      { estado: "disponivel", texto: "Atraso da saída principal (0 a 10,0 ms) com botões −1, −0,1, +0,1, +1 e Zerar, em L e R juntos ou separados." },
      { estado: "disponivel", texto: "Compressor da saída: limiar, ataque, liberação e ganho agora se ajustam na tela EQ Saída (a razão continua só de leitura)." },
      { estado: "disponivel", texto: "Gate do canal: ataque, espera (hold) e decaimento (decay) na tela do canal, em Dinâmica." },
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
