/**
 * Dados de fallback para permitir funcionamento direto via protocolo file:// no navegador.
 * Espelha fielmente o conteúdo dos arquivos JSON em painel/web/ajuda/conteudo/.
 * GERADO por painel/scripts/atualizar_ajuda.py: não edite à mão.
 */
window.DADOS_AJUDA = window.DADOS_AJUDA || {};

window.DADOS_AJUDA.inicio = {
  "titulo": "Ajuda",
  "primeira_vez": {
    "etiqueta": "PRIMEIRA VEZ AQUI?",
    "texto": "Ligue a mesa e o cabo de rede no roteador. Inicie o painel no computador e abra o endereço dele no celular, no mesmo Wi-Fi. O guia de Primeiros passos leva 5 minutos.",
    "botao_texto": "Começar pelos primeiros passos",
    "botao_href": "rede.html"
  },
  "topicos": [
    {
      "n": 1,
      "titulo": "Primeiros passos",
      "subtitulo": "Ligar, conectar e abrir o painel",
      "href": "rede.html"
    },
    {
      "n": 2,
      "titulo": "A mesa por dentro",
      "subtitulo": "Entradas, saídas e o que cada botão faz",
      "href": "mesa.html"
    },
    {
      "n": 3,
      "titulo": "Rede e Wi-Fi na igreja",
      "subtitulo": "Cabo, roteador e como ampliar o sinal",
      "href": "rede.html"
    },
    {
      "n": 4,
      "titulo": "Som da igreja",
      "subtitulo": "Microfonia, eco do vidro e atraso no fundo",
      "href": "problemas.html#som"
    },
    {
      "n": 5,
      "titulo": "Problemas comuns",
      "subtitulo": "O que fazer quando algo não funciona",
      "href": "problemas.html"
    },
    {
      "n": 6,
      "titulo": "Segurança",
      "subtitulo": "48 V, volume alto e cenas",
      "href": "problemas.html#seguranca"
    }
  ],
  "rodape": "A ajuda funciona sem internet."
};

window.DADOS_AJUDA.mesa = {
  "titulo": "A mesa por dentro",
  "categoria": "AJUDA",
  "introducao": "A AXIOS 24S é uma mesa digital sem faders físicos. O controle é feito por rede, pelo painel ou pelo app original da mesa. Estas são as conexões e o que cada uma faz.",
  "conexoes": [
    {
      "nome": "Entradas 1 a 24 (XLR e P10)",
      "tag": "ENTRADA",
      "texto": "Aqui entram microfones, violão, baixo e a bateria. Cada entrada aceita cabo XLR ou P10. Têm ganho próprio e opção de 48 V. Só os canais 1 e 2 têm entrada Hi-Z para instrumento."
    },
    {
      "nome": "Alimentação 48 V",
      "tag": "ENTRADA",
      "texto": "Alimenta microfones condensadores. Ligue só quando precisar e com o canal mutado. Em microfone dinâmico não é necessário."
    },
    {
      "nome": "Saída principal L e R (XLR e P10)",
      "tag": "SAÍDA",
      "texto": "Vai para as caixas principais da igreja (PA), esquerda e direita."
    },
    {
      "nome": "Saídas AUX 1 a 8 (XLR)",
      "tag": "SAÍDA",
      "texto": "Cada uma pode alimentar um retorno de palco ou uma caixa de apoio. O painel chama de Retornos."
    },
    {
      "nome": "Saída de fones",
      "tag": "SAÍDA",
      "texto": "Para o operador ouvir o que está mexendo, sem passar pelas caixas. O fone segue o botão Solo."
    },
    {
      "nome": "USB tipo B (computador)",
      "tag": "DIGITAL",
      "texto": "A mesa funciona como placa de som do computador, para gravar e para medir o som. Precisa instalar o driver que veio com a mesa."
    },
    {
      "nome": "USB tipo A (pendrive)",
      "tag": "DIGITAL",
      "texto": "Toca músicas de um pendrive e grava o que a mesa produz. No painel fica na tela Mídia."
    },
    {
      "nome": "S/PDIF (RCA coaxial)",
      "tag": "DIGITAL",
      "texto": "Entrada de áudio digital, para equipamentos que tenham essa saída. O painel só usa a entrada (saída digital: não informado)."
    },
    {
      "nome": "Bluetooth",
      "tag": "DIGITAL",
      "texto": "Entrada de áudio: toca música do celular pela mesa, pela entrada DIGI. Não serve para controlar a mesa."
    },
    {
      "nome": "Porta de rede (Remote)",
      "tag": "REDE",
      "texto": "É o jeito recomendado de controlar a mesa: cabo até o roteador, rápido e estável. A etiqueta da mesa indica o endereço 192.168.1.1."
    },
    {
      "nome": "Wi-Fi da própria mesa",
      "tag": "REDE",
      "texto": "Cria a rede AXIOS24S (endereço 172.14.45.1). O alcance não foi medido e o plano é usar cabo. Serve para teste; evite no culto."
    }
  ],
  "telas": [
    {
      "nome": "Mixer",
      "texto": "Faders, mute, solo e medidor de cada canal, o Master L/R e o botão Silenciar tudo. No celular mostra 4 canais por vez (use as abas), no tablet 8 e no notebook todos os 24."
    },
    {
      "nome": "Canal",
      "texto": "Abre ao tocar no canal. Tem quatro abas: Entrada & Volume (ganho, fase, 48 V, atraso, pan; Hi-Z e origem nos canais 1 e 2), Equalizador, Dinâmica (Gate/Comp) e Envios e Grupos."
    },
    {
      "nome": "Retornos",
      "texto": "Quanto de cada canal vai para cada retorno do palco (AUX 1 a 8), mais o Volume Geral, o mute e o GEQ de cada retorno."
    },
    {
      "nome": "DIGI e FX",
      "texto": "O fader e o mute do DIGI (Bluetooth, USB e coaxial) e dos efeitos FX1 e FX2. Só para quem pode usar o Master."
    },
    {
      "nome": "EQ das saídas",
      "texto": "Equalizador da saída principal L e R. É a ferramenta principal contra microfonia e para ajustar a sala."
    },
    {
      "nome": "Grupos",
      "texto": "DCA: um fader que controla vários canais. Grupos de mute: silenciam vários canais de uma vez."
    },
    {
      "nome": "Cenas",
      "texto": "Guardam os ajustes da mesa. Carregue a cena do culto ou do ensaio com um toque."
    },
    {
      "nome": "Mídia",
      "texto": "Player USB, gravador, Bluetooth e coaxial. Só para quem pode usar o Master."
    },
    {
      "nome": "Sistema",
      "texto": "Ajuda, conectar à mesa, modo demonstração, 48 V, tema, aparelhos conectados, perfis, usuários e Sair. O que o seu perfil não pode usar não aparece."
    }
  ],
  "palavras": [
    {
      "nome": "Ganho",
      "texto": "Quanto o sinal é amplificado ao entrar. Ajuste até o medidor ficar forte sem chegar no vermelho."
    },
    {
      "nome": "Fader",
      "texto": "O controle de volume do canal. Neste painel aparece em dB (0 dB é o ponto normal)."
    },
    {
      "nome": "Mute e Solo",
      "texto": "Mute tira o canal do som. Solo faz só você ouvir aquele canal, nos fones."
    },
    {
      "nome": "Pan",
      "texto": "Posiciona o som entre a esquerda e a direita."
    },
    {
      "nome": "Retorno (AUX)",
      "texto": "Mistura separada que vai para o monitor do palco, para quem toca ouvir a si mesmo."
    },
    {
      "nome": "Antes ou depois do fader",
      "texto": "No retorno, \"antes\" (PRE) não muda com o fader do canal; \"depois\" (POS) acompanha o fader. O painel não troca isso; só o app original."
    },
    {
      "nome": "DCA",
      "texto": "Fader de grupo: um controle para vários canais, como todas as vozes."
    },
    {
      "nome": "Equalizador (EQ)",
      "texto": "Diminui ou aumenta faixas de frequência. Corta graves em excesso ou frequências que apitam."
    },
    {
      "nome": "Gate",
      "texto": "Fecha o canal quando o som cai abaixo de um nível, para cortar ruído de fundo."
    },
    {
      "nome": "Compressor",
      "texto": "Diminui as diferenças de volume, deixando a voz mais constante."
    },
    {
      "nome": "Microfonia",
      "texto": "O apito que sai quando o som da caixa volta para o microfone."
    },
    {
      "nome": "Cena",
      "texto": "Uma foto de todos os ajustes da mesa, que você pode carregar depois."
    }
  ]
};

window.DADOS_AJUDA.rede = {
  "titulo": "Rede e Wi-Fi na igreja",
  "categoria": "AJUDA",
  "introducao": "Não conte com o Wi-Fi da própria mesa para uma igreja grande: o alcance não foi medido e o cabo é mais seguro. O certo é ligar a mesa por cabo a um roteador e, para cobrir o salão todo, usar um segundo roteador também ligado por cabo.",
  "passos": [
    {
      "n": 1,
      "titulo": "Roteador A, perto da mesa",
      "texto": "Ligue a mesa e o computador do painel nele, os dois por cabo de rede. Use a porta de rede da mesa, a que tem o nome Remote. Para abrir o painel no celular (no mesmo Wi-Fi): no computador do painel, digite ipconfig no Prompt de Comando e anote o endereço do Wi-Fi; no celular, abra http://ENDEREÇO:8000."
    },
    {
      "n": 2,
      "titulo": "Endereço fixo para a mesa",
      "texto": "No roteador A, reserve um endereço para a mesa (reserva de DHCP) ou configure um IP fixo nela (tela NETWORK da mesa). A etiqueta da mesa indica 192.168.1.1. Anote o endereço: o Administrador informa em Sistema > Conectar à mesa."
    },
    {
      "n": 3,
      "titulo": "Roteador B, no fundo",
      "texto": "Ligue um cabo de uma porta LAN do roteador A a uma porta LAN do roteador B. Nunca use a porta WAN ou Internet do B."
    },
    {
      "n": 4,
      "titulo": "Desligue o DHCP do B",
      "texto": "O B não deve distribuir endereços. Dê a ele um IP fixo na mesma faixa do A, mas fora da faixa que o A distribui. Exemplo: A em 192.168.0.1 e B em 192.168.0.2."
    },
    {
      "n": 5,
      "titulo": "Mesmo nome e senha",
      "texto": "No B use o mesmo nome de Wi-Fi, a mesma senha e o mesmo tipo de segurança (WPA2) do A. O celular troca de um para o outro sozinho."
    },
    {
      "n": 6,
      "titulo": "Canais diferentes",
      "texto": "No Wi-Fi de 2,4 GHz use canais diferentes em cada roteador, como 1 e 11. No de 5 GHz também. Assim um não atrapalha o outro."
    }
  ],
  "dicas": [
    {
      "titulo": "Use cabo, não repetidor",
      "texto": "Repetidor sem fio dobra o atraso e corta a velocidade pela metade. Cabo de rede entre os roteadores é o certo."
    },
    {
      "titulo": "Coloque os roteadores no alto",
      "texto": "Longe de metal e de paredes de vidro. Entre os dois, deixe uns 15 a 20 metros e nada grande no meio."
    },
    {
      "titulo": "Vidro atrapalha o Wi-Fi",
      "texto": "Ele reflete e enfraquece o sinal. Teste andando pela igreja e ajuste a posição."
    },
    {
      "titulo": "Deixe 2,4 e 5 GHz ligados",
      "texto": "O 5 GHz é mais rápido e alcança menos. O 2,4 GHz alcança mais. O celular escolhe."
    },
    {
      "titulo": "Microfones sem fio digitais",
      "texto": "Os que usam a faixa de 2,4 GHz podem disputar espaço com o Wi-Fi. Confira a faixa do seu modelo e use canais diferentes."
    },
    {
      "titulo": "Sem cabo no caminho",
      "texto": "Se não der para passar o cabo, adaptadores de rede pela tomada às vezes funcionam. Teste antes de depender deles."
    }
  ],
  "sem_roteador": [
    {
      "titulo": "Só o celular, sem PC (emergência)",
      "texto": "Entre no Wi-Fi da própria mesa (nome AXIOS24S, senha 11111111) e abra a página do Modo emergência, que fica salva no celular. Só um aparelho opera por vez, e só tem o essencial: mixer, retornos e master. O alcance do Wi-Fi da mesa é curto. Baixe a página antes, em Sistema > Modo emergência no celular."
    },
    {
      "titulo": "PC e celular, sem roteador (hotspot do Windows)",
      "texto": "O computador fica ligado à mesa por cabo e cria o próprio Wi-Fi (Configurações do Windows > Rede > Hotspot móvel). O celular entra nesse Wi-Fi e abre http://ENDEREÇO:8000, com o endereço do computador (ipconfig). Precisa de Wi-Fi no computador e o alcance é curto."
    },
    {
      "titulo": "Vários celulares ou igreja grande: leve um roteador",
      "texto": "Qualquer roteador Wi-Fi simples serve, mesmo usado, e ele não precisa de internet: o painel, a ajuda e as cenas funcionam sem ela. Ligue o roteador à mesa e ao computador por cabo, deixe-o na mesma faixa da mesa (192.168.1.x) e desligue o DHCP dele, porque a mesa e o computador usam endereço fixo. Coloque-o no alto, perto de onde o operador fica."
    },
    {
      "titulo": "Primeira vez na mesa real: só PC e cabo",
      "texto": "Faça o primeiro teste só com o computador ligado à mesa por cabo. O celular entra depois, num segundo teste."
    },
    {
      "titulo": "Regra para qualquer caso",
      "texto": "A mesa aceita um único programa ligado a ela por vez. Feche o app original da mesa antes de abrir o painel, e não use dois celulares no modo direto ao mesmo tempo."
    }
  ],
  "teste_cobertura": {
    "titulo": "TESTE DE COBERTURA",
    "texto": "Ande pela igreja com o painel aberto e mova um fader sem uso em cada ponto, como o do canal 24. Se aparecer \"Mesa desconectada\" ou o aviso \"Sem conexão com a mesa\", ou se o fader demorar, anote o lugar. Mude o roteador de posição ou use um terceiro ponto de acesso, também por cabo. Volte o fader ao que estava."
  }
};

