// Glossário da tela Ajuda: termos que aparecem no painel, explicados sem jargão.

export interface Termo {
  termo: string;
  /** Outros nomes ou siglas, para a busca achar (ex.: "microfonia" também acha "feedback"). */
  tambem?: string[];
  explicacao: string;
}

export interface GrupoDeTermos {
  titulo: string;
  termos: Termo[];
}

export const GLOSSARIO: GrupoDeTermos[] = [
  {
    titulo: "Medição da sala",
    termos: [
      {
        termo: "RTA",
        tambem: ["analisador em tempo real", "espectro", "real time analyzer"],
        explicacao:
          "Analisador em tempo real. Mostra, ao vivo, quanta energia o som tem em cada faixa de frequência (graves à esquerda, agudos à direita), captada por um microfone. Serve para ver o que a sala está fazendo com o som e achar o ponto onde o microfone começa a apitar. Fica na tela Medição e pode aparecer ao fundo da curva do EQ Saída.",
      },
      {
        termo: "Sweep",
        tambem: ["varredura", "teste da sala"],
        explicacao:
          "Um chiado que sobe de grave a agudo, tocado pelas caixas por cerca de 6 segundos. O painel escuta o resultado no microfone e calcula a resposta de frequência e o RT60 da sala. Fique em silêncio durante o teste.",
      },
      {
        termo: "RT60",
        tambem: ["reverberação", "eco da sala"],
        explicacao:
          "Tempo, em segundos, que o som leva para cair 60 dB depois que a fonte para. Quanto maior, mais a sala \"ecoa\" e mais difícil fica entender a palavra falada. Em igreja, em geral, algo perto de 1 a 1,5 s é confortável para a fala.",
      },
      {
        termo: "C50 / C80",
        tambem: ["clareza"],
        explicacao:
          "Medidas de clareza. C50 mede se a fala chega nítida (compara o som útil dos primeiros 50 ms com o que vem depois). C80 faz o mesmo para música (80 ms). Número maior, em dB, é som mais claro.",
      },
      {
        termo: "Sinal/ruído (SNR)",
        tambem: ["snr", "ruido"],
        explicacao:
          "Quanto o teste ficou acima do barulho da sala, em dB. Se for baixo, a medição não é confiável: faça silêncio, aumente um pouco o volume do teste ou aproxime o microfone.",
      },
      {
        termo: "Resposta de frequência",
        explicacao:
          "Gráfico de como a sala e as caixas \"colorem\" o som: onde há graves demais, onde faltam agudos etc. Uma linha mais reta é um som mais fiel.",
      },
      {
        termo: "Microfonia",
        tambem: ["feedback", "apito", "realimentação"],
        explicacao:
          "O apito agudo que acontece quando o som das caixas volta para o microfone e é amplificado de novo, em círculo. O RTA avisa quando uma faixa está subindo sozinha. Para resolver: abaixe o ganho ou o volume do microfone, afaste-o das caixas, ou corte aquela faixa no EQ.",
      },
      {
        termo: "Alinhar caixas (atraso)",
        tambem: ["delay", "alinhamento"],
        explicacao:
          "O som leva tempo para viajar: uma caixa mais perto do público chega antes da principal e dá sensação de eco. Medindo uma caixa de cada vez, o painel diz quanto atrasar a que está mais perto para as duas chegarem juntas.",
      },
    ],
  },
  {
    titulo: "Níveis e unidades",
    termos: [
      {
        termo: "dB (decibel)",
        tambem: ["decibel"],
        explicacao:
          "Unidade de volume numa escala que imita o ouvido. +6 dB é um som bem mais alto; −6 dB, bem mais baixo; 0 dB num fader é o volume \"normal\" (sem ganho nem corte).",
      },
      {
        termo: "dBFS",
        explicacao:
          "Decibéis em relação ao máximo que o sistema digital aguenta. 0 dBFS é o teto: passou disso, o som estoura (clipa). Por isso os valores são negativos (ex.: −20 dBFS).",
      },
      {
        termo: "Hz / kHz",
        tambem: ["frequência", "hertz"],
        explicacao:
          "Frequência do som. Perto de 20–200 Hz são os graves (bumbo, baixo); 200 Hz–2 kHz o miolo (vozes); acima de 2 kHz, os agudos e o brilho. 1 kHz = 1000 Hz.",
      },
      {
        termo: "Clip",
        tambem: ["estouro", "distorção", "peak"],
        explicacao:
          "Quando o sinal passa do máximo e o som distorce. Se o medidor do canal acende no topo, abaixe o ganho de entrada.",
      },
    ],
  },
  {
    titulo: "Canal",
    termos: [
      {
        termo: "Ganho de entrada (gain)",
        tambem: ["gain", "preamp", "pré"],
        explicacao:
          "Quanto o microfone ou instrumento é amplificado logo na entrada, antes de tudo. Regule para o medidor ficar forte, mas sem estourar. O volume do show se ajusta no fader, não aqui.",
      },
      {
        termo: "Fader",
        explicacao: "O controle deslizante de volume do canal.",
      },
      {
        termo: "Mute",
        explicacao:
          "Silencia o canal. Atenção: na mesa o valor do mute é invertido (0 = mutado); o painel já cuida disso e mostra o estado certo.",
      },
      {
        termo: "Pan (panorâmico)",
        tambem: ["panorâmico"],
        explicacao: "Posição do som entre esquerda e direita.",
      },
      {
        termo: "Phantom (48 V)",
        tambem: ["fantasma", "condensador", "48v"],
        explicacao:
          "Alimentação elétrica que a mesa envia pelo cabo para microfones condensador. Só ligue se o microfone for condensador; em alguns outros equipamentos pode danificá-los.",
      },
      {
        termo: "Atraso (delay)",
        tambem: ["delay"],
        explicacao: "Segura o som do canal por alguns milissegundos. Usado para alinhar caixas ou instrumentos.",
      },
      {
        termo: "Grupo de mute",
        tambem: ["mute group", "grupos"],
        explicacao: "Reúne vários canais para silenciá-los (ou liberá-los) com um único toque.",
      },
    ],
  },
  {
    titulo: "Equalizador (EQ)",
    termos: [
      {
        termo: "EQ",
        tambem: ["equalizador", "PEQ", "paramétrico"],
        explicacao:
          "Equalizador: aumenta ou diminui faixas de frequência para corrigir o timbre (tirar o \"abafado\", o \"estridente\" ou o apito).",
      },
      {
        termo: "GEQ",
        tambem: ["gráfico", "equalizador gráfico"],
        explicacao:
          "Equalizador gráfico: várias faixas fixas, cada uma com seu botão deslizante. É o que fica na saída principal, para ajustar a sala.",
      },
      {
        termo: "HPF (corte de graves)",
        tambem: ["high pass", "passa-alta", "corte"],
        explicacao:
          "Filtro que corta os graves abaixo de uma frequência. Em vozes e instrumentos agudos tira o ronco e o \"vento\" sem alterar o som útil.",
      },
      {
        termo: "Q (largura)",
        tambem: ["largura da banda"],
        explicacao: "Quão larga é a faixa que o EQ mexe. Q alto = faixa estreita (cirúrgico); Q baixo = faixa larga (suave).",
      },
    ],
  },
  {
    titulo: "Dinâmica",
    termos: [
      {
        termo: "Gate (porta de ruído)",
        tambem: ["noise gate", "porta"],
        explicacao:
          "Fecha o canal quando o som cai abaixo de um nível, cortando ruído e vazamento de outros instrumentos nos intervalos. Limiar = nível em que ele abre; ataque = com que rapidez abre; espera (hold) = quanto fica aberto; decaimento = com que rapidez fecha.",
      },
      {
        termo: "Compressor",
        tambem: ["compressão"],
        explicacao:
          "Reduz a diferença entre sons fracos e fortes, deixando a voz mais constante. Limiar = a partir de que nível age; razão (ratio) = quanto segura o que passa do limiar; ataque e liberação = quão rápido começa e solta; ganho de saída recompõe o volume perdido.",
      },
      {
        termo: "Limiar (threshold)",
        tambem: ["threshold"],
        explicacao: "O nível a partir do qual o gate ou o compressor entram em ação.",
      },
      {
        termo: "Razão (ratio)",
        tambem: ["ratio"],
        explicacao: "No compressor, quanto do excesso acima do limiar é contido. 2:1 é suave; 10:1 já se parece com um limitador.",
      },
      {
        termo: "Limitador",
        tambem: ["limiter"],
        explicacao: "Um compressor bem forte que impede o som de passar de um teto. Protege caixas e evita estouro.",
      },
    ],
  },
  {
    titulo: "Retornos, efeitos e mídia",
    termos: [
      {
        termo: "Retorno (AUX / monitor)",
        tambem: ["aux", "monitor", "auxiliar", "wedge", "in-ear"],
        explicacao:
          "Uma mistura à parte, enviada ao músico (caixa de chão ou fone), separada da mistura da igreja. Cada retorno tem seu próprio volume por canal (\"envio\").",
      },
      {
        termo: "Envio (send)",
        tambem: ["send"],
        explicacao: "Quanto de um canal vai para um retorno ou para um efeito.",
      },
      {
        termo: "Master",
        tambem: ["principal", "saída principal", "L/R"],
        explicacao: "O volume geral: tudo o que sai para as caixas da igreja passa por aqui.",
      },
      {
        termo: "DIGI e FX",
        tambem: ["digi", "fx", "efeitos", "reverb"],
        explicacao: "Os efeitos internos da mesa (como reverb e eco) e as entradas digitais. A tela DIGI e FX controla os dois.",
      },
      {
        termo: "Cena",
        tambem: ["scene", "snapshot"],
        explicacao: "Uma \"foto\" dos ajustes da mesa. Salve uma por culto ou banda e volte a ela com um toque.",
      },
      {
        termo: "Macro",
        explicacao: "Um botão que faz várias ações de uma vez (ex.: mutar vários canais e abaixar a música).",
      },
      {
        termo: "Pad",
        tambem: ["fundo musical", "ambiência"],
        explicacao: "Fundo sonoro contínuo no tom da música, tocado neste aparelho e enviado à mesa. Serve de ambiência durante oração ou transição.",
      },
    ],
  },
];

function simplificar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Filtra o glossário pelo que a pessoa digitou (sem acento nem maiúscula); grupos vazios somem. */
export function filtrarGlossario(busca: string, grupos: GrupoDeTermos[] = GLOSSARIO): GrupoDeTermos[] {
  const q = simplificar(busca.trim());
  if (!q) return grupos;
  return grupos
    .map((g) => ({
      ...g,
      termos: g.termos.filter((t) =>
        simplificar([t.termo, ...(t.tambem ?? []), t.explicacao].join(" ")).includes(q),
      ),
    }))
    .filter((g) => g.termos.length > 0);
}
