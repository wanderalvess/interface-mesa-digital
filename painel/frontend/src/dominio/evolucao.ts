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
    versao: "1.18.0",
    data: "2026-12-20",
    titulo: "Gerador de sinal para testar as caixas",
    itens: [
      { estado: "conferir", texto: "Gerador de sinal na Medição (só administrador): ruído branco, ruído rosa ou senoide para as saídas que você escolher, com volume até −20 dB, confirmação antes de ligar e desligar sozinho ao sair da tela. Falta ouvir com caixa ligada." },
      { estado: "disponivel", texto: "Escrita do gerador liberada no servidor só para o administrador, sem entrar em cenas, fotos de configuração nem macros." },
    ],
  },
  {
    versao: "1.17.0",
    data: "2026-12-19",
    titulo: "Atualização pelo próprio app e mixer no celular",
    itens: [
      { estado: "disponivel", texto: "O app Android avisa quando sai uma versão nova e atualiza por dentro." },
      { estado: "disponivel", texto: "No celular deitado, o mixer mostra os 24 canais de uma vez (Todos) ou 8 grandes (Grandes), à sua escolha." },
      { estado: "disponivel", texto: "Retornos: mute e solo valem para o par de AUX linkado; compressor, detector e atraso do AUX editáveis." },
    ],
  },
  {
    versao: "1.15.0",
    data: "2026-12-16",
    titulo: "Roteamento e preparo para a atualização da mesa",
    itens: [
      { estado: "disponivel", texto: "Roteamento de entradas e saídas em Sistema > Mesa (só administrador): abre só para olhar, troca liberada digitando SIM, com botão para voltar ao padrão de fábrica. Testado na mesa real." },
      { estado: "disponivel", texto: "Botão Limpar solo e aviso quando a mesa está ocupada por outro aparelho." },
      { estado: "disponivel", texto: "Se a mesa responder com outro modelo que não a 24S, o painel só olha, e o administrador pode liberar." },
      { estado: "disponivel", texto: "Ferramentas de antes e depois da atualização da mesa (só leitura) e checklist do dia." },
    ],
  },
  {
    versao: "1.14.0",
    data: "2026-12-11",
    titulo: "App sem o PC mais completo",
    itens: [
      { estado: "disponivel", texto: "No app direto: cenas, canais protegidos, macros e backup, e exportar arquivos funciona no APK." },
      { estado: "disponivel", texto: "Zerar os ganhos do EQ da saída funciona no app sem o PC." },
      { estado: "disponivel", texto: "Botões de 44 px e janelas mais altas no celular (1.14.1)." },
    ],
  },
  {
    versao: "1.13.0",
    data: "2026-12-11",
    titulo: "Ícone novo e cena em arquivo",
    itens: [
      { estado: "disponivel", texto: "Ícone único em grafite e azul no app, no atalho do Windows e no navegador." },
      { estado: "disponivel", texto: "Cena em arquivo: exportar e importar. Registro de alterações com filtro e exportação." },
      { estado: "disponivel", texto: "O front antigo saiu; o endereço principal abre sempre o painel atual." },
    ],
  },
  {
    versao: "1.12.0",
    data: "2026-12-09",
    titulo: "Retornos por pessoa e EQ da saída em seções",
    itens: [
      { estado: "disponivel", texto: "Corta-graves (HP) do canal ajustável pelo painel, de 20 a 400 Hz." },
      { estado: "disponivel", texto: "Uma tela de retorno por pessoa: o operador vê Retornos e o músico vê Meu retorno." },
      { estado: "disponivel", texto: "EQ da saída em quatro seções com abas, Início como painel da mesa e visual novo (1.12.1 e 1.12.2 corrigiram botões, Retornos e a Ajuda dentro do painel)." },
    ],
  },
  {
    versao: "1.11.0",
    data: "2026-12-09",
    titulo: "Telas redesenhadas",
    itens: [
      { estado: "disponivel", texto: "Login, Início e navegação do celular redesenhados; Mixer do notebook com moldura compacta; cartão do Canal e topo no tablet em pé." },
    ],
  },
  {
    versao: "1.10.0",
    data: "2026-12-07",
    titulo: "Mixer no tablet e configurações guardadas",
    itens: [
      { estado: "disponivel", texto: "Abas DIGI e MASTER no Mixer, envios do DIGI para os AUX e visão Detalhada no tablet deitado." },
      { estado: "disponivel", texto: "Configurações guardadas: guardar tudo o que está na mesa, repor, desfazer, exportar e importar em arquivo." },
    ],
  },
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
      { estado: "proximo", texto: "Receber as melhorias da interface nova da Duonn assim que a mesa for atualizada (GEQ Insert, grupo de phantom, modo SOLO, SIGNAL e RECORD)." },
      { estado: "proximo", texto: "USB (REC IN e REC OUT) com trava de segurança, depois de testar uma gravação real." },
      { estado: "proximo", texto: "Atualização de firmware pelo painel, só depois de existir forma de recuperação." },
      { estado: "proximo", texto: "Calibrar os medidores acima de −11 dB com a mesa." },
    ],
  },
];