window.DADOS_AJUDA.problemas = {
  "titulo": "Problemas comuns",
  "categoria": "AJUDA",
  "perguntas": [
    {
      "id": "nao-conecta",
      "titulo": "O painel não conecta à mesa",
      "aberto_padrao": true,
      "passos": [
        "Veja se a mesa está ligada e se o cabo de rede está firme nas duas pontas.",
        "Feche o app original da mesa em todos os aparelhos: celular, navegador em 192.168.1.1 e programa do computador. A mesa aceita só um controle por vez.",
        "Confira o endereço na tela da mesa (SYSTEM > NETWORK). No painel, toque em Mudar endereço, ou o Administrador abre Sistema > Conectar à mesa."
      ]
    },
    {
      "id": "fader-nao-responde",
      "titulo": "O fader não responde ou volta sozinho",
      "aberto_padrao": false,
      "passos": [
        "Veja se o indicador \"Mesa conectada\" está ligado.",
        "Veja se o seu perfil pode mexer nesse canal: perfis como Leitura e Músico não mexem.",
        "Se outro aparelho do painel mexeu no mesmo canal, o fader acompanha o último valor. Se o app original estiver aberto, feche-o."
      ]
    },
    {
      "id": "microfonia",
      "titulo": "Apito (microfonia)",
      "aberto_padrao": true,
      "passos": [
        "Abaixe o fader do canal que está apitando, ou o envio dele para o retorno.",
        "Afaste o microfone da caixa e aponte a caixa do retorno para onde o microfone não capta.",
        "Na tela EQ das saídas, abaixe no GEQ o fader da frequência que apita, de 3 a 6 dB, pouco de cada vez. No retorno, use Retornos > GEQ e comp. A frequência e o Q do EQ paramétrico da saída o painel só mostra."
      ]
    },
    {
      "id": "eco-atraso",
      "titulo": "Som atrasado ou eco no fundo da igreja",
      "aberto_padrao": false,
      "passos": [
        "Em salão comprido, o som da caixa principal chega atrasado ao fundo.",
        "Use caixas de apoio no fundo, ligadas a uma saída AUX. O atraso da saída só se ajusta no app original: o painel apenas mostra o valor.",
        "O atraso do canal vai só até 10 ms (uns 3,4 metros): não resolve o fundo da igreja."
      ]
    },
    {
      "id": "estalo-48v",
      "titulo": "Estalo ao ligar o 48 V",
      "aberto_padrao": false,
      "passos": [
        "O painel já muta o canal, espera 1 segundo, liga o 48 V e espera 3 segundos antes de desmutar.",
        "Se estalar mesmo assim, abaixe o fader do canal e o volume do amplificador antes de ligar o 48 V.",
        "Ligue só em microfone condensador. Em dinâmico ou de fita, não."
      ]
    },
    {
      "id": "wifi-cai",
      "titulo": "O Wi-Fi cai no fundo da igreja",
      "aberto_padrao": false,
      "passos": [
        "Faça o teste de cobertura na página Rede e Wi-Fi na igreja.",
        "Coloque o segundo roteador, ligado por cabo, mais perto do fundo."
      ]
    },
    {
      "id": "identificar-canal",
      "titulo": "Não sei qual canal é cada microfone",
      "aberto_padrao": false,
      "passos": [
        "Só o Administrador renomeia: na tela do canal, toque no ícone de lápis ao lado do nome (até 30 letras). As cenas guardam os nomes.",
        "Use o Solo do canal e ouça nos fones da mesa para identificar."
      ]
    },
    {
      "id": "sem-botao",
      "titulo": "Falta um botão ou uma tela",
      "aberto_padrao": false,
      "passos": [
        "O painel esconde o que o seu perfil não pode usar. Voluntário, Músico e Leitura veem menos que o Operador.",
        "Peça ao Administrador para conferir o seu perfil em Sistema > Perfis de acesso."
      ]
    },
    {
      "id": "sem-conexao-painel",
      "titulo": "Apareceu \"Sem conexão com o painel\"",
      "aberto_padrao": false,
      "passos": [
        "O celular ou tablet perdeu o painel: confira se ele continua no Wi-Fi da igreja e se o computador do painel está ligado.",
        "Os controles ficam travados de propósito até voltar. O painel tenta de novo sozinho; ou toque em Tentar agora.",
        "Se o painel foi reiniciado, você pode precisar entrar de novo. Músicos que entraram pelo celular (Sou músico) precisam pedir acesso de novo."
      ]
    },
    {
      "id": "musico-nao-entra",
      "titulo": "O músico não consegue entrar no retorno dele",
      "aberto_padrao": false,
      "passos": [
        "Confira o código: ele aparece na tela Retornos do operador (4 números) e pode ter sido trocado. Depois de 5 erros seguidos, o aparelho espera 1 minuto.",
        "Depois de pedir, o operador precisa aprovar e escolher o AUX. O pedido vale 5 minutos; passou disso, é só pedir de novo.",
        "Se o músico foi tirado sem querer, o operador aprova de novo pelo mesmo caminho."
      ]
    },
    {
      "id": "preset-nao-aparece",
      "titulo": "Não aparece o cartão de Presets ou não dá para aplicar",
      "aberto_padrao": false,
      "passos": [
        "Só quem pode mexer em EQ e em dinâmica no canal vê os presets. Voluntário, Músico e Leitura não veem.",
        "Se o botão Aplicar está apagado, a mesa ainda está sendo lida: espere a faixa \"Lendo a mesa…\" sumir.",
        "Aplicou e não gostou? Toque em Desfazer logo em seguida. Depois de sair da tela, o Desfazer some."
      ]
    },
    {
      "id": "nao-acha-a-mesa",
      "titulo": "\"Procurar a mesa na rede\" não achou a mesa",
      "aberto_padrao": false,
      "passos": [
        "Confira se a mesa está ligada e se o cabo de rede está firme nas duas pontas (ou se este computador está no Wi-Fi AXIOS24S).",
        "Feche o app original da mesa em todos os aparelhos e tente de novo: a mesa aceita só um controle por vez.",
        "Se ainda não achar, digite o endereço à mão: cabo de rede 192.168.1.1 ou Wi-Fi da própria mesa 172.14.45.1."
      ]
    }
  ],
  "suporte": {
    "titulo": "AINDA NÃO RESOLVEU?",
    "texto": "Anote o que aconteceu e a hora. Copie as informações abaixo e envie ao responsável técnico.",
    "botao_texto": "Copiar informações"
  }
};

