// Evolução do painel e do app: o que já está disponível, o que está disponível mas falta conferir na mesa
// e o que vem a seguir. Texto escrito à mão (sem nada de rede) para aparecer também no app direto.

export type EstadoEvolucao = "disponivel" | "conferir" | "proximo";

/** Onde a melhoria funciona: no app Android ligado direto na mesa, só com o PC (painel do computador) ou nos dois. */
export type OndeFunciona = "ambos" | "pc" | "app";

export interface ItemEvolucao {
  texto: string;
  estado: EstadoEvolucao;
  /** Padrão: "ambos". */
  onde?: OndeFunciona;
}

export interface VersaoEvolucao {
  versao: string;
  data: string;
  titulo: string;
  itens: ItemEvolucao[];
}

export const ROTULO_ONDE: Record<OndeFunciona, string> = {
  ambos: "No app e no PC",
  pc: "Só com o PC",
  app: "Só no app",
};

export const ondeDe = (i: ItemEvolucao): OndeFunciona => i.onde ?? "ambos";

/** O item vale para quem está no app (sem o PC)? */
export const valeNoApp = (i: ItemEvolucao): boolean => ondeDe(i) !== "pc";

export const ROTULO_ESTADO: Record<EstadoEvolucao, string> = {
  disponivel: "Disponível",
  conferir: "Disponível, falta conferir na mesa",
  proximo: "A seguir",
};

