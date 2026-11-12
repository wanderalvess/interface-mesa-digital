/**
 * Dados de fallback para permitir funcionamento direto via protocolo file:// no navegador.
 * Espelha fielmente o conteúdo dos arquivos JSON em painel/web/ajuda/conteudo/.
 */
window.DADOS_AJUDA = window.DADOS_AJUDA || {};

window.DADOS_AJUDA.inicio = {
  "titulo": "Ajuda",
  "primeira_vez": {
    "etiqueta": "PRIMEIRA VEZ AQUI?",
    "texto": "Ligue a mesa, ligue o cabo de rede no roteador e abra o painel no celular. O guia de Primeiros passos leva 5 minutos.",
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
  "rodape": "A ajuda funciona sem internet. Painel versão 0.1 · firmware da mesa 25.09.12"
};

window.DADOS_AJUDA.mesa = {
  "titulo": "A mesa por dentro",
  "categoria": "AJUDA",
  "introducao": "A AXIOS 24S é uma mesa digital sem faders físicos. Todo o controle é feito pelo painel, por rede. Estas são as conexões e o que cada uma faz.",
  "conexoes": [
    {
      "nome": "Entradas 1 a 24 (XLR e P10)",
      "tag": "ENTRADA",
      "texto": "Aqui entram microfones, violão, baixo e a bateria. Cada entrada aceita cabo XLR ou P10. Têm ganho próprio e opção de 48 V."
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
      "texto": "Para o operador ouvir o que está mexendo, sem passar pelas caixas."
    },
    {
      "nome": "USB tipo B (computador)",
      "tag": "DIGITAL",
      "texto": "A mesa funciona como placa de som do computador, para gravar e para medir o som. Precisa instalar o driver que veio com a mesa."
    },
    {
      "nome": "USB tipo A (pendrive)",
      "tag": "DIGITAL",
      "texto": "Toca músicas de um pendrive e pode gravar o que a mesa produz."
    },
    {
      "nome": "S/PDIF (RCA coaxial)",
      "tag": "DIGITAL",
      "texto": "Entrada e saída digital de áudio para equipamentos que tenham essa conexão."
    },
    {
      "nome": "Bluetooth",
      "tag": "DIGITAL",
      "texto": "Entrada de áudio: toca música do celular pela mesa. Não serve para controlar a mesa."
    },
    {
      "nome": "Porta de rede (Remote)",
      "tag": "REDE",
      "texto": "É o jeito recomendado de controlar a mesa: cabo até o roteador, rápido e estável."
    },
    {
      "nome": "Wi-Fi da própria mesa",
      "tag": "REDE",
      "texto": "Cria a rede AXIOS24S. Tem alcance curto, por causa das antenas pequenas. Serve para teste, não para uso no culto."
    }
  ],
  "telas": [
    {
      "nome": "Mixer",
      "texto": "Os faders dos canais, mute e solo. Mostra 8 canais por vez no celular e todos no notebook."
    },
    {
      "nome": "Canal",
      "texto": "Ganho, atraso, fase, 48 V, pan, envios e o som do canal (equalizador, gate e compressor)."
    },
    {
      "nome": "Retornos",
      "texto": "Quanto de cada canal vai para cada retorno do palco."
    },
    {
      "nome": "EQ da saída",
      "texto": "Equalizador de cada saída. É a ferramenta principal contra microfonia e para ajustar a sala."
    },
    {
      "nome": "Grupos",
      "texto": "DCA: um fader que controla vários canais. Grupos de mute: silenciam vários canais de uma vez."
    },
    {
      "nome": "Cenas",
      "texto": "Guardam todos os ajustes. Carregue a cena do culto ou do ensaio com um toque."
    },
    {
      "nome": "Sistema",
      "texto": "Rede, gravação, player, fones, idioma e versão da mesa."
    }
  ],
  "palavras": [
    {
      "nome": "Ganho",
      "texto": "Quanto o sinal é amplificado ao entrar. Ajuste até o medidor ficar forte sem chegar no vermelho."
    },
    {
      "nome": "Fader",
      "texto": "O controle de volume do canal. Em porcentagem neste painel."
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
      "texto": "No retorno, \"antes\" não muda com o fader do canal; \"depois\" acompanha o fader."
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
  "introducao": "O Wi-Fi da própria mesa é fraco para uma igreja grande. O certo é ligar a mesa por cabo a um roteador e, para cobrir o salão todo, usar um segundo roteador também ligado por cabo.",
  "passos": [
    {
      "n": 1,
      "titulo": "Roteador A, perto da mesa",
      "texto": "Ligue a mesa e o computador do painel nele, os dois por cabo de rede. Use a porta de rede da mesa, a que tem o nome Remote."
    },
    {
      "n": 2,
      "titulo": "Endereço fixo para a mesa",
      "texto": "No roteador A, reserve um endereço para a mesa (reserva de DHCP) ou configure um IP fixo nela. Anote o endereço, o painel vai pedir."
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
  "teste_cobertura": {
    "titulo": "TESTE DE COBERTURA",
    "texto": "Ande pela igreja com o painel aberto e mova um fader sem uso em cada ponto, como o do canal 24. Se a luz \"Mesa conectada\" ficar vermelha ou o fader demorar, anote o lugar. Mude o roteador de posição ou use um terceiro ponto de acesso, também por cabo."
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
        "Feche o app original da mesa em todos os aparelhos. A mesa aceita só um controle por vez.",
        "Confira o endereço da mesa em Sistema, Rede, e use Mudar endereço se ele for outro."
      ]
    },
    {
      "id": "fader-nao-responde",
      "titulo": "O fader não responde ou volta sozinho",
      "aberto_padrao": false,
      "passos": [
        "Veja se a luz \"Mesa conectada\" está verde.",
        "Se outro aparelho mexeu no mesmo canal, o fader mostra o último valor enviado."
      ]
    },
    {
      "id": "microfonia",
      "titulo": "Apito (microfonia)",
      "aberto_padrao": true,
      "passos": [
        "Abaixe o fader do canal que está apitando, ou o envio dele para o retorno.",
        "Afaste o microfone da caixa e aponte a caixa do retorno para onde o microfone não capta.",
        "Na tela EQ da saída, corte a frequência que apita (banda estreita, 3 a 6 dB). Corte pouco, de cada vez."
      ]
    },
    {
      "id": "eco-atraso",
      "titulo": "Som atrasado ou eco no fundo da igreja",
      "aberto_padrao": false,
      "passos": [
        "Em salão comprido, o som da caixa principal chega atrasado ao fundo.",
        "Use caixas de apoio no fundo, ligadas a uma saída AUX, e acerte o atraso da saída na tela EQ da saída."
      ]
    },
    {
      "id": "estalo-48v",
      "titulo": "Estalo ao ligar o 48 V",
      "aberto_padrao": false,
      "passos": [
        "Mute o canal e só então ligue o 48 V. O painel faz isso sozinho.",
        "Espere uns 3 segundos antes de desmutar."
      ]
    },
    {
      "id": "wifi-cai",
      "titulo": "O Wi-Fi cai no fundo da igreja",
      "aberto_padrao": false,
      "passos": [
        "Faça o teste de cobertura em Rede e Wi-Fi na igreja.",
        "Coloque o segundo roteador, ligado por cabo, mais perto do fundo."
      ]
    },
    {
      "id": "identificar-canal",
      "titulo": "Não sei qual canal é cada microfone",
      "aberto_padrao": false,
      "passos": [
        "Toque no nome do canal e renomeie. As cenas guardam os nomes.",
        "Use o Solo do canal e ouça nos fones para identificar."
      ]
    }
  ],
  "suporte": {
    "titulo": "AINDA NÃO RESOLVEU?",
    "texto": "Anote o que aconteceu e a hora. Copie as informações abaixo e envie ao responsável técnico.",
    "botao_texto": "Copiar informações"
  }
};