window.DADOS_AJUDA.guia = {
  "titulo": "Guia de referência",
  "categorias": [
    {
      "id": "canal",
      "nome": "Volume do canal",
      "texto": "Fader, mute, solo, pan, nome, bancos de canais e medidor."
    },
    {
      "id": "entrada",
      "nome": "Entrada (preamp)",
      "texto": "Ganho, fase, 48 V, Hi-Z, origem e atraso."
    },
    {
      "id": "dinamica",
      "nome": "Gate e compressor",
      "texto": "Controle automático de ruído e de volume."
    },
    {
      "id": "eq",
      "nome": "Equalizador (EQ)",
      "texto": "Graves, médios e agudos do canal e das saídas."
    },
    {
      "id": "envios",
      "nome": "Envios, retornos e saídas",
      "texto": "AUX 1 a 8, FX, PRE/POS, MAIN L/R e LINK."
    },
    {
      "id": "grupos",
      "nome": "Grupos, DCA e cenas",
      "texto": "Controlar vários canais de uma vez e guardar o culto."
    },
    {
      "id": "midia",
      "nome": "DIGI, FX e mídia",
      "texto": "Bluetooth, USB, gravador e efeitos."
    },
    {
      "id": "medidores",
      "nome": "Medidores",
      "texto": "O que as barras de nível significam."
    },
    {
      "id": "sistema",
      "nome": "Sistema da mesa",
      "texto": "Conexão, rede, reset, trava, fones, idioma, versão e patch."
    },
    {
      "id": "acesso",
      "nome": "Perfis e acesso",
      "texto": "Quem pode fazer o quê e Silenciar tudo."
    }
  ],
  "entradas": [
    {
      "id": "fader",
      "cat": "canal",
      "nome": "Fader (volume do canal)",
      "o_que_e": "O controle deslizante de volume. Define quanto do canal vai para as caixas principais. Cada canal tem o seu e o Master L/R tem outro.",
      "serve": "Subir o microfone do pastor quando ele fala baixo; descer o violão quando cobre a voz.",
      "faixa": "De −∞ (silêncio total) a +10 dB. 0 dB é o ponto normal. O painel mostra o valor em dB. Conta: dB = (valor − 1200) / 10, com valor de 0 a 1300. Cada unidade vale 0,1 dB e o valor 0 é −∞. De 1 a 499 (abaixo de −70 dB) o painel escreve \"< −70 dB\"; essa parte não foi medida na mesa.",
      "cuidado": "Não deixe no topo (+10 dB): pode estourar e dar microfonia. Suba aos poucos. O fader não conserta ganho mal ajustado.",
      "painel": "O painel controla",
      "tela": "Mixer; tela do canal",
      "busca": "volume nível deslizante db"
    },
    {
      "id": "mute",
      "cat": "canal",
      "nome": "Mute (M)",
      "o_que_e": "Tira o canal do som sem mexer no fader. O botão M fica vermelho quando o canal está mutado.",
      "serve": "Mutar o microfone de quem não está falando; evita ruído e microfonia.",
      "faixa": "Na mesa o valor é invertido: 0 = MUTADO, 1 = aberto (canal ligado). Isso foi confirmado na mesa. O painel já mostra o canal mutado em vermelho.",
      "cuidado": "Mutar não zera o fader: ao desmutar, o volume volta onde estava. Confira sempre a cor vermelha do M.",
      "painel": "O painel controla",
      "tela": "Mixer; tela do canal",
      "busca": "mudo silenciar calar"
    },
    {
      "id": "solo",
      "cat": "canal",
      "nome": "Solo (S)",
      "o_que_e": "Faz só você ouvir aquele canal nos fones da mesa. Não muda o que sai nas caixas da igreja.",
      "serve": "Conferir se o microfone certo está pegando som, sem o povo ouvir.",
      "faixa": "Ligado/desligado. Na mesa: 1200 = ligado, 0 = desligado.",
      "cuidado": "Solo não é mute. Esqueceu o solo ligado? Você acha que o canal sumiu, mas ele continua nas caixas. O fone da mesa segue o solo. No painel, o solo dos AUX é só um indicador.",
      "painel": "O painel controla",
      "tela": "Mixer; tela do canal",
      "busca": "ouvir sozinho fone"
    },
    {
      "id": "pan",
      "cat": "canal",
      "nome": "Pan (panorâmico)",
      "o_que_e": "Define se o canal sai mais pela caixa esquerda, pela direita ou igual nas duas.",
      "serve": "Teclado em estéreo; na maioria dos casos de igreja, deixe no centro.",
      "faixa": "0 a 200. 100 = centro (C), 0 = todo à esquerda (L), 200 = todo à direita (R).",
      "cuidado": "Se a igreja tem só um lado ligado ou caixas em mono, pan nas pontas faz o instrumento sumir de um lado.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Entrada & Volume",
      "busca": "esquerda direita centro estéreo"
    },
    {
      "id": "nome-canal",
      "cat": "canal",
      "nome": "Nome do canal (renomear)",
      "o_que_e": "O nome que aparece no painel, como \"Voz Pastor\". Até 30 caracteres.",
      "serve": "Trocar \"Canal 3\" por quem usa o canal, para o voluntário não se perder.",
      "faixa": "Texto de até 30 caracteres.",
      "cuidado": "Só o Administrador renomeia. O nome vale para todos os aparelhos e as cenas guardam os nomes.",
      "painel": "O painel controla",
      "tela": "Tela do canal (ícone de lápis ao lado do nome)",
      "busca": "renomear nome rótulo"
    },
    {
      "id": "selecionar-canal",
      "cat": "canal",
      "nome": "SELECT (PARÂMETROS / FADER) no app original",
      "o_que_e": "No app original, o botão SELECT escolhe se os faders mostram os parâmetros do canal ou o volume. No painel isso é feito tocando no canal.",
      "serve": "Saber que, no painel, tocar na faixa abre a tela completa do canal.",
      "faixa": "Não se aplica.",
      "cuidado": "Não há como estragar nada ao trocar de tela.",
      "painel": "Só no app original da mesa",
      "tela": "Painel: toque no canal",
      "busca": "select seletor tela"
    },
    {
      "id": "bancos-canais",
      "cat": "canal",
      "nome": "Bancos de canais (abas do Mixer)",
      "o_que_e": "As abas no alto do Mixer que trocam o grupo de canais mostrado na tela. A ideia é não precisar rolar de lado.",
      "serve": "Achar o canal certo sem se perder: no celular o Mixer mostra poucos canais por vez.",
      "faixa": "Celular: 4 canais por aba (1–4, 5–8 ...). Tablet: 8 por aba (1–8, 9–16, 17–24). Tela grande de notebook: os 24 de uma vez, sem abas. Para quem pode usar o Master, existe a aba \"DCA\".",
      "cuidado": "Ganho alto demais distorce (clip) e causa microfonia. Ganho baixo demais deixa chiado. Mexa no ganho com o canal mutado ou com o fader baixo, principalmente perto das caixas. Só perfis com a permissão de pré-amp (ganho, fase, 48 V) veem este controle.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Entrada & Volume; barra do tablet e do notebook",
      "busca": "abas banco canais 1-8 celular tablet notebook dca"
    },
    {
      "id": "ganho",
      "cat": "entrada",
      "nome": "Ganho (GAIN)",
      "o_que_e": "Quanto a entrada do microfone ou instrumento é amplificada antes de tudo. É o primeiro ajuste de um canal.",
      "serve": "Fala fraca do pastor: suba o ganho até o medidor mostrar sinal bom, sem acender o clip.",
      "faixa": "0 a 63 dB. O valor mostrado já é o ganho em dB (1 unidade = 1 dB).",
      "cuidado": "Se não ouve diferença, deixe em normal (+). Em caso de dúvida, não mexa. Só perfis com permissão de pré-amp veem este botão.",
      "painel": "O painel controla",
      "tela": "Tela do canal; tablet e notebook",
      "busca": "gain preamp entrada sensibilidade"
    },
    {
      "id": "fase",
      "cat": "entrada",
      "nome": "Fase (PHASE, + / −)",
      "o_que_e": "Inverte a fase do sinal. Botão com + (normal) ou − (invertida).",
      "serve": "Dois microfones muito perto, por exemplo no mesmo tambor, podem se cancelar e soar finos. Inverter a fase em um deles pode resolver.",
      "faixa": "Liga ou desliga (1 = ligado, 0 = desligado; confirmado na mesa). A tensão é fixa em 48 V.",
      "cuidado": "PERIGO: em alguns microfones dinâmicos e de fita, o 48 V pode danificar o microfone. Não ligue também em instrumento ligado direto se não tiver certeza. Ao ligar pode sair um estalo forte nas caixas. O painel faz a sequência segura: pede confirmação (marcar que o microfone é condensador), muta o canal, espera 1 segundo, liga, espera 3 segundos e só então desmuta, se o canal estava aberto. Se a conexão cair no meio, o canal fica mutado. A cena também usa essa mesma sequência (ver Cenas). Mesmo assim, deixe o fader baixo e o volume do amplificador baixo. Para desligar não pede confirmação (também muta o canal por 1 segundo). Só quem tem permissão de pré-amp vê o botão. O atalho em Sistema > Alimentação fantasma abre o aviso com uma lista para escolher o canal (começa pelo canal selecionado); o aviso mostra e liga sempre o mesmo canal, e a confirmação de microfone condensador continua obrigatória.",
      "painel": "O painel controla",
      "tela": "Tela do canal (botão \"48 V: desligado\"); tablet e notebook; Sistema > Alimentação fantasma (48 V)",
      "busca": "polaridade invertida phase"
    },
    {
      "id": "48v",
      "cat": "entrada",
      "nome": "48 V (alimentação fantasma, phantom)",
      "o_que_e": "Energia de 48 volts que a mesa manda pelo cabo do microfone. Microfones condensadores precisam dela para funcionar.",
      "serve": "Ligar só em canal com microfone condensador (por exemplo, lapela ou de estúdio). Microfone dinâmico comum (SM58 e parecidos) não precisa.",
      "faixa": "Liga ou desliga (1 = ligado, 0 = desligado). Tensão fixa de 48 V.",
      "cuidado": "Com microfone ligado ao canal, deixe desligado. Só perfis com permissão de pré-amp veem este botão.",
      "painel": "O painel controla",
      "tela": "Tela do canal; Sistema > Alimentação fantasma",
      "busca": "phantom fantasma condensador fita perigo dano estalo"
    },
    {
      "id": "hiz",
      "cat": "entrada",
      "nome": "Hi-Z",
      "o_que_e": "Entrada de alta impedância para instrumento ligado direto, como violão ou guitarra sem caixa. Só existe nos canais 1 e 2.",
      "serve": "Ligar quando o violão elétrico entra direto no canal 1 ou 2 por cabo P10.",
      "faixa": "Liga ou desliga (1 = ligado, 0 = desligado). Só canais 1 e 2.",
      "cuidado": "Trocar sem querer faz o microfone sumir (parece mudo, mas o canal está lendo o USB). Só perfis com permissão de pré-amp veem este botão.",
      "painel": "O painel controla",
      "tela": "Tela do canal 1 e 2",
      "busca": "alta impedância instrumento direto di violão"
    },
    {
      "id": "origem",
      "cat": "entrada",
      "nome": "Origem do canal (INPUT analógico / USB)",
      "o_que_e": "Segura o som por alguns milésimos de segundo antes de sair. Existe em cada canal e nas saídas.",
      "serve": "Alinhar o tempo de duas caixas. O som anda cerca de 3 ms por metro. Com caixa de apoio no fundo da igreja, sem atraso o fundo ouve o som duas vezes e a fala fica confusa. Com atraso na caixa do fundo, as duas chegam juntas.",
      "faixa": "Canal: 0 a 10,0 ms, em passos de 0,1 ms. Na mesa a unidade é 0,1 ms (100 = 10,0 ms) e a mesa limita em 100. Os botões do painel são −1 ms, −0,1, +0,1 e +1 ms. 10 ms equivalem a uns 3,4 metros de som, então o atraso do canal só serve para pequenos acertos. Saída (MAIN e AUX): o painel só mostra o número lido, escrito com \"ms\", mas a unidade e a faixa da saída não foram confirmadas (valores vistos de 0 a 54): não informado.",
      "cuidado": "Não mude o atraso do canal durante o culto: o som muda. O atraso da saída só se ajusta no app original (o painel mostra o número cru, com unidade não confirmada).",
      "painel": "O painel controla",
      "tela": "Tela do canal 1 e 2 (cartão de entrada)",
      "busca": "input usb analógica rec"
    },
    {
      "id": "atraso",
      "cat": "entrada",
      "nome": "Atraso (delay)",
      "o_que_e": "Segura o som por alguns milésimos de segundo antes de sair. Existe no canal (entrada) e nas saídas.",
      "serve": "Caixas de apoio no fundo da igreja: o som das caixas da frente demora a chegar lá atrás (cerca de 3 ms por metro). Sem atraso, o fundo ouve o som duas vezes e a fala fica confusa. Com atraso na caixa do fundo, as duas chegam juntas.",
      "faixa": "Liga/desliga (1 = ligado, confirmado na mesa). Limiar (threshold) de 0 a −80 dB; o padrão é −80 dB (praticamente desligado).",
      "cuidado": "Não mude o atraso do canal durante o culto: o som muda de timbre. O atraso da saída só o app original ajusta (o painel mostra o número cru, com unidade não confirmada).",
      "painel": "O painel controla em parte",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "delay milissegundos caixa fundo"
    },
    {
      "id": "gate",
      "cat": "dinamica",
      "nome": "Gate (porta de ruído)",
      "o_que_e": "Fecha o canal quando o som cai abaixo de um nível, para cortar chiado e barulho de fundo.",
      "serve": "Microfone de bateria ou de pastor com ruído de sala: o gate corta o ruído entre as falas.",
      "faixa": "No painel: 0 a −80 dB, passo de 1 dB. Na mesa o valor é o limiar sem o sinal de menos (80 = −80 dB, 40 = −40 dB). Essa faixa de 0 a −80 dB foi sugerida e ainda não foi testada em toda a extensão.",
      "cuidado": "Gate muito alto corta o começo das palavras. Se o pastor fala baixo, abaixe o limiar. Em dúvida, deixe desligado.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "porta de ruído noise gate corta chiado"
    },
    {
      "id": "gate-threshold",
      "cat": "dinamica",
      "nome": "Gate: Limiar (threshold)",
      "o_que_e": "Diminui automaticamente os picos de volume, deixando a voz mais uniforme. No painel é o interruptor \"Ligar Compressor\". Valores de fábrica: razão 1:1, ataque 10,0 ms, liberação 500 ms, limiar 0,0 dB, ganho 0,0 dB.",
      "serve": "Subir o limiar até o ruído de fundo sumir; baixar se cortar a voz.",
      "faixa": "Liga/desliga (1 = ligado, confirmado na mesa). Parâmetros nas próximas entradas.",
      "cuidado": "Alto demais: a voz some no começo e no fim das frases.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "limiar threshold"
    },
    {
      "id": "compressor",
      "cat": "dinamica",
      "nome": "Compressor (COMP)",
      "o_que_e": "Diminui automaticamente os picos de volume, deixando a voz mais uniforme. Quando liga, o painel mostra o botão ligado.",
      "serve": "Pastor que grita e depois fala baixo: o compressor segura os gritos e o ouvinte não tem sustos.",
      "faixa": "No painel de 0 a −60 dB, passo 0,5 (limite do painel; a faixa real da mesa não foi medida). Padrão 0,0 dB. Na mesa a unidade é 0,1 dB e o bit mais alto marca o sinal de menos.",
      "cuidado": "Compressor forte demais deixa o som \"preso\" e aumenta a chance de microfonia. Em dúvida, deixe os valores padrão.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "comp compressão dinâmica nivelar"
    },
    {
      "id": "comp-threshold",
      "cat": "dinamica",
      "nome": "Compressor: Limiar (threshold)",
      "o_que_e": "Nível a partir do qual o compressor começa a segurar o volume.",
      "serve": "Quanto mais baixo, mais o compressor trabalha.",
      "faixa": "No painel de 0 a −60 dB (passo 0,5). Padrão 0,0 dB.",
      "cuidado": "Limiar muito baixo comprime tudo.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "limiar comp"
    },
    {
      "id": "comp-ratio",
      "cat": "dinamica",
      "nome": "Compressor: Razão (ratio)",
      "o_que_e": "Quanto o som que passa do limiar é reduzido. 1:1 não faz nada; 1:4 reduz bastante.",
      "serve": "Voz: 1:2 a 1:4 costuma ser suave. Bateria: pode ser maior.",
      "faixa": "No painel 1,0 a 100,0 ms; padrão 10,0 ms. A mesa usa 0,1 ms por unidade (100 = 10 ms). A faixa real do canal não foi medida (no compressor da saída foi visto de 3,0 a 253,2 ms).",
      "cuidado": "Perto de ∞ o compressor vira um limitador duro. Não use na voz sem ouvir.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "razão ratio taxa"
    },
    {
      "id": "comp-attack",
      "cat": "dinamica",
      "nome": "Compressor: Ataque (attack)",
      "o_que_e": "Quanto tempo o compressor demora para começar a agir depois que o som passa do limiar.",
      "serve": "Ataque curto pega todos os picos; ataque longo deixa a pancada inicial passar (bom para violão e bateria).",
      "faixa": "No painel 10 a 2000 ms; padrão 500 ms. Na mesa 0,1 ms por unidade (5000 = 500 ms). A faixa real não foi medida.",
      "cuidado": "Ataque curtíssimo pode soar abafado.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "ataque attack tempo"
    },
    {
      "id": "comp-release",
      "cat": "dinamica",
      "nome": "Compressor: Liberação (release)",
      "o_que_e": "Quanto tempo o compressor demora para soltar o volume depois que o pico passa.",
      "serve": "Liberação curta deixa a voz natural; muito curta faz o volume \"bombear\".",
      "faixa": "No painel −12 a +12 dB; padrão 0,0 dB. Na mesa 0,1 dB por unidade, 1200 = 0 dB. A faixa real não foi medida.",
      "cuidado": "Valor muito curto faz o som oscilar.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica (Gate/Comp)",
      "busca": "liberação release soltar"
    },
    {
      "id": "comp-ganho",
      "cat": "dinamica",
      "nome": "Compressor: Ganho de saída (make-up)",
      "o_que_e": "Volume extra aplicado depois do compressor para compensar o que ele reduziu.",
      "serve": "Depois de comprimir, a voz ficou mais baixa: suba este ganho.",
      "faixa": "Liga/desliga (1 = ligado). No MAIN o painel liga e desliga o lado L e o R juntos; no AUX, por \"GEQ e comp.\" Ratio (100 = 1:1), ataque, liberação, limiar e ganho: só leitura. Faixas das saídas ainda não medidas; ataque visto de 3,0 a 253,2 ms.",
      "cuidado": "Os valores só se mudam no app original. O botão RESET da tela de saída do app original volta o compressor ao padrão.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Dinâmica",
      "busca": "makeup ganho saída compensação"
    },
    {
      "id": "comp-saida",
      "cat": "dinamica",
      "nome": "Compressor da saída (MAIN e AUX)",
      "o_que_e": "O mesmo tipo de compressor, mas na saída principal (MAIN L/R) e em cada AUX, não no canal. Controla o volume final.",
      "serve": "Protege as caixas contra picos fortes no total do som.",
      "faixa": "No painel: frequência 20 Hz a 20 kHz; ganho ±12 dB; Q de 0,10 a 10,00 (limites do painel; a faixa real do Q não foi medida).",
      "cuidado": "Os valores só se mudam no app original. O botão RESET da tela de saída volta o compressor ao padrão.",
      "painel": "O painel controla em parte",
      "tela": "Tela do canal, aba Equalizador; tela cheia \"EQ do canal\"",
      "busca": "compressor saída main aux master"
    },
    {
      "id": "peq",
      "cat": "eq",
      "nome": "EQ paramétrico (PEQ) do canal",
      "o_que_e": "Cinco bandas ajustáveis mais um corta-graves (HP). Cada banda tem tipo, frequência, ganho e Q.",
      "serve": "Voz abafada: aumente um pouco os agudos (2 a 4 kHz). Microfonia num som específico: reduza essa frequência.",
      "faixa": "Frequência em Hz. Na mesa, o bit mais alto ligado (0x8000) significa filtro desligado (confirmado no corta-graves). A inclinação (slope): o painel escreve \"Butterworth 24 dB\", mas isso não foi confirmado na mesa; o app original tem as opções FILTER e SLOPE. Só leitura no painel.",
      "cuidado": "Em bumbo e baixo não use corta-graves forte. O ajuste do HP é só no app original.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Equalizador; EQ do canal",
      "busca": "equalizador peq paramétrico bandas"
    },
    {
      "id": "hp",
      "cat": "eq",
      "nome": "Corta-graves (HP, high-pass)",
      "o_que_e": "Filtro que corta os sons graves abaixo de uma frequência.",
      "serve": "Microfone de voz: corta estrondo de manuseio e vento. Em voz, 80 a 120 Hz costuma ser seguro.",
      "faixa": "Frequência em Hz; acima de 20 kHz = desligado (o painel mostra \"Desligado\"). Inclinação e tipo: não informado. Só leitura no painel.",
      "cuidado": "Em bumbo e baixo não use corta-graves forte. Ajuste do HP é só no app original.",
      "painel": "O painel só mostra (leitura)",
      "tela": "Tela do canal; EQ da saída",
      "busca": "high pass corta graves filtro"
    },
    {
      "id": "lp",
      "cat": "eq",
      "nome": "Corta-agudos (LP, low-pass)",
      "o_que_e": "Como a banda age. A banda \"Peaking\" (sino) sobe ou desce em torno de uma frequência. O app original guarda um tipo por banda; os outros tipos que ele oferece: não informado.",
      "serve": "Peaking para ajustar a voz.",
      "faixa": "O tipo de cada banda não foi decifrado. O painel mostra \"Peaking\" (ou \"Paramétrico\") e, quando a banda está desligada, \"Filtro Desligado\". Só leitura.",
      "cuidado": "O painel não troca o tipo; use o app original.",
      "painel": "O painel só mostra (leitura)",
      "tela": "EQ da saída",
      "busca": "low pass corta agudos filtro"
    },
    {
      "id": "eq-tipo",
      "cat": "eq",
      "nome": "EQ: Tipo da banda",
      "o_que_e": "Como a banda age: Peaking (sino, sobe ou desce em torno de uma frequência) é o mais comum. Há também shelf e filtros no app original.",
      "serve": "Peaking para ajustar a voz; shelf para mexer em todos os graves ou todos os agudos.",
      "faixa": "20 Hz a 20 kHz. No canal o painel muda a frequência e preserva o bit que liga/desliga a banda (bit mais alto ligado = banda desligada). O painel não liga nem desliga a banda. Na saída principal a frequência é só leitura.",
      "cuidado": "O painel não troca o tipo; use o app original.",
      "painel": "O painel só mostra (leitura)",
      "tela": "EQ do canal e da saída",
      "busca": "tipo peaking shelf banda"
    },
    {
      "id": "eq-freq",
      "cat": "eq",
      "nome": "EQ: Frequência",
      "o_que_e": "O ponto do som que a banda mexe. Grave = número baixo (100 Hz); agudo = número alto (8 kHz).",
      "serve": "Falta clareza na voz: tente 3 kHz. Som \"de caixa\": tente 400 Hz.",
      "faixa": "20 Hz a 20 kHz. Na saída principal a frequência é só leitura.",
      "cuidado": "Frequência muito baixa nos retornos pode dar microfonia no palco.",
      "painel": "O painel controla em parte",
      "tela": "EQ do canal (muda); EQ da saída (só leitura)",
      "busca": "hz frequência"
    },
    {
      "id": "eq-ganho",
      "cat": "eq",
      "nome": "EQ: Ganho da banda",
      "o_que_e": "Quanto a banda aumenta ou diminui. Zero = sem efeito.",
      "serve": "Reduzir 3 dB numa frequência que dá microfonia.",
      "faixa": "0,10 a 10,00 no painel; padrão 1,00 (na mesa valor/100). A faixa real da mesa não foi medida. Na saída principal é só leitura.",
      "cuidado": "Evite mais de +6 dB. Ganhos grandes aumentam microfonia.",
      "painel": "O painel controla",
      "tela": "EQ do canal e da saída",
      "busca": "ganho banda db"
    },
    {
      "id": "eq-q",
      "cat": "eq",
      "nome": "EQ: Largura (Q)",
      "o_que_e": "Tira o EQ da saída do caminho do som sem apagar o que foi ajustado. O botão mostra \"EQ ativo\" quando o EQ vale e \"EQ desligado (bypass)\" quando está fora.",
      "serve": "Para cortar microfonia, use Q alto (estreito) para tirar só aquela frequência.",
      "faixa": "Na mesa: 0 = bypass ligado (EQ fora), 1 = EQ ativo. Confirmado na mesa. O painel muda MAIN L e R juntos.",
      "cuidado": "Q muito estreito com ganho alto soa metálico.",
      "painel": "O painel controla em parte",
      "tela": "EQ das saídas",
      "busca": "q largura estreita"
    },
    {
      "id": "eq-bypass",
      "cat": "eq",
      "nome": "BYPASS do EQ da saída",
      "o_que_e": "Tira o EQ do caminho do som sem apagar o que foi ajustado. No painel o botão mostra \"EQ ativo\" quando o EQ está valendo.",
      "serve": "Comparar o som com e sem EQ.",
      "faixa": "15 bandas de ±12 dB (valor 380 a 620; 500 = 0 dB, confirmado na mesa). Frequências: 25, 40, 63, 100, 163, 250, 400, 630, 1k, 1,6k, 2,5k, 4k, 6,3k, 10k e 12k Hz. O painel tem Zerar e liga/desliga.",
      "cuidado": "Muda o som da igreja toda ou de todo um retorno. Mexa com volume baixo. O botão \"Zerar\" volta as 15 bandas a 0 dB. O RESET do app original também volta o GEQ a 0 dB (e o resto da mesa ao padrão).",
      "painel": "O painel controla",
      "tela": "EQ das saídas; Retornos > GEQ e comp.",
      "busca": "bypass desligar eq saída"
    },
    {
      "id": "peq-saida",
      "cat": "eq",
      "nome": "EQ paramétrico (PEQ) da saída",
      "o_que_e": "Sete bandas, mais o corta-graves (H) e o corta-agudos (L), para a saída principal. Cada banda tem tipo, frequência, ganho e Q. O painel mexe em MAIN L e R juntos.",
      "serve": "Acertar o som da igreja: reduzir uma região que incomoda ou que dá microfonia.",
      "faixa": "Todas as bandas para 500 (0 dB). No canal volta só as 5 bandas daquele canal; na saída volta as 7 bandas (e o GEQ tem o seu botão).",
      "cuidado": "Muda o som da igreja toda. A tela avisa \"Mexa com o volume baixo\". Botão \"Zerar ganhos\" volta as 7 bandas a 0 dB, sem desfazer.",
      "painel": "O painel controla em parte",
      "tela": "EQ do canal; EQ das saídas; GEQ",
      "busca": "peq saida master 7 bandas equalizador principal"
    },
    {
      "id": "geq",
      "cat": "eq",
      "nome": "GEQ (equalizador gráfico de 15 bandas)",
      "o_que_e": "Cada AUX é uma saída separada, normalmente para uma caixa de retorno no palco (ou fone). Cada canal tem um controle de envio para cada AUX.",
      "serve": "Sala com eco ou microfonia sempre na mesma nota: abaixe a banda daquela frequência no GEQ.",
      "faixa": "15 bandas de ±12 dB (valor 380 a 620; 500 = 0 dB). Frequências: 25, 40, 63, 100, 163, 250, 400, 630, 1k, 1,6k, 2,5k, 4k, 6,3k, 10k e 12k Hz. O painel tem Zerar e liga/desliga.",
      "cuidado": "Muda o som da igreja toda ou de todo um retorno. Mexa com volume baixo. Botão \"Zerar\" volta as 15 bandas a 0 dB. O RESET do app original apaga o GEQ inteiro.",
      "painel": "O painel controla",
      "tela": "Retornos (Sends on Fader); tela do canal, aba Envios e Grupos",
      "busca": "gráfico 15 bandas graphic equalizer sala microfonia"
    },
    {
      "id": "eq-zerar",
      "cat": "eq",
      "nome": "Zerar ganhos (EQ e GEQ)",
      "o_que_e": "Volta o ganho de todas as bandas para 0 dB.",
      "serve": "Quando o som ficou estranho e você quer recomeçar.",
      "faixa": "Todas as bandas para 500 (0 dB).",
      "cuidado": "Apaga seus ajustes; não há desfazer.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Envios e Grupos; DIGI e FX",
      "busca": "zerar reset"
    },
    {
      "id": "aux",
      "cat": "envios",
      "nome": "AUX 1 a 8 (envios para retorno)",
      "o_que_e": "Cada AUX é uma saída separada, normalmente para uma caixa de retorno no palco (ou fone). Cada canal tem um botão de envio para cada AUX.",
      "serve": "Músico quer ouvir mais o violão no retorno dele: suba o envio do violão no AUX dele, sem mudar o som da igreja.",
      "faixa": "De −∞ a 0 dB (valor 0 a 1200; topo 1200 = 0 dB). dB = (valor − 1200) / 10. Não passa de 0 dB.",
      "cuidado": "Mudar PRE/POS muda como o retorno responde ao fader. O painel não mostra nem troca o PRE/POS: ao mexer no nível de um envio, ele preserva o PRE/POS que a mesa já tem. Para trocar, use o app original.",
      "painel": "Só no app original da mesa",
      "tela": "App original (tela do canal)",
      "busca": "retorno monitor palco aux auxiliar envio"
    },
    {
      "id": "fx",
      "cat": "envios",
      "nome": "FX 1 e FX 2 (envios para efeitos)",
      "o_que_e": "Dois efeitos internos da mesa, como reverb. Cada canal tem um envio para FX1 e para FX2, e o retorno do efeito entra na mesa pela faixa FX.",
      "serve": "Dar um pouco de reverb na voz do cantor.",
      "faixa": "0 a 1300; dB = (valor − 1200) / 10. No painel aparece como \"Volume Geral\" do retorno, com Mute (0 = mutado) e indicador de solo.",
      "cuidado": "Reverb demais deixa a fala confusa em igreja com eco. O tipo de efeito de cada FX: não informado.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Envios; DIGI e FX",
      "busca": "efeito reverb eco fx1 fx2"
    },
    {
      "id": "pre-pos",
      "cat": "envios",
      "nome": "PRE / POS (POST) do envio",
      "o_que_e": "Define de onde o envio tira o som. PRE = antes do fader do canal. POS (POST) = depois do fader.",
      "serve": "Retorno do músico em PRE: se o técnico abaixar o fader do canal, o músico continua ouvindo igual. Em POS, o retorno acompanha o fader.",
      "faixa": "Na mesa o PRE é o bit mais alto do próprio valor do envio (valor + 32768). POS = normal.",
      "cuidado": "É o volume de tudo: mexa devagar. O Voluntário não vê o Master por padrão. Com o LINK L&R ligado, mutar um lado muta o outro.",
      "painel": "O painel controla em parte",
      "tela": "Mixer (faixa Master); EQ das saídas",
      "busca": "pre fader post fader antes depois"
    },
    {
      "id": "master-aux",
      "cat": "envios",
      "nome": "Master do AUX (volume geral do retorno)",
      "o_que_e": "O fader final de cada AUX. Controla o volume total daquele retorno, depois de somar todos os canais enviados.",
      "serve": "O retorno do baterista está alto demais: baixe o Master do AUX dele em vez de todos os envios.",
      "faixa": "0 a 1300; dB = (valor − 1200) / 10. Inclui Mute (0 = mutado) e indicador de solo.",
      "cuidado": "AUX 1 e 2 podem estar com LINK no app original, mas o painel mexe em um por vez.",
      "painel": "O painel controla",
      "tela": "EQ das saídas (título \"interligados\")",
      "busca": "master aux volume geral retorno mute"
    },
    {
      "id": "main",
      "cat": "envios",
      "nome": "MAIN L / R (saída principal)",
      "o_que_e": "No app original, dois canais vizinhos (como CH23 e CH24) podem andar juntos como par estéreo. Ao ligar, o app também copia o pan.",
      "serve": "Subir ou descer o volume geral da igreja.",
      "faixa": "Fader 0 a 1300; dB = (valor − 1200) / 10. Mute 0 = mutado.",
      "cuidado": "O que mais o LINK copia entre os dois canais: não informado. Teste num canal sem uso antes de ligar.",
      "painel": "O painel controla",
      "tela": "Mixer (faixa Master); EQ da saída",
      "busca": "master principal pa caixas l r"
    },
    {
      "id": "link-lr",
      "cat": "envios",
      "nome": "LINK L&R (MAIN interligado)",
      "o_que_e": "Liga os lados esquerdo e direito do MAIN para andarem juntos: mutar L muta R.",
      "serve": "Não precisar mexer em dois controles.",
      "faixa": "Na mesa: 16 = ligado, 0 = desligado. Painel: só mostra o estado.",
      "cuidado": "Mexer só em um lado do MAIN com LINK desligado deixa o som desequilibrado.",
      "painel": "O painel só mostra (leitura)",
      "tela": "EQ da saída (título \"interligados\")",
      "busca": "link ligar l r stereo"
    },
    {
      "id": "link-par",
      "cat": "envios",
      "nome": "LINK de canais em par",
      "o_que_e": "Cada canal tem dois envios para a saída principal: LEFT e RIGHT. Repouso: 1200 (0 dB).",
      "serve": "Teclado estéreo em dois canais.",
      "faixa": "Um bit por par; par 12 = canais 23 e 24. Sem pares, o valor é 0.",
      "cuidado": "Ao ligar, o ajuste de um canal sobrescreve o outro.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Envios e Grupos (MAIN L e MAIN R)",
      "busca": "link par canais estéreo"
    },
    {
      "id": "sends-on-fader",
      "cat": "envios",
      "nome": "Sends on fader (envios no fader)",
      "o_que_e": "Modo em que os faders mostram quanto de cada canal vai para um AUX, em vez do volume do canal.",
      "serve": "Montar o retorno do músico olhando todos os canais de uma vez.",
      "faixa": "4 grupos. Fader 0 a 1300 (−∞ a +10 dB, como os canais). Botão \"DCA: Ligado/Desligado\". Na mesa, os canais do grupo são uma máscara de bits. Ligado = 1 e desligado = 0, conferido no app original nos DCA 2, 3 e 4 (o DCA 1 segue o mesmo padrão).",
      "cuidado": "DCA não tem mute nem solo próprio. Com o DCA em −∞ os canais do grupo ficam sem som, mesmo com o fader do canal no meio. O botão \"Limpar este grupo\" tira todos os canais do grupo (os faders e mutes dos canais não mudam). Só quem tem permissão de Master usa o DCA.",
      "painel": "O painel controla",
      "tela": "Retornos",
      "busca": "sends fader envios retornos"
    },
    {
      "id": "left-right",
      "cat": "envios",
      "nome": "Envios LEFT / RIGHT (MAIN) por canal",
      "o_que_e": "No app original, cada canal tem dois envios: LEFT e RIGHT, para a saída principal. Repouso: 1200 (0 dB).",
      "serve": "Raramente mexidos; é o caminho normal canal → caixa principal.",
      "faixa": "4 grupos. Ativado = canais mutados (1 = ativo; visto na mesa). Os canais do grupo são uma máscara de bits (canais 1 a 24).",
      "cuidado": "Ativar muta de verdade. O painel pede confirmação (\"Ativar e mutar canais\") e lista os canais. O botão \"Limpar este grupo\" tira todos os canais do grupo. Só quem tem permissão de grupos de mute usa esta tela.",
      "painel": "Só no app original da mesa",
      "tela": "App original (tela do canal)",
      "busca": "left right envio main"
    },
    {
      "id": "dca",
      "cat": "grupos",
      "nome": "DCA 1 a 4 (grupos de volume)",
      "o_que_e": "Um fader que controla o volume de vários canais juntos, sem mover os faders de cada um. DCA vem de \"Digitally Controlled Amplifier\".",
      "serve": "Colocar os microfones do coral num DCA: um fader sobe e desce o coral inteiro.",
      "faixa": "4 grupos. Fader 0 a 1300 (−∞ a +10 dB, como os canais). Botão OFF/ON. Na mesa, os canais do grupo são uma máscara de bits.",
      "cuidado": "Ligar 48 V em grupo pode atingir microfone dinâmico por engano. Não existe no painel: use o 48 V de cada canal, que tem a sequência segura.",
      "painel": "O painel controla",
      "tela": "Mixer (aba DCA); Grupos",
      "busca": "dca grupo volume coral"
    },
    {
      "id": "mute-group",
      "cat": "grupos",
      "nome": "Grupos de mute 1 a 4",
      "o_que_e": "Uma cena é uma cópia dos ajustes que o painel leu da mesa naquele momento, guardada no computador do painel. Dá para ter uma por tipo de culto.",
      "serve": "Montar a cena \"Culto de domingo\" depois da passagem de som e carregar na semana seguinte.",
      "faixa": "Nome até 35 caracteres. Guarda os nomes dos canais e todos os valores que o painel lê da mesa: faders e mutes (canais, Master, AUX, DIGI, FX, DCA), pan, ganho, fase, 48 V, Hi-Z, origem, atraso do canal, gate, compressor do canal, EQ do canal (frequência, ganho, Q), EQ e GEQ da saída, GEQ e liga/desliga do compressor dos AUX, envios (AUX, MAIN, FX), solo, DCA e grupos de mute (liga/desliga e canais) e o modo de mídia. Ao carregar, o painel escreve só o que ele sabe escrever; o que ele apenas lê (corta-graves, atraso da saída, ratio e tempos do compressor da saída, atraso dos AUX) não volta.",
      "cuidado": "Carregar muda quase tudo e pede confirmação (\"Carregar agora\"). Só os faders sobem aos poucos, em cerca de 3 segundos. O resto muda na hora: mutes, ganho, envios para os retornos, EQ, grupos. A cena também guarda o 48 V: os canais cujo 48 V VAI MUDAR passam antes de tudo pela sequência segura (muta o canal, espera 1 segundo, muda o 48 V, espera 3 segundos ao ligar e só reabre o mute se o canal estava aberto), e isso pode levar vários segundos. Canais cujo 48 V não muda não são tocados. Com a mesa desconectada nada é escrito. Se a cena LIGA o 48 V em algum canal onde hoje está desligado, o painel NÃO aplica nada e abre um aviso com os canais: só marque \"Confirmo que são condensador\" e toque em \"Carregar mesmo assim\" se TODOS são microfones condensador (dinâmico ou de fita pode ser danificado). Para ligar 48 V o perfil precisa da permissão de pré-amp nesses canais; sem ela a cena não carrega. Desligar o 48 V não pede confirmação. O PRE/POS dos envios fica como a mesa já está. Excluir não pode ser desfeito. Salvar exige que a mesa já tenha sido lida por completo. Cenas gravadas no app original (menu SCENE) são outra coisa. O painel não traz cenas de exemplo: só as que você salvar.",
      "painel": "O painel controla",
      "tela": "Cenas; botão \"Cena:\" no topo do Mixer",
      "busca": "mute group grupo mute silenciar vários"
    },
    {
      "id": "phantom-group",
      "cat": "grupos",
      "nome": "Grupos de 48 V (PHANTOM GROUP)",
      "o_que_e": "Copia os ajustes de um canal e cola em outro.",
      "serve": "Ligar o 48 V de todos os microfones de condensador de uma só vez.",
      "faixa": "No painel: \"Copiar ajustes\" e \"Colar ajustes\" na tela do canal. Copia: ganho, pan, fase, atraso, gate (liga/desliga e limiar), compressor (liga/desliga, limiar, ratio, ataque, liberação e ganho), corta-graves e as 5 bandas do EQ (frequência, ganho, Q). Não copia: fader, mute, solo, envios, 48 V, Hi-Z, origem, grupos nem o nome. A cópia fica só na tela aberta e some ao recarregar.",
      "cuidado": "Colar sobrescreve o canal de destino, inclusive o ganho de entrada: confira o medidor depois. O corta-graves não é colado, porque o painel não escreve nele. Só quem tem permissão de EQ, de compressor/gate e de pré-amp vê os botões. O menu COPY do app original é uma função separada.",
      "painel": "O painel controla",
      "tela": "Tela do canal, aba Envios e Grupos",
      "busca": "phantom group 48v grupo"
    },
    {
      "id": "cenas",
      "cat": "grupos",
      "nome": "Cenas",
      "o_que_e": "Uma cena guarda a posição de todos os faders, mutes, pans e envios. Dá para ter uma por tipo de culto.",
      "serve": "Montar a cena \"Culto de domingo\" depois da passagem de som e carregar na semana seguinte.",
      "faixa": "Nome até 35 caracteres. Ao carregar, os faders sobem aos poucos em cerca de 3 segundos. O painel guarda as cenas.",
      "cuidado": "Carregar uma cena muda tudo e pede confirmação; se ela liga o 48 V, pede também a confirmação de condensador. Excluir não pode ser desfeito. Guarda faders, mutes, pans e envios; se guarda EQ e dinâmica: não informado. Cenas gravadas no app original (menu SCENE) são outra coisa.",
      "painel": "O painel controla",
      "tela": "Cenas",
      "busca": "cena preset salvar carregar excluir culto"
    },
    {
      "id": "copy-paste",
      "cat": "grupos",
      "nome": "COPY / PASTE (copiar e colar ajustes)",
      "o_que_e": "Entrada de som vinda de Bluetooth, USB (pendrive) ou coaxial. É um canal estéreo (L e R) que mexe junto.",
      "serve": "Dois microfones iguais: ajuste um e copie para o outro.",
      "faixa": "Fader 0 a 1300 (dB = (valor − 1200) / 10). Mute 0 = mutado. DIGI L e R andam juntos no painel. Não tem ganho. Só quem tem permissão de Master vê esta tela.",
      "cuidado": "Colar sobrescreve o canal de destino. O menu COPY da mesa original é uma função separada, só no app.",
      "painel": "O painel controla em parte",
      "tela": "Tela do canal, aba Envios e Grupos",
      "busca": "copy paste copiar colar"
    },
    {
      "id": "scene-app",
      "cat": "grupos",
      "nome": "SCENE no app original",
      "o_que_e": "No app original, o menu SCENE grava cenas na memória da própria mesa.",
      "serve": "Guardar o som do culto dentro da mesa.",
      "faixa": "Número de cenas da mesa: não informado.",
      "cuidado": "Gravar por cima de uma cena apaga a anterior. O painel não mexe nisso de propósito.",
      "painel": "Só no app original da mesa",
      "tela": "App original (menu SCENE)",
      "busca": "scene cena memória mesa"
    },
    {
      "id": "digi",
      "cat": "midia",
      "nome": "DIGI (entrada digital estéreo)",
      "o_que_e": "Toca arquivos de áudio de um pendrive ligado à mesa. O painel tem tocar/pausar, anterior, próxima, repetir, atualizar a lista, subir de pasta e página acima/abaixo.",
      "serve": "Tocar música de fundo antes do culto pelo celular.",
      "faixa": "Formatos aceitos: não informado. Escolher uma música direto na lista pelo painel: não confirmado.",
      "cuidado": "Só quem tem permissão de Master controla a mídia. O player pode estar em uso por outro aparelho (a mesa tem uma trava). Se o fader do DIGI estiver baixo, a música toca mas ninguém ouve. Os comandos de mídia não estão descritos no PROTOCOLO.md, só no código: teste com cuidado.",
      "painel": "O painel controla",
      "tela": "DIGI e FX",
      "busca": "bluetooth usb coaxial digital música celular"
    },
    {
      "id": "fx-retorno",
      "cat": "midia",
      "nome": "Faixa FX 1 e FX 2",
      "o_que_e": "Grava a saída principal L/R em um pendrive.",
      "serve": "Subir um pouco o reverb no retorno do cantor.",
      "faixa": "O painel mostra \"depois do fader\", WAV 24 bits / 48 kHz e a pasta /USB/GRAVACOES/. Esses dados vêm do próprio painel e não foram conferidos na mesa: não informado. Botões: iniciar e parar a gravação estéreo.",
      "cuidado": "Precisa de pendrive. Pare a gravação antes de retirar o pendrive. As barras do Gravador agora se chamam \"DIGI L\" e \"DIGI R\": mostram o nível da entrada DIGI e não o da saída principal (o medidor da saída ainda não foi decifrado): não use para saber se a gravação está com bom nível. Espaço livre do pendrive: não informado.",
      "painel": "O painel controla",
      "tela": "DIGI e FX",
      "busca": "efeito retorno fx"
    },
    {
      "id": "player-usb",
      "cat": "midia",
      "nome": "Player USB (reprodutor de pendrive)",
      "o_que_e": "Recebe áudio sem fio do celular e toca pela mesa. Não serve para controlar a mesa.",
      "serve": "Tocar uma faixa de acompanhamento.",
      "faixa": "Visto na mesa: com música do Bluetooth, o medidor do DIGI reagiu, então o som chega pela entrada DIGI. O painel cita o nome AXIOS-24S-BT, Bluetooth 5.0, codecs AAC / aptX / SBC mas isso não foi conferido na mesa. O painel não informa mais os números de canal (antes citava \"canais 21 e 22\" e \"23 e 24\", que não batem com o teste): não informado.",
      "cuidado": "Se outro celular conectar sem querer, a música sai nas caixas. Desconecte quando acabar. Quem comanda tocar e pausar é o celular.",
      "painel": "O painel só mostra (leitura)",
      "tela": "Mídia > Player USB",
      "busca": "pendrive mp3 tocar player usb"
    },
    {
      "id": "gravador",
      "cat": "midia",
      "nome": "Gravador estéreo (RECORD)",
      "o_que_e": "Grava a saída principal L/R (depois do fader) em um pendrive. Formato: WAV 24 bits / 48 kHz.",
      "serve": "Gravar o culto para quem não veio.",
      "faixa": "O painel cita 48,0 kHz, 24 bits e \"canais 23 e 24\", mas isso não foi conferido na mesa: confirmar.",
      "cuidado": "Não ligue saída analógica nessa entrada. Quem comanda tocar e pausar é o aparelho ligado ao cabo.",
      "painel": "O painel só mostra (leitura)",
      "tela": "Mídia > Gravador Estéreo",
      "busca": "gravar record wav pendrive"
    },
    {
      "id": "bluetooth",
      "cat": "midia",
      "nome": "Bluetooth (receptor)",
      "o_que_e": "A barra ao lado do fader que mostra quanto de som está entrando no canal. Verde = normal; amarelo = perto do limite; vermelho = estourando. Há um traço branco de pico que fica 2 segundos.",
      "serve": "Ajustar o ganho: o medidor deve ficar na zona verde nos picos.",
      "faixa": "Escala aproximada de −30 a +14 dB. Cálculo: dB ≈ byte − 252 (sem sinal = 181), com erro de cerca de ±2 dB. Validado só de −30 a cerca de −11 dB. Acima de −11 dB a escala é estimada (extrapolada). A cor muda por posição na barra: verde até cerca de 70% (perto de 0 dB), amarelo até 90% e vermelho acima. O medidor do canal mostra a entrada, antes do fader.",
      "cuidado": "Se outro celular conectar sem querer, a música sai nas caixas. Desconecte quando acabar.",
      "painel": "O painel só mostra (leitura)",
      "tela": "Mídia > Bluetooth",
      "busca": "bluetooth celular pareamento sem fio"
    },
    {
      "id": "coaxial",
      "cat": "midia",
      "nome": "Coaxial S/PDIF",
      "o_que_e": "Luz que acende quando o sinal chega ao topo da escala. No painel é o quadradinho vermelho no alto do medidor e fica aceso por 2 segundos.",
      "serve": "Ligar um CD player ou outro aparelho com saída digital coaxial.",
      "faixa": "Acende quando a barra chega ao topo da escala.",
      "cuidado": "Um clip rápido pode passar sem ouvir; clip constante é problema. Como a escala acima de −11 dB é estimada, confie também nos ouvidos.",
      "painel": "O painel só mostra (leitura)",
      "tela": "Mídia > Coaxial S/PDIF",
      "busca": "coaxial spdif rca digital"
    },
    {
      "id": "medidor",
      "cat": "medidores",
      "nome": "Medidor de nível",
      "o_que_e": "A barra ao lado do fader que mostra quanto de som está entrando no canal. Verde = bom; amarelo = perto do limite; vermelho = estourando.",
      "serve": "Ajustar o ganho: o medidor deve ficar na zona verde nos picos.",
      "faixa": "Escala aproximada de −30 a +14 dB. Cálculo: dB ≈ byte − 252, com erro de cerca de ±2 dB. Validado só de −30 a cerca de −11 dB. Acima de −11 dB a escala é estimada (extrapolada). O medidor do canal mostra a entrada, antes do fader.",
      "cuidado": "Não é um medidor de laboratório: serve para comparar, não para medir exato. Para sinal fraco ou muito forte confie nos ouvidos e no clip.",
      "painel": "O painel controla",
      "tela": "Mixer; tela do canal; Mídia",
      "busca": "vu nível barra pico db"
    },
    {
      "id": "clip",
      "cat": "medidores",
      "nome": "Clip (estourou)",
      "o_que_e": "No app original, define o endereço (IP) da mesa na rede e as opções de Wi-Fi e cabo (LAN).",
      "serve": "Se piscar, abaixe o ganho do canal.",
      "faixa": "A mesa aceitou IP fixo 192.168.1.1 no cabo (tela NETWORK > LAN, sem DHCP); a etiqueta da mesa também indica 192.168.1.1. Pelo Wi-Fi da própria mesa (rede AXIOS24S) o endereço é 172.14.45.1. O painel fala com a mesa na porta 8088. Outras opções: não informado.",
      "cuidado": "PERIGO: mudar a rede pode fazer a mesa sumir do painel, e talvez só dê para corrigir na tela da própria mesa (não testado). Deixe como está. No painel, \"Conectar à mesa\" (só Administrador) só muda o endereço que o painel usa, não muda a mesa.",
      "painel": "O painel controla",
      "tela": "App original; Sistema > Conectar à mesa",
      "busca": "clip estourar distorcer vermelho"
    },
    {
      "id": "signal",
      "cat": "medidores",
      "nome": "SIGNAL (gerador de sinal)",
      "o_que_e": "No app original, a mesa pode gerar um tom de teste (ruído ou senoide).",
      "serve": "Testar as caixas sem microfone.",
      "faixa": "Escreve dezenas de parâmetros de uma vez (mais de 100 só no GEQ), voltando tudo ao padrão de fábrica.",
      "cuidado": "PERIGO: volta faders, EQs, compressores, GEQ e roteamento ao padrão e apaga o ajuste do culto. O painel NÃO tem esse botão: o \"Restaurar ajustes de fábrica\" foi escondido porque ainda não faz nada. No app original, só use com o técnico e depois de salvar uma cena.",
      "painel": "Só no app original da mesa",
      "tela": "App original (menu SIGNAL)",
      "busca": "gerador tom teste ruído"
    },
    {
      "id": "network",
      "cat": "sistema",
      "nome": "SYSTEM: NETWORK (rede)",
      "o_que_e": "No app original, define o IP da mesa na rede e as opções de Wi-Fi/cabo (LAN).",
      "serve": "Só se mudar o roteador.",
      "faixa": "Liga ou desliga. O painel não tem esse controle: o interruptor \"Bloquear a tela da mesa\" foi escondido porque não funcionava.",
      "cuidado": "Mudar a rede pode fazer a mesa sumir do painel. Deixe como está. No painel, \"Conectar à mesa\" só muda o endereço que o painel usa.",
      "painel": "Só no app original da mesa",
      "tela": "App original; Sistema > Conectar à mesa",
      "busca": "rede ip lan wi-fi network"
    },
    {
      "id": "conectar-mesa",
      "cat": "sistema",
      "nome": "Conectar à mesa (endereço no painel)",
      "o_que_e": "A janela onde o Administrador diz ao painel qual é o endereço da mesa. Tem os botões \"Procurar na rede\", \"Testar\" e \"Usar esta mesa\".",
      "serve": "Só na primeira vez ou quando o endereço da mesa mudar.",
      "faixa": "O endereço de fábrica que o painel usa é 192.168.1.1. O teste mostra o modelo e o firmware da mesa.",
      "cuidado": "Só o Administrador abre. Nada aqui muda a mesa. Feche o app original antes de testar, porque a mesa aceita só um controle por vez.",
      "painel": "O painel controla",
      "tela": "Sistema > Conectar à mesa; aviso \"Sem conexão com a mesa\" > Mudar endereço",
      "busca": "conectar endereço ip procurar testar usar esta mesa"
    },
    {
      "id": "sem-conexao",
      "cat": "sistema",
      "nome": "Aviso \"Sem conexão com a mesa\"",
      "o_que_e": "Tela que cobre o painel quando ele perde a mesa. O painel tenta reconectar sozinho e trava os controles para não mandar comando sem resposta.",
      "serve": "Saber que o som continua tocando e que nenhum canal foi mutado na mesa.",
      "faixa": "Botões: \"Tentar agora\", \"Mudar endereço\" e \"Entrar em Modo Demonstração\". Lista \"Verifique nesta ordem\": mesa ligada, cabo de rede firme, outro aparelho controlando a mesa, endereço mudou.",
      "cuidado": "Em primeiro lugar, veja se o app original está aberto em algum aparelho. Enquanto o painel está sem a mesa, ele não controla nada.",
      "painel": "O painel controla",
      "tela": "App original; Sistema > Idioma e versão (só mostra \"Português do Brasil\")",
      "busca": "sem conexão desconectada reconectar mesa caiu"
    },
    {
      "id": "um-controle",
      "cat": "sistema",
      "nome": "Só um controle por vez na mesa",
      "o_que_e": "A mesa aceita uma só conexão de controle. O servidor do painel é essa conexão. Os celulares e tablets falam com o painel, não direto com a mesa.",
      "serve": "Vários aparelhos podem usar o painel ao mesmo tempo. Quem não pode estar junto é o app original da mesa (celular, navegador em 192.168.1.1 ou programa do computador).",
      "faixa": "Firmware citado pelo painel: 25.09.12. A pasta de atualização traz a versão 26.09.03; como instalar: não informado. O teste em Sistema > Conectar à mesa mostra o modelo e o firmware.",
      "cuidado": "PERIGO: com o app original e o painel abertos juntos, a mesa pode derrubar um dos dois no meio do culto. Para trocar de um para o outro, feche um antes de abrir o outro.",
      "painel": "O painel só mostra (leitura)",
      "tela": "App original; Sistema > Conectar à mesa (Testar)",
      "busca": "um cliente derruba app original dois aparelhos simultâneos"
    },
    {
      "id": "reset",
      "cat": "sistema",
      "nome": "SYSTEM: RESET",
      "o_que_e": "Volta a mesa aos ajustes de fábrica.",
      "serve": "Quase nunca. Só quando um técnico pede.",
      "faixa": "Escreve dezenas de parâmetros de uma vez (mais de 100 só no GEQ).",
      "cuidado": "PERIGO: mexer pode desfazer o patch e mudar o roteamento: o som some ou vai para o canal errado. A única volta conhecida é o RESET, que apaga muita coisa. O painel não mapeia isso. Só o técnico deve mexer.",
      "painel": "Só no app original da mesa",
      "tela": "App original (SYSTEM > RESET)",
      "busca": "reset fábrica apagar restaurar"
    },
    {
      "id": "lock",
      "cat": "sistema",
      "nome": "SYSTEM: LOCK (travar a tela)",
      "o_que_e": "Trava a tela da mesa para evitar toques acidentais.",
      "serve": "Deixar a mesa fixa durante o culto.",
      "faixa": "Liga ou desliga. No painel o botão de bloquear aparece desligado e não faz nada por enquanto.",
      "cuidado": "PERIGO: mexer pode desfazer o patch: o som some ou vai para a caixa errada. A única volta conhecida é o RESET, que apaga muita coisa. O painel não mapeia isso. Só o técnico deve mexer.",
      "painel": "Só no app original da mesa",
      "tela": "App original (SYSTEM > LOCK)",
      "busca": "travar bloquear tela"
    },
    {
      "id": "fones",
      "cat": "sistema",
      "nome": "SYSTEM: PHONES (fones PRE / POST)",
      "o_que_e": "Escolhe, por canal, se o fone ouve o canal antes (PRE) ou depois (POST) do fader. De fábrica tudo está em POST. O fone segue o solo.",
      "serve": "Operador ouvir um canal baixo no fone mesmo com o fader lá embaixo.",
      "faixa": "PRE ou POST por fonte (CH1 a 24, DIGI, FX, AUX, MAIN). Qual valor é PRE/POST nos IDs: não confirmado.",
      "cuidado": "Se mudar para PRE, o fone não acompanha o fader, e você pode achar que tem som onde não tem.",
      "painel": "Só no app original da mesa",
      "tela": "App original (SYSTEM > PHONES)",
      "busca": "fone headphone pre post monitor"
    },
    {
      "id": "idioma",
      "cat": "sistema",
      "nome": "SYSTEM: LANGUAGE (idioma)",
      "o_que_e": "Idioma do app original da mesa.",
      "serve": "Mudar o menu para o idioma que você entende.",
      "faixa": "Só o Administrador liga (Sistema > Modo Demonstração). Para sair: \"Conectar à mesa real\".",
      "cuidado": "Mudar não altera o som. O painel fica sempre em português do Brasil.",
      "painel": "Só no app original da mesa",
      "tela": "App original; Sistema > Idioma e versão",
      "busca": "idioma language português"
    },
    {
      "id": "versao",
      "cat": "sistema",
      "nome": "SYSTEM: VERSION (versão)",
      "o_que_e": "Mostra a versão do firmware da mesa.",
      "serve": "Informar ao técnico quando pedir suporte.",
      "faixa": "Firmware citado na ajuda: 25.09.12. A pasta de atualização traz a versão 26.09.03; como instalar: não informado.",
      "cuidado": "Compartilhar essa senha deixa qualquer um mexer em tudo. Guarde-a. O único Administrador não pode ser apagado nem rebaixado.",
      "painel": "Só no app original da mesa",
      "tela": "App original; Ajuda > Problemas comuns",
      "busca": "versão firmware atualização"
    },
    {
      "id": "mapa-entrada",
      "cat": "sistema",
      "nome": "SYSTEM: INPUT (mapeamento de entrada / patch)",
      "o_que_e": "Faz o culto inteiro: canais, Master, retornos, EQ, ganho e 48 V, compressor e gate, grupos, cenas e Mídia. Não mexe em usuários nem em perfis.",
      "serve": "Trocar qual entrada física é o canal do pastor sem trocar o cabo.",
      "faixa": "Permissões do padrão; o Administrador pode mudar em Perfis de acesso.",
      "cuidado": "Pode mudar ganho, 48 V, EQ e cenas. Não dê a quem está aprendendo.",
      "painel": "Só no app original da mesa",
      "tela": "App original (SYSTEM > INPUT)",
      "busca": "input patch mapeamento roteamento entrada"
    },
    {
      "id": "mapa-saida",
      "cat": "sistema",
      "nome": "SYSTEM: OUTPUT (mapeamento de saída / patch)",
      "o_que_e": "Só sobe e desce volume e muta os canais. Não vê pan, atraso, envios, retornos, Master, EQ, compressor e gate, ganho, fase, 48 V, grupos, cenas, Mídia, DIGI e FX nem configurações. O que o perfil não pode fazer nem aparece na tela. Na lista de perfis do painel esse perfil se chama \"Voluntário\".",
      "serve": "Trocar qual saída alimenta qual retorno.",
      "faixa": "Padrão atual: só fader e mute dos 24 canais. Sem retornos AUX, sem envios, sem pan nem atraso, sem Master, sem Silenciar tudo e sem carregar cena. O Administrador pode liberar mais coisas, inclusive a opção \"Ajustes do canal: pan, atraso e nomes\" (pan, atraso do canal e envios MAIN/FX). Os envios para os AUX seguem a permissão de Retornos (é assim que o Músico mexe no próprio retorno).",
      "cuidado": "Pan, atraso, envios e Retorno 1 não aparecem para este perfil, e o servidor também recusa. Usuários já criados com o padrão do perfil seguem o padrão novo; quem tinha ajuste individual fica como estava (sem pan nem atraso). Se o Administrador já salvou este perfil em Perfis de acesso, vale o que ele salvou.",
      "painel": "Só no app original da mesa",
      "tela": "Sistema > Perfis de acesso",
      "busca": "output patch mapeamento saída aux"
    },
    {
      "id": "tema",
      "cat": "sistema",
      "nome": "Tema visual",
      "o_que_e": "Só mexe no próprio retorno (um AUX). Não vê os canais nem o Mixer.",
      "serve": "Sala escura: Palco. Sol: Claro.",
      "faixa": "Padrão: só o AUX 1. O Administrador escolhe outro AUX (ou vários) por usuário.",
      "cuidado": "Não consegue mexer no som da igreja.",
      "painel": "O painel controla",
      "tela": "Sistema > Tema Visual da Mesa",
      "busca": "tema cor escuro claro contraste"
    },
    {
      "id": "demo",
      "cat": "sistema",
      "nome": "Modo Demonstração (mesa virtual)",
      "o_que_e": "Simula uma mesa para treinar sem mexer no som real.",
      "serve": "Voluntário novo treina aqui antes do culto.",
      "faixa": "Sem nenhum controle. Os faders e mutes ficam visíveis, mas travados.",
      "cuidado": "Em demonstração nada sai nas caixas. Lembre de desligar antes do culto.",
      "painel": "O painel controla",
      "tela": "Sistema",
      "busca": "demonstração treino simulador"
    },
    {
      "id": "modo-emergencia",
      "cat": "sistema",
      "nome": "Modo emergência (sem PC)",
      "o_que_e": "Uma página única (emergencia.html) que o celular guarda e abre sozinha, sem o PC. Ela fala direto com a mesa (ws://192.168.1.1:8088) e mostra só o essencial: fader e mute dos 24 canais (4 por página), Mutar tudo e Desfazer, retornos AUX 1 a 8 (volume geral, mute e envio de cada canal) e Master L/R. Tudo em dB.",
      "serve": "Culto ou ensaio com o PC desligado ou travado. Um ajuste rápido de volume, mute ou retorno.",
      "faixa": "Fader: −∞ a +10 dB (valor − 1200) / 10. Mute: 0 = MUTADO. Envio ao AUX: −∞ a 0 dB, e o PRE (antes do fader) é preservado. Endereço da mesa editável (padrão 192.168.1.1, porta 8088). Não tem medidores, 48 V, EQ, cenas nem preamp: para isso, use o painel do PC.",
      "cuidado": "PERIGO: a mesa aceita só um controle por vez. Feche o app original e o painel do PC antes de abrir a página. A página só libera os controles depois de LER a mesa (\"Lendo a mesa...\") e nunca escreve ao conectar. Guarde o arquivo no celular com Sistema > Modo emergência no celular > Baixar página: sem o PC não dá para baixar, e \"Adicionar à tela inicial\" não funciona offline em endereço http. Teste uma vez antes do culto.",
      "painel": "O painel controla em parte",
      "tela": "Sistema > Modo emergência no celular (Baixar página); no celular, o arquivo modo-emergencia-mesa.html",
      "busca": "modo emergência emergencia sem pc desligado celular offline pagina baixar direto mesa um aparelho"
    },
    {
      "id": "perfil-admin",
      "cat": "acesso",
      "nome": "Perfil: Administrador",
      "o_que_e": "Acesso total, inclusive a usuários, perfis e configurações da mesa.",
      "serve": "Quem cuida do painel (responsável técnico).",
      "faixa": "Fixo: não dá para reduzir.",
      "cuidado": "Compartilhar essa senha deixa qualquer um mexer em tudo. Guarde-a.",
      "painel": "O painel controla",
      "tela": "Sistema > Perfis de acesso",
      "busca": "administrador admin total"
    },
    {
      "id": "perfil-operador",
      "cat": "acesso",
      "nome": "Perfil: Operador",
      "o_que_e": "Cria pessoas com usuário, senha e PIN, escolhe o perfil e quais canais e retornos cada uma pode mexer.",
      "serve": "O técnico de som do dia.",
      "faixa": "PIN de 4 a 6 dígitos. Canais 1 a 24 e AUX 1 a 8. Cada pessoa precisa de ao menos senha ou PIN.",
      "cuidado": "Pode mudar ganho, EQ e cenas. Não dê a quem está aprendendo.",
      "painel": "O painel controla",
      "tela": "Sistema > Perfis de acesso",
      "busca": "operador mixa culto técnico"
    },
    {
      "id": "perfil-voluntario",
      "cat": "acesso",
      "nome": "Perfil: Voluntário",
      "o_que_e": "Lista quem está usando o painel agora: nome, perfil, endereço de rede, tela e desde quando. Não mostra senhas.",
      "serve": "Pessoa que está aprendendo ou ajuda só no volume.",
      "faixa": "Só o Administrador. Mostra \"X de 15 aparelhos em uso agora\"; esse 15 veio da promessa do fabricante e não foi confirmado na mesa.",
      "cuidado": "O que derruba a mesa é outro controle ligado direto a ela (o app original), não mais um celular no painel. Veja a entrada \"Só um controle por vez na mesa\". Feche abas e celulares que não são necessários.",
      "painel": "O painel controla",
      "tela": "Sistema > Perfis de acesso",
      "busca": "voluntário básico iniciante"
    },
    {
      "id": "perfil-musico",
      "cat": "acesso",
      "nome": "Perfil: Músico",
      "o_que_e": "Botão vermelho no topo do Mixer que muta todos os canais de uma vez. Pede confirmação. Os faders ficam onde estão.",
      "serve": "O baterista ajustando o fone dele pelo celular.",
      "faixa": "Muta as 24 entradas e também o Master L e R. Para voltar, use o botão \"Desmutar\": cada mute volta ao que era antes (quem já estava mutado continua mutado).",
      "cuidado": "Muta de verdade e tudo some até desmutar. Só quem tem permissão de grupos de mute vê os botões; o Voluntário padrão não vê.",
      "painel": "O painel controla",
      "tela": "Sistema > Perfis de acesso",
      "busca": "músico retorno individual fone aux"
    },
    {
      "id": "perfil-leitura",
      "cat": "acesso",
      "nome": "Perfil: Leitura",
      "o_que_e": "Só olha: faders e mutes visíveis, sem poder mexer. Abre no Mixer.",
      "serve": "Pastor ou liderança que só quer acompanhar.",
      "faixa": "Sem nenhum controle.",
      "cuidado": "Nenhum risco para o som.",
      "painel": "O painel controla",
      "tela": "Sistema > Perfis de acesso",
      "busca": "somente leitura ver apenas visualizar"
    },
    {
      "id": "perfis-editar",
      "cat": "acesso",
      "nome": "Perfis de acesso (editar)",
      "o_que_e": "Tela do Administrador onde cada perfil pode ter mais ou menos permissões: Master, EQ do canal, compressor e gate, ganho/fase/48 V/Hi-Z, ajustes do canal (pan, atraso e nomes), grupos de mute, carregar cena, salvar cena, e quais canais (1 a 24) e retornos (AUX 1 a 8). Tem \"Salvar\", \"Restaurar padrão\" e \"Ver como este perfil\".",
      "serve": "Liberar para o Operador do dia só o que ele precisa, ou conferir o que o Voluntário enxerga.",
      "faixa": "O perfil Administrador é fixo. Quem tem permissões próprias (diferentes do padrão do perfil) não segue a mudança do perfil.",
      "cuidado": "\"Ver como este perfil\" só muda a tela: os comandos seguem como Administrador. A tela dos aparelhos já abertos só se ajusta ao recarregar ou entrar de novo.",
      "painel": "O painel controla",
      "tela": "Sistema > Perfis de acesso",
      "busca": "perfis permissões editar ver como administrador"
    },
    {
      "id": "gestao-usuarios",
      "cat": "acesso",
      "nome": "Gestão de usuários",
      "o_que_e": "Cria pessoas com login, senha e PIN, escolhe o perfil e quais canais e retornos cada uma pode mexer.",
      "serve": "Criar o usuário de cada músico com acesso só ao AUX dele.",
      "faixa": "PIN de 4 a 6 dígitos. Canais 1 a 24 e AUX 1 a 8.",
      "cuidado": "Guarde as senhas. Só o administrador abre esta tela.",
      "painel": "O painel controla",
      "tela": "Sistema > Gestão de Usuários",
      "busca": "usuários senha pin login"
    },
    {
      "id": "login",
      "cat": "acesso",
      "nome": "Entrar no painel (usuário, senha ou PIN)",
      "o_que_e": "A primeira tela do painel. Tem duas abas: \"Usuário & Senha\" e \"PIN Rápido\". Há \"Lembrar de mim\" para aparelhos de uso diário.",
      "serve": "Cada pessoa entra com o seu perfil e só vê o que pode usar.",
      "faixa": "Sessão normal: 12 horas. Com \"Lembrar de mim\": 30 dias. Depois de 5 erros seguidos o aparelho fica bloqueado por 60 segundos. Para sair: Sistema > Encerrar sessão (Sair).",
      "cuidado": "Não deixe o celular da igreja logado com o perfil de Administrador. A senha inicial do Administrador aparece na janela preta do servidor, na primeira vez.",
      "painel": "O painel controla",
      "tela": "Tela de entrada; Sistema > Encerrar sessão",
      "busca": "login entrar senha pin sair lembrar de mim bloqueio"
    },
    {
      "id": "aparelhos",
      "cat": "acesso",
      "nome": "Aparelhos conectados",
      "o_que_e": "Lista quem está usando o painel agora: nome, perfil, endereço de rede e tela. Não mostra senhas.",
      "serve": "Descobrir se alguém está mexendo no mesmo canal que você.",
      "faixa": "Só o administrador.",
      "cuidado": "Se dois aparelhos escrevem ao mesmo tempo a conexão pode cair (já aconteceu em teste). Limite de aparelhos: a confirmar. Feche abas e celulares que não são necessários.",
      "painel": "O painel controla",
      "tela": "Sistema > Aparelhos conectados",
      "busca": "conectados clientes celulares dispositivos"
    },
    {
      "id": "silenciar-tudo",
      "cat": "acesso",
      "nome": "Silenciar tudo",
      "o_que_e": "Botão vermelho no topo que muta todos os canais de uma vez. Pede confirmação. Os faders ficam onde estão.",
      "serve": "Emergência (microfonia forte ou barulho): um toque e o som para.",
      "faixa": "Muta as 24 entradas. Para voltar, use Desmutar tudo.",
      "cuidado": "Muta de verdade e tudo some até desmutar. Só quem tem permissão de grupos de mute vê o botão.",
      "painel": "O painel controla",
      "tela": "Barra superior",
      "busca": "silenciar tudo mute geral emergência pânico"
    },
    {
      "id": "presets-canal",
      "cat": "eq",
      "nome": "Presets do canal (EQ, gate e compressor prontos)",
      "o_que_e": "Ajustes prontos para um tipo de som (voz masculina, pregação, violão, bumbo…). Um preset troca o EQ de 5 bandas, o gate e o compressor do canal de uma vez.",
      "serve": "Ter um bom ponto de partida em poucos toques, em vez de ajustar banda por banda. Depois você afina ouvindo.",
      "faixa": "O EQ muda até ±12 dB por banda; os presets de fábrica usam no máximo ±5 dB. Há 13 presets de fábrica e você pode salvar os seus (até 200).",
      "cuidado": "Aplicar pede confirmação e depois oferece Desfazer, que volta o canal exatamente ao que era. Um preset NUNCA muda volume, ganho, pan, mute, 48 V nem envios. O corta-graves (HPF) o painel não consegue mudar: o preset só sugere o valor, e você ajusta na mesa. Se o painel ainda não leu o EQ e a dinâmica do canal, não há como desfazer.",
      "painel": "O painel controla",
      "tela": "Tela do canal, cartão Presets (só para quem pode mexer em EQ e dinâmica)",
      "busca": "preset presets voz pregacao violao bumbo caixa eq gate compressor salvar exportar importar desfazer"
    },
    {
      "id": "monitor-pessoal",
      "cat": "acesso",
      "nome": "Músicos no celular (o músico ajusta o próprio retorno)",
      "o_que_e": "Cada músico abre o painel no celular e controla só o próprio retorno (o AUX dele), sem precisar de conta nem de ajuda para ouvir mais de si.",
      "serve": "O operador fica livre no Mixer enquanto cada músico acerta a própria mix. O músico não consegue mexer nos outros retornos nem no som da igreja.",
      "faixa": "O código tem 4 números e troca quando o operador quiser. Um pedido sem resposta vale 5 minutos; o acesso aprovado vale 12 horas. Cada aparelho tem 5 tentativas de código por minuto.",
      "cuidado": "Quem aprova é o operador (ou o administrador): ele escolhe o AUX do músico e pode encerrar o acesso a qualquer hora, e o celular do músico sai na hora. Dois músicos no mesmo AUX mexem na mesma mix (o painel avisa). Se o painel for reiniciado, os músicos precisam pedir de novo.",
      "painel": "O painel controla",
      "tela": "Retornos, botão Músicos no celular (operador); tela de entrada, Sou músico (músico)",
      "busca": "musicos no celular monitor pessoal musico retorno fone aux codigo aprovar pedir acesso celular in-ear"
    },
    {
      "id": "procurar-mesa",
      "cat": "sistema",
      "nome": "Procurar a mesa na rede (sem digitar o endereço)",
      "o_que_e": "Um botão que acha a mesa sozinho na rede da igreja e permite usá-la com um toque, sem saber o endereço dela.",
      "serve": "Quando a rede mudou ou ninguém lembra o endereço da mesa (cabo de rede 192.168.1.1; Wi-Fi da própria mesa 172.14.45.1).",
      "faixa": "A busca leva de 3 a 20 segundos e só olha a rede local deste computador.",
      "cuidado": "Só o Administrador usa. A busca não atrapalha quem já está usando a mesa e não troca nada sozinha: você escolhe. \"Mesa AXIOS24S confirmada\" é segura de usar; \"não deu para confirmar\" só preenche o endereço para você conferir. Se não achar, veja se a mesa está ligada, se o cabo está no lugar ou se este computador está no Wi-Fi AXIOS24S.",
      "painel": "O painel controla",
      "tela": "Sistema > Conectar à mesa > Procurar a mesa na rede",
      "busca": "procurar mesa rede achar ip endereco conectar descoberta automatica wifi cabo"
    },
    {
      "id": "faixas-de-aviso",
      "cat": "sistema",
      "nome": "Faixas de aviso no topo (sem conexão, mesa fora, lendo a mesa)",
      "o_que_e": "Mensagens no alto da tela que dizem por que os controles estão travados: o celular perdeu o painel, o painel perdeu a mesa, ou a mesa ainda está sendo lida.",
      "serve": "Evitar mexer num fader achando que está mandando para a mesa quando o comando não vai chegar.",
      "faixa": "\"Sem conexão com o painel\": o aparelho perdeu o Wi-Fi ou o computador do painel desligou; ele tenta de novo sozinho e há o botão Tentar agora. \"A mesa não está respondendo\": o painel está no ar, mas a mesa não.",
      "cuidado": "Com a faixa vermelha os controles ficam travados de propósito. Se você tocar assim mesmo, aparece o aviso \"o comando não foi enviado\". Se a sessão acabou, o painel volta para a tela de entrada.",
      "painel": "O painel só mostra (leitura)",
      "tela": "Topo de qualquer tela",
      "busca": "sem conexao painel mesa fora lendo faixa aviso travado tentar agora wifi caiu"
    }
  ]
};