export const EVOLUCAO: ReadonlyArray<VersaoEvolucao> = [
  {
    versao: "1.25.0",
    data: "2027-01-02",
    titulo: "Nomes em todas as telas e quantos canais ver",
    itens: [
      { estado: "disponivel", texto: "Os nomes de canais, AUX, DCA, grupos de mute e Master aparecem junto do número nas telas, listas, confirmações e no Registro." },
      { estado: "disponivel", texto: "A saída principal (Master) e os lados L e R podem ganhar nome, em EQ Saída > Renomear (só administrador)." },
      { estado: "disponivel", texto: "Mixer e Retornos: escolha quantos canais ver de cada vez. Com 4, os controles ficam maiores." },
      { estado: "disponivel", onde: "pc", texto: "O músico faz a mesma escolha em Meu retorno, e ela fica guardada no celular dele." },
      { estado: "disponivel", texto: "Encaixes das telas revistos no computador, no tablet e no celular." },
      { estado: "disponivel", onde: "pc", texto: "O backup volta a restaurar os nomes de DCA e de grupos de mute." },
      { estado: "conferir", onde: "app", texto: "O app usa sempre o Wi-Fi da mesa, mesmo com os dados móveis ligados." },
      { estado: "conferir", onde: "app", texto: "Procurar a mesa acha a mesa em qualquer endereço da rede e diz o modelo." },
      { estado: "conferir", onde: "app", texto: "Em mesa que não é a 24S o app só mostra; o administrador pode liberar depois de uma conferência." },
    ],
  },
  {
    versao: "1.24.0",
    data: "2026-12-31",
    titulo: "Gate com gráfico ao vivo e filtros na curva do EQ",
    itens: [
      { estado: "conferir", texto: "O gate mostra o som que entra e o que sai, avisa se está aberto ou fechado e o limiar T se arrasta no gráfico." },
      { estado: "disponivel", texto: "No EQ do canal, HP e LP se arrastam na própria curva." },
      { estado: "disponivel", texto: "Resumo do canal reorganizado, com o EQ largo em cima." },
      { estado: "disponivel", texto: "Trocar o 48 V não reabre mais um canal que acabou de ser calado." },
      { estado: "disponivel", onde: "pc", texto: "Um celular sem sinal não deixa mais paradas as telas dos outros aparelhos." },
    ],
  },
  {
    versao: "1.23.2",
    data: "2026-12-30",
    titulo: "Melhorias no iPhone",
    itens: [
      { estado: "disponivel", onde: "pc", texto: "No iPhone, o painel não fica mais embaixo do relógio nem atrás do notch." },
      { estado: "disponivel", onde: "pc", texto: "Ao desbloquear a tela do celular, o painel reconecta na hora." },
    ],
  },
  {
    versao: "1.23.1",
    data: "2026-12-30",
    titulo: "Letras mais legíveis",
    itens: [
      { estado: "disponivel", texto: "Letras das telas numa escala única, sem nada menor que 11 px." },
      { estado: "disponivel", onde: "pc", texto: "O botão Abrir canal não fica mais escondido atrás dos grupos de mute." },
    ],
  },
  {
    versao: "1.23.0",
    data: "2026-12-27",
    titulo: "Grupos de mute no Mixer e nomes nos grupos",
    itens: [
      { estado: "disponivel", texto: "Os 4 grupos de mute direto no Mixer: ativar pede confirmação, desativar é um toque." },
      { estado: "disponivel", texto: "DCA e grupos de mute podem ganhar nome, em Grupos > Renomear (só administrador)." },
    ],
  },
  {
    versao: "1.22.0",
    data: "2026-12-27",
    titulo: "Presets na tela do EQ",
    itens: [
      { estado: "disponivel", texto: "Botão Presets na tela do EQ do canal, ao lado de EQ ativo: escolher e aplicar um preset sem sair do equalizador." },
      { estado: "disponivel", texto: "Nos envios para o retorno, o trilho termina em 0 dB, o máximo da mesa. Só o volume geral do AUX e os faders vão até +10 dB." },
    ],
  },
  {
    versao: "1.21.0",
    data: "2026-12-27",
    titulo: "Fone e solo no app e USB de gravação",
    itens: [
      { estado: "conferir", texto: "Fone e solo também no app sem o PC, em Configurações > Mesa. Falta conferir na mesa real.", onde: "app" },
      { estado: "conferir", texto: "USB de gravação em Sistema > Mesa (só administrador): o que cada trilha grava no computador e onde entra o que ele toca. Abre só para olhar; a troca é liberada digitando SIM. Falta gravar um teste com som.", onde: "pc" },
    ],
  },
  {
    versao: "1.20.0",
    data: "2026-12-23",
    titulo: "Correções da revisão no celular",
    itens: [
      { estado: "disponivel", texto: "O Voltar do Android não fecha mais o app: fecha a janela, volta de tela e só sai no segundo toque." },
      { estado: "conferir", texto: "EQ da saída: escolhendo só o L ou só o R, o outro lado não muda. Falta conferir na mesa real." },
      { estado: "disponivel", texto: "Limpar o registro e remover um perfil perguntam antes, e o Desfazer do preset não some ao trocar de canal." },
      { estado: "disponivel", texto: "Os nomes dos canais aparecem na tela Grupos." },
    ],
  },
  {
    versao: "1.19.2",
    data: "2026-12-23",
    titulo: "Busca de presets corrigida",
    itens: [{ estado: "disponivel", texto: "Ao buscar um preset, o texto e o botão Aplicar acompanham o que aparece na lista." }],
  },
  {
    versao: "1.19.1",
    data: "2026-12-23",
    titulo: "Presets em aba própria",
    itens: [{ estado: "disponivel", texto: "Na tela do canal, os presets saem da Dinâmica e ganham a aba Presets." }],
  },
  {
    versao: "1.19.0",
    data: "2026-12-22",
    titulo: "Assistente de cena e mais controle no palco",
    itens: [
      { estado: "conferir", texto: "Montar cena com ajuda: diga o que vai ter no palco e receba uma cena pronta, com tudo mudo." },
      { estado: "conferir", texto: "Medidor de quanto o gate e o compressor reduzem, e botão para voltar ao neutro com desfazer." },
      { estado: "conferir", texto: "Tirar um canal só de um retorno e repor no mesmo nível." },
      { estado: "conferir", texto: "Corte sugerido contra microfonia, com prévia e desfazer." },
      { estado: "conferir", texto: "Solo do DCA." },
      { estado: "disponivel", texto: "Voluntário vê EQ, gate e compressor sem mexer." },
      { estado: "disponivel", texto: "Trava do volume do canal mutado e atalhos de teclado no computador." },
    ],
  },
  {
    versao: "1.18.7",
    data: "2026-12-22",
    titulo: "Espaços e quebras revisados",
    itens: [
      { estado: "disponivel", texto: "Menu do topo, Resumo do canal, Detector, envios, grupos de mute, Retornos e janela do DIGI arrumados no tablet e no celular." },
      { estado: "disponivel", texto: "No celular deitado o botão Silenciar tudo do mixer aparece inteiro." },
    ],
  },
  {
    versao: "1.18.6",
    data: "2026-12-21",
    titulo: "GEQ do canal como equalizador gráfico",
    itens: [
      { estado: "disponivel", texto: "GEQ do canal com faders em pé lado a lado, escala em dB e toque duplo para zerar a banda (antes eram 15 sliders empilhados)." },
      { estado: "conferir", texto: "A escrita do GEQ do canal na mesa é a mesma da 1.18.0; conferir na mesa real que mexer numa banda não muda a vizinha." },
    ],
  },
  {
    versao: "1.18.5",
    data: "2026-12-21",
    titulo: "Conexão deitada e botões maiores",
    itens: [
      { estado: "disponivel", texto: "Tela de conexão do app no celular deitado cabe inteira, sem rolar." },
      { estado: "disponivel", texto: "Retornos e Grupos com botões de 44 px no celular em pé." },
    ],
  },
  {
    versao: "1.18.4",
    data: "2026-12-21",
    titulo: "Alvos de toque e rótulos",
    itens: [
      { estado: "disponivel", texto: "Botões e abas do app com 44 px de altura no celular em pé e no tablet (no celular deitado seguem compactos)." },
      { estado: "disponivel", texto: "Rótulo do botão Mais não é mais cortado; a Medição do app não numera o espectro como 2." },
    ],
  },
  {
    versao: "1.18.3",
    data: "2026-12-21",
    titulo: "Tela de Mídia refeita",
    itens: [
      { estado: "disponivel", texto: "Mídia: escolha da fonte em blocos grandes (Pendrive, Gravar, Bluetooth, Coaxial) e, na mesma tela, o volume, o mute e o medidor do som da mídia. Não é mais preciso ir a DIGI e FX para ver por que a música não sai." },
      { estado: "conferir", texto: "Os botões do player (tocar, próxima, gravar) continuam sem conferência na mesa com música tocando." },
    ],
  },
  {
    versao: "1.18.2",
    data: "2026-12-20",
    titulo: "Celular deitado: telas revisadas uma a uma",
    itens: [
      { estado: "disponivel", texto: "Mixer, Canal, Grupos, Retornos, DIGI e FX, Mídia e Cenas ajustados para o celular deitado: nada cortado nas bordas, rótulos inteiros, menos rolagem e controles maiores onde faltava altura." },
      { estado: "conferir", texto: "Os botões do player de música (tocar, pausar, próxima) ainda não foram conferidos na mesa com música tocando; a tela de Mídia avisa isso." },
    ],
  },
  {
    versao: "1.18.1",
    data: "2026-12-20",
    titulo: "Aviso de firmware e EQ gráfico do retorno em tela cheia",
    itens: [
      { estado: "disponivel", texto: "O painel e o app mostram o firmware da mesa (1.0.3 ou mais novo, ou anterior) em Sistema > Mesa e em Configurações > Mesa. Com firmware anterior ao 1.0.3, só mostram a mesa e avisam que é preciso atualizar, porque vários ajustes ficam em outros números." },
      { estado: "disponivel", texto: "EQ gráfico do retorno em tela cheia, com botão próprio no retorno. As bandas são grandes, um toque não faz a banda pular, tem escala de ±12 dB e toque duplo volta a 0 dB. No celular em pé, uma linha por banda. O GEQ da saída ganhou o mesmo controle." },
      { estado: "disponivel", texto: "Esta tela diz onde cada melhoria funciona: no app ligado direto na mesa, só com o PC, ou nos dois." },
    ],
  },
  {
    versao: "1.18.0",
    data: "2026-12-20",
    titulo: "Gerador de sinal",
    itens: [
      { estado: "conferir", texto: "Gerador de sinal na Medição (só administrador): ruído branco, ruído rosa ou senoide para as saídas escolhidas, volume até −20 dB, confirmação antes de ligar e desligamento automático ao sair da tela. Falta ouvir com caixa ligada." },
    ],
  },
  {
    versao: "1.17.0",
    data: "2026-12-19",
    titulo: "Firmware 1.0.3 da mesa, retornos em par e atualização pelo app",
    itens: [
      { estado: "disponivel", texto: "Funciona com a mesa no firmware 1.0.3: a verificação de conexão nova da Duonn é feita pelo próprio painel e pelo app." },
      { estado: "disponivel", texto: "Dois aparelhos mexendo na mesa ao mesmo tempo (testado com dois; três ou mais ainda não)." },
      { estado: "disponivel", texto: "RTA da própria mesa no EQ do canal: o espectro vem da mesa, sem microfone." },
      { estado: "disponivel", texto: "Dinâmica do canal com as faixas do 1.0.3: sidechain do gate e do compressor, detector e decaimento em milissegundos." },
      { estado: "disponivel", texto: "EQ do canal com banda 1 e 5 em sino ou prateleira, e GEQ do insert (A e B) por canal." },
      { estado: "disponivel", texto: "Envios em PRE ou POST direto no botão do envio." },
      { estado: "disponivel", texto: "Retornos com par de AUX linkado: balance de cada envio, PAN do par, e mute e solo valendo para os dois." },
      { estado: "disponivel", texto: "Ajustes do AUX: fase, modo de saída, atraso até 40 ms, compressor e detector." },
      { estado: "disponivel", texto: "Fone e solo (fonte do fone PRE ou POST e modo de solo) em Sistema.", onde: "pc" },
      { estado: "disponivel", texto: "Músico ajusta o próprio retorno pelo celular (Meu retorno).", onde: "pc" },
      { estado: "disponivel", texto: "No celular deitado, o mixer mostra os 24 canais de uma vez (Todos) ou 8 grandes (Grandes), à sua escolha." },
      { estado: "conferir", texto: "O app avisa quando sai uma versão nova e atualiza por dentro. Falta ver o ciclo completo num aparelho com internet.", onde: "app" },
    ],
  },
  {
    versao: "1.15.0",
    data: "2026-12-16",
    titulo: "Roteamento e preparo para a atualização da mesa",
    itens: [
      { estado: "disponivel", texto: "Roteamento de entradas e saídas em Sistema > Mesa (só administrador): abre só para olhar, troca liberada digitando SIM, com botão para voltar ao padrão de fábrica. Testado na mesa real.", onde: "pc" },
      { estado: "disponivel", texto: "Botão Limpar solo e aviso quando a mesa está ocupada por outro aparelho." },
      { estado: "disponivel", texto: "Se a mesa responder com outro modelo que não a 24S, o painel só olha, e o administrador pode liberar.", onde: "pc" },
      { estado: "disponivel", texto: "Ferramentas de antes e depois da atualização da mesa (só leitura) e checklist do dia.", onde: "pc" },
    ],
  },
  {
    versao: "1.14.0",
    data: "2026-12-11",
    titulo: "App sem o PC mais completo",
    itens: [
      { estado: "disponivel", texto: "Cenas, canais protegidos, macros e backup no app sem o PC, e exportar arquivos funciona no APK.", onde: "app" },
      { estado: "disponivel", texto: "Zerar os ganhos do EQ da saída funciona no app sem o PC.", onde: "app" },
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
      { estado: "disponivel", texto: "O front antigo saiu; o endereço principal abre sempre o painel atual.", onde: "pc" },
    ],
  },
  {
    versao: "1.12.0",
    data: "2026-12-09",
    titulo: "Retornos por pessoa e EQ da saída em seções",
    itens: [
      { estado: "disponivel", texto: "Corta-graves (HP) do canal ajustável pelo painel, de 20 a 400 Hz." },
      { estado: "disponivel", texto: "Uma tela de retorno por pessoa: o operador vê Retornos e o músico vê Meu retorno.", onde: "pc" },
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
      { estado: "disponivel", texto: "Configurações organizadas em abas (Mesa, Acesso, Registro, Sobre) e com a explicação de como outros aparelhos se conectam.", onde: "app" },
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
      { estado: "disponivel", texto: "App Android que fala direto com a mesa, sem o PC, com perfis, PIN e registro de alterações.", onde: "app" },
      { estado: "disponivel", texto: "Modo Simples para voluntários: mutar e mexer no volume em botões grandes." },
      { estado: "disponivel", texto: "Mixer com visões personalizadas, cor e ícone por canal, e copiar EQ, gate e compressor entre canais." },
      { estado: "disponivel", texto: "Cenas com canais protegidos, macros e backup completo em um arquivo." },
      { estado: "disponivel", texto: "Seis temas e fonte própria." },
      { estado: "disponivel", texto: "QR Code do endereço do painel e seguir outro aparelho.", onde: "pc" },
    ],
  },
  {
    versao: "A seguir",
    data: "",
    titulo: "Em planejamento",
    itens: [
      { estado: "proximo", texto: "Grupos de phantom (48 V) numa tela, com a mesma confirmação do 48 V do canal." },
      { estado: "proximo", texto: "Mostrar o número exato do firmware (hoje o painel sabe se é 1.0.3 ou mais novo, ou anterior)." },
      { estado: "proximo", texto: "Atualização de firmware pelo painel, só depois de existir forma de recuperação.", onde: "pc" },
      { estado: "proximo", texto: "Calibrar os medidores acima de −11 dB com a mesa." },
    ],
  },
];