window.DADOS_AJUDA.glossario = {
  "titulo": "Glossário",
  "termos": [
    {
      "nome": "Ganho (gain)",
      "texto": "Quanto a entrada do microfone é amplificada. Se estiver baixo, chia; se estiver alto, distorce. Mede-se em dB."
    },
    {
      "nome": "Fader",
      "texto": "Controle deslizante de volume. Para cima, mais volume."
    },
    {
      "nome": "Bus (barramento)",
      "texto": "Um caminho onde vários canais são somados. O MAIN L/R é um bus, cada AUX também."
    },
    {
      "nome": "AUX",
      "texto": "Saída auxiliar. Normalmente alimenta um retorno de palco ou fone. A mesa tem 8."
    },
    {
      "nome": "PRE / POST (POS)",
      "texto": "PRE = antes do fader do canal; POST = depois. Em PRE o envio não acompanha o fader."
    },
    {
      "nome": "DCA",
      "texto": "Grupo de volume: um fader controla vários canais juntos. A mesa tem 4."
    },
    {
      "nome": "Grupo de mute",
      "texto": "Botão que muta vários canais de uma vez. A mesa tem 4."
    },
    {
      "nome": "Clip",
      "texto": "Sinal alto demais que distorce. No painel é o quadradinho vermelho no alto do medidor."
    },
    {
      "nome": "Feedback / microfonia",
      "texto": "Apito que acontece quando o microfone capta o som das caixas e o repete em ciclo. Para parar: mute ou baixe o volume, afaste o microfone."
    },
    {
      "nome": "dB (decibel)",
      "texto": "Medida de volume. 0 dB é o ponto normal; números negativos são mais baixos. 3 dB já é perceptível; 10 dB parece o dobro de volume."
    },
    {
      "nome": "−∞ (menos infinito)",
      "texto": "Silêncio total do fader."
    },
    {
      "nome": "Mute",
      "texto": "Tira o canal do som. Na mesa, 0 = mutado."
    },
    {
      "nome": "Solo",
      "texto": "Só você ouve aquele canal no fone; o povo não ouve diferença."
    },
    {
      "nome": "Pan",
      "texto": "Esquerda/direita. 0 = todo à esquerda, 100 = centro, 200 = todo à direita."
    },
    {
      "nome": "EQ (equalizador)",
      "texto": "Aumenta ou diminui graves, médios e agudos."
    },
    {
      "nome": "PEQ",
      "texto": "EQ paramétrico: cada banda tem frequência, ganho e Q."
    },
    {
      "nome": "GEQ",
      "texto": "EQ gráfico de 15 faders fixos, usado nas saídas."
    },
    {
      "nome": "Q",
      "texto": "Largura da banda do EQ. Alto = estreito."
    },
    {
      "nome": "HP / LP",
      "texto": "Corta-graves e corta-agudos."
    },
    {
      "nome": "Compressor",
      "texto": "Segura os picos de volume para o som ficar parelho."
    },
    {
      "nome": "Gate",
      "texto": "Fecha o canal quando o som cai, cortando ruído."
    },
    {
      "nome": "Threshold (limiar)",
      "texto": "O nível a partir do qual gate ou compressor começa a agir."
    },
    {
      "nome": "Ratio (razão)",
      "texto": "Quanto o compressor reduz acima do limiar."
    },
    {
      "nome": "Attack / Release",
      "texto": "Tempo para o compressor começar e para soltar."
    },
    {
      "nome": "Phantom / 48 V",
      "texto": "Energia que a mesa manda pelo cabo para microfones condensadores. Perigoso em alguns dinâmicos e de fita."
    },
    {
      "nome": "Hi-Z",
      "texto": "Entrada para instrumento direto (violão, guitarra). Só canais 1 e 2."
    },
    {
      "nome": "Delay (atraso)",
      "texto": "Atrasa o som alguns milésimos de segundo. Serve para alinhar caixas do fundo com as da frente."
    },
    {
      "nome": "Fase",
      "texto": "Inverter a fase (+ / −) ajuda quando dois microfones se cancelam."
    },
    {
      "nome": "Retorno / monitor",
      "texto": "Caixa ou fone virado para o músico, para ele se ouvir."
    },
    {
      "nome": "PA",
      "texto": "As caixas principais da igreja."
    },
    {
      "nome": "MAIN L/R",
      "texto": "Saída principal esquerda e direita."
    },
    {
      "nome": "DIGI",
      "texto": "Entrada digital estéreo (Bluetooth, USB, coaxial)."
    },
    {
      "nome": "FX",
      "texto": "Efeito interno (reverb etc.). A mesa tem FX1 e FX2."
    },
    {
      "nome": "Cena",
      "texto": "Foto dos ajustes do culto para carregar depois."
    },
    {
      "nome": "Patch",
      "texto": "A ligação entre as entradas/saídas físicas e os canais da mesa."
    },
    {
      "nome": "Perfil",
      "texto": "Conjunto de permissões: Administrador, Operador, Voluntário, Músico e Leitura."
    },
    {
      "nome": "IP",
      "texto": "Endereço da mesa na rede. A etiqueta da mesa indica 192.168.1.1 (cabo); pelo Wi-Fi da mesa é 172.14.45.1."
    },
    {
      "nome": "Medidor / VU",
      "texto": "Barra que mostra o nível do som. Erro de cerca de ±2 dB, conferido só até cerca de −11 dB."
    },
    {
      "nome": "Impedância",
      "texto": "Resistência elétrica da entrada. Hi-Z é para instrumento direto."
    },
    {
      "nome": "Condensador / dinâmico",
      "texto": "Tipos de microfone. Condensador precisa de 48 V; dinâmico comum não."
    },
    {
      "nome": "Bypass",
      "texto": "Tirar o EQ do caminho do som sem apagar os ajustes. Na mesa, 0 = bypass ligado (EQ fora)."
    },
    {
      "nome": "Make-up (ganho de saída)",
      "texto": "Volume extra aplicado depois do compressor para compensar o que ele reduziu."
    },
    {
      "nome": "LINK",
      "texto": "Liga dois lados ou dois canais para andarem juntos, como o MAIN L e R."
    },
    {
      "nome": "Master",
      "texto": "O volume geral da saída principal."
    },
    {
      "nome": "Banco de canais",
      "texto": "Grupo de canais mostrado de cada vez no Mixer: 1–8, 9–16 e 17–24 (no celular, de 4 em 4)."
    },
    {
      "nome": "Firmware",
      "texto": "O programa que roda dentro da mesa. Atualizar é coisa de técnico."
    }
  ]
};

window.DADOS_AJUDA.passos = {
  "titulo": "Passo a passo",
  "tarefas": [
    {
      "id": "subir-pastor",
      "titulo": "Subir o microfone do pastor",
      "intro": "Quando o pastor fala baixo e não dá para ouvir no fundo.",
      "passos": [
        "No Mixer, ache a faixa do pastor (por exemplo \"Voz Pastor\").",
        "Peça para ele falar. Olhe o medidor ao lado do fader: tem que passar pelo verde nas frases mais fortes.",
        "Suba o fader devagar. 0 dB é o ponto normal.",
        "Se o medidor fica quase parado mesmo com o fader alto, mute o microfone, toque no canal e suba o Ganho aos poucos. Se o seu perfil não mostra o Ganho, peça ao técnico.",
        "Se começar um apito, baixe o fader na hora (veja \"O que fazer se der microfonia\")."
      ],
      "aviso": "Nunca suba o fader até o topo (+10 dB). Suba aos poucos."
    },
    {
      "id": "mutar-canal",
      "titulo": "Mutar um canal",
      "intro": "Tirar um microfone do som sem mexer no fader.",
      "passos": [
        "No Mixer, ache a faixa do canal.",
        "Toque no botão M. Ele fica vermelho quando o canal está mutado.",
        "Para voltar, toque de novo em M. O fader continua onde estava.",
        "Para mutar todos de uma vez, use \"Silenciar tudo\" no topo e confirme. Para voltar, use \"Desmutar\". Esses botões só aparecem para quem tem permissão de grupos de mute."
      ],
      "aviso": "Na mesa, mute é 0 = mutado. O painel já mostra isso em vermelho. \"Silenciar tudo\" muta também o Master L e R."
    },
    {
      "id": "retorno-musico",
      "titulo": "Ajustar o retorno do músico",
      "intro": "O músico quer ouvir mais de si mesmo sem mudar o som da igreja.",
      "passos": [
        "Abra Retornos e escolha o AUX do músico (AUX 1 a 8).",
        "Escolha o banco de canais (1–8, 9–16, 17–24 ou Todos).",
        "Suba o envio do canal do músico até ele ouvir bem.",
        "Se o retorno inteiro estiver alto ou baixo, use o fader \"Volume Geral\" (o Master do AUX).",
        "Se o retorno apita, baixe o envio do microfone nesse AUX, não o fader do canal."
      ],
      "aviso": "Mexer no AUX só muda o retorno, não as caixas da igreja."
    },
    {
      "id": "carregar-cena",
      "titulo": "Carregar uma cena",
      "intro": "Voltar ao ajuste de um culto anterior.",
      "passos": [
        "Abra Cenas.",
        "Toque em Carregar na cena escolhida (por exemplo \"Culto de domingo\").",
        "Leia o aviso e confirme em \"Carregar agora\".",
        "Só os faders sobem aos poucos, em cerca de 3 segundos. Mutes, ganho, envios e EQ mudam na hora. Se a cena LIGA o 48 V em algum canal, o painel avisa quais canais e só segue depois de você marcar \"Confirmo que são condensador\" e tocar em \"Carregar mesmo assim\" (se houver dúvida, toque em Cancelar: nada é aplicado). Ao mudar o 48 V, o painel muta o canal, espera e só então muda (leva alguns segundos). Fique perto dos mutes.",
        "Confira os medidores e o nome da cena no botão \"Cena:\" no topo."
      ],
      "aviso": "Carregar uma cena muda quase tudo, inclusive o 48 V. Só faça se tiver permissão e se o som estiver parado ou o culto permitir."
    },
    {
      "id": "microfonia",
      "titulo": "O que fazer se der microfonia",
      "intro": "Apito alto e crescente nas caixas.",
      "passos": [
        "Aperte o M do microfone que está perto das caixas, ou use \"Silenciar tudo\".",
        "Baixe o fader do microfone que apitou.",
        "Peça para afastar o microfone das caixas e apontar para longe delas.",
        "Desmute e suba devagar. Se voltar o apito, deixe o fader um pouco mais baixo.",
        "Se acontecer sempre num mesmo tom, avise o técnico: ele pode baixar essa frequência no GEQ da saída."
      ],
      "aviso": "Não suba o volume geral para compensar. Isso piora."
    },
    {
      "id": "pedir-retorno-musico",
      "titulo": "Músico: pedir acesso ao meu retorno",
      "intro": "Você quer ajustar o seu retorno pelo celular, sem pedir para o operador mexer.",
      "passos": [
        "Abra o painel no celular (mesmo Wi-Fi da igreja) e toque em \"Sou músico: pedir acesso ao meu retorno\".",
        "Digite o seu nome e o código de 4 números que está na tela do operador.",
        "Toque em Pedir acesso e espere. O operador aprova e escolhe o seu AUX.",
        "Quando aprovar, a tela abre sozinha no Meu retorno: suba ou desça só os canais que você precisa ouvir."
      ],
      "aviso": "Você só mexe no seu retorno, nunca no som das caixas da igreja."
    },
    {
      "id": "aprovar-musico",
      "titulo": "Operador: aprovar o retorno de um músico",
      "intro": "Um músico pediu acesso ao retorno pelo celular dele.",
      "passos": [
        "Passe o código de 4 números (tela Retornos, botão Músicos no celular) para o músico.",
        "Quando ele pedir, aparece o aviso \"1 músico pedindo acesso ao retorno\" no alto da tela. Toque em Ver pedidos.",
        "Escolha o AUX dele (o painel sugere o primeiro livre) e toque em Aprovar.",
        "Para tirar o acesso depois, use Encerrar acesso ao lado do nome dele."
      ],
      "aviso": "Dois músicos no mesmo AUX mexem na mesma mix. O painel avisa quando isso acontece."
    },
    {
      "id": "aplicar-preset",
      "titulo": "Aplicar um preset num canal",
      "intro": "Você quer um bom ponto de partida para um microfone ou instrumento.",
      "passos": [
        "Abra o canal (toque no nome dele no Mixer) e vá ao cartão Presets.",
        "Escolha o preset da lista (por exemplo, Voz masculina ou Violão) e leia o resumo do que ele muda.",
        "Toque em Aplicar no canal e confirme.",
        "Não gostou? Toque em Desfazer logo em seguida. Se gostou, afine ouvindo."
      ],
      "aviso": "O preset não mexe no volume, no ganho nem no 48 V. O corta-graves o painel só sugere: ajuste na mesa."
    }
  ]
};
