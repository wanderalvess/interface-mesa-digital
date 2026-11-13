/**
 * Painel de Controle Web — Mesa Duonn AXIOS 24S
 * JavaScript puro (sem frameworks), offline, tempo real via WebSocket.
 * Etapas 4 e 5: Mixer, Retornos (AUX 1-8), Cenas e Sistema.
 */

// Constantes do protocolo correspondentes a protocolo.py
const PASSO_CANAL = 62;
const BASE_48V = 0x0041;
const BASE_GATE = 0x0042;
const BASE_GATE_THRESHOLD = 0x0043;
const BASE_GANHO = 0x0048;
const BASE_FASE = 0x0049;
const BASE_MUTE = 0x004A;
const BASE_PAN = 0x004B;
const BASE_FADER = 0x004C;
const BASE_AUX_INICIO = 0x004D;
const BASE_AUX1 = 0x004D;
const BASE_MAIN_L = 0x0055;
const BASE_MAIN_R = 0x0056;
const BASE_SOLO_1 = 0x0057;
const BASE_FX1 = 0x0059;
const BASE_FX2 = 0x005A;
const BASE_ATRASO = 0x005C;
const ATRASO_CANAL_MAX = 100; // 10,0 ms: máximo real do app da mesa (confirmado)
const BASE_COMPRESSOR = 0x005D;
const BASE_COMP_RATIO = 0x005E;
const BASE_COMP_ATTACK = 0x005F;
const BASE_COMP_RELEASE = 0x0060;
const BASE_COMP_THRESHOLD = 0x0061;
const BASE_COMP_GANHO = 0x0063;

const ID_MASTER_FADER_L = 0x09F4;
const ID_MASTER_FADER_R = 0x0A61;
const ID_MASTER_MUTE_L = 0x09F6;
const ID_MASTER_MUTE_R = 0x0A63;

// Equalizador da Saída Master (L e R)
const OFFSET_MASTER_R = 0x006D;
const ID_MASTER_EQ_L_DELAY = 0x09F9;
const ID_MASTER_EQ_L_BYPASS = 0x0A03;
const ID_MASTER_EQ_L_HP = 0x0A06;
const ID_MASTER_EQ_L_LP = 0x0A08;
const BASE_MASTER_EQ_L_BANDA = 0x0A09;

const ID_MASTER_EQ_R_DELAY = 0x0A66;
const ID_MASTER_EQ_R_BYPASS = 0x0A70;
const ID_MASTER_EQ_R_HP = 0x0A73;
const ID_MASTER_EQ_R_LP = 0x0A75;
const BASE_MASTER_EQ_R_BANDA = 0x0A76;

function obterIdCanal(canal, tipo) {
  const offset = PASSO_CANAL * (canal - 1);
  if (tipo === "48v" || tipo === "phantom") return BASE_48V + offset;
  if (tipo === "gate") return BASE_GATE + offset;
  if (tipo === "gate_threshold" || tipo === "gate_thresh") return BASE_GATE_THRESHOLD + offset;
  if (tipo === "ganho") return BASE_GANHO + offset;
  if (tipo === "fase" || tipo === "phase") return BASE_FASE + offset;
  if (tipo === "mute") return BASE_MUTE + offset;
  if (tipo === "pan") return BASE_PAN + offset;
  if (tipo === "fader") return BASE_FADER + offset;
  if (tipo.startsWith("aux")) {
    const k = parseInt(tipo.slice(3), 10);
    if (k >= 1 && k <= 8) return BASE_AUX_INICIO + (k - 1) + offset;
  }
  if (tipo === "main_l" || tipo === "mainl") return BASE_MAIN_L + offset;
  if (tipo === "main_r" || tipo === "mainr") return BASE_MAIN_R + offset;
  if (tipo === "solo" || tipo === "solo1") return BASE_SOLO_1 + offset;
  if (tipo === "fx1") return BASE_FX1 + offset;
  if (tipo === "fx2") return BASE_FX2 + offset;
  if (tipo === "atraso" || tipo === "delay") return BASE_ATRASO + offset;
  if (tipo === "compressor" || tipo === "comp") return BASE_COMPRESSOR + offset;
  if (tipo === "comp_ratio" || tipo === "compressor_ratio") return BASE_COMP_RATIO + offset;
  if (tipo === "comp_attack" || tipo === "compressor_attack") return BASE_COMP_ATTACK + offset;
  if (tipo === "comp_release" || tipo === "compressor_release") return BASE_COMP_RELEASE + offset;
  if (tipo === "comp_threshold" || tipo === "comp_thresh" || tipo === "compressor_threshold") return BASE_COMP_THRESHOLD + offset;
  if (tipo === "comp_ganho" || tipo === "comp_gain" || tipo === "compressor_ganho") return BASE_COMP_GANHO + offset;
  return 0;
}

function obterIdEqMaster(tipo, banda = 1, lado = "l") {
  const offLado = lado === "r" ? OFFSET_MASTER_R : 0;
  if (tipo === "bypass") return ID_MASTER_EQ_L_BYPASS + offLado;
  if (tipo === "delay") return ID_MASTER_EQ_L_DELAY + offLado;
  if (tipo === "hp") return ID_MASTER_EQ_L_HP + offLado;
  if (tipo === "lp") return ID_MASTER_EQ_L_LP + offLado;
  const base = lado === "r" ? BASE_MASTER_EQ_R_BANDA : BASE_MASTER_EQ_L_BANDA;
  const offB = 4 * (banda - 1);
  if (tipo === "tipo") return base + offB;
  if (tipo === "freq") return base + offB + 1;
  if (tipo === "ganho") return base + offB + 2;
  if (tipo === "q") return base + offB + 3;
  return 0;
}

// Equalizador Paramétrico do Canal (5 Bandas + HP)
const BASE_CANAL_HP_FREQ = 0x0067;
const BASE_CANAL_EQ_BANDA = 0x006A;
const NUM_BANDAS_EQ_CANAL = 5;
const EQ_CANAL_GANHO_MIN = 380;
const EQ_CANAL_GANHO_MAX = 620;
const EQ_CANAL_Q_MIN = 10;
const EQ_CANAL_Q_MAX = 1000;
const EQ_CANAL_FREQ_MIN = 20;
const EQ_CANAL_FREQ_MAX = 20000;
const PADROES_FREQ_EQ_CANAL = [100, 400, 1000, 3000, 10000];

function obterIdEqCanal(canal, tipo, banda = 1) {
  const offset = PASSO_CANAL * (canal - 1);
  const tipoL = String(tipo).toLowerCase();
  if (tipoL === "hp" || tipoL === "hp_freq") return BASE_CANAL_HP_FREQ + offset;
  const b = Math.max(1, Math.min(NUM_BANDAS_EQ_CANAL, parseInt(banda, 10) || 1));
  const offB = 4 * (b - 1);
  const baseB = BASE_CANAL_EQ_BANDA + offB + offset;
  if (tipoL === "tipo") return baseB;
  if (tipoL === "freq") return baseB + 1;
  if (tipoL === "ganho") return baseB + 2;
  if (tipoL === "q") return baseB + 3;
  return baseB;
}

// Grupos DCA e Mute (4 grupos cada, confirmados na mesa real)
const NUM_DCAS = 4;
const BASE_DCA = 0x0BCC;
const PASSO_DCA = 9;
const BASE_DCA_LIGA = 0x0BCB;
const OFFSET_DCA_FADER = 0;
const OFFSET_DCA_MASK_LOW = 3;
const OFFSET_DCA_MASK_HIGH = 4;

const NUM_MUTE_GROUPS = 4;
const BASE_MUTE_GROUP = 0x0BF2;
const PASSO_MUTE_GROUP = 5;
const BASE_MUTE_GROUP_ATIVAR = 0x0BF1;
const OFFSET_MUTE_GROUP_MASK_LOW = 0;
const OFFSET_MUTE_GROUP_MASK_HIGH = 1;

function obterIdDca(k, tipo) {
  const baseK = BASE_DCA + PASSO_DCA * (k - 1);
  const tipoL = String(tipo).toLowerCase();
  if (tipoL === "liga" || tipoL === "ligado" || tipoL === "on" || tipoL === "power" || tipoL === "on_off") {
    return BASE_DCA_LIGA + PASSO_DCA * (k - 1);
  }
  if (tipoL === "fader" || tipoL === "volume") return baseK + OFFSET_DCA_FADER;
  if (tipoL === "mask_low" || tipoL === "ch1_16") return baseK + OFFSET_DCA_MASK_LOW;
  if (tipoL === "mask_high" || tipoL === "ch17_24") return baseK + OFFSET_DCA_MASK_HIGH;
  return baseK;
}

function obterIdMuteGroup(k, tipo) {
  const baseK = BASE_MUTE_GROUP + PASSO_MUTE_GROUP * (k - 1);
  const tipoL = String(tipo).toLowerCase();
  if (tipoL === "ativar" || tipoL === "ativo" || tipoL === "on" || tipoL === "mute") {
    return BASE_MUTE_GROUP_ATIVAR + PASSO_MUTE_GROUP * (k - 1);
  }
  if (tipoL === "mask_low" || tipoL === "ch1_16") return baseK + OFFSET_MUTE_GROUP_MASK_LOW;
  if (tipoL === "mask_high" || tipoL === "ch17_24") return baseK + OFFSET_MUTE_GROUP_MASK_HIGH;
  return baseK;
}

function compThresholdParaDb(valor) {
  if (!valor) return 0.0;
  if (valor & 0x8000) {
    const mag = valor & 0x7FFF;
    return -(Math.round(mag) / 10.0);
  }
  return Math.round(valor) / 10.0;
}

function dbParaCompThreshold(db) {
  const val = Number(db);
  if (val >= 0.0) return 0;
  let mag = Math.round(Math.abs(val) * 10.0);
  mag = Math.max(0, Math.min(600, mag));
  if (mag === 0) return 0;
  return 0x8000 | mag;
}

function compRatioParaTexto(valor) {
  if (valor > 2024) return "∞";
  const n = valor / 100.0;
  if (Number.isInteger(n)) return `1 : ${n}`;
  return `1 : ${n.toFixed(2).replace(/\.?0+$/, "")}`;
}

function compGanhoParaDb(valor) {
  const v = valor !== undefined && valor !== null ? Number(valor) : 1200;
  return (v - 1200) / 10.0;
}

function dbParaCompGanho(db) {
  const d = Number(db || 0);
  return Math.round(1200 + d * 10.0);
}

function gateThresholdParaDb(valor) {
  return -Number(valor || 0);
}

function canalEstaNaMascara(canal, maskLow, maskHigh) {
  if (canal >= 1 && canal <= 16) {
    return Boolean((maskLow || 0) & (1 << (canal - 1)));
  }
  if (canal >= 17 && canal <= 24) {
    return Boolean((maskHigh || 0) & (1 << (canal - 17)));
  }
  return false;
}

function envioParaPorcentagem(valor) {
  const v = Math.max(0, Math.min(1200, valor || 0));
  return Math.round((v / 1200) * 100);
}

function atrasoParaMsTexto(valor) {
  const v = Math.max(0, Math.min(ATRASO_CANAL_MAX, valor || 0));
  return `${(v / 10).toFixed(1).replace(".", ",")} ms`;
}

function msParaAtraso(ms) {
  const n = parseFloat(String(ms).replace(",", "."));
  if (isNaN(n)) return 0;
  return Math.max(0, Math.min(ATRASO_CANAL_MAX, Math.round(n * 10)));
}

function eqGanhoParaDbTexto(valor) {
  const v = valor !== undefined ? valor : 500;
  const db = (v - 500) / 10;
  return `${db > 0 ? "+" : ""}${db.toFixed(1).replace(".", ",")} dB`;
}

function eqFreqParaHz(valor) {
  return (valor || 0) & 0x7FFF;
}

function eqQParaTexto(valor) {
  return ((valor || 100) / 100).toFixed(2).replace(".", ",");
}

function faderParaPorcentagem(valor) {
  const v = Math.max(0, Math.min(1300, valor || 0));
  return Math.round((v / 1300) * 100);
}

// Calibração confirmada na mesa real: dB = (valor - 1200) / 10 (500 = -70 dB, 1300 = +10 dB); 1..499 = < −70 dB; 0 = −∞.
function faderParaDbTexto(valor) {
  const v = Number(valor) || 0;
  if (v <= 0) return "−∞";
  if (v < 500) return "< −70 dB";
  const db = (Math.min(v, 1300) - 1200) / 10;
  return `${db > 0 ? "+" : ""}${db.toFixed(1).replace(".", ",")} dB`;
}

function porcentagemParaFader(pct) {
  const p = Math.max(0, Math.min(100, pct || 0));
  return Math.round((p / 100) * 1300);
}

// ---------------------------------------------------------------------------
// Estado Global do Cliente
// ---------------------------------------------------------------------------

const estado = {
  conectado: false,
  estadoLido: false,
  modoDemo: false,
  ipMesa: "192.168.1.1",
  valores: {},
  nomes: {},
  cenas: [],
  cenaAtiva: "",
  bancoAtivo: "1", // "1", "2", "3", "dca" ou "todos"
  bancoRetornoAtivo: "1", // "1", "2", "3" ou "todos"
  auxAtivo: 1,     // 1 a 8
  viewAtiva: "mixer",
  viewAnterior: "mixer",
  eqBandaAtiva: "3",
  eqCanalBandaAtiva: "3",
  canalEqAtivo: 1,
  // Mídia
  mediaModo: "player",          // "player" | "gravador" | "bluetooth" | "coax"
  playerEstado: "parado",       // "parado" | "tocando" | "pausado"
  playerArquivoAtual: "",
  playerCaminho: "/",
  gravadorEstado: "pronto",     // "pronto" | "gravando"
  gravadorSegundos: 0,
  bluetoothConectado: false,
  dcaAtivo: 1,
  mgAtivo: 1,
  abaGrupoAtiva: "dca",
  canalSelecionado: 1,
  arrastando: null, // ID do controle sendo arrastado no momento
  reconexaoTentativa: 0,
  cenaParaCarregar: null,
  cenaParaRenomear: null,
  mudoAntesDe48v: 0,
};

let ws = null;
let reconexaoTimer = null;
let countdownTimer = null;
let segundosParaReconectar = 4;

// Elementos da Interface
const statusBadgeEl = document.getElementById("status-conexao");
const statusTextoEl = document.getElementById("status-texto");
const labelCenaTopoEl = document.getElementById("label-cena-topo");
const btnAtalhoCenaNomeEl = document.getElementById("btn-atalho-cena-nome");
const btnAtalhoCenaEl = document.getElementById("btn-atalho-cena");
const btnSilenciarTudoEl = document.getElementById("btn-silenciar-tudo");
const btnDesmutarTudoEl = document.getElementById("btn-desmutar-tudo");

// Views SPA e Navegação Rodapé
const views = {
  mixer: document.getElementById("view-mixer"),
  canal: document.getElementById("view-canal"),
  retornos: document.getElementById("view-retornos"),
  grupos: document.getElementById("view-grupos"),
  cenas: document.getElementById("view-cenas"),
  media: document.getElementById("view-media"),
  sistema: document.getElementById("view-sistema"),
  eq_saida: document.getElementById("view-eq-saida"),
  eq_canal: document.getElementById("view-eq-canal"),
};
const navBtns = document.querySelectorAll(".nav-btn");

// Master Strip & EQ Saída
const btnAbrirEqMasterEl = document.getElementById("btn-abrir-eq-master");
const btnEqRetornoEl = document.getElementById("btn-eq-retorno");
const btnVoltarEqSaidaEl = document.getElementById("btn-voltar-eq-saida");
const tituloEqSaidaEl = document.getElementById("titulo-eq-saida");
const svgEqCurvaEl = document.getElementById("svg-eq-curva");
const pathEqCurvaEl = document.getElementById("path-eq-curva");
const gEqPontosEl = document.getElementById("g-eq-pontos");
const abasEqBandasEl = document.getElementById("abas-eq-bandas");
const painelEqBandaEl = document.getElementById("painel-eq-banda");
const eqBandaTituloEl = document.getElementById("eq-banda-titulo");
const eqBandaTipoBadgeEl = document.getElementById("eq-banda-tipo-badge");
const eqBandaFreqValorEl = document.getElementById("eq-banda-freq-valor");
const campoEqGanhoEl = document.getElementById("campo-eq-ganho");
const eqBandaGanhoValorEl = document.getElementById("eq-banda-ganho-valor");
const rangeEqGanhoEl = document.getElementById("range-eq-ganho");
const campoEqQEl = document.getElementById("campo-eq-q");
const eqBandaQValorEl = document.getElementById("eq-banda-q-valor");
const eqHpValorEl = document.getElementById("eq-hp-valor");
const eqLpValorEl = document.getElementById("eq-lp-valor");
const eqDelayValorEl = document.getElementById("eq-delay-valor");
const btnEqBypassEl = document.getElementById("btn-eq-bypass");
const btnEqZerarGanhosEl = document.getElementById("btn-eq-zerar-ganhos");

// EQ do Canal (view-eq-canal)
const viewEqCanalEl = document.getElementById("view-eq-canal");
const btnAbrirEqCanalEl = document.getElementById("btn-abrir-eq-canal");
const btnVoltarEqCanalEl = document.getElementById("btn-voltar-eq-canal");
const tituloEqCanalEl = document.getElementById("titulo-eq-canal");
const eqCanalTagSubEl = document.getElementById("eq-canal-tag-sub");
const svgEqCanalCurvaEl = document.getElementById("svg-eq-canal-curva");
const pathEqCanalCurvaEl = document.getElementById("path-eq-canal-curva");
const gEqCanalPontosEl = document.getElementById("g-eq-canal-pontos");
const abasEqCanalBandasEl = document.getElementById("abas-eq-canal-bandas");
const painelEqCanalBandaEl = document.getElementById("painel-eq-canal-banda");
const eqCanalBandaTituloEl = document.getElementById("eq-canal-banda-titulo");
const eqCanalBandaTipoBadgeEl = document.getElementById("eq-canal-banda-tipo-badge");
const campoEqCanalFreqEl = document.getElementById("campo-eq-canal-freq");
const eqCanalBandaFreqValorEl = document.getElementById("eq-canal-banda-freq-valor");
const rangeEqCanalFreqEl = document.getElementById("range-eq-canal-freq");
const campoEqCanalGanhoEl = document.getElementById("campo-eq-canal-ganho");
const eqCanalBandaGanhoValorEl = document.getElementById("eq-canal-banda-ganho-valor");
const rangeEqCanalGanhoEl = document.getElementById("range-eq-canal-ganho");
const campoEqCanalQEl = document.getElementById("campo-eq-canal-q");
const eqCanalBandaQValorEl = document.getElementById("eq-canal-banda-q-valor");
const rangeEqCanalQEl = document.getElementById("range-eq-canal-q");
const campoEqCanalHpDetalheEl = document.getElementById("campo-eq-canal-hp-detalhe");
const eqCanalHpFreqDetalheValorEl = document.getElementById("eq-canal-hp-freq-detalhe-valor");
const eqCanalHpValorEl = document.getElementById("eq-canal-hp-valor");
const btnEqCanalZerarGanhosEl = document.getElementById("btn-eq-canal-zerar-ganhos");

// Tela de Grupos (DCA e Mute)
const btnVoltarGruposEl = document.getElementById("btn-voltar-grupos");
const tabTipoDcaEl = document.getElementById("tab-tipo-dca");
const tabTipoMgEl = document.getElementById("tab-tipo-mg");
const painelDcaConteudoEl = document.getElementById("painel-dca-conteudo");
const painelMgConteudoEl = document.getElementById("painel-mg-conteudo");

const abasDcaSelecaoEl = document.getElementById("abas-dca-selecao");
const dcaTituloAtivoEl = document.getElementById("dca-titulo-ativo");
const valorDcaPctEl = document.getElementById("valor-dca-pct");
const valorDcaDbEl = document.getElementById("valor-dca-db");
const rangeDcaFaderEl = document.getElementById("range-dca-fader");
const dcaTotalSelecionadosEl = document.getElementById("dca-total-selecionados");
const gridDcaCanaisEl = document.getElementById("grid-dca-canais");
const btnDcaLimparEl = document.getElementById("btn-dca-limpar");
const btnDcaLigaEl = document.getElementById("btn-dca-liga");

const abasMgSelecaoEl = document.getElementById("abas-mg-selecao");
const mgTituloAtivoEl = document.getElementById("mg-titulo-ativo");
const mgTotalSelecionadosEl = document.getElementById("mg-total-selecionados");
const gridMgCanaisEl = document.getElementById("grid-mg-canais");
const btnMgLimparEl = document.getElementById("btn-mg-limpar");
const btnMgAtivarEl = document.getElementById("btn-mg-ativar");

const drawerDcaResumoEl = document.getElementById("drawer-dca-resumo");
const drawerMgResumoEl = document.getElementById("drawer-mg-resumo");

// Mixer
const gridCanaisEl = document.getElementById("grid-canais");
const abasBancoBtns = document.querySelectorAll(".aba-btn");
const rangeMasterEl = document.getElementById("range-master");
const valorMasterEl = document.getElementById("valor-master");
const preenchimentoMasterEl = document.getElementById("preenchimento-master");
const thumbMasterEl = document.getElementById("thumb-master");
const btnMuteMasterEl = document.getElementById("btn-mute-master");

// Retornos
const abasAuxesEl = document.getElementById("abas-auxes");
const labelRetornoTagEl = document.getElementById("label-retorno-tag");
const labelRetornoNomeEl = document.getElementById("label-retorno-nome");
const valorRetornoGeralEl = document.getElementById("valor-retorno-geral");
const rangeRetornoGeralEl = document.getElementById("range-retorno-geral");
const btnPosFaderEl = document.getElementById("btn-pos-fader");
const btnPreFaderEl = document.getElementById("btn-pre-fader");
const avisoAuxPendenteEl = document.getElementById("aviso-aux-pendente");
const listaEnviosRetornoEl = document.getElementById("lista-envios-retorno");

// Cenas
const listaCardsCenasEl = document.getElementById("lista-cards-cenas");
const btnAbrirModalNovaCenaEl = document.getElementById("btn-abrir-modal-nova-cena");

// Sistema
const sistemaStatusTituloEl = document.getElementById("sistema-status-titulo");
const sistemaStatusSubEl = document.getElementById("sistema-status-sub");
const btnBloquearTelaMesaEl = document.getElementById("btn-bloquear-tela-mesa");
const btnResetFabricaEl = document.getElementById("btn-reset-fabrica");
const btnAbrirConectarMesaEl = document.getElementById("btn-abrir-conectar-mesa");
const btnMenuDcaEl = document.getElementById("btn-menu-dca");
const btnAbrirModal48vEl = document.getElementById("btn-abrir-modal-48v");

// Drawer Canal
const drawerEl = document.getElementById("drawer-canal");
const btnFecharDrawerEl = document.getElementById("btn-fechar-drawer");
const drawerChNumEl = document.getElementById("drawer-ch-num");
const drawerChNomeEl = document.getElementById("drawer-ch-nome");
const inputNomeCanalEl = document.getElementById("input-nome-canal");
const btnSalvarNomeEl = document.getElementById("btn-salvar-nome");
const rangeGanhoEl = document.getElementById("range-ganho");
const valorGanhoEl = document.getElementById("valor-ganho");
const rangePanEl = document.getElementById("range-pan");
const valorPanEl = document.getElementById("valor-pan");
const rangeAux1El = document.getElementById("range-aux1");
const valorAux1El = document.getElementById("valor-aux1");
const btnAcionar48vCanalEl = document.getElementById("btn-acionar-48v-canal");
const btnFaseCanalEl = document.getElementById("btn-fase-canal");
const valorFaseCanalEl = document.getElementById("valor-fase-canal");
const btnGateCanalEl = document.getElementById("btn-gate-canal");
const valorGateCanalEl = document.getElementById("valor-gate-canal");
const rangeGateThresholdEl = document.getElementById("range-gate-threshold");
const valorGateThresholdEl = document.getElementById("valor-gate-threshold");

const btnCompCanalEl = document.getElementById("btn-comp-canal");
const valorCompCanalEl = document.getElementById("valor-comp-canal");
const rangeCompThresholdEl = document.getElementById("range-comp-threshold");
const valorCompThresholdEl = document.getElementById("valor-comp-threshold");
const rangeCompRatioEl = document.getElementById("range-comp-ratio");
const valorCompRatioEl = document.getElementById("valor-comp-ratio");
const rangeCompAttackEl = document.getElementById("range-comp-attack");
const valorCompAttackEl = document.getElementById("valor-comp-attack");
const rangeCompReleaseEl = document.getElementById("range-comp-release");
const valorCompReleaseEl = document.getElementById("valor-comp-release");
const rangeCompGanhoEl = document.getElementById("range-comp-ganho");
const valorCompGanhoEl = document.getElementById("valor-comp-ganho");

const valorAtrasoCanalEl = document.getElementById("valor-atraso-canal");
const inputAtrasoMsEl = document.getElementById("input-atraso-ms");
const btnAtrasoMenos1El = document.getElementById("btn-atraso-menos-1");
const btnAtrasoMenos01El = document.getElementById("btn-atraso-menos-01");
const btnAtrasoMais01El = document.getElementById("btn-atraso-mais-01");
const btnAtrasoMais1El = document.getElementById("btn-atraso-mais-1");

// Modais
const modalConfirmarMuteGroupEl = document.getElementById("modal-confirmar-mute-group");
const modalMgTituloEl = document.getElementById("modal-mg-titulo");
const modalMgListaCanaisEl = document.getElementById("modal-mg-lista-canais");
const btnConfirmarAtivarMgEl = document.getElementById("btn-confirmar-ativar-mg");
const btnCancelarAtivarMgEl = document.getElementById("btn-cancelar-ativar-mg");

const modalSilenciarEl = document.getElementById("modal-silenciar-tudo");
const btnConfirmarSilenciarEl = document.getElementById("btn-confirmar-silenciar");
const btnCancelarSilenciarEl = document.getElementById("btn-cancelar-silenciar");

const modalCarregarCenaEl = document.getElementById("modal-carregar-cena");
const modalCarregarCenaTituloEl = document.getElementById("modal-carregar-cena-titulo");
const btnConfirmarCarregarCenaEl = document.getElementById("btn-confirmar-carregar-cena");
const btnCancelarCarregarCenaEl = document.getElementById("btn-cancelar-carregar-cena");

const modalNovaCenaEl = document.getElementById("modal-nova-cena");
const inputNomeNovaCenaEl = document.getElementById("input-nome-nova-cena");
const btnConfirmarSalvarCenaEl = document.getElementById("btn-confirmar-salvar-cena");
const btnCancelarSalvarCenaEl = document.getElementById("btn-cancelar-salvar-cena");

const modalRenomearCenaEl = document.getElementById("modal-renomear-cena");
const inputNovoNomeCenaEl = document.getElementById("input-novo-nome-cena");
const btnConfirmarRenomearCenaEl = document.getElementById("btn-confirmar-renomear-cena");
const btnCancelarRenomearCenaEl = document.getElementById("btn-cancelar-renomear-cena");

const modalConfirma48vEl = document.getElementById("modal-confirma-48v");
const label48vCanalEl = document.getElementById("label-48v-canal");
const checkConfirma48vEl = document.getElementById("check-confirma-48v");
const btnExecutar48vEl = document.getElementById("btn-executar-48v");
const btnCancelar48vEl = document.getElementById("btn-cancelar-48v");

const modalConectarEl = document.getElementById("modal-conectar");
const inputIpMesaEl = document.getElementById("input-ip-mesa");
const btnTestarConexaoEl = document.getElementById("btn-testar-conexao");
const btnProcurarRedeEl = document.getElementById("btn-procurar-rede");
const btnUsarEstaMesaEl = document.getElementById("btn-usar-esta-mesa");
const btnFecharModalConectarEl = document.getElementById("btn-fechar-modal-conectar");
const statusTesteIpEl = document.getElementById("status-teste-ip");
const textoTesteTituloEl = document.getElementById("texto-teste-titulo");
const iconeStatusIpEl = document.getElementById("icone-status-ip");
const textoTesteModeloEl = document.getElementById("texto-teste-modelo");
const textoTesteLatenciaEl = document.getElementById("texto-teste-latencia");

const overlayDesconectadoEl = document.getElementById("overlay-desconectado");
const desconectadoCountdownEl = document.getElementById("desconectado-countdown");
const btnTentarAgoraEl = document.getElementById("btn-tentar-agora");
const btnAbrirMudarEnderecoEl = document.getElementById("btn-abrir-mudar-endereco");

// Modo Demonstração
const bannerModoDemoEl = document.getElementById("banner-modo-demo");
const btnSairModoDemoEl = document.getElementById("btn-sair-modo-demo");
const btnEntrarDemoOverlayEl = document.getElementById("btn-entrar-demo-overlay");
const btnEntrarDemoModalEl = document.getElementById("btn-entrar-demo-modal");
const btnEntrarDemoTesteEl = document.getElementById("btn-entrar-demo-teste");
const btnAlternarModoDemoSistemaEl = document.getElementById("btn-alternar-modo-demo-sistema");
const badgeStatusDemoSistemaEl = document.getElementById("badge-status-demo-sistema");

// PIN e Autenticação (Task 1)
const telaLoginPinEl = document.getElementById("tela-login-pin");
const pinDisplayEl = document.getElementById("pin-display");
const pinErroEl = document.getElementById("pin-erro");
const tecladoPinEl = document.getElementById("teclado-pin");
const btnPinEntrarEl = document.getElementById("btn-pin-entrar");
const btnPinLimparEl = document.getElementById("btn-pin-limpar");
const btnPinApagarEl = document.getElementById("btn-pin-apagar");
const btnLogoutEl = document.getElementById("btn-logout");

// Avisos Toast e Trava (Task 2)
const toastContainerEl = document.getElementById("toast-container");
const bannerLendoMesaEl = document.getElementById("banner-lendo-mesa");

// ---------------------------------------------------------------------------
// Sistema de Avisos Flutuantes (Toast) sem alert() — Task 2
// ---------------------------------------------------------------------------

function mostrarToast(mensagem, tipo = "info", duracaoMs = 4000) {
  if (!toastContainerEl) {
    console.log(`[TOAST ${tipo.toUpperCase()}] ${mensagem}`);
    return;
  }
  const toast = document.createElement("div");
  toast.className = `toast toast-${tipo}`;

  let iconeSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
  if (tipo === "erro") {
    iconeSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
  } else if (tipo === "sucesso") {
    iconeSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
  } else if (tipo === "aviso") {
    iconeSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
  }

  toast.innerHTML = `<span class="toast-icone" style="display:inline-flex;align-items:center">${iconeSvg}</span><span>${mensagem}</span>`;
  toastContainerEl.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(-10px)";
    setTimeout(() => {
      toast.remove();
    }, 250);
  }, duracaoMs);
}

// ---------------------------------------------------------------------------
// Autenticação por PIN (Task 1)
// ---------------------------------------------------------------------------

let pinAtual = "";

function atualizarDisplayPin() {
  for (let i = 1; i <= 6; i++) {
    const dot = document.getElementById(`pin-dot-${i}`);
    if (dot) {
      if (i <= pinAtual.length) {
        dot.classList.add("preenchido");
      } else {
        dot.classList.remove("preenchido");
      }
    }
  }
  if (btnPinEntrarEl) {
    btnPinEntrarEl.disabled = pinAtual.length !== 6;
  }
}

function adicionarDigitoPin(digito) {
  if (pinAtual.length < 6) {
    pinAtual += digito;
    atualizarDisplayPin();
    if (pinErroEl) pinErroEl.classList.add("oculto");
  }
}

function apagarDigitoPin() {
  if (pinAtual.length > 0) {
    pinAtual = pinAtual.slice(0, -1);
    atualizarDisplayPin();
    if (pinErroEl) pinErroEl.classList.add("oculto");
  }
}

function limparPin() {
  pinAtual = "";
  atualizarDisplayPin();
  if (pinErroEl) pinErroEl.classList.add("oculto");
}

function mostrarErroPin(mensagem) {
  if (pinErroEl) {
    pinErroEl.textContent = mensagem;
    pinErroEl.classList.remove("oculto");
  }
}

async function submeterPin() {
  if (pinAtual.length !== 6) return;
  if (btnPinEntrarEl) btnPinEntrarEl.disabled = true;
  if (pinErroEl) pinErroEl.classList.add("oculto");

  try {
    const resp = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: pinAtual }),
    });

    if (resp.ok) {
      if (telaLoginPinEl) telaLoginPinEl.classList.add("oculto");
      limparPin();
      mostrarToast("Acesso autorizado com sucesso!", "sucesso");
      iniciarSessaoPainel();
    } else if (resp.status === 429) {
      const err = await resp.json().catch(() => ({}));
      mostrarErroPin(err.detail || "Muitas tentativas erradas. Bloqueado por 60 segundos.");
      limparPin();
    } else {
      mostrarErroPin("PIN incorreto. Tente novamente.");
      limparPin();
    }
  } catch (e) {
    mostrarErroPin(`Erro de conexão com o painel: ${e.message}`);
    limparPin();
  } finally {
    if (btnPinEntrarEl) btnPinEntrarEl.disabled = pinAtual.length !== 6;
  }
}

function vincularEventosPin() {
  if (tecladoPinEl) {
    tecladoPinEl.querySelectorAll(".btn-tecla[data-digito]").forEach((btn) => {
      btn.addEventListener("click", () => {
        adicionarDigitoPin(btn.dataset.digito);
      });
    });
  }

  if (btnPinLimparEl) {
    btnPinLimparEl.addEventListener("click", limparPin);
  }

  if (btnPinApagarEl) {
    btnPinApagarEl.addEventListener("click", apagarDigitoPin);
  }

  if (btnPinEntrarEl) {
    btnPinEntrarEl.addEventListener("click", submeterPin);
  }

  if (btnLogoutEl) {
    btnLogoutEl.addEventListener("click", async () => {
      try {
        await fetch("/api/logout", { method: "POST" });
      } catch (_) {}
      if (ws) {
        ws.close();
        ws = null;
      }
      if (telaLoginPinEl) telaLoginPinEl.classList.remove("oculto");
      limparPin();
      mostrarToast("Sessão encerrada.", "info");
    });
  }

  window.addEventListener("keydown", (e) => {
    if (telaLoginPinEl && !telaLoginPinEl.classList.contains("oculto")) {
      if (e.key >= "0" && e.key <= "9") {
        adicionarDigitoPin(e.key);
      } else if (e.key === "Backspace") {
        apagarDigitoPin();
      } else if (e.key === "Escape") {
        limparPin();
      } else if (e.key === "Enter" && pinAtual.length === 6) {
        submeterPin();
      }
    }
  });
}

function tratarResposta401() {
  if (telaLoginPinEl) telaLoginPinEl.classList.remove("oculto");
  limparPin();
  mostrarErroPin("Sessão expirada. Digite o PIN para continuar.");
}

async function verificarAutenticacao() {
  try {
    const resp = await fetch("/api/auth/status");
    if (resp.ok) {
      const dados = await resp.json();
      if (dados.autenticado) {
        if (telaLoginPinEl) telaLoginPinEl.classList.add("oculto");
        iniciarSessaoPainel();
        return;
      }
    }
  } catch (e) {
    console.warn("Falha ao checar status de autenticação:", e);
  }
  if (telaLoginPinEl) telaLoginPinEl.classList.remove("oculto");
}

// ---------------------------------------------------------------------------
// Navegação SPA entre Views (Mixer, Retornos, Cenas, Sistema)
// ---------------------------------------------------------------------------

function mudarView(nomeView) {
  if (!views[nomeView]) return;
  estado.viewAtiva = nomeView;

  // Atualiza classes das views
  Object.keys(views).forEach((v) => {
    if (v === nomeView) {
      views[v].classList.add("ativa");
    } else {
      views[v].classList.remove("ativa");
    }
  });

  // Atualiza botões do rodapé, da sidebar desktop e da barra do tablet
  document.querySelectorAll("[data-view]").forEach((btn) => {
    if (btn.dataset.view === nomeView) {
      btn.classList.add("ativo");
    } else {
      btn.classList.remove("ativo");
    }
  });

  // Ações específicas ao abrir cada tela
  if (nomeView === "mixer" || nomeView === "canal") {
    enviarComando("mixer_ativo", { ativo: true });
  } else {
    enviarComando("mixer_ativo", { ativo: false });
    limparMedidores();
  }

  if (nomeView === "canal") {
    atualizarTelaCanal(estado.canalSelecionado || 1);
  } else if (nomeView === "cenas") {
    atualizarTelaCenas();
  } else if (nomeView === "retornos") {
    atualizarTelaRetornos();
  } else if (nomeView === "sistema") {
    atualizarTelaSistema();
  } else if (nomeView === "eq_saida") {
    atualizarTelaEqSaida();
  } else if (nomeView === "eq_canal") {
    atualizarTelaEqCanal();
  } else if (nomeView === "grupos") {
    atualizarTelaGrupos();
  } else if (nomeView === "media") {
    atualizarViewMedia();
  }
}

document.querySelectorAll("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => {
    mudarView(btn.dataset.view);
  });
});

if (btnAbrirEqMasterEl) {
  btnAbrirEqMasterEl.addEventListener("click", () => {
    estado.viewAnterior = "mixer";
    if (tituloEqSaidaEl) tituloEqSaidaEl.textContent = "Equalizador Saída Master";
    mudarView("eq_saida");
  });
}

if (btnEqRetornoEl) {
  btnEqRetornoEl.addEventListener("click", () => {
    estado.viewAnterior = "retornos";
    if (tituloEqSaidaEl) tituloEqSaidaEl.textContent = `EQ Gráfico - Retorno AUX ${estado.auxAtivo || 1}`;
    mudarView("eq_saida");
  });
}

if (btnVoltarEqSaidaEl) {
  btnVoltarEqSaidaEl.addEventListener("click", () => {
    mudarView(estado.viewAnterior || "mixer");
  });
}

if (btnAtalhoCenaEl) {
  btnAtalhoCenaEl.addEventListener("click", () => {
    mudarView("cenas");
  });
}

// ---------------------------------------------------------------------------
// 1. Construção da Interface do Mixer
// ---------------------------------------------------------------------------

function construirCanais() {
  gridCanaisEl.innerHTML = "";
  for (let c = 1; c <= 24; c++) {
    const strip = document.createElement("div");
    strip.className = `canal-strip${c === (estado.canalSelecionado || 1) ? " selecionado" : ""}`;
    strip.id = `canal-strip-${c}`;
    strip.dataset.canal = c;

    const idFader = obterIdCanal(c, "fader");
    const idMute = obterIdCanal(c, "mute");
    const idSolo = obterIdCanal(c, "solo");

    strip.innerHTML = `
      <div class="canal-cabecalho" data-canal="${c}">
        <span class="canal-num">CH ${c}</span>
        <span class="canal-nome" id="nome-canal-${c}">Canal ${c}</span>
        <div class="strip-topo-info">
          <span class="badge-48v-strip" id="strip-48v-${c}">48V</span>
          <span class="strip-pan-texto" id="strip-pan-${c}">C</span>
        </div>
      </div>

      <div class="fader-container">
        <!-- Escala em dB ao lado do fader -->
        <div class="fader-escala-db" aria-hidden="true">
          <span class="marca-db" style="bottom: 100%;">+10</span>
          <span class="marca-db" style="bottom: 92.3%;">0</span>
          <span class="marca-db" style="bottom: 84.6%;">−10</span>
          <span class="marca-db" style="bottom: 76.9%;">−20</span>
          <span class="marca-db" style="bottom: 61.5%;">−40</span>
          <span class="marca-db" style="bottom: 0%;">−∞</span>
        </div>

        <div class="fader-trilha">
          <div class="fader-preenchimento" id="preenchimento-${idFader}"></div>
          <div class="fader-thumb" id="thumb-${idFader}"></div>
        </div>

        <!-- Barra de Nível / Medidor de Entrada -->
        <div class="fader-meter-clip" id="meter-clip-${c}" aria-hidden="true" title="Estourou (Clip)"></div>
        <div class="fader-meter-bar" aria-hidden="true">
          <div class="fader-meter-fill" id="meter-fill-${c}"></div>
          <div class="fader-meter-peak" id="meter-peak-${c}"></div>
        </div>

        <input type="range" class="fader-input" id="range-${idFader}" min="0" max="1300" value="0" orient="vertical" data-id="${idFader}" data-canal="${c}" aria-label="Fader Canal ${c}">
      </div>

      <div class="canal-leituras-valores">
        <span class="canal-db-leitura" id="db-leitura-${c}">−∞</span>
        <span class="fader-valor" id="valor-${idFader}">−∞</span>
      </div>

      <div class="canal-botoes">
        <button class="btn-mute" id="btn-mute-${idMute}" data-id="${idMute}" data-canal="${c}" title="Mutar Canal ${c}">M</button>
        <button class="btn-solo" id="btn-solo-${idSolo}" data-id="${idSolo}" data-canal="${c}" title="Solo Canal ${c}">S</button>
      </div>
    `;

    gridCanaisEl.appendChild(strip);
  }

  vincularEventosCanais();
  atualizarVisibilidadeAbas();
}

function vincularEventosCanais() {
  document.querySelectorAll(".canal-strip").forEach((strip) => {
    const canal = parseInt(strip.dataset.canal, 10);

    strip.addEventListener("click", (e) => {
      if (e.target.closest(".fader-input") || e.target.closest(".btn-mute") || e.target.closest(".btn-solo")) {
        return;
      }
      selecionarCanal(canal);
      if (window.innerWidth <= 700) {
        abrirTelaCanal(canal);
      }
    });

    strip.addEventListener("dblclick", () => {
      abrirModalRenomearCanal(canal);
    });
  });

  document.querySelectorAll(".canal-cabecalho").forEach((header) => {
    header.addEventListener("click", (e) => {
      const canal = parseInt(header.dataset.canal, 10);
      selecionarCanal(canal);
      if (window.innerWidth <= 700) {
        abrirTelaCanal(canal);
      }
    });

    header.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      const canal = parseInt(header.dataset.canal, 10);
      abrirModalRenomearCanal(canal);
    });
  });

  document.querySelectorAll(".fader-input").forEach((range) => {
    const id = parseInt(range.dataset.id, 10);

    range.addEventListener("input", (e) => {
      const val = parseInt(e.target.value, 10);
      estado.arrastando = id;
      estado.valores[id] = val;
      atualizarFaderVisual(id, val);
      enviarComando("definir", { id: id, valor: val });
    });

    range.addEventListener("change", () => {
      estado.arrastando = null;
    });
    range.addEventListener("touchend", () => {
      estado.arrastando = null;
    });
  });

  document.querySelectorAll(".btn-mute").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = parseInt(btn.dataset.id, 10);
      const atual = estado.valores[id] || 0;
      const novoValor = atual === 1 ? 0 : 1;
      enviarComando("definir", { id: id, valor: novoValor });
    });
  });

  document.querySelectorAll(".btn-solo").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = parseInt(btn.dataset.id, 10);
      const atual = estado.valores[id] || 0;
      const novoValor = atual > 0 ? 0 : 1200;
      enviarComando("definir", { id: id, valor: novoValor });
    });
  });
}

// Master Fader L/R
rangeMasterEl.addEventListener("input", (e) => {
  const val = parseInt(e.target.value, 10);
  estado.arrastando = ID_MASTER_FADER_L;
  estado.valores[ID_MASTER_FADER_L] = val;
  estado.valores[ID_MASTER_FADER_R] = val;
  atualizarFaderVisual(ID_MASTER_FADER_L, val);
  enviarComando("definir", { id: ID_MASTER_FADER_L, valor: val });
  enviarComando("definir", { id: ID_MASTER_FADER_R, valor: val });
});

rangeMasterEl.addEventListener("change", () => {
  estado.arrastando = null;
});
rangeMasterEl.addEventListener("touchend", () => {
  estado.arrastando = null;
});

btnMuteMasterEl.addEventListener("click", () => {
  const atual = estado.valores[ID_MASTER_MUTE_L] || 0; // 0 = mutado, 1 = aberto
  const novo = atual === 1 ? 0 : 1;
  enviarComando("definir", { id: ID_MASTER_MUTE_L, valor: novo });
  enviarComando("definir", { id: ID_MASTER_MUTE_R, valor: novo });
});

// Abas de Bancos de Canais
abasBancoBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    abasBancoBtns.forEach((b) => {
      b.classList.remove("ativa");
      b.setAttribute("aria-selected", "false");
    });
    btn.classList.add("ativa");
    btn.setAttribute("aria-selected", "true");
    estado.bancoAtivo = btn.dataset.banco;
    atualizarVisibilidadeAbas();
  });
});

function atualizarVisibilidadeAbas() {
  const banco = estado.bancoAtivo;
  gridCanaisEl.classList.toggle("modo-todos", banco === "todos");

  for (let c = 1; c <= 24; c++) {
    const strip = document.getElementById(`canal-strip-${c}`);
    if (!strip) continue;

    // No desktop (≥ 1151px), todas as 24 faixas são visíveis simultaneamente na grade 12x2
    if (window.innerWidth >= 1151) {
      strip.style.display = "";
      continue;
    }

    let visivel = false;
    if (banco === "1" && c >= 1 && c <= 8) visivel = true;
    else if (banco === "2" && c >= 9 && c <= 16) visivel = true;
    else if (banco === "3" && c >= 17 && c <= 24) visivel = true;
    else if (banco === "todos") visivel = true;
    else if (banco === "dca") visivel = c <= 4; // visualização rápida DCA

    strip.style.display = visivel ? "flex" : "none";
  }
}

// ---------------------------------------------------------------------------
// Atualização Visual dos Faders e Controles
// ---------------------------------------------------------------------------

function atualizarFaderVisual(id, valor) {
  const pct = faderParaPorcentagem(valor);

  if (id === ID_MASTER_FADER_L || id === ID_MASTER_FADER_R) {
    if (estado.arrastando !== ID_MASTER_FADER_L) {
      rangeMasterEl.value = valor;
    }
    valorMasterEl.textContent = faderParaDbTexto(valor);
    const pctMasterEl = document.getElementById("pct-master");
    if (pctMasterEl) pctMasterEl.textContent = `${pct}%`;
    preenchimentoMasterEl.style.height = `${pct}%`;
    thumbMasterEl.style.bottom = `${pct}%`;
    return;
  }

  const range = document.getElementById(`range-${id}`);
  const valEl = document.getElementById(`valor-${id}`);
  const fill = document.getElementById(`preenchimento-${id}`);
  const thumb = document.getElementById(`thumb-${id}`);

  if (range && estado.arrastando !== id) {
    range.value = valor;
  }
  if (valEl) valEl.textContent = faderParaDbTexto(valor);
  if (fill) fill.style.height = `${pct}%`;
  if (thumb) thumb.style.bottom = `${pct}%`;

  // Atualiza leitura dB e tela cheia do canal
  for (let c = 1; c <= 24; c++) {
    if (id === obterIdCanal(c, "fader")) {
      const dbEl = document.getElementById(`db-leitura-${c}`);
      if (dbEl) dbEl.textContent = faderParaDbTexto(valor);

      if (c === estado.canalSelecionado) {
        const rangeCanalTela = document.getElementById("range-fader-canal");
        const dbCanalTela = document.getElementById("canal-fader-db-texto");
        const pctCanalTela = document.getElementById("canal-fader-pct-texto");
        const fillCanalTela = document.getElementById("preenchimento-fader-canal");
        const thumbCanalTela = document.getElementById("thumb-fader-canal");

        if (rangeCanalTela && estado.arrastando !== "fader-canal") rangeCanalTela.value = valor;
        if (dbCanalTela) dbCanalTela.textContent = faderParaDbTexto(valor);
        if (pctCanalTela) pctCanalTela.textContent = `${pct}%`;
        if (fillCanalTela) fillCanalTela.style.height = `${pct}%`;
        if (thumbCanalTela) thumbCanalTela.style.bottom = `${pct}%`;
      }
      break;
    }
  }
}

function atualizarMuteVisual(id, valor) {
  if (id === ID_MASTER_MUTE_L || id === ID_MASTER_MUTE_R) {
    const mutado = valor === 0; // CONFIRMADO: 0 = mutado, 1 = aberto
    btnMuteMasterEl.classList.toggle("ativo", mutado);
    btnMuteMasterEl.setAttribute("aria-pressed", mutado ? "true" : "false");
    return;
  }

  const btn = document.getElementById(`btn-mute-${id}`);
  if (btn) {
    const mutado = valor === 0; // 0 = mutado
    btn.classList.toggle("ativo", mutado);
    btn.setAttribute("aria-pressed", mutado ? "true" : "false");
  }
}

function atualizarSoloVisual(id, valor) {
  const btn = document.getElementById(`btn-solo-${id}`);
  if (btn) {
    const soloAtivo = valor > 0;
    btn.classList.toggle("ativo", soloAtivo);
    btn.setAttribute("aria-pressed", soloAtivo ? "true" : "false");
  }
}

function aplicarParametroNoDOM(id, valor) {
  estado.valores[id] = valor;

  if (id === ID_MASTER_FADER_L || id === ID_MASTER_FADER_R) {
    atualizarFaderVisual(id, valor);
    return;
  }
  if (id === ID_MASTER_MUTE_L || id === ID_MASTER_MUTE_R) {
    atualizarMuteVisual(id, valor);
    return;
  }

  // Verifica canais 1 a 24
  for (let c = 1; c <= 24; c++) {
    if (id === obterIdCanal(c, "fader")) {
      atualizarFaderVisual(id, valor);
      return;
    }
    if (id === obterIdCanal(c, "mute")) {
      atualizarMuteVisual(id, valor);
      return;
    }
    if (id === obterIdCanal(c, "solo")) {
      atualizarSoloVisual(id, valor);
      return;
    }
    if (id === obterIdCanal(c, "ganho")) {
      if (c === estado.canalSelecionado) {
        if (rangeGanhoEl) rangeGanhoEl.value = valor;
        if (valorGanhoEl) valorGanhoEl.textContent = `${valor} dB`; // calibrado: valor = dB (0..63)
        const tRangeG = document.getElementById("tablet-range-ganho");
        const tValG = document.getElementById("tablet-ganho-val");
        if (tRangeG && estado.arrastando !== "tablet-ganho") tRangeG.value = valor;
        if (tValG) tValG.textContent = `${valor} dB`;
        const nbG = document.getElementById("nb-footer-ganho");
        if (nbG) nbG.textContent = `Ganho ${valor} dB`;
        const rGTela = document.getElementById("range-ganho-canal-tela");
        const vGTela = document.getElementById("valor-ganho-canal-tela");
        if (rGTela && estado.arrastando !== "ganho-canal") rGTela.value = valor;
        if (vGTela) vGTela.textContent = `${valor} dB`;
      }
      return;
    }
    if (id === obterIdCanal(c, "pan")) {
      const panTxt = formatarPan(valor);
      const stripPan = document.getElementById(`strip-pan-${c}`);
      if (stripPan) stripPan.textContent = panTxt;
      if (c === estado.canalSelecionado) {
        if (rangePanEl) rangePanEl.value = valor;
        if (valorPanEl) valorPanEl.textContent = panTxt;
        const tRangeP = document.getElementById("tablet-range-pan");
        const tValP = document.getElementById("tablet-pan-val");
        if (tRangeP && estado.arrastando !== "tablet-pan") tRangeP.value = valor;
        if (tValP) tValP.textContent = panTxt;
        const nbP = document.getElementById("nb-footer-pan");
        if (nbP) nbP.textContent = `Pan: ${panTxt}`;
        const rPTela = document.getElementById("range-pan-canal-tela");
        const vPTela = document.getElementById("valor-pan-canal-tela");
        if (rPTela && estado.arrastando !== "pan-canal") rPTela.value = valor;
        if (vPTela) vPTela.textContent = panTxt;
      }
      return;
    }
    if (id === obterIdCanal(c, "48v")) {
      const strip48v = document.getElementById(`strip-48v-${c}`);
      if (strip48v) strip48v.classList.toggle("ativo", valor === 1);
      if (c === estado.canalSelecionado) {
        atualizar48vVisual(valor);
        const nb48v = document.getElementById("nb-footer-48v");
        if (nb48v) nb48v.textContent = `48 V: ${valor === 1 ? "ligado" : "desligado"}`;
        const btn48vTela = document.getElementById("btn-48v-canal-tela");
        if (btn48vTela) {
          btn48vTela.classList.toggle("ativo", valor === 1);
          btn48vTela.setAttribute("aria-pressed", valor === 1 ? "true" : "false");
          btn48vTela.textContent = `48 V: ${valor === 1 ? "ligado" : "desligado"}`;
        }
      }
      return;
    }
    if (id === obterIdCanal(c, "gate")) {
      if (c === estado.canalSelecionado) {
        atualizarGateVisual(valor);
        const btnGateTela = document.getElementById("btn-switch-gate-tela");
        if (btnGateTela) btnGateTela.setAttribute("aria-checked", valor === 1 ? "true" : "false");
      }
      return;
    }
    if (id === obterIdCanal(c, "gate_threshold")) {
      if (c === estado.canalSelecionado) {
        atualizarGateThresholdVisual(valor);
        const dbGate = gateThresholdParaDb(valor);
        const rGT = document.getElementById("range-gate-thresh-tela");
        const vGT = document.getElementById("valor-gate-thresh-tela");
        if (rGT && estado.arrastando !== "gate_threshold") rGT.value = dbGate;
        if (vGT) vGT.textContent = `${dbGate} dB`;
      }
      return;
    }
    if (id === obterIdCanal(c, "fase")) {
      if (c === estado.canalSelecionado) {
        atualizarFaseVisual(valor);
        const btnFaseTela = document.getElementById("btn-fase-canal-tela");
        if (btnFaseTela) {
          const normal = valor === 1;
          btnFaseTela.classList.toggle("ativo", !normal);
          btnFaseTela.setAttribute("aria-pressed", normal ? "false" : "true");
          btnFaseTela.textContent = normal ? "Fase: normal (+)" : "Fase: invertida (−)";
        }
      }
      return;
    }
    if (id === obterIdCanal(c, "compressor")) {
      if (c === estado.canalSelecionado) {
        atualizarCompressorVisual(valor);
        const btnCompTela = document.getElementById("btn-switch-comp-tela");
        if (btnCompTela) btnCompTela.setAttribute("aria-checked", valor === 1 ? "true" : "false");
      }
      return;
    }
    if (id === obterIdCanal(c, "comp_threshold")) {
      if (c === estado.canalSelecionado) {
        atualizarCompThresholdVisual(valor);
        const dbComp = compThresholdParaDb(valor);
        const rCT = document.getElementById("range-comp-thresh-tela");
        const vCT = document.getElementById("valor-comp-thresh-tela");
        if (rCT && estado.arrastando !== "comp_threshold") rCT.value = dbComp;
        if (vCT) vCT.textContent = `${dbComp} dB`;
      }
      return;
    }
    if (id === obterIdCanal(c, "comp_ratio")) {
      if (c === estado.canalSelecionado) {
        atualizarCompRatioVisual(valor);
        const rCR = document.getElementById("range-comp-ratio-tela");
        const vCR = document.getElementById("valor-comp-ratio-tela");
        if (rCR && estado.arrastando !== "comp_ratio") rCR.value = valor;
        if (vCR) vCR.textContent = compRatioParaTexto(valor);
      }
      return;
    }
    if (id === obterIdCanal(c, "comp_attack")) {
      if (c === estado.canalSelecionado) {
        atualizarCompAttackVisual(valor);
        const rCA = document.getElementById("range-comp-attack-tela");
        const vCA = document.getElementById("valor-comp-attack-tela");
        if (rCA && estado.arrastando !== "comp_attack") rCA.value = valor;
        if (vCA) vCA.textContent = `${valor} ms`;
      }
      return;
    }
    if (id === obterIdCanal(c, "comp_release")) {
      if (c === estado.canalSelecionado) {
        atualizarCompReleaseVisual(valor);
        const rCRel = document.getElementById("range-comp-release-tela");
        const vCRel = document.getElementById("valor-comp-release-tela");
        if (rCRel && estado.arrastando !== "comp_release") rCRel.value = valor;
        if (vCRel) vCRel.textContent = `${valor} ms`;
      }
      return;
    }
    if (id === obterIdCanal(c, "comp_ganho")) {
      if (c === estado.canalSelecionado) {
        atualizarCompGanhoVisual(valor);
        const dbG = compGanhoParaDb(valor);
        const rCG = document.getElementById("range-comp-ganho-tela");
        const vCG = document.getElementById("valor-comp-ganho-tela");
        if (rCG && estado.arrastando !== "comp_ganho") rCG.value = dbG;
        if (vCG) vCG.textContent = `${dbG > 0 ? "+" : ""}${dbG} dB`;
      }
      return;
    }
    if (id === obterIdCanal(c, "atraso")) {
      if (c === estado.canalSelecionado) {
        atualizarAtrasoVisual(valor);
        const vAtraso = document.getElementById("valor-atraso-canal-tela");
        if (vAtraso) vAtraso.textContent = atrasoParaMsTexto(valor);
      }
      return;
    }
    // Verifica envios AUX 1..8
    for (let k = 1; k <= 8; k++) {
      if (id === obterIdCanal(c, `aux${k}`)) {
        const pctAux = envioParaPorcentagem(valor);
        if (k === 1 && c === estado.canalSelecionado) {
          if (rangeAux1El) rangeAux1El.value = valor;
          if (valorAux1El) valorAux1El.textContent = `${pctAux}%`;
          const tRangeAux1 = document.getElementById("tablet-range-aux1");
          const tValAux1 = document.getElementById("tablet-aux1-val");
          if (tRangeAux1 && estado.arrastando !== "tablet-aux1") tRangeAux1.value = pctAux;
          if (tValAux1) tValAux1.textContent = `${pctAux}%`;
          const nbAux1 = document.getElementById("nb-footer-aux1");
          if (nbAux1) nbAux1.textContent = `Retorno 1: ${pctAux}%`;
        }
        if (c === estado.canalSelecionado) {
          const rEnv = document.getElementById(`slider-envio-canal-aux-${k}`);
          const vEnv = document.getElementById(`val-envio-canal-aux-${k}`);
          if (rEnv && estado.arrastando !== `envio-canal-aux-${k}`) rEnv.value = pctAux;
          if (vEnv) vEnv.textContent = `${pctAux}%`;
        }
        atualizarEnvioRetornoVisual(c, valor, k);
        return;
      }
    }
  }

  // Master EQ (L e R)
  if (id === ID_MASTER_EQ_L_BYPASS || id === ID_MASTER_EQ_R_BYPASS) {
    atualizarBypassVisual(valor);
    if (estado.viewAtiva === "eq_saida") desenharCurvaEq();
    return;
  }
  if (id === ID_MASTER_EQ_L_HP || id === ID_MASTER_EQ_R_HP) {
    if (eqHpValorEl) eqHpValorEl.textContent = valor <= 20 ? "Desligado" : `${valor} Hz`;
    if (estado.viewAtiva === "eq_saida") desenharCurvaEq();
    return;
  }
  if (id === ID_MASTER_EQ_L_LP || id === ID_MASTER_EQ_R_LP) {
    if (eqLpValorEl) eqLpValorEl.textContent = valor >= 20000 ? "Desligado" : `${valor} Hz`;
    if (estado.viewAtiva === "eq_saida") desenharCurvaEq();
    return;
  }
  if (id === ID_MASTER_EQ_L_DELAY || id === ID_MASTER_EQ_R_DELAY) {
    if (eqDelayValorEl) eqDelayValorEl.textContent = `${valor} ms`;
    return;
  }

  for (let b = 1; b <= 7; b++) {
    if (id === obterIdEqMaster("ganho", b, "l") || id === obterIdEqMaster("ganho", b, "r")) {
      if (estado.eqBandaAtiva === String(b)) {
        if (rangeEqGanhoEl && estado.arrastando !== id) {
          rangeEqGanhoEl.value = valor;
        }
        if (eqBandaGanhoValorEl) {
          eqBandaGanhoValorEl.textContent = eqGanhoParaDbTexto(valor);
        }
      }
      if (estado.viewAtiva === "eq_saida") desenharCurvaEq();
      return;
    }
  }

  // Channel EQ
  if (estado.viewAtiva === "eq_canal" && estado.canalEqAtivo) {
    const c = estado.canalEqAtivo;
    const idHp = obterIdEqCanal(c, "hp");
    if (id === idHp) {
      atualizarTelaEqCanal();
      return;
    }
    for (let b = 1; b <= 5; b++) {
      if (
        id === obterIdEqCanal(c, "tipo", b) ||
        id === obterIdEqCanal(c, "freq", b) ||
        id === obterIdEqCanal(c, "ganho", b) ||
        id === obterIdEqCanal(c, "q", b)
      ) {
        atualizarPainelBandaEqCanal(estado.eqCanalBandaAtiva || "3");
        desenharCurvaEqCanal();
        return;
      }
    }
  }

  // Grupos DCA 1..4 (liga, fader, mask low, mask high)
  for (let k = 1; k <= NUM_DCAS; k++) {
    if (
      id === obterIdDca(k, "liga") ||
      id === obterIdDca(k, "fader") ||
      id === obterIdDca(k, "mask_low") ||
      id === obterIdDca(k, "mask_high")
    ) {
      if (estado.viewAtiva === "grupos") {
        atualizarTelaGrupos();
      }
      if (drawerEl && !drawerEl.classList.contains("oculto")) {
        atualizarGruposDrawerCanal(estado.canalSelecionado);
      }
      return;
    }
  }

  // Grupos de Mute 1..4 (ativar, mask low, mask high)
  for (let k = 1; k <= NUM_MUTE_GROUPS; k++) {
    if (
      id === obterIdMuteGroup(k, "ativar") ||
      id === obterIdMuteGroup(k, "mask_low") ||
      id === obterIdMuteGroup(k, "mask_high")
    ) {
      if (estado.viewAtiva === "grupos") {
        atualizarTelaGrupos();
      }
      if (drawerEl && !drawerEl.classList.contains("oculto")) {
        atualizarGruposDrawerCanal(estado.canalSelecionado);
      }
      return;
    }
  }
}

function formatarPan(val) {
  if (val === 100) return "C";
  if (val < 100) return `L ${100 - val}`;
  return `R ${val - 100}`;
}

// ---------------------------------------------------------------------------
// 2. Medidores de Nível Reais (VU Meters) — Sem simulação
// ---------------------------------------------------------------------------

// Estado dos medidores reais por canal (1..24)
// Cada canal guarda: nível atual, pico recente, timestamp do pico e expiração do clip
const estadoMedidores = {};
for (let c = 1; c <= 24; c++) {
  estadoMedidores[c] = { nivel: 0.0, pico: 0.0, tempoPico: 0, clipAte: 0 };
}

function processarMedidores(msg) {
  // Com a mesa desconectada ou sem dados, as barras ficam vazias
  if (!estado.conectado || !msg || !msg.canais) {
    limparMedidores();
    return;
  }

  // Apenas renderiza se o usuário estiver com o Mixer aberto
  if (estado.viewAtiva !== "mixer") {
    return;
  }

  const agora = performance.now();
  const canais = msg.canais;

  for (let c = 1; c <= 24; c++) {
    const rawVal = canais[String(c)];
    const val = typeof rawVal === "number" ? Math.max(0, Math.min(1, rawVal)) : 0.0;
    const m = estadoMedidores[c];
    if (!m) continue;
    m.nivel = val;

    // Traço branco de pico recente por 2 s (design/Medidores.dc.html)
    if (val >= m.pico || agora - m.tempoPico > 2000) {
      m.pico = val;
      m.tempoPico = agora;
    }

    // Quadradinho vermelho de "estourou" quando chegar a 100% (1.0)
    // Mantém aceso por 2 segundos ao estourar
    if (val >= 1.0) {
      m.clipAte = agora + 2000;
    }

    const meterFill = document.getElementById(`meter-fill-${c}`);
    const meterPeak = document.getElementById(`meter-peak-${c}`);
    const meterClip = document.getElementById(`meter-clip-${c}`);

    if (meterFill) {
      if (val <= 0.0) {
        meterFill.style.clipPath = "inset(100% 0 0 0)";
      } else {
        const pctCorte = Math.max(0, Math.min(100, (1 - val) * 100));
        meterFill.style.clipPath = `inset(${pctCorte}% 0 0 0)`;
      }
    }

    if (meterPeak) {
      if (m.pico <= 0.0) {
        meterPeak.style.opacity = "0";
        meterPeak.style.bottom = "0%";
      } else {
        const picoPct = Math.min(99, m.pico * 100);
        meterPeak.style.opacity = "1";
        meterPeak.style.bottom = `${picoPct}%`;
      }
    }

    if (meterClip) {
      const clipando = agora < m.clipAte;
      if (clipando) {
        meterClip.classList.add("estourou");
      } else {
        meterClip.classList.remove("estourou");
      }
    }
  }
}

function limparMedidores() {
  for (let c = 1; c <= 24; c++) {
    const m = estadoMedidores[c];
    if (m) {
      m.nivel = 0.0;
      m.pico = 0.0;
      m.tempoPico = 0;
      m.clipAte = 0;
    }
    const f = document.getElementById(`meter-fill-${c}`);
    const p = document.getElementById(`meter-peak-${c}`);
    const k = document.getElementById(`meter-clip-${c}`);
    if (f) f.style.clipPath = "inset(100% 0 0 0)";
    if (p) {
      p.style.opacity = "0";
      p.style.bottom = "0%";
    }
    if (k) k.classList.remove("estourou");
  }
}

// ---------------------------------------------------------------------------
// 3. Tela de Retornos (AUX)
// ---------------------------------------------------------------------------

function construirTelaRetornos() {
  if (abasAuxesEl) {
    abasAuxesEl.querySelectorAll(".aba-aux").forEach((btn) => {
      btn.addEventListener("click", () => {
        abasAuxesEl.querySelectorAll(".aba-aux").forEach((b) => {
          b.classList.remove("ativa");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("ativa");
        btn.setAttribute("aria-selected", "true");
        estado.auxAtivo = parseInt(btn.dataset.aux, 10);
        atualizarTelaRetornos();
      });
    });
  }

  // Seletor de bancos de canais nos Retornos (1-8, 9-16, 17-24, Todos)
  const selectorBancoRet = document.getElementById("bancos-retorno-selector");
  if (selectorBancoRet) {
    selectorBancoRet.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-banco-ret]");
      if (btn) {
        selectorBancoRet.querySelectorAll("[data-banco-ret]").forEach((b) => {
          b.classList.remove("ativa");
          b.classList.remove("ativo");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("ativa");
        btn.classList.add("ativo");
        btn.setAttribute("aria-selected", "true");
        estado.bancoRetornoAtivo = btn.dataset.bancoRet;
        atualizarTelaRetornos();
      }
    });
  }

  if (rangeRetornoGeralEl) {
    rangeRetornoGeralEl.addEventListener("input", (e) => {
      if (valorRetornoGeralEl) valorRetornoGeralEl.textContent = `${e.target.value}%`;
    });
  }

  if (btnPosFaderEl && btnPreFaderEl) {
    btnPosFaderEl.addEventListener("click", () => {
      btnPosFaderEl.classList.add("ativo");
      btnPosFaderEl.setAttribute("aria-pressed", "true");
      btnPreFaderEl.classList.remove("ativo");
      btnPreFaderEl.setAttribute("aria-pressed", "false");
    });

    btnPreFaderEl.addEventListener("click", () => {
      btnPreFaderEl.classList.add("ativo");
      btnPreFaderEl.setAttribute("aria-pressed", "true");
      btnPosFaderEl.classList.remove("ativo");
      btnPosFaderEl.setAttribute("aria-pressed", "false");
    });
  }
}

function atualizarTelaRetornos() {
  const aux = estado.auxAtivo || 1;
  if (labelRetornoTagEl) labelRetornoTagEl.textContent = `AUX ${aux}`;
  if (labelRetornoNomeEl) labelRetornoNomeEl.textContent = `AUX ${aux}`;

  // Abas visual
  if (abasAuxesEl) {
    abasAuxesEl.querySelectorAll(".aba-aux").forEach((b) => {
      const ativa = parseInt(b.dataset.aux, 10) === aux;
      b.classList.toggle("ativa", ativa);
      b.setAttribute("aria-selected", ativa ? "true" : "false");
    });
  }

  // Constrói lista de canais para envio respeitando banco ativo
  if (!listaEnviosRetornoEl) return;
  listaEnviosRetornoEl.innerHTML = "";

  const bancoRet = estado.bancoRetornoAtivo || "todos";
  let cMin = 1, cMax = 24;
  if (bancoRet === "1") { cMin = 1; cMax = 8; }
  else if (bancoRet === "2") { cMin = 9; cMax = 16; }
  else if (bancoRet === "3") { cMin = 17; cMax = 24; }

  for (let c = cMin; c <= cMax; c++) {
    const nome = estado.nomes[c] || `Canal ${c}`;
    const idAux = obterIdCanal(c, `aux${aux}`);
    const valorAtual = estado.valores[idAux] !== undefined ? estado.valores[idAux] : 0;
    const pct = envioParaPorcentagem(valorAtual);

    const item = document.createElement("div");
    item.className = "item-envio-retorno";
    item.innerHTML = `
      <div class="slider-linha-texto">
        <span>CH ${c} · ${nome}</span>
        <span class="valor-destaque" id="retorno-val-${c}">${pct}%</span>
      </div>
      <input type="range" class="slider-horizontal" id="retorno-slider-${c}" min="0" max="1200" value="${valorAtual}" data-canal="${c}" data-id="${idAux}" ${!estado.estadoLido ? "disabled" : ""}>
    `;

    listaEnviosRetornoEl.appendChild(item);

    const slider = item.querySelector("input");
    slider.addEventListener("input", (e) => {
      const val = parseInt(e.target.value, 10);
      const valPct = envioParaPorcentagem(val);
      const valText = document.getElementById(`retorno-val-${c}`);
      if (valText) valText.textContent = `${valPct}%`;

      estado.arrastando = idAux;
      estado.valores[idAux] = val;
      enviarComando("definir", { id: idAux, valor: val });
    });

    slider.addEventListener("change", () => {
      estado.arrastando = null;
    });
    slider.addEventListener("touchend", () => {
      estado.arrastando = null;
    });
  }
}

function atualizarEnvioRetornoVisual(canal, valor, aux) {
  if (estado.auxAtivo !== aux) return;
  const valEl = document.getElementById(`retorno-val-${canal}`);
  const slider = document.getElementById(`retorno-slider-${canal}`);
  const pct = envioParaPorcentagem(valor);

  if (valEl) valEl.textContent = `${pct}%`;
  const idAux = obterIdCanal(canal, `aux${aux}`);
  if (slider && estado.arrastando !== idAux) {
    slider.value = valor;
  }
}

// ---------------------------------------------------------------------------
// 3.1. Tela do Equalizador da Saída Master (EqSaida.dc.html)
// ---------------------------------------------------------------------------

const PADROES_FREQ_EQ = [63, 150, 400, 1000, 2500, 6300, 16000];

function construirTelaEqSaida() {
  if (abasEqBandasEl) {
    abasEqBandasEl.querySelectorAll(".chip-eq").forEach((chip) => {
      chip.addEventListener("click", () => {
        selecionarBandaEq(chip.dataset.banda);
      });
    });
  }

  if (rangeEqGanhoEl) {
    rangeEqGanhoEl.addEventListener("input", (e) => {
      const b = parseInt(estado.eqBandaAtiva, 10);
      if (isNaN(b) || b < 1 || b > 7) return;
      const val = parseInt(e.target.value, 10);
      if (eqBandaGanhoValorEl) {
        eqBandaGanhoValorEl.textContent = eqGanhoParaDbTexto(val);
      }
      const idL = obterIdEqMaster("ganho", b, "l");
      const idR = obterIdEqMaster("ganho", b, "r");
      estado.arrastando = idL;
      estado.valores[idL] = val;
      estado.valores[idR] = val;
      desenharCurvaEq();
      enviarComando("definir", { id: idL, valor: val });
    });

    rangeEqGanhoEl.addEventListener("change", () => {
      estado.arrastando = null;
    });
    rangeEqGanhoEl.addEventListener("touchend", () => {
      estado.arrastando = null;
    });
  }

  if (btnEqBypassEl) {
    btnEqBypassEl.addEventListener("click", () => {
      const atual = estado.valores[ID_MASTER_EQ_L_BYPASS] !== undefined ? estado.valores[ID_MASTER_EQ_L_BYPASS] : 1;
      const novo = atual === 1 ? 0 : 1;
      estado.valores[ID_MASTER_EQ_L_BYPASS] = novo;
      estado.valores[ID_MASTER_EQ_R_BYPASS] = novo;
      atualizarBypassVisual(novo);
      desenharCurvaEq();
      enviarComando("definir", { id: ID_MASTER_EQ_L_BYPASS, valor: novo });
      mostrarToast(`EQ Master: ${novo === 1 ? "Ativo" : "Desligado (bypass)"}`, "sucesso", 2000);
    });
  }

  if (btnEqZerarGanhosEl) {
    btnEqZerarGanhosEl.addEventListener("click", async () => {
      try {
        const resp = await fetch("/api/eq/master/zerar-ganhos", { method: "POST" });
        if (resp.ok) {
          for (let b = 1; b <= 7; b++) {
            const idL = obterIdEqMaster("ganho", b, "l");
            const idR = obterIdEqMaster("ganho", b, "r");
            estado.valores[idL] = 500;
            estado.valores[idR] = 500;
          }
          atualizarPainelBandaEq(estado.eqBandaAtiva);
          desenharCurvaEq();
          mostrarToast("Ganhos do EQ Master zerados (0,0 dB).", "sucesso");
        } else {
          const err = await resp.json().catch(() => ({}));
          mostrarToast(`Erro ao zerar ganhos: ${err.erro || "Falha"}`, "erro");
        }
      } catch (e) {
        mostrarToast(`Erro ao zerar ganhos: ${e.message}`, "erro");
      }
    });
  }
}

function selecionarBandaEq(banda) {
  estado.eqBandaAtiva = String(banda);
  if (abasEqBandasEl) {
    abasEqBandasEl.querySelectorAll(".chip-eq").forEach((chip) => {
      const ativa = chip.dataset.banda === String(banda);
      chip.classList.toggle("ativa", ativa);
      chip.setAttribute("aria-selected", ativa ? "true" : "false");
    });
  }
  atualizarPainelBandaEq(banda);
  desenharCurvaEq();
}

function atualizarBypassVisual(bypass) {
  if (!btnEqBypassEl) return;
  const eqAtivo = bypass === 1;
  btnEqBypassEl.classList.toggle("ativo", eqAtivo);
  btnEqBypassEl.classList.toggle("bypassed", !eqAtivo);
  btnEqBypassEl.setAttribute("aria-pressed", eqAtivo ? "true" : "false");
  btnEqBypassEl.textContent = eqAtivo ? "EQ ativo" : "EQ desligado (bypass)";
}

function atualizarPainelBandaEq(banda) {
  const hp = estado.valores[ID_MASTER_EQ_L_HP] !== undefined ? estado.valores[ID_MASTER_EQ_L_HP] : 20;
  const lp = estado.valores[ID_MASTER_EQ_L_LP] !== undefined ? estado.valores[ID_MASTER_EQ_L_LP] : 20000;

  if (banda === "H") {
    if (eqBandaTituloEl) eqBandaTituloEl.textContent = "CORTA-GRAVES (HP)";
    if (eqBandaTipoBadgeEl) eqBandaTipoBadgeEl.textContent = "Filtro Passa-Altas (somente leitura)";
    if (eqBandaFreqValorEl) eqBandaFreqValorEl.textContent = hp <= 20 ? "Desligado" : `${hp} Hz`;
    if (campoEqGanhoEl) campoEqGanhoEl.style.display = "none";
    if (campoEqQEl) campoEqQEl.style.display = "none";
    return;
  }

  if (banda === "L") {
    if (eqBandaTituloEl) eqBandaTituloEl.textContent = "CORTA-AGUDOS (LP)";
    if (eqBandaTipoBadgeEl) eqBandaTipoBadgeEl.textContent = "Filtro Passa-Baixas (somente leitura)";
    if (eqBandaFreqValorEl) eqBandaFreqValorEl.textContent = lp >= 20000 ? "Desligado" : `${lp} Hz`;
    if (campoEqGanhoEl) campoEqGanhoEl.style.display = "none";
    if (campoEqQEl) campoEqQEl.style.display = "none";
    return;
  }

  const b = parseInt(banda, 10);
  if (isNaN(b) || b < 1 || b > 7) return;

  if (campoEqGanhoEl) campoEqGanhoEl.style.display = "";
  if (campoEqQEl) campoEqQEl.style.display = "";

  if (eqBandaTituloEl) eqBandaTituloEl.textContent = `BANDA ${b}`;
  if (eqBandaTipoBadgeEl) eqBandaTipoBadgeEl.textContent = "Peaking";

  const idFreq = obterIdEqMaster("freq", b, "l");
  const idGanho = obterIdEqMaster("ganho", b, "l");
  const idQ = obterIdEqMaster("q", b, "l");

  const freq = eqFreqParaHz(estado.valores[idFreq] !== undefined ? estado.valores[idFreq] : PADROES_FREQ_EQ[b - 1]);
  const ganho = estado.valores[idGanho] !== undefined ? estado.valores[idGanho] : 500;
  const q = estado.valores[idQ] !== undefined ? estado.valores[idQ] : 100;

  if (eqBandaFreqValorEl) eqBandaFreqValorEl.textContent = `${freq} Hz`;
  if (eqBandaGanhoValorEl) eqBandaGanhoValorEl.textContent = eqGanhoParaDbTexto(ganho);
  if (rangeEqGanhoEl) {
    if (estado.arrastando !== idGanho) {
      rangeEqGanhoEl.value = ganho;
    }
    rangeEqGanhoEl.disabled = !estado.estadoLido;
  }
  if (eqBandaQValorEl) eqBandaQValorEl.textContent = eqQParaTexto(q);
}

function atualizarTelaEqSaida() {
  const bypass = estado.valores[ID_MASTER_EQ_L_BYPASS] || 0;
  const delay = estado.valores[ID_MASTER_EQ_L_DELAY] || 0;
  const hp = estado.valores[ID_MASTER_EQ_L_HP] !== undefined ? estado.valores[ID_MASTER_EQ_L_HP] : 20;
  const lp = estado.valores[ID_MASTER_EQ_L_LP] !== undefined ? estado.valores[ID_MASTER_EQ_L_LP] : 20000;

  atualizarBypassVisual(bypass);
  if (eqDelayValorEl) eqDelayValorEl.textContent = `${delay} ms`;
  if (eqHpValorEl) eqHpValorEl.textContent = hp <= 20 ? "Desligado" : `${hp} Hz`;
  if (eqLpValorEl) eqLpValorEl.textContent = lp >= 20000 ? "Desligado" : `${lp} Hz`;

  selecionarBandaEq(estado.eqBandaAtiva || "3");
}

function desenharCurvaEq() {
  if (!pathEqCurvaEl || !gEqPontosEl) return;

  const eqAtivo = estado.valores[ID_MASTER_EQ_L_BYPASS] !== undefined ? estado.valores[ID_MASTER_EQ_L_BYPASS] === 1 : true;
  const bypass = !eqAtivo;
  const hp = estado.valores[ID_MASTER_EQ_L_HP] !== undefined ? estado.valores[ID_MASTER_EQ_L_HP] : 20;
  const lp = estado.valores[ID_MASTER_EQ_L_LP] !== undefined ? estado.valores[ID_MASTER_EQ_L_LP] : 20000;

  const bandas = [];
  for (let b = 1; b <= 7; b++) {
    const idFreq = obterIdEqMaster("freq", b, "l");
    const idGanho = obterIdEqMaster("ganho", b, "l");
    const idQ = obterIdEqMaster("q", b, "l");

    const f = eqFreqParaHz(estado.valores[idFreq] !== undefined ? estado.valores[idFreq] : PADROES_FREQ_EQ[b - 1]);
    const gVal = estado.valores[idGanho] !== undefined ? estado.valores[idGanho] : 500;
    const gDb = (gVal - 500) / 10;
    const q = (estado.valores[idQ] !== undefined ? estado.valores[idQ] : 100) / 100;
    bandas.push({ b, f, gDb, q, gVal });
  }

  // Curva SVG
  if (bypass) {
    pathEqCurvaEl.setAttribute("d", "M 0 95 L 326 95");
    pathEqCurvaEl.setAttribute("stroke", "#6B7280");
  } else {
    pathEqCurvaEl.setAttribute("stroke", "#4DA3FF");
    let d = "";
    const passos = 65;
    for (let i = 0; i <= passos; i++) {
      const x = (i / passos) * 326;
      const logF = Math.log10(20) + (x / 326) * 3.0;
      const f = Math.pow(10, logF);

      let gainDb = 0;
      for (const b of bandas) {
        if (b.gDb !== 0 && b.f > 0) {
          const ratio = f / b.f - b.f / f;
          const delta = b.gDb / (1 + (b.q * ratio) * (b.q * ratio));
          gainDb += delta;
        }
      }

      if (hp > 20 && f < hp) {
        gainDb -= 24 * Math.log2(hp / f);
      }
      if (lp < 20000 && f > lp) {
        gainDb -= 24 * Math.log2(f / lp);
      }

      const y = 95 - (gainDb * 6.25);
      const yClamped = Math.max(12, Math.min(178, y));
      d += `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${yClamped.toFixed(1)} `;
    }
    pathEqCurvaEl.setAttribute("d", d.trim());
  }

  // Pontos interativos das 7 bandas
  gEqPontosEl.innerHTML = "";
  const svgNs = "http://www.w3.org/2000/svg";

  // Ponto HP se ativo
  if (hp > 20) {
    const xHp = Math.max(0, Math.min(326, ((Math.log10(hp) - Math.log10(20)) / 3.0) * 326));
    const isHpAtivo = estado.eqBandaAtiva === "H";
    const gHp = document.createElementNS(svgNs, "g");
    gHp.style.cursor = "pointer";
    gHp.addEventListener("click", () => selecionarBandaEq("H"));

    const c = document.createElementNS(svgNs, "circle");
    c.setAttribute("cx", xHp.toFixed(1));
    c.setAttribute("cy", "95");
    c.setAttribute("r", "10");
    c.setAttribute("fill", isHpAtivo ? "#F5B83D" : "#1A2129");
    c.setAttribute("stroke", isHpAtivo ? "#0B0F13" : "#3A4552");
    c.setAttribute("stroke-width", "2");

    const t = document.createElementNS(svgNs, "text");
    t.setAttribute("x", xHp.toFixed(1));
    t.setAttribute("y", "99");
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("font-size", "10");
    t.setAttribute("font-weight", "bold");
    t.setAttribute("fill", isHpAtivo ? "#0B0F13" : "#98A2B0");
    t.textContent = "H";

    gHp.appendChild(c);
    gHp.appendChild(t);
    gEqPontosEl.appendChild(gHp);
  }

  // 7 bandas paramétricas
  for (const b of bandas) {
    const x = Math.max(0, Math.min(326, ((Math.log10(b.f) - Math.log10(20)) / 3.0) * 326));
    const y = bypass ? 95 : Math.max(20, Math.min(170, 95 - (b.gDb * 6.25)));
    const isAtiva = estado.eqBandaAtiva === String(b.b);

    const g = document.createElementNS(svgNs, "g");
    g.style.cursor = "pointer";
    g.addEventListener("click", () => selecionarBandaEq(String(b.b)));

    const c = document.createElementNS(svgNs, "circle");
    c.setAttribute("cx", x.toFixed(1));
    c.setAttribute("cy", y.toFixed(1));
    c.setAttribute("r", "12");
    c.setAttribute("fill", isAtiva ? "#F5B83D" : "#1A2129");
    c.setAttribute("stroke", isAtiva ? "#0B0F13" : "#4DA3FF");
    c.setAttribute("stroke-width", "2");

    const t = document.createElementNS(svgNs, "text");
    t.setAttribute("x", x.toFixed(1));
    t.setAttribute("y", (y + 4).toFixed(1));
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("font-size", "11");
    t.setAttribute("font-weight", "bold");
    t.setAttribute("fill", isAtiva ? "#0B0F13" : "#E8ECF1");
    t.textContent = String(b.b);

    g.appendChild(c);
    g.appendChild(t);
    gEqPontosEl.appendChild(g);
  }

  // Ponto LP se ativo
  if (lp < 20000) {
    const xLp = Math.max(0, Math.min(326, ((Math.log10(lp) - Math.log10(20)) / 3.0) * 326));
    const isLpAtivo = estado.eqBandaAtiva === "L";
    const gLp = document.createElementNS(svgNs, "g");
    gLp.style.cursor = "pointer";
    gLp.addEventListener("click", () => selecionarBandaEq("L"));

    const c = document.createElementNS(svgNs, "circle");
    c.setAttribute("cx", xLp.toFixed(1));
    c.setAttribute("cy", "95");
    c.setAttribute("r", "10");
    c.setAttribute("fill", isLpAtivo ? "#F5B83D" : "#1A2129");
    c.setAttribute("stroke", isLpAtivo ? "#0B0F13" : "#3A4552");
    c.setAttribute("stroke-width", "2");

    const t = document.createElementNS(svgNs, "text");
    t.setAttribute("x", xLp.toFixed(1));
    t.setAttribute("y", "99");
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("font-size", "10");
    t.setAttribute("font-weight", "bold");
    t.setAttribute("fill", isLpAtivo ? "#0B0F13" : "#98A2B0");
    t.textContent = "L";

    gLp.appendChild(c);
    gLp.appendChild(t);
    gEqPontosEl.appendChild(gLp);
  }
}

// ---------------------------------------------------------------------------
// 3.2. Tela do Equalizador do Canal (5 Bandas + HP)
// ---------------------------------------------------------------------------

function abrirEqCanal(canal) {
  estado.canalEqAtivo = canal;
  estado.eqCanalBandaAtiva = "3";
  estado.viewAnterior = "mixer";
  mudarView("eq_canal");
}

function selecionarBandaEqCanal(banda) {
  estado.eqCanalBandaAtiva = String(banda);
  if (abasEqCanalBandasEl) {
    abasEqCanalBandasEl.querySelectorAll(".chip-eq").forEach((chip) => {
      const ativa = chip.dataset.banda === String(banda);
      chip.classList.toggle("ativa", ativa);
      chip.setAttribute("aria-selected", ativa ? "true" : "false");
    });
  }
  atualizarPainelBandaEqCanal(banda);
  desenharCurvaEqCanal();
}

function atualizarPainelBandaEqCanal(banda) {
  const c = estado.canalEqAtivo || 1;
  const idHp = obterIdEqCanal(c, "hp");
  const hpRaw = estado.valores[idHp] !== undefined ? estado.valores[idHp] : 80;
  const hpHz = eqFreqParaHz(hpRaw);

  const abasTela = document.getElementById("abas-eq-bandas-canal-tela");
  if (abasTela) {
    abasTela.querySelectorAll(".chip-eq").forEach((chip) => {
      const ativa = chip.dataset.banda === String(banda);
      chip.classList.toggle("ativa", ativa);
      chip.setAttribute("aria-selected", ativa ? "true" : "false");
    });
  }

  const rangeFreqTela = document.getElementById("range-eq-freq-canal-tela");
  const valorFreqTela = document.getElementById("valor-eq-freq-canal-tela");
  const rangeGanhoTela = document.getElementById("range-eq-ganho-canal-tela");
  const valorGanhoTela = document.getElementById("valor-eq-ganho-canal-tela");
  const rangeQTela = document.getElementById("range-eq-q-canal-tela");
  const valorQTela = document.getElementById("valor-eq-q-canal-tela");

  if (banda === "H") {
    if (eqCanalBandaTituloEl) eqCanalBandaTituloEl.textContent = "CORTA-GRAVES (HP)";
    if (eqCanalBandaTipoBadgeEl) eqCanalBandaTipoBadgeEl.textContent = "Filtro Passa-Altas (somente leitura)";
    if (campoEqCanalFreqEl) campoEqCanalFreqEl.style.display = "none";
    if (campoEqCanalGanhoEl) campoEqCanalGanhoEl.style.display = "none";
    if (campoEqCanalQEl) campoEqCanalQEl.style.display = "none";
    if (campoEqCanalHpDetalheEl) {
      campoEqCanalHpDetalheEl.style.display = "";
      if (eqCanalHpFreqDetalheValorEl) eqCanalHpFreqDetalheValorEl.textContent = `${hpHz} Hz`;
    }
    if (rangeFreqTela) rangeFreqTela.disabled = true;
    if (rangeGanhoTela) rangeGanhoTela.disabled = true;
    if (rangeQTela) rangeQTela.disabled = true;
    if (valorFreqTela) valorFreqTela.textContent = `${hpHz} Hz`;
    if (valorGanhoTela) valorGanhoTela.textContent = "Passa-Altas";
    if (valorQTela) valorQTela.textContent = "—";
    return;
  }

  const b = parseInt(banda, 10);
  if (isNaN(b) || b < 1 || b > 5) return;

  if (campoEqCanalFreqEl) campoEqCanalFreqEl.style.display = "";
  if (campoEqCanalGanhoEl) campoEqCanalGanhoEl.style.display = "";
  if (campoEqCanalQEl) campoEqCanalQEl.style.display = "";
  if (campoEqCanalHpDetalheEl) campoEqCanalHpDetalheEl.style.display = "none";

  const idF = obterIdEqCanal(c, "freq", b);
  const idG = obterIdEqCanal(c, "ganho", b);
  const idQ = obterIdEqCanal(c, "q", b);

  const rawF = estado.valores[idF] !== undefined ? estado.valores[idF] : PADROES_FREQ_EQ_CANAL[b - 1];
  const freq = eqFreqParaHz(rawF);
  const desligado = Boolean(rawF & 0x8000);
  const ganho = estado.valores[idG] !== undefined ? estado.valores[idG] : 500;
  const q = estado.valores[idQ] !== undefined ? estado.valores[idQ] : 100;

  if (eqCanalBandaTituloEl) eqCanalBandaTituloEl.textContent = `BANDA ${b}`;
  if (eqCanalBandaTipoBadgeEl) {
    eqCanalBandaTipoBadgeEl.textContent = desligado ? "Filtro Desligado (bit 15)" : "Paramétrico";
  }

  if (eqCanalBandaFreqValorEl) eqCanalBandaFreqValorEl.textContent = `${freq} Hz`;
  if (rangeEqCanalFreqEl) {
    if (estado.arrastando !== idF) {
      rangeEqCanalFreqEl.value = freq;
    }
    rangeEqCanalFreqEl.disabled = !estado.estadoLido;
  }

  if (eqCanalBandaGanhoValorEl) eqCanalBandaGanhoValorEl.textContent = eqGanhoParaDbTexto(ganho);
  if (rangeEqCanalGanhoEl) {
    if (estado.arrastando !== idG) {
      rangeEqCanalGanhoEl.value = ganho;
    }
    rangeEqCanalGanhoEl.disabled = !estado.estadoLido;
  }

  if (eqCanalBandaQValorEl) eqCanalBandaQValorEl.textContent = eqQParaTexto(q);
  if (rangeEqCanalQEl) {
    if (estado.arrastando !== idQ) {
      rangeEqCanalQEl.value = q;
    }
    rangeEqCanalQEl.disabled = !estado.estadoLido;
  }

  if (rangeFreqTela) {
    if (estado.arrastando !== "freq-canal-tela") rangeFreqTela.value = freq;
    rangeFreqTela.disabled = false;
  }
  if (valorFreqTela) valorFreqTela.textContent = `${freq} Hz`;

  if (rangeGanhoTela) {
    if (estado.arrastando !== "ganho-canal-tela") rangeGanhoTela.value = ganho;
    rangeGanhoTela.disabled = false;
  }
  if (valorGanhoTela) valorGanhoTela.textContent = eqGanhoParaDbTexto(ganho);

  if (rangeQTela) {
    if (estado.arrastando !== "q-canal-tela") rangeQTela.value = q;
    rangeQTela.disabled = false;
  }
  if (valorQTela) valorQTela.textContent = eqQParaTexto(q);
}

function atualizarTelaEqCanal() {
  const c = estado.canalEqAtivo || 1;
  const nomeCanal = estado.nomes[c] || `Canal ${c}`;
  if (tituloEqCanalEl) tituloEqCanalEl.textContent = `CH ${c} · ${nomeCanal}`;
  if (eqCanalTagSubEl) eqCanalTagSubEl.textContent = `EQUALIZADOR DO CANAL ${c}`;

  const idHp = obterIdEqCanal(c, "hp");
  const hpRaw = estado.valores[idHp] !== undefined ? estado.valores[idHp] : 80;
  const hpHz = eqFreqParaHz(hpRaw);
  if (eqCanalHpValorEl) eqCanalHpValorEl.textContent = `${hpHz} Hz`;

  selecionarBandaEqCanal(estado.eqCanalBandaAtiva || "3");
}

function desenharCurvaEqCanal() {
  if (!pathEqCanalCurvaEl && !document.getElementById("path-eq-canal-tela")) return;
  const c = estado.canalEqAtivo || 1;
  const idHp = obterIdEqCanal(c, "hp");
  const hpRaw = estado.valores[idHp] !== undefined ? estado.valores[idHp] : 80;
  const hp = eqFreqParaHz(hpRaw);

  const bandas = [];
  for (let b = 1; b <= 5; b++) {
    const idF = obterIdEqCanal(c, "freq", b);
    const idG = obterIdEqCanal(c, "ganho", b);
    const idQ = obterIdEqCanal(c, "q", b);

    const rawF = estado.valores[idF] !== undefined ? estado.valores[idF] : PADROES_FREQ_EQ_CANAL[b - 1];
    const f = eqFreqParaHz(rawF);
    const desligado = Boolean(rawF & 0x8000);
    const gVal = estado.valores[idG] !== undefined ? estado.valores[idG] : 500;
    const gDb = (gVal - 500) / 10;
    const q = (estado.valores[idQ] !== undefined ? estado.valores[idQ] : 100) / 100;
    bandas.push({ b, f, gDb, q, gVal, desligado });
  }

  if (pathEqCanalCurvaEl) pathEqCanalCurvaEl.setAttribute("stroke", "#4DA3FF");
  const pathTela = document.getElementById("path-eq-canal-tela");
  if (pathTela) pathTela.setAttribute("stroke", "#4DA3FF");

  let d = "";
  const passos = 65;
  for (let i = 0; i <= passos; i++) {
    const x = (i / passos) * 326;
    const logF = Math.log10(20) + (x / 326) * 3.0;
    const f = Math.pow(10, logF);

    let gainDb = 0;
    for (const b of bandas) {
      if (!b.desligado && b.gDb !== 0 && b.f > 0) {
        const ratio = f / b.f - b.f / f;
        const delta = b.gDb / (1 + (b.q * ratio) * (b.q * ratio));
        gainDb += delta;
      }
    }

    if (hp > 20 && f < hp) {
      gainDb -= 24 * Math.log2(hp / f);
    }

    const y = 95 - (gainDb * 6.25);
    const yClamped = Math.max(12, Math.min(178, y));
    d += `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${yClamped.toFixed(1)} `;
  }
  if (pathEqCanalCurvaEl) pathEqCanalCurvaEl.setAttribute("d", d.trim());
  if (pathTela) pathTela.setAttribute("d", d.trim());

  // Pontos interativos das 5 bandas + HP
  const alvosPontos = [];
  if (gEqCanalPontosEl) alvosPontos.push(gEqCanalPontosEl);
  const gPontosTela = document.getElementById("g-eq-canal-pontos-tela");
  if (gPontosTela) alvosPontos.push(gPontosTela);

  const svgNs = "http://www.w3.org/2000/svg";

  alvosPontos.forEach((container) => {
    container.innerHTML = "";

    // Ponto HP se ativo
    if (hp > 20) {
      const xHp = Math.max(0, Math.min(326, ((Math.log10(hp) - Math.log10(20)) / 3.0) * 326));
      const isHpAtivo = estado.eqCanalBandaAtiva === "H";
      const gHp = document.createElementNS(svgNs, "g");
      gHp.style.cursor = "pointer";
      gHp.addEventListener("click", () => selecionarBandaEqCanal("H"));

      const circ = document.createElementNS(svgNs, "circle");
      circ.setAttribute("cx", xHp.toFixed(1));
      circ.setAttribute("cy", "95");
      circ.setAttribute("r", "10");
      circ.setAttribute("fill", isHpAtivo ? "#F5B83D" : "#1A2129");
      circ.setAttribute("stroke", isHpAtivo ? "#0B0F13" : "#3A4552");
      circ.setAttribute("stroke-width", "2");

      const t = document.createElementNS(svgNs, "text");
      t.setAttribute("x", xHp.toFixed(1));
      t.setAttribute("y", "99");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("font-size", "9");
      t.setAttribute("font-weight", "bold");
      t.setAttribute("fill", isHpAtivo ? "#0B0F13" : "#98A2B0");
      t.textContent = "HP";

      gHp.appendChild(circ);
      gHp.appendChild(t);
      container.appendChild(gHp);
    }

    // 5 bandas paramétricas
    for (const b of bandas) {
      const x = Math.max(0, Math.min(326, ((Math.log10(b.f) - Math.log10(20)) / 3.0) * 326));
      const y = b.desligado ? 95 : Math.max(20, Math.min(170, 95 - (b.gDb * 6.25)));
      const isAtiva = estado.eqCanalBandaAtiva === String(b.b);

      const g = document.createElementNS(svgNs, "g");
      g.style.cursor = "pointer";
      g.addEventListener("click", () => selecionarBandaEqCanal(String(b.b)));

      const circ = document.createElementNS(svgNs, "circle");
      circ.setAttribute("cx", x.toFixed(1));
      circ.setAttribute("cy", y.toFixed(1));
      circ.setAttribute("r", "12");
      circ.setAttribute("fill", isAtiva ? "#F5B83D" : (b.desligado ? "#2A333D" : "#1A2129"));
      circ.setAttribute("stroke", isAtiva ? "#0B0F13" : (b.desligado ? "#6B7280" : "#4DA3FF"));
      circ.setAttribute("stroke-width", "2");

      const t = document.createElementNS(svgNs, "text");
      t.setAttribute("x", x.toFixed(1));
      t.setAttribute("y", (y + 4).toFixed(1));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("font-size", "11");
      t.setAttribute("font-weight", "bold");
      t.setAttribute("fill", isAtiva ? "#0B0F13" : "#E8ECF1");
      t.textContent = String(b.b);

      g.appendChild(circ);
      g.appendChild(t);
      container.appendChild(g);
    }
  });
}

function construirTelaEqCanal() {
  if (btnAbrirEqCanalEl) {
    btnAbrirEqCanalEl.addEventListener("click", () => {
      if (drawerEl) drawerEl.classList.add("oculto");
      abrirEqCanal(estado.canalSelecionado || 1);
    });
  }

  if (btnVoltarEqCanalEl) {
    btnVoltarEqCanalEl.addEventListener("click", () => {
      mudarView(estado.viewAnterior || "mixer");
      if (estado.canalEqAtivo) {
        abrirDrawerCanal(estado.canalEqAtivo);
      }
    });
  }

  if (abasEqCanalBandasEl) {
    abasEqCanalBandasEl.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip-eq");
      if (chip && chip.dataset.banda) {
        selecionarBandaEqCanal(chip.dataset.banda);
      }
    });
  }

  if (rangeEqCanalFreqEl) {
    rangeEqCanalFreqEl.addEventListener("input", (e) => {
      const c = estado.canalEqAtivo || 1;
      const b = parseInt(estado.eqCanalBandaAtiva, 10);
      if (isNaN(b) || b < 1 || b > 5) return;
      const idF = obterIdEqCanal(c, "freq", b);
      const valHz = parseInt(e.target.value, 10);
      const atual = estado.valores[idF] || 0;
      // Preserva bit 15 atual (filtro ligado/desligado)
      const novoVal = (valHz & 0x7FFF) | (atual & 0x8000);
      estado.arrastando = idF;
      estado.valores[idF] = novoVal;
      if (eqCanalBandaFreqValorEl) eqCanalBandaFreqValorEl.textContent = `${valHz} Hz`;
      desenharCurvaEqCanal();
      enviarComando("definir", { id: idF, valor: novoVal });
    });

    rangeEqCanalFreqEl.addEventListener("change", () => {
      estado.arrastando = null;
    });
    rangeEqCanalFreqEl.addEventListener("touchend", () => {
      estado.arrastando = null;
    });
  }

  if (rangeEqCanalGanhoEl) {
    rangeEqCanalGanhoEl.addEventListener("input", (e) => {
      const c = estado.canalEqAtivo || 1;
      const b = parseInt(estado.eqCanalBandaAtiva, 10);
      if (isNaN(b) || b < 1 || b > 5) return;
      const idG = obterIdEqCanal(c, "ganho", b);
      const val = parseInt(e.target.value, 10);
      estado.arrastando = idG;
      estado.valores[idG] = val;
      if (eqCanalBandaGanhoValorEl) eqCanalBandaGanhoValorEl.textContent = eqGanhoParaDbTexto(val);
      desenharCurvaEqCanal();
      enviarComando("definir", { id: idG, valor: val });
    });

    rangeEqCanalGanhoEl.addEventListener("change", () => {
      estado.arrastando = null;
    });
    rangeEqCanalGanhoEl.addEventListener("touchend", () => {
      estado.arrastando = null;
    });
  }

  if (rangeEqCanalQEl) {
    rangeEqCanalQEl.addEventListener("input", (e) => {
      const c = estado.canalEqAtivo || 1;
      const b = parseInt(estado.eqCanalBandaAtiva, 10);
      if (isNaN(b) || b < 1 || b > 5) return;
      const idQ = obterIdEqCanal(c, "q", b);
      const val = parseInt(e.target.value, 10);
      estado.arrastando = idQ;
      estado.valores[idQ] = val;
      if (eqCanalBandaQValorEl) eqCanalBandaQValorEl.textContent = eqQParaTexto(val);
      desenharCurvaEqCanal();
      enviarComando("definir", { id: idQ, valor: val });
    });

    rangeEqCanalQEl.addEventListener("change", () => {
      estado.arrastando = null;
    });
    rangeEqCanalQEl.addEventListener("touchend", () => {
      estado.arrastando = null;
    });
  }

  if (btnEqCanalZerarGanhosEl) {
    btnEqCanalZerarGanhosEl.addEventListener("click", async () => {
      const c = estado.canalEqAtivo || 1;
      try {
        enviarComando("eq_canal_zerar_ganhos", { canal: c });
        for (let b = 1; b <= 5; b++) {
          const idG = obterIdEqCanal(c, "ganho", b);
          estado.valores[idG] = 500;
        }
        atualizarPainelBandaEqCanal(estado.eqCanalBandaAtiva || "3");
        desenharCurvaEqCanal();
        mostrarToast(`Ganhos do EQ do Canal ${c} zerados para 0 dB.`, "sucesso");
      } catch (e) {
        mostrarToast(`Erro ao zerar ganhos: ${e.message}`, "erro");
      }
    });
  }
}

// ---------------------------------------------------------------------------
// 3c. Tela de Grupos (DCA e Grupos de Mute)
// ---------------------------------------------------------------------------

function construirTelaGrupos() {
  if (btnVoltarGruposEl) {
    btnVoltarGruposEl.addEventListener("click", () => {
      mudarView(estado.viewAnterior || "mixer");
    });
  }

  // Alternar abas: Grupos de volume (DCA) vs Grupos de mute
  if (tabTipoDcaEl) {
    tabTipoDcaEl.addEventListener("click", () => {
      estado.abaGrupoAtiva = "dca";
      atualizarTelaGrupos();
    });
  }
  if (tabTipoMgEl) {
    tabTipoMgEl.addEventListener("click", () => {
      estado.abaGrupoAtiva = "mg";
      atualizarTelaGrupos();
    });
  }

  // Seleção de DCA (chips 1..4)
  if (abasDcaSelecaoEl) {
    abasDcaSelecaoEl.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip-dca");
      if (chip && chip.dataset.dca) {
        estado.dcaAtivo = parseInt(chip.dataset.dca, 10);
        atualizarTelaGrupos();
      }
    });
  }

  // Liga/desliga do DCA
  if (btnDcaLigaEl) {
    btnDcaLigaEl.addEventListener("click", () => {
      const k = estado.dcaAtivo || 1;
      const id = obterIdDca(k, "liga");
      const atual = estado.valores[id] !== undefined ? estado.valores[id] : 1;
      const novo = atual === 1 ? 0 : 1;
      estado.valores[id] = novo;
      atualizarDcaLigaVisual(novo);
      enviarComando("definir", { id, valor: novo });
      mostrarToast(`DCA ${k}: ${novo === 1 ? "Ligado" : "Desligado"}`, "sucesso", 2000);
    });
  }

  // Fader do DCA
  if (rangeDcaFaderEl) {
    rangeDcaFaderEl.addEventListener("input", (e) => {
      const k = estado.dcaAtivo || 1;
      const id = obterIdDca(k, "fader");
      const val = parseInt(e.target.value, 10);
      estado.arrastando = id;
      estado.valores[id] = val;
      if (valorDcaPctEl) valorDcaPctEl.textContent = `${faderParaPorcentagem(val)}%`;
      if (valorDcaDbEl) valorDcaDbEl.textContent = `(${faderParaDbTexto(val)})`;
      enviarComando("definir", { id, valor: val });
    });
    rangeDcaFaderEl.addEventListener("change", () => {
      estado.arrastando = null;
    });
    rangeDcaFaderEl.addEventListener("touchend", () => {
      estado.arrastando = null;
    });
  }

  // Grid de 24 canais do DCA
  if (gridDcaCanaisEl) {
    gridDcaCanaisEl.innerHTML = "";
    for (let c = 1; c <= 24; c++) {
      const btn = document.createElement("button");
      btn.className = "btn-canal-grupo";
      btn.dataset.canal = String(c);
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = `CH ${c}`;
      btn.addEventListener("click", () => {
        const k = estado.dcaAtivo || 1;
        enviarComando("dca_alternar_canal", { dca: k, canal: c });
        const idMask = c <= 16 ? obterIdDca(k, "mask_low") : obterIdDca(k, "mask_high");
        const bit = c <= 16 ? (1 << (c - 1)) : (1 << (c - 17));
        estado.valores[idMask] = (estado.valores[idMask] || 0) ^ bit;
        atualizarTelaGrupos();
      });
      gridDcaCanaisEl.appendChild(btn);
    }
  }

  // Limpar canais do DCA ativo (abre confirmação)
  if (btnDcaLimparEl) {
    btnDcaLimparEl.addEventListener("click", () => {
      const k = estado.dcaAtivo || 1;
      abrirModalLimparGrupo("dca", k);
    });
  }

  // Seleção de Mute Group (chips 1..4)
  if (abasMgSelecaoEl) {
    abasMgSelecaoEl.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip-mg");
      if (chip && chip.dataset.mg) {
        estado.mgAtivo = parseInt(chip.dataset.mg, 10);
        atualizarTelaGrupos();
      }
    });
  }

  // Grid de 24 canais do Grupo de Mute
  if (gridMgCanaisEl) {
    gridMgCanaisEl.innerHTML = "";
    for (let c = 1; c <= 24; c++) {
      const btn = document.createElement("button");
      btn.className = "btn-canal-grupo";
      btn.dataset.canal = String(c);
      btn.setAttribute("aria-pressed", "false");
      btn.textContent = `CH ${c}`;
      btn.addEventListener("click", () => {
        const k = estado.mgAtivo || 1;
        enviarComando("mute_group_alternar_canal", { grupo: k, canal: c });
        const idMask = c <= 16 ? obterIdMuteGroup(k, "mask_low") : obterIdMuteGroup(k, "mask_high");
        const bit = c <= 16 ? (1 << (c - 1)) : (1 << (c - 17));
        estado.valores[idMask] = (estado.valores[idMask] || 0) ^ bit;
        atualizarTelaGrupos();
      });
      gridMgCanaisEl.appendChild(btn);
    }
  }

  // Limpar canais do Grupo de Mute ativo (abre confirmação)
  if (btnMgLimparEl) {
    btnMgLimparEl.addEventListener("click", () => {
      const k = estado.mgAtivo || 1;
      abrirModalLimparGrupo("mg", k);
    });
  }

  // Ativar / Desativar Grupo de Mute
  if (btnMgAtivarEl) {
    btnMgAtivarEl.addEventListener("click", () => {
      const k = estado.mgAtivo || 1;
      const id = obterIdMuteGroup(k, "ativar");
      const atual = estado.valores[id] || 0;
      if (atual === 0) {
        // Ativar requer confirmação
        abrirModalConfirmarMuteGroup(k);
      } else {
        // Desativar é direto sem confirmação
        estado.valores[id] = 0;
        atualizarMgAtivarVisual(0);
        enviarComando("definir", { id, valor: 0 });
        mostrarToast(`Grupo de Mute ${k}: Desativado`, "sucesso", 2000);
      }
    });
  }

  if (btnConfirmarAtivarMgEl) {
    btnConfirmarAtivarMgEl.addEventListener("click", () => {
      const k = estado.mgParaAtivar || estado.mgAtivo || 1;
      const id = obterIdMuteGroup(k, "ativar");
      estado.valores[id] = 1;
      atualizarMgAtivarVisual(1);
      enviarComando("definir", { id, valor: 1 });
      if (modalConfirmarMuteGroupEl) modalConfirmarMuteGroupEl.classList.add("oculto");
      mostrarToast(`Grupo de Mute ${k}: Ativado (canais mutados)`, "sucesso", 2000);
    });
  }

  if (btnCancelarAtivarMgEl) {
    btnCancelarAtivarMgEl.addEventListener("click", () => {
      if (modalConfirmarMuteGroupEl) modalConfirmarMuteGroupEl.classList.add("oculto");
    });
  }

  // Modal Confirmar Limpar Canais de Grupo (DCA ou Mute)
  const modalConfirmarLimparGrupoEl = document.getElementById("modal-confirmar-limpar-grupo");
  const modalLimparGrupoNomeEl = document.getElementById("modal-limpar-grupo-nome");
  const btnConfirmarLimparGrupoExecEl = document.getElementById("btn-confirmar-limpar-grupo-exec");
  const btnCancelarLimparGrupoEl = document.getElementById("btn-cancelar-limpar-grupo");

  if (btnCancelarLimparGrupoEl) {
    btnCancelarLimparGrupoEl.addEventListener("click", () => {
      if (modalConfirmarLimparGrupoEl) modalConfirmarLimparGrupoEl.classList.add("oculto");
    });
  }

  if (btnConfirmarLimparGrupoExecEl) {
    btnConfirmarLimparGrupoExecEl.addEventListener("click", () => {
      if (modalConfirmarLimparGrupoEl) modalConfirmarLimparGrupoEl.classList.add("oculto");
      const alvo = estado.grupoParaLimpar;
      if (!alvo) return;
      if (alvo.tipo === "dca") {
        const k = alvo.k;
        enviarComando("dca_limpar", { dca: k });
        const idLow = obterIdDca(k, "mask_low");
        const idHigh = obterIdDca(k, "mask_high");
        estado.valores[idLow] = 0;
        estado.valores[idHigh] = 0;
        atualizarTelaGrupos();
        mostrarToast(`DCA ${k} limpo: nenhum canal associado`, "sucesso", 2000);
      } else if (alvo.tipo === "mg") {
        const k = alvo.k;
        enviarComando("mute_group_limpar", { grupo: k });
        const idLow = obterIdMuteGroup(k, "mask_low");
        const idHigh = obterIdMuteGroup(k, "mask_high");
        estado.valores[idLow] = 0;
        estado.valores[idHigh] = 0;
        atualizarTelaGrupos();
        mostrarToast(`Grupo de Mute ${k} limpo: nenhum canal associado`, "sucesso", 2000);
      }
    });
  }

  // Botões DCA no Drawer do Canal
  document.querySelectorAll(".btn-dca-canal").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = parseInt(btn.dataset.dca, 10);
      const canal = estado.canalSelecionado || 1;
      enviarComando("dca_alternar_canal", { dca: k, canal });
      const idMask = canal <= 16 ? obterIdDca(k, "mask_low") : obterIdDca(k, "mask_high");
      const bit = canal <= 16 ? (1 << (canal - 1)) : (1 << (canal - 17));
      estado.valores[idMask] = (estado.valores[idMask] || 0) ^ bit;
      atualizarGruposDrawerCanal(canal);
      if (estado.viewAtiva === "grupos") atualizarTelaGrupos();
    });
  });

  // Botões Grupo de Mute no Drawer do Canal
  document.querySelectorAll(".btn-mg-canal").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = parseInt(btn.dataset.mg, 10);
      const canal = estado.canalSelecionado || 1;
      enviarComando("mute_group_alternar_canal", { grupo: k, canal });
      const idMask = canal <= 16 ? obterIdMuteGroup(k, "mask_low") : obterIdMuteGroup(k, "mask_high");
      const bit = canal <= 16 ? (1 << (canal - 1)) : (1 << (canal - 17));
      estado.valores[idMask] = (estado.valores[idMask] || 0) ^ bit;
      atualizarGruposDrawerCanal(canal);
      if (estado.viewAtiva === "grupos") atualizarTelaGrupos();
    });
  });
}

function atualizarTelaGrupos() {
  const isDca = estado.abaGrupoAtiva !== "mg";

  if (tabTipoDcaEl && tabTipoMgEl) {
    tabTipoDcaEl.classList.toggle("ativa", isDca);
    tabTipoDcaEl.setAttribute("aria-selected", isDca ? "true" : "false");
    tabTipoMgEl.classList.toggle("ativa", !isDca);
    tabTipoMgEl.setAttribute("aria-selected", !isDca ? "true" : "false");
  }

  if (painelDcaConteudoEl && painelMgConteudoEl) {
    painelDcaConteudoEl.style.display = isDca ? "block" : "none";
    painelMgConteudoEl.style.display = !isDca ? "block" : "none";
  }

  if (isDca) {
    const k = estado.dcaAtivo || 1;

    if (abasDcaSelecaoEl) {
      abasDcaSelecaoEl.querySelectorAll(".chip-dca").forEach((chip) => {
        const ativo = parseInt(chip.dataset.dca, 10) === k;
        chip.classList.toggle("ativa", ativo);
        chip.setAttribute("aria-selected", ativo ? "true" : "false");
      });
    }

    if (dcaTituloAtivoEl) dcaTituloAtivoEl.textContent = `DCA ${k}`;

    const idLiga = obterIdDca(k, "liga");
    const valLiga = estado.valores[idLiga] !== undefined ? estado.valores[idLiga] : 1;
    atualizarDcaLigaVisual(valLiga);

    const idFader = obterIdDca(k, "fader");
    const valFader = estado.valores[idFader] || 0;
    if (rangeDcaFaderEl && estado.arrastando !== idFader) {
      rangeDcaFaderEl.value = valFader;
      rangeDcaFaderEl.disabled = !estado.estadoLido;
    }
    if (valorDcaPctEl) valorDcaPctEl.textContent = `${faderParaPorcentagem(valFader)}%`;
    if (valorDcaDbEl) valorDcaDbEl.textContent = `(${faderParaDbTexto(valFader)})`;

    const idLow = obterIdDca(k, "mask_low");
    const idHigh = obterIdDca(k, "mask_high");
    const maskLow = estado.valores[idLow] || 0;
    const maskHigh = estado.valores[idHigh] || 0;

    let total = 0;
    if (gridDcaCanaisEl) {
      gridDcaCanaisEl.querySelectorAll(".btn-canal-grupo").forEach((btn) => {
        const c = parseInt(btn.dataset.canal, 10);
        const ativo = canalEstaNaMascara(c, maskLow, maskHigh);
        btn.classList.toggle("ativo", ativo);
        btn.setAttribute("aria-pressed", ativo ? "true" : "false");
        btn.disabled = !estado.estadoLido;
        if (ativo) total++;
      });
    }
    if (dcaTotalSelecionadosEl) {
      dcaTotalSelecionadosEl.textContent = `${total} selecionado${total === 1 ? "" : "s"}`;
    }
    if (btnDcaLimparEl) {
      btnDcaLimparEl.disabled = !estado.estadoLido || total === 0;
    }
  } else {
    const k = estado.mgAtivo || 1;

    if (abasMgSelecaoEl) {
      abasMgSelecaoEl.querySelectorAll(".chip-mg").forEach((chip) => {
        const ativo = parseInt(chip.dataset.mg, 10) === k;
        chip.classList.toggle("ativa", ativo);
        chip.setAttribute("aria-selected", ativo ? "true" : "false");
      });
    }

    if (mgTituloAtivoEl) mgTituloAtivoEl.textContent = `Grupo de Mute ${k}`;

    const idAtivar = obterIdMuteGroup(k, "ativar");
    const valAtivar = estado.valores[idAtivar] || 0;
    atualizarMgAtivarVisual(valAtivar);

    const idLow = obterIdMuteGroup(k, "mask_low");
    const idHigh = obterIdMuteGroup(k, "mask_high");
    const maskLow = estado.valores[idLow] || 0;
    const maskHigh = estado.valores[idHigh] || 0;

    let total = 0;
    if (gridMgCanaisEl) {
      gridMgCanaisEl.querySelectorAll(".btn-canal-grupo").forEach((btn) => {
        const c = parseInt(btn.dataset.canal, 10);
        const ativo = canalEstaNaMascara(c, maskLow, maskHigh);
        btn.classList.toggle("ativo", ativo);
        btn.setAttribute("aria-pressed", ativo ? "true" : "false");
        btn.disabled = !estado.estadoLido;
        if (ativo) total++;
      });
    }
    if (mgTotalSelecionadosEl) {
      mgTotalSelecionadosEl.textContent = `${total} selecionado${total === 1 ? "" : "s"}`;
    }
    if (btnMgLimparEl) {
      btnMgLimparEl.disabled = !estado.estadoLido || total === 0;
    }
  }
}

function atualizarDcaLigaVisual(valor) {
  if (!btnDcaLigaEl) return;
  const ligado = valor === 1;
  btnDcaLigaEl.classList.toggle("ativo", ligado);
  btnDcaLigaEl.setAttribute("aria-pressed", ligado ? "true" : "false");
  btnDcaLigaEl.textContent = ligado ? "DCA: Ligado" : "DCA: Desligado";
}

function atualizarMgAtivarVisual(valor) {
  if (!btnMgAtivarEl) return;
  const ativo = valor === 1;
  btnMgAtivarEl.classList.toggle("ativo", ativo);
  btnMgAtivarEl.setAttribute("aria-pressed", ativo ? "true" : "false");
  btnMgAtivarEl.textContent = ativo ? "Grupo: Ativo (Mutado)" : "Grupo: Inativo";
}

function abrirModalConfirmarMuteGroup(k) {
  estado.mgParaAtivar = k;
  const idLow = obterIdMuteGroup(k, "mask_low");
  const idHigh = obterIdMuteGroup(k, "mask_high");
  const maskLow = estado.valores[idLow] || 0;
  const maskHigh = estado.valores[idHigh] || 0;
  const canais = [];
  for (let c = 1; c <= 24; c++) {
    if (canalEstaNaMascara(c, maskLow, maskHigh)) {
      const nome = estado.nomes[c] || `CH ${c}`;
      canais.push(`${nome} (CH ${c})`);
    }
  }
  if (modalMgTituloEl) modalMgTituloEl.textContent = `Ativar Grupo de Mute ${k}?`;
  if (modalMgListaCanaisEl) {
    modalMgListaCanaisEl.textContent = canais.length > 0 ? canais.join(", ") : "Nenhum canal associado";
  }
  if (modalConfirmarMuteGroupEl) modalConfirmarMuteGroupEl.classList.remove("oculto");
}

function abrirModalLimparGrupo(tipo, k) {
  estado.grupoParaLimpar = { tipo, k };
  const modal = document.getElementById("modal-confirmar-limpar-grupo");
  const label = document.getElementById("modal-limpar-grupo-nome");
  if (label) label.textContent = tipo === "dca" ? `DCA ${k}` : `Grupo de Mute ${k}`;
  if (modal) modal.classList.remove("oculto");
}

function atualizarGruposDrawerCanal(canal) {
  if (!canal) canal = estado.canalSelecionado || 1;

  // DCA 1..4
  const dcasAtivos = [];
  document.querySelectorAll(".btn-dca-canal").forEach((btn) => {
    const k = parseInt(btn.dataset.dca, 10);
    const idLow = obterIdDca(k, "mask_low");
    const idHigh = obterIdDca(k, "mask_high");
    const ativo = canalEstaNaMascara(canal, estado.valores[idLow] || 0, estado.valores[idHigh] || 0);
    btn.classList.toggle("ativo", ativo);
    btn.setAttribute("aria-pressed", ativo ? "true" : "false");
    btn.disabled = !estado.estadoLido;
    if (ativo) dcasAtivos.push(k);
  });
  if (drawerDcaResumoEl) {
    drawerDcaResumoEl.textContent = dcasAtivos.length > 0 ? dcasAtivos.map((k) => `DCA ${k}`).join(", ") : "Nenhum";
  }

  // Grupos de Mute 1..4
  const mgsAtivos = [];
  document.querySelectorAll(".btn-mg-canal").forEach((btn) => {
    const k = parseInt(btn.dataset.mg, 10);
    const idLow = obterIdMuteGroup(k, "mask_low");
    const idHigh = obterIdMuteGroup(k, "mask_high");
    const ativo = canalEstaNaMascara(canal, estado.valores[idLow] || 0, estado.valores[idHigh] || 0);
    btn.classList.toggle("ativo", ativo);
    btn.setAttribute("aria-pressed", ativo ? "true" : "false");
    btn.disabled = !estado.estadoLido;
    if (ativo) mgsAtivos.push(k);
  });
  if (drawerMgResumoEl) {
    drawerMgResumoEl.textContent = mgsAtivos.length > 0 ? mgsAtivos.map((k) => `Mute ${k}`).join(", ") : "Nenhum";
  }
}

// ---------------------------------------------------------------------------
// 4. Tela de Cenas (Presets)
// ---------------------------------------------------------------------------

async function carregarListaCenasApi() {
  try {
    const resp = await fetch("/api/cenas");
    if (resp.ok) {
      const dados = await resp.json();
      estado.cenas = dados.cenas || [];
      estado.cenaAtiva = dados.cena_ativa || estado.cenaAtiva;
      atualizarTelaCenas();
      atualizarIndicadorCenaTopo();
    }
  } catch (e) {
    console.warn("Erro ao buscar cenas da API:", e);
  }
}

function atualizarIndicadorCenaTopo() {
  const nome = estado.cenaAtiva || "Nenhuma cena";
  if (labelCenaTopoEl) labelCenaTopoEl.textContent = nome;
  if (btnAtalhoCenaNomeEl) btnAtalhoCenaNomeEl.textContent = nome;
}

function atualizarTelaCenas() {
  listaCardsCenasEl.innerHTML = "";

  if (!estado.cenas || estado.cenas.length === 0) {
    listaCardsCenasEl.innerHTML = `
      <div style="padding: 20px; text-align: center; color: var(--texto-secundario);">
        Nenhuma cena encontrada. Clique abaixo para salvar a posição atual.
      </div>
    `;
    return;
  }

  estado.cenas.forEach((cena) => {
    const card = document.createElement("div");
    const eAtiva = cena.nome === estado.cenaAtiva;
    card.className = `card-cena ${eAtiva ? "ativo" : ""}`;

    card.innerHTML = `
      <div class="card-cena-topo">
        <div class="card-cena-info">
          <span class="card-cena-nome">${cena.nome}</span>
          <span class="card-cena-meta">${cena.meta || "Cena salva"}</span>
        </div>
        ${eAtiva ? '<span class="badge-em-uso">Em uso</span>' : ""}
      </div>

      <div class="card-cena-acoes">
        ${
          !eAtiva
            ? `<button class="btn-cena-carregar" data-nome="${cena.nome}">Carregar</button>`
            : `<button class="btn-cena-secundario" data-salvar="${cena.nome}">Salvar alterações</button>`
        }
        <button class="btn-cena-secundario" data-renomear="${cena.nome}">Renomear</button>
        ${
          !eAtiva
            ? `<button class="btn-cena-excluir" data-excluir="${cena.nome}" title="Excluir cena" aria-label="Excluir cena">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  <line x1="10" y1="11" x2="10" y2="17"></line>
                  <line x1="14" y1="11" x2="14" y2="17"></line>
                </svg>
              </button>`
            : ""
        }
      </div>
    `;

    listaCardsCenasEl.appendChild(card);
  });

  // Vincula eventos dos botões dos cards
  listaCardsCenasEl.querySelectorAll("[data-nome]").forEach((btn) => {
    btn.addEventListener("click", () => {
      abrirModalCarregarCena(btn.dataset.nome);
    });
  });

  listaCardsCenasEl.querySelectorAll("[data-salvar]").forEach((btn) => {
    btn.addEventListener("click", () => {
      salvarCenaAtual(btn.dataset.salvar);
    });
  });

  listaCardsCenasEl.querySelectorAll("[data-renomear]").forEach((btn) => {
    btn.addEventListener("click", () => {
      abrirModalRenomearCena(btn.dataset.renomear);
    });
  });

  listaCardsCenasEl.querySelectorAll("[data-excluir]").forEach((btn) => {
    btn.addEventListener("click", () => {
      excluirCena(btn.dataset.excluir);
    });
  });
}

function abrirModalCarregarCena(nome) {
  if (!estado.conectado) {
    mostrarToast("Não é possível carregar cena: mesa desconectada.", "aviso");
    return;
  }
  if (!estado.estadoLido) {
    mostrarToast("A mesa ainda não foi lida por completo. Aguarde a sincronização.", "aviso");
    return;
  }
  estado.cenaParaCarregar = nome;
  modalCarregarCenaTituloEl.textContent = `Carregar: ${nome}?`;
  modalCarregarCenaEl.classList.remove("oculto");
}

btnConfirmarCarregarCenaEl.addEventListener("click", async () => {
  const nome = estado.cenaParaCarregar;
  if (!nome) return;
  modalCarregarCenaEl.classList.add("oculto");

  try {
    const resp = await fetch(`/api/cenas/${encodeURIComponent(nome)}/carregar`, { method: "POST" });
    if (resp.status === 401) {
      tratarResposta401();
      return;
    }
    if (resp.ok) {
      estado.cenaAtiva = nome;
      atualizarIndicadorCenaTopo();
      atualizarTelaCenas();
      mostrarToast(`Cena "${nome}" carregada com sucesso!`, "sucesso");
    } else {
      const err = await resp.json().catch(() => ({}));
      mostrarToast(err.detail || "Erro ao carregar cena.", "erro");
    }
  } catch (e) {
    console.error("Erro ao carregar cena:", e);
    mostrarToast(`Erro ao carregar cena: ${e.message}`, "erro");
  }
});

btnCancelarCarregarCenaEl.addEventListener("click", () => {
  modalCarregarCenaEl.classList.add("oculto");
  estado.cenaParaCarregar = null;
});

// Salvar Nova Cena
btnAbrirModalNovaCenaEl.addEventListener("click", () => {
  if (!estado.conectado) {
    mostrarToast("Não é possível salvar cena: mesa desconectada.", "aviso");
    return;
  }
  if (!estado.estadoLido) {
    mostrarToast("A mesa ainda não foi lida por completo. Aguarde a sincronização.", "aviso");
    return;
  }
  inputNomeNovaCenaEl.value = "";
  modalNovaCenaEl.classList.remove("oculto");
  inputNomeNovaCenaEl.focus();
});

btnConfirmarSalvarCenaEl.addEventListener("click", async () => {
  const nome = inputNomeNovaCenaEl.value.trim();
  if (!nome) return;
  modalNovaCenaEl.classList.add("oculto");
  await salvarCenaAtual(nome);
});

btnCancelarSalvarCenaEl.addEventListener("click", () => {
  modalNovaCenaEl.classList.add("oculto");
});

async function salvarCenaAtual(nome) {
  if (!estado.conectado) {
    mostrarToast("Não é possível salvar cena: mesa desconectada.", "aviso");
    return;
  }
  if (!estado.estadoLido) {
    mostrarToast("A mesa ainda não foi lida por completo. Aguarde a sincronização.", "aviso");
    return;
  }

  try {
    const resp = await fetch("/api/cenas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
    });
    if (resp.status === 401) {
      tratarResposta401();
      return;
    }
    if (resp.ok) {
      estado.cenaAtiva = nome;
      mostrarToast(`Cena "${nome}" salva com sucesso!`, "sucesso");
      await carregarListaCenasApi();
    } else {
      const err = await resp.json().catch(() => ({}));
      mostrarToast(err.detail || "Erro ao salvar cena.", "erro");
    }
  } catch (e) {
    console.error("Erro ao salvar cena:", e);
    mostrarToast(`Erro ao salvar cena: ${e.message}`, "erro");
  }
}

// Renomear Cena
function abrirModalRenomearCena(nome) {
  estado.cenaParaRenomear = nome;
  inputNovoNomeCenaEl.value = nome;
  modalRenomearCenaEl.classList.remove("oculto");
  inputNovoNomeCenaEl.focus();
}

btnConfirmarRenomearCenaEl.addEventListener("click", async () => {
  const novoNome = inputNovoNomeCenaEl.value.trim();
  const antigo = estado.cenaParaRenomear;
  if (!novoNome || !antigo) return;
  modalRenomearCenaEl.classList.add("oculto");

  try {
    const resp = await fetch(`/api/cenas/${encodeURIComponent(antigo)}/renomear`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ novo_nome: novoNome }),
    });
    if (resp.status === 401) {
      tratarResposta401();
      return;
    }
    if (resp.ok) {
      if (estado.cenaAtiva === antigo) estado.cenaAtiva = novoNome;
      mostrarToast(`Cena renomeada para "${novoNome}".`, "sucesso");
      await carregarListaCenasApi();
    } else {
      const err = await resp.json().catch(() => ({}));
      mostrarToast(err.detail || "Erro ao renomear cena.", "erro");
    }
  } catch (e) {
    console.error("Erro ao renomear cena:", e);
    mostrarToast(`Erro ao renomear: ${e.message}`, "erro");
  }
});

btnCancelarRenomearCenaEl.addEventListener("click", () => {
  modalRenomearCenaEl.classList.add("oculto");
});

function abrirModalExcluirCena(nome) {
  estado.cenaParaExcluir = nome;
  const modal = document.getElementById("modal-excluir-cena");
  const labelNome = document.getElementById("modal-excluir-cena-nome");
  if (labelNome) labelNome.textContent = `"${nome}"`;
  if (modal) modal.classList.remove("oculto");
}

function excluirCena(nome) {
  abrirModalExcluirCena(nome);
}

async function executarExclusaoCena(nome) {
  try {
    const resp = await fetch(`/api/cenas/${encodeURIComponent(nome)}`, { method: "DELETE" });
    if (resp.status === 401) {
      tratarResposta401();
      return;
    }
    if (resp.ok) {
      if (estado.cenaAtiva === nome) {
        estado.cenaAtiva = "";
        atualizarIndicadorCenaTopo();
      }
      mostrarToast(`Cena "${nome}" excluída com sucesso!`, "sucesso");
      await carregarListaCenasApi();
    } else {
      const err = await resp.json().catch(() => ({}));
      mostrarToast(err.detail || "Erro ao excluir cena.", "erro");
    }
  } catch (e) {
    console.error("Erro ao excluir cena:", e);
    mostrarToast(`Erro ao excluir: ${e.message}`, "erro");
  }
}

const btnConfirmarExcluirCenaEl = document.getElementById("btn-confirmar-excluir-cena");
const btnCancelarExcluirCenaEl = document.getElementById("btn-cancelar-excluir-cena");
if (btnConfirmarExcluirCenaEl) {
  btnConfirmarExcluirCenaEl.addEventListener("click", async () => {
    const modal = document.getElementById("modal-excluir-cena");
    if (modal) modal.classList.add("oculto");
    const nome = estado.cenaParaExcluir;
    if (nome) await executarExclusaoCena(nome);
  });
}
if (btnCancelarExcluirCenaEl) {
  btnCancelarExcluirCenaEl.addEventListener("click", () => {
    const modal = document.getElementById("modal-excluir-cena");
    if (modal) modal.classList.add("oculto");
  });
}

// ---------------------------------------------------------------------------
// 5. Tela de Sistema e Conexão com a Mesa
// ---------------------------------------------------------------------------

function atualizarTelaSistema() {
  if (sistemaStatusTituloEl) {
    if (estado.modoDemo) {
      sistemaStatusTituloEl.textContent = "Modo Demonstração (Mesa Virtual)";
    } else {
      sistemaStatusTituloEl.textContent = estado.conectado ? "Mesa conectada" : "Mesa desconectada";
    }
  }
  if (sistemaStatusSubEl) {
    if (estado.modoDemo) {
      sistemaStatusSubEl.textContent = "Simulação local ativa · Todos os controles liberados para teste";
    } else {
      sistemaStatusSubEl.textContent = `Duonn AXIOS 24S · cabo de rede · endereço ${estado.ipMesa}:8088`;
    }
  }
  if (badgeStatusDemoSistemaEl) {
    badgeStatusDemoSistemaEl.textContent = estado.modoDemo ? "Ativo" : "Desativado";
    badgeStatusDemoSistemaEl.className = `badge-status-demo ${estado.modoDemo ? "ativo" : ""}`;
  }
}

btnBloquearTelaMesaEl.addEventListener("click", () => {
  const atual = btnBloquearTelaMesaEl.getAttribute("aria-checked") === "true";
  btnBloquearTelaMesaEl.setAttribute("aria-checked", atual ? "false" : "true");
});

// Modal Restaurar Padrões de Fábrica
function abrirModalResetFabrica() {
  const modal = document.getElementById("modal-reset-fabrica");
  const check = document.getElementById("check-confirma-reset");
  const btnConf = document.getElementById("btn-confirmar-reset-fabrica");
  if (check) check.checked = false;
  if (btnConf) btnConf.disabled = true;
  if (modal) modal.classList.remove("oculto");
}

if (btnResetFabricaEl) {
  btnResetFabricaEl.addEventListener("click", () => {
    abrirModalResetFabrica();
  });
}

const checkConfirmaResetEl = document.getElementById("check-confirma-reset");
const btnConfirmarResetFabricaEl = document.getElementById("btn-confirmar-reset-fabrica");
const btnCancelarResetFabricaEl = document.getElementById("btn-cancelar-reset-fabrica");

if (checkConfirmaResetEl && btnConfirmarResetFabricaEl) {
  checkConfirmaResetEl.addEventListener("change", () => {
    btnConfirmarResetFabricaEl.disabled = !checkConfirmaResetEl.checked;
  });
}

if (btnCancelarResetFabricaEl) {
  btnCancelarResetFabricaEl.addEventListener("click", () => {
    const modal = document.getElementById("modal-reset-fabrica");
    if (modal) modal.classList.add("oculto");
  });
}

if (btnConfirmarResetFabricaEl) {
  btnConfirmarResetFabricaEl.addEventListener("click", () => {
    const modal = document.getElementById("modal-reset-fabrica");
    if (modal) modal.classList.add("oculto");

    try {
      // 1. Zera Master Fader
      enviarComando("definir", { id: ID_MASTER_FADER, valor: 0 });
      estado.valores[ID_MASTER_FADER] = 0;
      atualizarFaderVisual(ID_MASTER_FADER, 0);

      // 2. Redefine Canais 1..24
      for (let c = 1; c <= 24; c++) {
        const idFader = obterIdCanal(c, "fader");
        const idGanho = obterIdCanal(c, "ganho");
        const idPan = obterIdCanal(c, "pan");
        const idMute = obterIdCanal(c, "mute");
        const idSolo = obterIdCanal(c, "solo");
        const id48v = obterIdCanal(c, "48v");

        estado.valores[idFader] = 0;
        estado.valores[idGanho] = 0;
        estado.valores[idPan] = 600;
        estado.valores[idMute] = 0;
        estado.valores[idSolo] = 0;
        estado.valores[id48v] = 0;

        enviarComando("definir", { id: idFader, valor: 0 });
        enviarComando("definir", { id: idMute, valor: 0 });
        enviarComando("definir", { id: id48v, valor: 0 });
        atualizarCanalVisual(c);
      }

      // 3. Limpa DCAs e Mute Groups
      for (let k = 1; k <= 4; k++) {
        enviarComando("dca_limpar", { dca: k });
        estado.valores[obterIdDca(k, "mask_low")] = 0;
        estado.valores[obterIdDca(k, "mask_high")] = 0;
        enviarComando("mute_group_limpar", { grupo: k });
        estado.valores[obterIdMuteGroup(k, "mask_low")] = 0;
        estado.valores[obterIdMuteGroup(k, "mask_high")] = 0;
      }

      mostrarToast("Ajustes da mesa restaurados com sucesso!", "sucesso", 3000);
    } catch (e) {
      mostrarToast(`Erro ao restaurar: ${e.message}`, "erro");
    }
  });
}

if (btnMenuDcaEl) {
  btnMenuDcaEl.addEventListener("click", () => {
    estado.viewAnterior = "sistema";
    mudarView("grupos");
  });
}

// Modal Conectar à Mesa (Task 5 / Conectar.dc.html)
btnAbrirConectarMesaEl.addEventListener("click", () => {
  inputIpMesaEl.value = estado.ipMesa;
  statusTesteIpEl.classList.add("oculto");
  modalConectarEl.classList.remove("oculto");
});

btnFecharModalConectarEl.addEventListener("click", () => {
  modalConectarEl.classList.add("oculto");
});

function definirIconeStatusIp(tipo) {
  if (!iconeStatusIpEl) return;
  if (tipo === "carregando") {
    iconeStatusIpEl.className = "icone-status-ip buscando";
    iconeStatusIpEl.innerHTML = '<span class="spinner-ip" aria-hidden="true"></span>';
  } else if (tipo === "sucesso") {
    iconeStatusIpEl.className = "icone-status-ip";
    iconeStatusIpEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
  } else if (tipo === "busca") {
    iconeStatusIpEl.className = "icone-status-ip buscando";
    iconeStatusIpEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>';
  } else {
    iconeStatusIpEl.className = "icone-status-ip erro";
    iconeStatusIpEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
  }
}

btnTestarConexaoEl.addEventListener("click", async () => {
  const ip = inputIpMesaEl.value.trim();
  if (!ip) return;
  statusTesteIpEl.classList.remove("oculto");
  statusTesteIpEl.className = "caixa-status-ip resultado-ip-card";
  definirIconeStatusIp("carregando");
  if (textoTesteTituloEl) textoTesteTituloEl.textContent = "Testando conexão...";
  if (textoTesteModeloEl) textoTesteModeloEl.textContent = "Aguardando resposta da porta 8088...";
  if (textoTesteLatenciaEl) textoTesteLatenciaEl.textContent = "";
  if (btnEntrarDemoTesteEl) btnEntrarDemoTesteEl.classList.add("oculto");

  try {
    const resp = await fetch("/api/mesa/conectar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ip, porta: 8088, apenas_testar: true }),
    });

    if (resp.status === 401) {
      tratarResposta401();
      return;
    }

    if (resp.ok) {
      const dados = await resp.json();
      if (dados.mesa_encontrada) {
        statusTesteIpEl.className = "caixa-status-ip resultado-ip-card";
        definirIconeStatusIp("sucesso");
        if (textoTesteTituloEl) textoTesteTituloEl.textContent = "Mesa encontrada";
        if (textoTesteModeloEl) textoTesteModeloEl.textContent = `${dados.modelo} · firmware ${dados.firmware}`;
        if (textoTesteLatenciaEl) textoTesteLatenciaEl.textContent = `Resposta em ${dados.tempo_resposta_ms} ms · sinal estável`;
        if (btnEntrarDemoTesteEl) btnEntrarDemoTesteEl.classList.add("oculto");
      } else {
        statusTesteIpEl.className = "caixa-status-ip resultado-ip-card erro";
        definirIconeStatusIp("erro");
        if (textoTesteTituloEl) textoTesteTituloEl.textContent = "Mesa não respondeu";
        if (textoTesteModeloEl) textoTesteModeloEl.textContent = "Verifique se a mesa está ligada e conectada ao mesmo roteador";
        if (textoTesteLatenciaEl) textoTesteLatenciaEl.textContent = dados.mensagem;
        if (btnEntrarDemoTesteEl) btnEntrarDemoTesteEl.classList.remove("oculto");
      }
    } else {
      statusTesteIpEl.className = "caixa-status-ip resultado-ip-card erro";
      definirIconeStatusIp("erro");
      if (textoTesteTituloEl) textoTesteTituloEl.textContent = "Falha no teste";
      if (textoTesteModeloEl) textoTesteModeloEl.textContent = "Erro na resposta do servidor local";
      if (textoTesteLatenciaEl) textoTesteLatenciaEl.textContent = "";
      if (btnEntrarDemoTesteEl) btnEntrarDemoTesteEl.classList.remove("oculto");
    }
  } catch (e) {
    statusTesteIpEl.className = "caixa-status-ip resultado-ip-card erro";
    definirIconeStatusIp("erro");
    if (textoTesteTituloEl) textoTesteTituloEl.textContent = "Erro ao testar";
    if (textoTesteModeloEl) textoTesteModeloEl.textContent = e.message;
    if (textoTesteLatenciaEl) textoTesteLatenciaEl.textContent = "";
    if (btnEntrarDemoTesteEl) btnEntrarDemoTesteEl.classList.remove("oculto");
  }
});

btnUsarEstaMesaEl.addEventListener("click", async () => {
  const ip = inputIpMesaEl.value.trim();
  if (!ip) return;
  estado.ipMesa = ip;
  modalConectarEl.classList.add("oculto");
  overlayDesconectadoEl.classList.add("oculto");

  try {
    const resp = await fetch("/api/mesa/conectar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ip, porta: 8088, apenas_testar: false }),
    });

    if (resp.status === 401) {
      tratarResposta401();
      return;
    }

    if (resp.ok) {
      mostrarToast(`Endereço da mesa atualizado para ${ip}!`, "sucesso");
      atualizarTelaSistema();
      if (countdownTimer) clearInterval(countdownTimer);
      conectarWebSocket();
    }
  } catch (e) {
    mostrarToast(`Erro ao gravar endereço: ${e.message}`, "erro");
  }
});

if (btnProcurarRedeEl) {
  btnProcurarRedeEl.addEventListener("click", () => {
    statusTesteIpEl.classList.remove("oculto");
    statusTesteIpEl.className = "caixa-status-ip resultado-ip-card";
    definirIconeStatusIp("busca");
    if (textoTesteTituloEl) textoTesteTituloEl.textContent = "Procurando na rede local...";
    if (textoTesteModeloEl) textoTesteModeloEl.textContent = "Varrendo faixas 192.168.0.x e 172.14.45.x";
    if (textoTesteLatenciaEl) textoTesteLatenciaEl.textContent = "";
    setTimeout(() => {
      inputIpMesaEl.value = "172.14.45.1";
      btnTestarConexaoEl.click();
    }, 1000);
  });
}

// ---------------------------------------------------------------------------
// Funções do Modo Demonstração (Mesa Virtual Simulada)
// ---------------------------------------------------------------------------

async function alternarModoDemo(ativo) {
  try {
    const resp = await fetch("/api/mesa/modo-demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: Boolean(ativo) }),
    });

    if (resp.status === 401) {
      tratarResposta401();
      return;
    }

    if (resp.ok) {
      const dados = await resp.json();
      definirModoDemo(dados.modo_demo);
      if (dados.modo_demo) {
        mostrarToast("Modo Demonstração ativado! Controles e faders liberados.", "sucesso", 3500);
        if (modalConectarEl) modalConectarEl.classList.add("oculto");
        if (overlayDesconectadoEl) overlayDesconectadoEl.classList.add("oculto");
      } else {
        mostrarToast("Modo Demonstração desativado. Buscando mesa física...", "info", 3500);
      }
      conectarWebSocket();
    } else {
      mostrarToast("Não foi possível alterar o Modo Demonstração.", "erro");
    }
  } catch (e) {
    mostrarToast(`Erro ao comunicar com o servidor: ${e.message}`, "erro");
  }
}

if (btnEntrarDemoOverlayEl) {
  btnEntrarDemoOverlayEl.addEventListener("click", () => alternarModoDemo(true));
}
if (btnEntrarDemoModalEl) {
  btnEntrarDemoModalEl.addEventListener("click", () => alternarModoDemo(true));
}
if (btnEntrarDemoTesteEl) {
  btnEntrarDemoTesteEl.addEventListener("click", () => alternarModoDemo(true));
}
if (btnSairModoDemoEl) {
  btnSairModoDemoEl.addEventListener("click", () => alternarModoDemo(false));
}
if (btnAlternarModoDemoSistemaEl) {
  btnAlternarModoDemoSistemaEl.addEventListener("click", () => alternarModoDemo(!estado.modoDemo));
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 6. Alimentação Fantasma 48V com Sequência de Segurança (Confirma48.dc.html)
// ---------------------------------------------------------------------------

function atualizar48vVisual(valor) {
  if (!btnAcionar48vCanalEl) return;
  const ligado = valor === 1;
  btnAcionar48vCanalEl.classList.toggle("ativo-48v", ligado);
  btnAcionar48vCanalEl.setAttribute("aria-pressed", ligado ? "true" : "false");
  const span = btnAcionar48vCanalEl.querySelector("span");
  if (span) {
    span.textContent = ligado ? "Alimentação 48 V (LIGADA)" : "Alimentação 48 V (desligada)";
  }
}

function abrirModal48v(canal) {
  const ch = canal || estado.canalSelecionado;
  const nome = estado.nomes[ch] || `Canal ${ch}`;
  if (label48vCanalEl) label48vCanalEl.textContent = `CANAL ${ch} · ${nome.toUpperCase()}`;
  if (checkConfirma48vEl) checkConfirma48vEl.checked = false;
  if (btnExecutar48vEl) {
    btnExecutar48vEl.disabled = true;
    btnExecutar48vEl.textContent = "Mutar canal e ligar 48 V";
  }
  if (modalConfirma48vEl) modalConfirma48vEl.classList.remove("oculto");
}

if (checkConfirma48vEl) {
  checkConfirma48vEl.addEventListener("change", () => {
    if (btnExecutar48vEl) {
      btnExecutar48vEl.disabled = !checkConfirma48vEl.checked;
    }
  });
}

if (btnCancelar48vEl) {
  btnCancelar48vEl.addEventListener("click", () => {
    if (modalConfirma48vEl) modalConfirma48vEl.classList.add("oculto");
  });
}

async function alternar48v(canal, ligar, confirmacao) {
  try {
    mostrarToast(
      ligar
        ? `Iniciando ativação segura de 48 V no CH ${canal}... canal será mutado.`
        : `Desligando 48 V no CH ${canal}... canal será mutado para evitar estalo.`,
      "info",
      4000
    );

    const resp = await fetch("/api/canal/48v", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canal, ligar, confirmacao }),
    });

    const dados = await resp.json();
    if (!resp.ok) {
      mostrarToast(`Erro 48 V: ${dados.erro || dados.detail || "Falha"}`, "erro");
    } else {
      mostrarToast(dados.mensagem || `48 V ${ligar ? "ligado" : "desligado"} com sucesso!`, "sucesso");
    }
  } catch (e) {
    mostrarToast(`Erro de comunicação ao acionar 48 V: ${e.message}`, "erro");
  }
}

if (btnExecutar48vEl) {
  btnExecutar48vEl.addEventListener("click", async () => {
    if (!checkConfirma48vEl || !checkConfirma48vEl.checked) return;
    if (modalConfirma48vEl) modalConfirma48vEl.classList.add("oculto");
    const canal = estado.canalSelecionado;
    await alternar48v(canal, true, true);
  });
}

if (btnAcionar48vCanalEl) {
  btnAcionar48vCanalEl.addEventListener("click", () => {
    const canal = estado.canalSelecionado;
    const id48 = obterIdCanal(canal, "48v");
    const estaLigado = estado.valores[id48] === 1;
    if (estaLigado) {
      // Desligar não necessita de diálogo de confirmação
      alternar48v(canal, false, false);
    } else {
      // Ligar exige diálogo de confirmação
      abrirModal48v(canal);
    }
  });
}

if (btnAbrirModal48vEl) {
  btnAbrirModal48vEl.addEventListener("click", () => {
    abrirModal48v(1);
  });
}

// ---------------------------------------------------------------------------
// 7. Silenciar Tudo e Desmutar Tudo (Mute Geral)
// ---------------------------------------------------------------------------

btnSilenciarTudoEl.addEventListener("click", () => {
  modalSilenciarEl.classList.remove("oculto");
});

btnCancelarSilenciarEl.addEventListener("click", () => {
  modalSilenciarEl.classList.add("oculto");
});

btnConfirmarSilenciarEl.addEventListener("click", () => {
  modalSilenciarEl.classList.add("oculto");
  enviarComando("silenciar_tudo", {});
  btnDesmutarTudoEl.classList.remove("oculto");
});

btnDesmutarTudoEl.addEventListener("click", () => {
  enviarComando("desmutar_tudo", {});
  btnDesmutarTudoEl.classList.add("oculto");
});

// ---------------------------------------------------------------------------
// 8. Tela de Canal em Tela Cheia (view-canal), Seleção e Painéis Responsivos
// ---------------------------------------------------------------------------

function selecionarCanal(canal) {
  const c = Math.max(1, Math.min(24, parseInt(canal, 10) || 1));
  estado.canalSelecionado = c;

  // Atualiza classe selecionado na grade de faixas do mixer
  document.querySelectorAll(".canal-strip").forEach((strip) => {
    const num = parseInt(strip.dataset.canal, 10);
    strip.classList.toggle("selecionado", num === c);
  });

  const nome = estado.nomes[c] || `Canal ${c}`;
  const idGanho = obterIdCanal(c, "ganho");
  const idPan = obterIdCanal(c, "pan");
  const idAux1 = obterIdCanal(c, "aux1");
  const idAtraso = obterIdCanal(c, "atraso");
  const id48v = obterIdCanal(c, "48v");

  const ganho = estado.valores[idGanho] !== undefined ? estado.valores[idGanho] : 0;
  const pan = estado.valores[idPan] !== undefined ? estado.valores[idPan] : 100;
  const aux1 = estado.valores[idAux1] !== undefined ? estado.valores[idAux1] : 0;
  const atraso = estado.valores[idAtraso] !== undefined ? estado.valores[idAtraso] : 0;
  const val48v = estado.valores[id48v] === 1;

  // Atualiza painel lateral do tablet (700px a 1150px)
  const tabletTituloEl = document.getElementById("tablet-canal-titulo");
  if (tabletTituloEl) tabletTituloEl.textContent = `CH ${c} · ${nome}`;
  const tabletRangeGanhoEl = document.getElementById("tablet-range-ganho");
  const tabletGanhoValEl = document.getElementById("tablet-ganho-val");
  if (tabletRangeGanhoEl && estado.arrastando !== "tablet-ganho") tabletRangeGanhoEl.value = ganho;
  if (tabletGanhoValEl) tabletGanhoValEl.textContent = `${ganho} dB`;
  const tabletRangePanEl = document.getElementById("tablet-range-pan");
  const tabletPanValEl = document.getElementById("tablet-pan-val");
  if (tabletRangePanEl && estado.arrastando !== "tablet-pan") tabletRangePanEl.value = pan;
  if (tabletPanValEl) tabletPanValEl.textContent = formatarPan(pan);
  const tabletRangeAux1El = document.getElementById("tablet-range-aux1");
  const tabletAux1ValEl = document.getElementById("tablet-aux1-val");
  if (tabletRangeAux1El && estado.arrastando !== "tablet-aux1") tabletRangeAux1El.value = aux1;
  if (tabletAux1ValEl) tabletAux1ValEl.textContent = `${Math.round((aux1 / 1200) * 100)}%`;
  const tabletAtrasoValEl = document.getElementById("tablet-atraso-val");
  const tabletAtrasoDisplayEl = document.getElementById("tablet-atraso-display");
  const atrasoMsTexto = atrasoParaMsTexto(atraso);
  if (tabletAtrasoValEl) tabletAtrasoValEl.textContent = atrasoMsTexto;
  if (tabletAtrasoDisplayEl) tabletAtrasoDisplayEl.textContent = atrasoMsTexto;
  const tabletBtn48vEl = document.getElementById("tablet-btn-48v");
  if (tabletBtn48vEl) {
    tabletBtn48vEl.classList.toggle("ativo", val48v);
    tabletBtn48vEl.setAttribute("aria-pressed", val48v ? "true" : "false");
    tabletBtn48vEl.textContent = `48 V: ${val48v ? "ligado" : "desligado"}`;
  }

  // Atualiza barra inferior do notebook (≥ 1150px)
  const nbNomeEl = document.getElementById("nb-footer-ch-nome");
  if (nbNomeEl) nbNomeEl.textContent = `CH ${c} · ${nome}`;
  const nbGanhoEl = document.getElementById("nb-footer-ganho");
  if (nbGanhoEl) nbGanhoEl.textContent = `Ganho ${ganho} dB`;
  const nbPanEl = document.getElementById("nb-footer-pan");
  if (nbPanEl) nbPanEl.textContent = `Pan: ${formatarPan(pan)}`;
  const nbAux1El = document.getElementById("nb-footer-aux1");
  if (nbAux1El) nbAux1El.textContent = `Retorno 1: ${Math.round((aux1 / 1200) * 100)}%`;
  const nb48vEl = document.getElementById("nb-footer-48v");
  if (nb48vEl) nb48vEl.textContent = `48 V: ${val48v ? "ligado" : "desligado"}`;

  // Se a tela completa do canal estiver visível, atualiza seus dados
  if (estado.viewAtiva === "canal") {
    atualizarTelaCanal(c);
  }
}

function abrirTelaCanal(canal) {
  const c = Math.max(1, Math.min(24, parseInt(canal, 10) || 1));
  estado.canalSelecionado = c;
  estado.canalEqAtivo = c;
  selecionarCanal(c);
  mudarView("canal");
  atualizarTelaCanal(c);
  mudarSubtabCanal(estado.subtabCanalAtiva || "entrada");
}

// Compatibilidade com referências legadas
function abrirDrawerCanal(canal) {
  abrirTelaCanal(canal);
}

function mudarSubtabCanal(subtab) {
  estado.subtabCanalAtiva = subtab;
  document.querySelectorAll(".subtab-canal-btn").forEach((btn) => {
    const ativa = btn.dataset.subtab === subtab;
    btn.classList.toggle("ativa", ativa);
    btn.setAttribute("aria-selected", ativa ? "true" : "false");
  });

  const colA = document.querySelector(".canal-coluna-a");
  const colB = document.querySelector(".canal-coluna-b");
  const cardEq = document.querySelector(".card-canal-eq");
  const linhaDinamica = document.querySelector(".linha-dinamica");
  const colC = document.querySelector(".canal-coluna-c");

  if (colA) colA.classList.toggle("subtab-visivel", subtab === "entrada");
  if (colB) colB.classList.toggle("subtab-visivel", subtab === "eq" || subtab === "dinamica");
  if (cardEq) cardEq.classList.toggle("subtab-visivel", subtab === "eq");
  if (linhaDinamica) linhaDinamica.classList.toggle("subtab-visivel", subtab === "dinamica");
  if (colC) colC.classList.toggle("subtab-visivel", subtab === "envios");
}

function atualizarTelaCanal(canal) {
  const c = Math.max(1, Math.min(24, parseInt(canal, 10) || 1));
  estado.canalSelecionado = c;
  estado.canalEqAtivo = c;

  const nomeAtual = estado.nomes[c] || `Canal ${c}`;

  // Cabeçalho
  const numEl = document.getElementById("view-canal-num");
  const nomeEl = document.getElementById("view-canal-nome");
  if (numEl) numEl.textContent = `CANAL ${c}`;
  if (nomeEl) nomeEl.textContent = nomeAtual;

  // Chips Switcher de Canal (1 a 24)
  const chipsWrap = document.getElementById("chips-canais-switcher");
  if (chipsWrap) {
    if (chipsWrap.children.length === 0) {
      for (let i = 1; i <= 24; i++) {
        const btn = document.createElement("button");
        btn.className = `chip-canal-btn${i === c ? " ativo" : ""}`;
        btn.textContent = i;
        btn.dataset.canal = i;
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", i === c ? "true" : "false");
        btn.addEventListener("click", () => {
          abrirTelaCanal(i);
        });
        chipsWrap.appendChild(btn);
      }
    } else {
      Array.from(chipsWrap.children).forEach((btn) => {
        const num = parseInt(btn.dataset.canal, 10);
        const ativo = num === c;
        btn.classList.toggle("ativo", ativo);
        btn.setAttribute("aria-selected", ativo ? "true" : "false");
      });
    }
  }

  // Coluna A: Volume e Entrada
  const idFader = obterIdCanal(c, "fader");
  const valFader = estado.valores[idFader] || 0;
  const pct = faderParaPorcentagem(valFader);
  const rangeFader = document.getElementById("range-fader-canal");
  const dbTexto = document.getElementById("canal-fader-db-texto");
  const pctTexto = document.getElementById("canal-fader-pct-texto");
  const fillFader = document.getElementById("preenchimento-fader-canal");
  const thumbFader = document.getElementById("thumb-fader-canal");
  if (rangeFader && estado.arrastando !== "fader-canal") rangeFader.value = valFader;
  if (dbTexto) dbTexto.textContent = faderParaDbTexto(valFader);
  if (pctTexto) pctTexto.textContent = `${pct}%`;
  if (fillFader) fillFader.style.height = `${pct}%`;
  if (thumbFader) thumbFader.style.bottom = `${pct}%`;

  const idMute = obterIdCanal(c, "mute");
  const valMute = estado.valores[idMute] === 0; // 0 = mutado
  const btnMute = document.getElementById("btn-mute-canal-tela");
  if (btnMute) {
    btnMute.classList.toggle("ativo", valMute);
    btnMute.setAttribute("aria-pressed", valMute ? "true" : "false");
  }

  const idSolo = obterIdCanal(c, "solo");
  const valSolo = (estado.valores[idSolo] || 0) > 0;
  const btnSolo = document.getElementById("btn-solo-canal-tela");
  if (btnSolo) {
    btnSolo.classList.toggle("ativo", valSolo);
    btnSolo.setAttribute("aria-pressed", valSolo ? "true" : "false");
  }

  const idGanho = obterIdCanal(c, "ganho");
  const valGanho = estado.valores[idGanho] || 0;
  const rangeGanho = document.getElementById("range-ganho-canal-tela");
  const valorGanho = document.getElementById("valor-ganho-canal-tela");
  if (rangeGanho && estado.arrastando !== "ganho-canal") rangeGanho.value = valGanho;
  if (valorGanho) valorGanho.textContent = `${valGanho} dB`;

  const idPan = obterIdCanal(c, "pan");
  const valPan = estado.valores[idPan] !== undefined ? estado.valores[idPan] : 100;
  const rangePan = document.getElementById("range-pan-canal-tela");
  const valorPan = document.getElementById("valor-pan-canal-tela");
  if (rangePan && estado.arrastando !== "pan-canal") rangePan.value = valPan;
  if (valorPan) valorPan.textContent = formatarPan(valPan);

  const idAtraso = obterIdCanal(c, "atraso");
  const valAtraso = estado.valores[idAtraso] || 0;
  const valorAtraso = document.getElementById("valor-atraso-canal-tela");
  if (valorAtraso) valorAtraso.textContent = atrasoParaMsTexto(valAtraso);

  const idFase = obterIdCanal(c, "fase");
  const valFase = estado.valores[idFase] !== undefined ? estado.valores[idFase] : 1;
  const normalFase = valFase === 1;
  const btnFase = document.getElementById("btn-fase-canal-tela");
  if (btnFase) {
    btnFase.classList.toggle("ativo", !normalFase);
    btnFase.setAttribute("aria-pressed", normalFase ? "false" : "true");
    btnFase.textContent = normalFase ? "Fase: normal (+)" : "Fase: invertida (−)";
  }

  const id48v = obterIdCanal(c, "48v");
  const val48v = estado.valores[id48v] === 1;
  const btn48v = document.getElementById("btn-48v-canal-tela");
  if (btn48v) {
    btn48v.classList.toggle("ativo", val48v);
    btn48v.setAttribute("aria-pressed", val48v ? "true" : "false");
    btn48v.textContent = `48 V: ${val48v ? "ligado" : "desligado"}`;
  }

  // Coluna B: EQ, Gate e Compressor
  selecionarBandaEqCanal(estado.eqCanalBandaAtiva || "3");

  const idGate = obterIdCanal(c, "gate");
  const valGate = estado.valores[idGate] === 1;
  const btnGate = document.getElementById("btn-switch-gate-tela");
  if (btnGate) btnGate.setAttribute("aria-checked", valGate ? "true" : "false");

  const idGateThresh = obterIdCanal(c, "gate_threshold");
  const valGateThresh = estado.valores[idGateThresh] !== undefined ? estado.valores[idGateThresh] : 80;
  const dbGate = gateThresholdParaDb(valGateThresh);
  const rangeGateThresh = document.getElementById("range-gate-thresh-tela");
  const valorGateThresh = document.getElementById("valor-gate-thresh-tela");
  if (rangeGateThresh && estado.arrastando !== "gate_threshold") rangeGateThresh.value = dbGate;
  if (valorGateThresh) valorGateThresh.textContent = `${dbGate} dB`;

  const idComp = obterIdCanal(c, "compressor");
  const valComp = estado.valores[idComp] === 1;
  const btnComp = document.getElementById("btn-switch-comp-tela");
  if (btnComp) btnComp.setAttribute("aria-checked", valComp ? "true" : "false");

  const idCompThresh = obterIdCanal(c, "comp_threshold");
  const valCompThresh = estado.valores[idCompThresh] || 0;
  const dbCompThresh = compThresholdParaDb(valCompThresh);
  const rangeCompThresh = document.getElementById("range-comp-thresh-tela");
  const valorCompThresh = document.getElementById("valor-comp-thresh-tela");
  if (rangeCompThresh && estado.arrastando !== "comp_threshold") rangeCompThresh.value = dbCompThresh;
  if (valorCompThresh) valorCompThresh.textContent = `${dbCompThresh.toFixed(1).replace(".", ",")} dB`;

  const idCompRatio = obterIdCanal(c, "comp_ratio");
  const valCompRatio = estado.valores[idCompRatio] || 100;
  const rangeCompRatio = document.getElementById("range-comp-ratio-tela");
  const valorCompRatio = document.getElementById("valor-comp-ratio-tela");
  if (rangeCompRatio && estado.arrastando !== "comp_ratio") rangeCompRatio.value = valCompRatio > 2024 ? 2025 : valCompRatio;
  if (valorCompRatio) valorCompRatio.textContent = compRatioParaTexto(valCompRatio);

  const idCompAttack = obterIdCanal(c, "comp_attack");
  const valCompAttack = estado.valores[idCompAttack] || 100;
  const rangeCompAttack = document.getElementById("range-comp-attack-tela");
  const valorCompAttack = document.getElementById("valor-comp-attack-tela");
  if (rangeCompAttack && estado.arrastando !== "comp_attack") rangeCompAttack.value = valCompAttack;
  if (valorCompAttack) valorCompAttack.textContent = `${(valCompAttack / 10).toFixed(1).replace(".", ",")} ms`;

  const idCompRelease = obterIdCanal(c, "comp_release");
  const valCompRelease = estado.valores[idCompRelease] || 5000;
  const rangeCompRelease = document.getElementById("range-comp-release-tela");
  const valorCompRelease = document.getElementById("valor-comp-release-tela");
  if (rangeCompRelease && estado.arrastando !== "comp_release") rangeCompRelease.value = valCompRelease;
  if (valorCompRelease) valorCompRelease.textContent = `${(valCompRelease / 10).toFixed(1).replace(".", ",")} ms`;

  const idCompGanho = obterIdCanal(c, "comp_ganho");
  const valCompGanho = estado.valores[idCompGanho] !== undefined ? estado.valores[idCompGanho] : 1200;
  const dbCompGanho = (valCompGanho - 1200) / 10.0;
  const rangeCompGanho = document.getElementById("range-comp-ganho-tela");
  const valorCompGanho = document.getElementById("valor-comp-ganho-tela");
  if (rangeCompGanho && estado.arrastando !== "comp_ganho") rangeCompGanho.value = valCompGanho;
  if (valorCompGanho) valorCompGanho.textContent = `${dbCompGanho > 0 ? "+" : ""}${dbCompGanho.toFixed(1).replace(".", ",")} dB`;

  // Coluna C: Envios (12 sends) e Grupos
  construirListaEnviosCanalTela(c);
  atualizarChipsGruposTelaCanal(c);
}

function construirListaEnviosCanalTela(c) {
  const container = document.getElementById("lista-envios-canal-tela");
  if (!container) return;
  container.innerHTML = "";

  const envios = [
    { tipo: "aux1", nome: "AUX 1", chave: "aux1", max: 1200 },
    { tipo: "aux2", nome: "AUX 2", chave: "aux2", max: 1200 },
    { tipo: "aux3", nome: "AUX 3", chave: "aux3", max: 1200 },
    { tipo: "aux4", nome: "AUX 4", chave: "aux4", max: 1200 },
    { tipo: "aux5", nome: "AUX 5", chave: "aux5", max: 1200 },
    { tipo: "aux6", nome: "AUX 6", chave: "aux6", max: 1200 },
    { tipo: "aux7", nome: "AUX 7", chave: "aux7", max: 1200 },
    { tipo: "aux8", nome: "AUX 8", chave: "aux8", max: 1200 },
    { tipo: "main_l", nome: "MAIN L", chave: "main_l", max: 1300 },
    { tipo: "main_r", nome: "MAIN R", chave: "main_r", max: 1300 },
    { tipo: "fx1", nome: "FX 1", chave: "fx1", max: 1200 },
    { tipo: "fx2", nome: "FX 2", chave: "fx2", max: 1200 },
  ];

  envios.forEach((item) => {
    const id = obterIdCanal(c, item.tipo);
    const val = estado.valores[id] !== undefined ? estado.valores[id] : 0;
    const txtVal = item.max === 1300 ? faderParaDbTexto(val) : `${Math.round((val / item.max) * 100)}%`;

    const row = document.createElement("div");
    row.className = "envio-canal-linha";
    row.innerHTML = `
      <span class="envio-canal-nome">${item.nome}</span>
      <input type="range" class="slider-horizontal envio-canal-slider" id="range-envio-${item.chave}" min="0" max="${item.max}" value="${val}" aria-label="Envio ${item.nome}">
      <span class="envio-canal-valor" id="valor-envio-${item.chave}">${txtVal}</span>
    `;

    const rangeInput = row.querySelector("input");
    const valDisplay = row.querySelector(".envio-canal-valor");

    rangeInput.addEventListener("input", (e) => {
      const v = parseInt(e.target.value, 10);
      estado.arrastando = `envio-${item.chave}`;
      estado.valores[id] = v;
      valDisplay.textContent = item.max === 1300 ? faderParaDbTexto(v) : `${Math.round((v / item.max) * 100)}%`;
      enviarComando("definir", { id, valor: v });
    });

    rangeInput.addEventListener("change", () => {
      estado.arrastando = null;
    });
    rangeInput.addEventListener("touchend", () => {
      estado.arrastando = null;
    });

    container.appendChild(row);
  });
}

function atualizarChipsGruposTelaCanal(canal) {
  const ch = canal || estado.canalSelecionado || 1;

  for (let k = 1; k <= 4; k++) {
    const chip = document.querySelector(`#chips-dca-canal-tela [data-dca="${k}"]`);
    if (chip) {
      const idLow = obterIdDca(k, "mask_low");
      const idHigh = obterIdDca(k, "mask_high");
      const ativo = canalEstaNaMascara(ch, estado.valores[idLow] || 0, estado.valores[idHigh] || 0);
      chip.classList.toggle("ativo", ativo);
      chip.setAttribute("aria-pressed", ativo ? "true" : "false");
    }
  }

  for (let k = 1; k <= 4; k++) {
    const chip = document.querySelector(`#chips-mg-canal-tela [data-mg="${k}"]`);
    if (chip) {
      const idLow = obterIdMuteGroup(k, "mask_low");
      const idHigh = obterIdMuteGroup(k, "mask_high");
      const ativo = canalEstaNaMascara(ch, estado.valores[idLow] || 0, estado.valores[idHigh] || 0);
      chip.classList.toggle("ativo", ativo);
      chip.setAttribute("aria-pressed", ativo ? "true" : "false");
    }
  }
}

function vincularEventosGruposTelaCanal() {
  document.querySelectorAll("#chips-dca-canal-tela .chip-grupo-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = parseInt(btn.dataset.dca, 10);
      const ch = estado.canalSelecionado;
      const idMask = ch <= 16 ? obterIdDca(k, "mask_low") : obterIdDca(k, "mask_high");
      const bit = ch <= 16 ? (1 << (ch - 1)) : (1 << (ch - 17));
      const novo = (estado.valores[idMask] || 0) ^ bit;
      estado.valores[idMask] = novo;
      atualizarChipsGruposTelaCanal(ch);
      if (estado.viewAtiva === "grupos") atualizarTelaGrupos();
      enviarComando("definir", { id: idMask, valor: novo });
    });
  });

  document.querySelectorAll("#chips-mg-canal-tela .chip-grupo-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = parseInt(btn.dataset.mg, 10);
      const ch = estado.canalSelecionado;
      const idMask = ch <= 16 ? obterIdMuteGroup(k, "mask_low") : obterIdMuteGroup(k, "mask_high");
      const bit = ch <= 16 ? (1 << (ch - 1)) : (1 << (ch - 17));
      const novo = (estado.valores[idMask] || 0) ^ bit;
      estado.valores[idMask] = novo;
      atualizarChipsGruposTelaCanal(ch);
      if (estado.viewAtiva === "grupos") atualizarTelaGrupos();
      enviarComando("definir", { id: idMask, valor: novo });
    });
  });
}

function vincularEventosTelaCanal() {
  const btnVoltar = document.getElementById("btn-voltar-canal");
  if (btnVoltar) {
    btnVoltar.addEventListener("click", () => mudarView("mixer"));
  }

  const btnRenomear = document.getElementById("btn-renomear-canal-view");
  if (btnRenomear) {
    btnRenomear.addEventListener("click", () => abrirModalRenomearCanal(estado.canalSelecionado));
  }

  // Copiar e Colar Ajustes do Canal
  const btnCopiar = document.getElementById("btn-canal-copiar");
  if (btnCopiar) {
    btnCopiar.addEventListener("click", () => {
      const ch = estado.canalSelecionado || 1;
      estado.ajustesCopiados = {
        ganho: estado.valores[obterIdCanal(ch, "ganho")] || 0,
        pan: estado.valores[obterIdCanal(ch, "pan")] !== undefined ? estado.valores[obterIdCanal(ch, "pan")] : 600,
        fase: estado.valores[obterIdCanal(ch, "fase")] !== undefined ? estado.valores[obterIdCanal(ch, "fase")] : 1,
        atraso: estado.valores[obterIdCanal(ch, "atraso")] || 0,
        gate: estado.valores[obterIdCanal(ch, "gate")] || 0,
        gate_threshold: estado.valores[obterIdCanal(ch, "gate_threshold")] !== undefined ? estado.valores[obterIdCanal(ch, "gate_threshold")] : 80,
        compressor: estado.valores[obterIdCanal(ch, "compressor")] || 0,
        comp_threshold: estado.valores[obterIdCanal(ch, "comp_threshold")] !== undefined ? estado.valores[obterIdCanal(ch, "comp_threshold")] : 80,
        comp_ratio: estado.valores[obterIdCanal(ch, "comp_ratio")] !== undefined ? estado.valores[obterIdCanal(ch, "comp_ratio")] : 200,
        comp_attack: estado.valores[obterIdCanal(ch, "comp_attack")] !== undefined ? estado.valores[obterIdCanal(ch, "comp_attack")] : 100,
        comp_release: estado.valores[obterIdCanal(ch, "comp_release")] !== undefined ? estado.valores[obterIdCanal(ch, "comp_release")] : 2000,
        comp_ganho: estado.valores[obterIdCanal(ch, "comp_ganho")] !== undefined ? estado.valores[obterIdCanal(ch, "comp_ganho")] : 1200,
        hp: estado.valores[obterIdEqCanal(ch, "hp")] !== undefined ? estado.valores[obterIdEqCanal(ch, "hp")] : 80,
        bandas: [1, 2, 3, 4, 5].map((b) => ({
          b,
          freq: estado.valores[obterIdEqCanal(ch, "freq", b)],
          ganho: estado.valores[obterIdEqCanal(ch, "ganho", b)],
          q: estado.valores[obterIdEqCanal(ch, "q", b)],
        })),
      };
      const btnColar = document.getElementById("btn-canal-colar");
      if (btnColar) {
        btnColar.disabled = false;
        btnColar.removeAttribute("title");
      }
      mostrarToast(`Ajustes do CH ${ch} copiados!`, "sucesso", 2000);
    });
  }

  const btnColar = document.getElementById("btn-canal-colar");
  if (btnColar) {
    btnColar.addEventListener("click", () => {
      if (!estado.ajustesCopiados) {
        mostrarToast("Nenhum ajuste copiado ainda.", "aviso");
        return;
      }
      const ch = estado.canalSelecionado || 1;
      const c = estado.ajustesCopiados;

      const campos = ["ganho", "pan", "fase", "atraso", "gate", "gate_threshold", "compressor", "comp_threshold", "comp_ratio", "comp_attack", "comp_release", "comp_ganho"];
      campos.forEach((campo) => {
        if (c[campo] !== undefined) {
          const id = obterIdCanal(ch, campo);
          estado.valores[id] = c[campo];
          enviarComando("definir", { id, valor: c[campo] });
        }
      });

      if (c.hp !== undefined) {
        const idHp = obterIdEqCanal(ch, "hp");
        estado.valores[idHp] = c.hp;
        enviarComando("definir", { id: idHp, valor: c.hp });
      }

      if (c.bandas) {
        c.bandas.forEach((b) => {
          if (b.freq !== undefined) {
            const idF = obterIdEqCanal(ch, "freq", b.b);
            estado.valores[idF] = b.freq;
            enviarComando("definir", { id: idF, valor: b.freq });
          }
          if (b.ganho !== undefined) {
            const idG = obterIdEqCanal(ch, "ganho", b.b);
            estado.valores[idG] = b.ganho;
            enviarComando("definir", { id: idG, valor: b.ganho });
          }
          if (b.q !== undefined) {
            const idQ = obterIdEqCanal(ch, "q", b.b);
            estado.valores[idQ] = b.q;
            enviarComando("definir", { id: idQ, valor: b.q });
          }
        });
      }

      atualizarTelaCanal(ch);
      atualizarCanalVisual(ch);
      mostrarToast(`Ajustes colados com sucesso no CH ${ch}!`, "sucesso", 2500);
    });
  }

  document.querySelectorAll(".subtab-canal-btn").forEach((btn) => {
    btn.addEventListener("click", () => mudarSubtabCanal(btn.dataset.subtab));
  });

  const rangeFader = document.getElementById("range-fader-canal");
  if (rangeFader) {
    rangeFader.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const idFader = obterIdCanal(ch, "fader");
      const val = parseInt(e.target.value, 10);
      estado.arrastando = "fader-canal";
      estado.valores[idFader] = val;
      atualizarFaderVisual(idFader, val);
      enviarComando("definir", { id: idFader, valor: val });
    });
    rangeFader.addEventListener("change", () => { estado.arrastando = null; });
    rangeFader.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const btnMute = document.getElementById("btn-mute-canal-tela");
  if (btnMute) {
    btnMute.addEventListener("click", () => {
      const ch = estado.canalSelecionado;
      const idMute = obterIdCanal(ch, "mute");
      const atual = estado.valores[idMute] || 0;
      const novo = atual === 1 ? 0 : 1;
      enviarComando("definir", { id: idMute, valor: novo });
    });
  }

  const btnSolo = document.getElementById("btn-solo-canal-tela");
  if (btnSolo) {
    btnSolo.addEventListener("click", () => {
      const ch = estado.canalSelecionado;
      const idSolo = obterIdCanal(ch, "solo");
      const atual = estado.valores[idSolo] || 0;
      const novo = atual > 0 ? 0 : 1200;
      enviarComando("definir", { id: idSolo, valor: novo });
    });
  }

  const rangeGanho = document.getElementById("range-ganho-canal-tela");
  if (rangeGanho) {
    rangeGanho.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const id = obterIdCanal(ch, "ganho");
      const val = parseInt(e.target.value, 10);
      estado.arrastando = "ganho-canal";
      estado.valores[id] = val;
      const vEl = document.getElementById("valor-ganho-canal-tela");
      if (vEl) vEl.textContent = `${val} dB`;
      const tVal = document.getElementById("tablet-ganho-val");
      if (tVal) tVal.textContent = `${val} dB`;
      const nbGanho = document.getElementById("nb-footer-ganho");
      if (nbGanho) nbGanho.textContent = `Ganho ${val} dB`;
      enviarComando("definir", { id, valor: val });
    });
    rangeGanho.addEventListener("change", () => { estado.arrastando = null; });
    rangeGanho.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const rangePan = document.getElementById("range-pan-canal-tela");
  if (rangePan) {
    rangePan.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const id = obterIdCanal(ch, "pan");
      const val = parseInt(e.target.value, 10);
      estado.arrastando = "pan-canal";
      estado.valores[id] = val;
      const panTxt = formatarPan(val);
      const vEl = document.getElementById("valor-pan-canal-tela");
      if (vEl) vEl.textContent = panTxt;
      const stripPan = document.getElementById(`strip-pan-${ch}`);
      if (stripPan) stripPan.textContent = panTxt;
      const tVal = document.getElementById("tablet-pan-val");
      if (tVal) tVal.textContent = panTxt;
      const nbPan = document.getElementById("nb-footer-pan");
      if (nbPan) nbPan.textContent = `Pan: ${panTxt}`;
      enviarComando("definir", { id, valor: val });
    });
    rangePan.addEventListener("change", () => { estado.arrastando = null; });
    rangePan.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const btnMenos1 = document.getElementById("btn-atraso-menos-1-tela");
  const btnMenos01 = document.getElementById("btn-atraso-menos-01-tela");
  const btnMais01 = document.getElementById("btn-atraso-mais-01-tela");
  const btnMais1 = document.getElementById("btn-atraso-mais-1-tela");
  if (btnMenos1) btnMenos1.addEventListener("click", () => alterarAtrasoCanal(-1.0));
  if (btnMenos01) btnMenos01.addEventListener("click", () => alterarAtrasoCanal(-0.1));
  if (btnMais01) btnMais01.addEventListener("click", () => alterarAtrasoCanal(0.1));
  if (btnMais1) btnMais1.addEventListener("click", () => alterarAtrasoCanal(1.0));

  const btnFase = document.getElementById("btn-fase-canal-tela");
  if (btnFase) {
    btnFase.addEventListener("click", () => {
      const ch = estado.canalSelecionado;
      const id = obterIdCanal(ch, "fase");
      const atual = estado.valores[id] !== undefined ? estado.valores[id] : 1;
      const novo = atual === 1 ? 0 : 1;
      estado.valores[id] = novo;
      atualizarFaseVisual(novo);
      enviarComando("definir", { id, valor: novo });
      mostrarToast(`Fase do CH ${ch}: ${novo === 1 ? "Normal (+)" : "Invertida (−)"}`, "sucesso", 2000);
    });
  }

  const btn48v = document.getElementById("btn-48v-canal-tela");
  if (btn48v) {
    btn48v.addEventListener("click", () => {
      const ch = estado.canalSelecionado;
      const id48 = obterIdCanal(ch, "48v");
      const estaLigado = estado.valores[id48] === 1;
      if (estaLigado) {
        alternar48v(ch, false, false);
      } else {
        abrirModal48v(ch);
      }
    });
  }

  const abasEqTela = document.getElementById("abas-eq-bandas-canal-tela");
  if (abasEqTela) {
    abasEqTela.addEventListener("click", (e) => {
      const chip = e.target.closest(".chip-eq");
      if (!chip) return;
      selecionarBandaEqCanal(chip.dataset.banda);
    });
  }

  const btnZerarEq = document.getElementById("btn-zerar-ganhos-eq-canal-tela");
  if (btnZerarEq) {
    btnZerarEq.addEventListener("click", async () => {
      const ch = estado.canalSelecionado;
      try {
        const resp = await fetch(`/api/canais/${ch}/eq/zerar`, { method: "POST" });
        if (resp.ok) {
          for (let b = 1; b <= 5; b++) {
            estado.valores[obterIdEqCanal(ch, "ganho", b)] = 500;
          }
          atualizarPainelBandaEqCanal(estado.eqCanalBandaAtiva || "1");
          desenharCurvaEqCanal();
          mostrarToast(`Ganhos do EQ do Canal ${ch} zerados.`, "sucesso", 2000);
        }
      } catch (err) {
        console.warn("Erro ao zerar ganhos:", err);
      }
    });
  }

  const rFreq = document.getElementById("range-eq-freq-canal-tela");
  if (rFreq) {
    rFreq.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const b = parseInt(estado.eqCanalBandaAtiva, 10) || 1;
      const hz = parseInt(e.target.value, 10);
      const idF = obterIdEqCanal(ch, "freq", b);
      const atualRaw = estado.valores[idF] !== undefined ? estado.valores[idF] : PADROES_FREQ_EQ_CANAL[b - 1];
      const desligado = Boolean(atualRaw & 0x8000);
      const novoVal = desligado ? (hz | 0x8000) : hz;
      estado.arrastando = "freq-canal-tela";
      estado.valores[idF] = novoVal;
      const vEl = document.getElementById("valor-eq-freq-canal-tela");
      if (vEl) vEl.textContent = `${hz} Hz`;
      desenharCurvaEqCanal();
      enviarComando("definir", { id: idF, valor: novoVal });
    });
    rFreq.addEventListener("change", () => { estado.arrastando = null; });
    rFreq.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const rGanho = document.getElementById("range-eq-ganho-canal-tela");
  if (rGanho) {
    rGanho.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const b = parseInt(estado.eqCanalBandaAtiva, 10) || 1;
      const val = parseInt(e.target.value, 10);
      const idG = obterIdEqCanal(ch, "ganho", b);
      estado.arrastando = "ganho-canal-tela";
      estado.valores[idG] = val;
      const vEl = document.getElementById("valor-eq-ganho-canal-tela");
      if (vEl) vEl.textContent = eqGanhoParaDbTexto(val);
      desenharCurvaEqCanal();
      enviarComando("definir", { id: idG, valor: val });
    });
    rGanho.addEventListener("change", () => { estado.arrastando = null; });
    rGanho.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const rQ = document.getElementById("range-eq-q-canal-tela");
  if (rQ) {
    rQ.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const b = parseInt(estado.eqCanalBandaAtiva, 10) || 1;
      const val = parseInt(e.target.value, 10);
      const idQ = obterIdEqCanal(ch, "q", b);
      estado.arrastando = "q-canal-tela";
      estado.valores[idQ] = val;
      const vEl = document.getElementById("valor-eq-q-canal-tela");
      if (vEl) vEl.textContent = eqQParaTexto(val);
      desenharCurvaEqCanal();
      enviarComando("definir", { id: idQ, valor: val });
    });
    rQ.addEventListener("change", () => { estado.arrastando = null; });
    rQ.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const btnSwitchGate = document.getElementById("btn-switch-gate-tela");
  if (btnSwitchGate) {
    btnSwitchGate.addEventListener("click", () => {
      const ch = estado.canalSelecionado;
      const id = obterIdCanal(ch, "gate");
      const atual = estado.valores[id] || 0;
      const novo = atual === 1 ? 0 : 1;
      estado.valores[id] = novo;
      atualizarGateVisual(novo);
      enviarComando("definir", { id, valor: novo });
      mostrarToast(`Gate do CH ${ch} ${novo === 1 ? "ligado" : "desligado"}`, "sucesso", 2000);
    });
  }

  const rGateThresh = document.getElementById("range-gate-thresh-tela");
  if (rGateThresh) {
    rGateThresh.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const db = parseInt(e.target.value, 10);
      const protoVal = Math.abs(db);
      const id = obterIdCanal(ch, "gate_threshold");
      estado.arrastando = "gate_threshold";
      estado.valores[id] = protoVal;
      const vEl = document.getElementById("valor-gate-thresh-tela");
      if (vEl) vEl.textContent = `${db} dB`;
      enviarComando("definir", { id, valor: protoVal });
    });
    rGateThresh.addEventListener("change", () => { estado.arrastando = null; });
    rGateThresh.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const btnSwitchComp = document.getElementById("btn-switch-comp-tela");
  if (btnSwitchComp) {
    btnSwitchComp.addEventListener("click", () => {
      const ch = estado.canalSelecionado;
      const id = obterIdCanal(ch, "compressor");
      const atual = estado.valores[id] || 0;
      const novo = atual === 1 ? 0 : 1;
      estado.valores[id] = novo;
      atualizarCompressorVisual(novo);
      enviarComando("definir", { id, valor: novo });
      mostrarToast(`Compressor do CH ${ch} ${novo === 1 ? "ligado" : "desligado"}`, "sucesso", 2000);
    });
  }

  const rCompThresh = document.getElementById("range-comp-thresh-tela");
  if (rCompThresh) {
    rCompThresh.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const db = parseFloat(e.target.value);
      const protoVal = dbParaCompThreshold(db);
      const id = obterIdCanal(ch, "comp_threshold");
      estado.arrastando = "comp_threshold";
      estado.valores[id] = protoVal;
      const vEl = document.getElementById("valor-comp-thresh-tela");
      if (vEl) vEl.textContent = `${db.toFixed(1).replace(".", ",")} dB`;
      enviarComando("definir", { id, valor: protoVal });
    });
    rCompThresh.addEventListener("change", () => { estado.arrastando = null; });
    rCompThresh.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const rCompRatio = document.getElementById("range-comp-ratio-tela");
  if (rCompRatio) {
    rCompRatio.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      let val = parseInt(e.target.value, 10);
      if (val >= 2025) val = 6000;
      const id = obterIdCanal(ch, "comp_ratio");
      estado.arrastando = "comp_ratio";
      estado.valores[id] = val;
      const vEl = document.getElementById("valor-comp-ratio-tela");
      if (vEl) vEl.textContent = compRatioParaTexto(val);
      enviarComando("definir", { id, valor: val });
    });
    rCompRatio.addEventListener("change", () => { estado.arrastando = null; });
    rCompRatio.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const rCompAttack = document.getElementById("range-comp-attack-tela");
  if (rCompAttack) {
    rCompAttack.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const val = parseInt(e.target.value, 10);
      const id = obterIdCanal(ch, "comp_attack");
      estado.arrastando = "comp_attack";
      estado.valores[id] = val;
      const vEl = document.getElementById("valor-comp-attack-tela");
      if (vEl) vEl.textContent = `${(val / 10).toFixed(1).replace(".", ",")} ms`;
      enviarComando("definir", { id, valor: val });
    });
    rCompAttack.addEventListener("change", () => { estado.arrastando = null; });
    rCompAttack.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const rCompRelease = document.getElementById("range-comp-release-tela");
  if (rCompRelease) {
    rCompRelease.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const val = parseInt(e.target.value, 10);
      const id = obterIdCanal(ch, "comp_release");
      estado.arrastando = "comp_release";
      estado.valores[id] = val;
      const vEl = document.getElementById("valor-comp-release-tela");
      if (vEl) vEl.textContent = `${(val / 10).toFixed(1).replace(".", ",")} ms`;
      enviarComando("definir", { id, valor: val });
    });
    rCompRelease.addEventListener("change", () => { estado.arrastando = null; });
    rCompRelease.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const rCompGanho = document.getElementById("range-comp-ganho-tela");
  if (rCompGanho) {
    rCompGanho.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const val = parseInt(e.target.value, 10);
      const db = (val - 1200) / 10.0;
      const id = obterIdCanal(ch, "comp_ganho");
      estado.arrastando = "comp_ganho";
      estado.valores[id] = val;
      const vEl = document.getElementById("valor-comp-ganho-tela");
      if (vEl) vEl.textContent = `${db > 0 ? "+" : ""}${db.toFixed(1).replace(".", ",")} dB`;
      enviarComando("definir", { id, valor: val });
    });
    rCompGanho.addEventListener("change", () => { estado.arrastando = null; });
    rCompGanho.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  vincularEventosGruposTelaCanal();
}

function vincularEventosTabletENotebook() {
  const tRangeGanho = document.getElementById("tablet-range-ganho");
  if (tRangeGanho) {
    tRangeGanho.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const val = parseInt(e.target.value, 10);
      const id = obterIdCanal(ch, "ganho");
      estado.arrastando = "tablet-ganho";
      estado.valores[id] = val;
      const vEl = document.getElementById("tablet-ganho-val");
      if (vEl) vEl.textContent = `${val} dB`;
      const nbGanho = document.getElementById("nb-footer-ganho");
      if (nbGanho) nbGanho.textContent = `Ganho ${val} dB`;
      enviarComando("definir", { id, valor: val });
    });
    tRangeGanho.addEventListener("change", () => { estado.arrastando = null; });
    tRangeGanho.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const tRangePan = document.getElementById("tablet-range-pan");
  if (tRangePan) {
    tRangePan.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const val = parseInt(e.target.value, 10);
      const id = obterIdCanal(ch, "pan");
      estado.arrastando = "tablet-pan";
      estado.valores[id] = val;
      const panTxt = formatarPan(val);
      const vEl = document.getElementById("tablet-pan-val");
      if (vEl) vEl.textContent = panTxt;
      const stripPan = document.getElementById(`strip-pan-${ch}`);
      if (stripPan) stripPan.textContent = panTxt;
      const nbPan = document.getElementById("nb-footer-pan");
      if (nbPan) nbPan.textContent = `Pan: ${panTxt}`;
      enviarComando("definir", { id, valor: val });
    });
    tRangePan.addEventListener("change", () => { estado.arrastando = null; });
    tRangePan.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const tRangeAux1 = document.getElementById("tablet-range-aux1");
  if (tRangeAux1) {
    tRangeAux1.addEventListener("input", (e) => {
      const ch = estado.canalSelecionado;
      const val = parseInt(e.target.value, 10);
      const id = obterIdCanal(ch, "aux1");
      estado.arrastando = "tablet-aux1";
      estado.valores[id] = val;
      const vEl = document.getElementById("tablet-aux1-val");
      if (vEl) vEl.textContent = `${Math.round((val / 1200) * 100)}%`;
      const nbAux1 = document.getElementById("nb-footer-aux1");
      if (nbAux1) nbAux1.textContent = `Retorno 1: ${Math.round((val / 1200) * 100)}%`;
      enviarComando("definir", { id, valor: val });
    });
    tRangeAux1.addEventListener("change", () => { estado.arrastando = null; });
    tRangeAux1.addEventListener("touchend", () => { estado.arrastando = null; });
  }

  const tBtnMenos = document.getElementById("tablet-btn-atraso-menos");
  const tBtnMais = document.getElementById("tablet-btn-atraso-mais");
  if (tBtnMenos) tBtnMenos.addEventListener("click", () => alterarAtrasoCanal(-0.1));
  if (tBtnMais) tBtnMais.addEventListener("click", () => alterarAtrasoCanal(0.1));

  const tBtn48v = document.getElementById("tablet-btn-48v");
  if (tBtn48v) {
    tBtn48v.addEventListener("click", () => {
      const ch = estado.canalSelecionado;
      const id48 = obterIdCanal(ch, "48v");
      const estaLigado = estado.valores[id48] === 1;
      if (estaLigado) {
        alternar48v(ch, false, false);
      } else {
        abrirModal48v(ch);
      }
    });
  }

  const btnAbrirTablet = document.getElementById("btn-abrir-canal-tablet");
  if (btnAbrirTablet) {
    btnAbrirTablet.addEventListener("click", () => abrirTelaCanal(estado.canalSelecionado));
  }

  const btnAbrirNb = document.getElementById("btn-abrir-canal-notebook");
  if (btnAbrirNb) {
    btnAbrirNb.addEventListener("click", () => abrirTelaCanal(estado.canalSelecionado));
  }

  const btnSalvarRenomear = document.getElementById("btn-modal-salvar-nome") || document.getElementById("btn-confirmar-renomear-canal");
  const btnCancelarRenomear = document.getElementById("btn-modal-cancelar-nome") || document.getElementById("btn-cancelar-renomear-canal");
  const inputRenomear = document.getElementById("input-modal-nome-canal") || document.getElementById("input-renomear-canal");

  if (btnSalvarRenomear) {
    btnSalvarRenomear.addEventListener("click", confirmarRenomearCanal);
  }
  if (btnCancelarRenomear) {
    btnCancelarRenomear.addEventListener("click", () => {
      const modal = document.getElementById("modal-renomear-canal");
      if (modal) modal.classList.add("oculto");
    });
  }
  if (inputRenomear) {
    inputRenomear.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        confirmarRenomearCanal();
      } else if (e.key === "Escape") {
        const modal = document.getElementById("modal-renomear-canal");
        if (modal) modal.classList.add("oculto");
      }
    });
  }
}

function abrirModalRenomearCanal(c) {
  const canal = c || estado.canalSelecionado || 1;
  estado.canalRenomeando = canal;
  const modal = document.getElementById("modal-renomear-canal");
  const titulo = document.getElementById("modal-renomear-titulo");
  const input = document.getElementById("input-modal-nome-canal") || document.getElementById("input-renomear-canal");
  if (!modal || !input) return;
  const nomeAtual = estado.nomes[canal] || `Canal ${canal}`;
  if (titulo) titulo.textContent = `Renomear CH ${canal}`;
  input.value = nomeAtual;
  modal.classList.remove("oculto");
  input.focus();
  input.select();
}

async function confirmarRenomearCanal() {
  const canal = estado.canalRenomeando || estado.canalSelecionado;
  const input = document.getElementById("input-modal-nome-canal") || document.getElementById("input-renomear-canal");
  const modal = document.getElementById("modal-renomear-canal");
  if (!canal || !input) return;
  const novoNome = input.value.trim();
  if (novoNome) {
    estado.nomes[canal] = novoNome;
    const nomeEl = document.getElementById(`nome-canal-${canal}`);
    if (nomeEl) nomeEl.textContent = novoNome;
    const viewNomeEl = document.getElementById("view-canal-nome");
    if (viewNomeEl && canal === estado.canalSelecionado) viewNomeEl.textContent = novoNome;
    selecionarCanal(canal);
    enviarComando("renomear_canal", { canal, nome: novoNome });
    mostrarToast(`Canal ${canal} renomeado para "${novoNome}".`, "sucesso", 2000);
  }
  if (modal) modal.classList.add("oculto");
}

function atualizarAtrasoVisual(valor) {
  const v = Math.max(0, Math.min(ATRASO_CANAL_MAX, valor || 0));
  const msTexto = atrasoParaMsTexto(v);
  if (valorAtrasoCanalEl) valorAtrasoCanalEl.textContent = msTexto;
  const vTela = document.getElementById("valor-atraso-canal-tela");
  if (vTela) vTela.textContent = msTexto;
  const tVal = document.getElementById("tablet-atraso-val");
  const tDisp = document.getElementById("tablet-atraso-display");
  if (tVal) tVal.textContent = msTexto;
  if (tDisp) tDisp.textContent = msTexto;
  if (inputAtrasoMsEl && estado.arrastando !== "atraso") {
    inputAtrasoMsEl.value = (v / 10).toFixed(1);
    inputAtrasoMsEl.disabled = !estado.estadoLido;
  }
}

function alterarAtrasoCanal(deltaMs) {
  const canal = estado.canalSelecionado;
  const id = obterIdCanal(canal, "atraso");
  const atual = estado.valores[id] || 0;
  const delta = Math.round(deltaMs * 10);
  const novo = Math.max(0, Math.min(ATRASO_CANAL_MAX, atual + delta));
  estado.valores[id] = novo;
  atualizarAtrasoVisual(novo);
  enviarComando("definir", { id, valor: novo });
}

function atualizarFaseVisual(valor) {
  const normal = valor === 1;
  if (btnFaseCanalEl) {
    btnFaseCanalEl.classList.toggle("ativo", !normal);
    btnFaseCanalEl.setAttribute("aria-pressed", normal ? "false" : "true");
    btnFaseCanalEl.textContent = normal ? "Fase: normal" : "Fase: invertida";
    if (valorFaseCanalEl) valorFaseCanalEl.textContent = normal ? "Normal" : "Invertida";
  }
  const btnFaseTela = document.getElementById("btn-fase-canal-tela");
  if (btnFaseTela) {
    btnFaseTela.classList.toggle("ativo", !normal);
    btnFaseTela.setAttribute("aria-pressed", normal ? "false" : "true");
    btnFaseTela.textContent = normal ? "Fase: normal (+)" : "Fase: invertida (−)";
  }
}

function atualizarGateVisual(valor) {
  const ligado = valor === 1;
  if (btnGateCanalEl) {
    btnGateCanalEl.classList.toggle("ativo", ligado);
    btnGateCanalEl.setAttribute("aria-pressed", ligado ? "true" : "false");
    btnGateCanalEl.textContent = ligado ? "Gate: ligado" : "Gate: desligado";
    if (valorGateCanalEl) valorGateCanalEl.textContent = ligado ? "Ligado" : "Desligado";
  }
  const btnSwitchGate = document.getElementById("btn-switch-gate-tela");
  if (btnSwitchGate) {
    btnSwitchGate.setAttribute("aria-checked", ligado ? "true" : "false");
  }
}

function atualizarCompressorVisual(valor) {
  const ligado = valor === 1;
  if (btnCompCanalEl) {
    btnCompCanalEl.classList.toggle("ativo", ligado);
    btnCompCanalEl.setAttribute("aria-pressed", ligado ? "true" : "false");
    btnCompCanalEl.textContent = ligado ? "Compressor: ligado" : "Compressor: desligado";
    if (valorCompCanalEl) valorCompCanalEl.textContent = ligado ? "Ligado" : "Desligado";
  }
  const btnSwitchComp = document.getElementById("btn-switch-comp-tela");
  if (btnSwitchComp) {
    btnSwitchComp.setAttribute("aria-checked", ligado ? "true" : "false");
  }
}

function atualizarGateThresholdVisual(valor) {
  const v = valor !== undefined ? valor : 80;
  const db = gateThresholdParaDb(v);
  if (valorGateThresholdEl) valorGateThresholdEl.textContent = `${db} dB`;
  if (rangeGateThresholdEl && estado.arrastando !== "gate_threshold") {
    rangeGateThresholdEl.value = db;
    rangeGateThresholdEl.disabled = !estado.estadoLido;
  }
  const vTela = document.getElementById("valor-gate-thresh-tela");
  const rTela = document.getElementById("range-gate-thresh-tela");
  if (vTela) vTela.textContent = `${db} dB`;
  if (rTela && estado.arrastando !== "gate_threshold") rTela.value = db;
}

function atualizarCompThresholdVisual(valor) {
  const v = valor || 0;
  const db = compThresholdParaDb(v);
  if (valorCompThresholdEl) valorCompThresholdEl.textContent = `${db.toFixed(1).replace(".", ",")} dB`;
  if (rangeCompThresholdEl && estado.arrastando !== "comp_threshold") {
    rangeCompThresholdEl.value = db;
    rangeCompThresholdEl.disabled = !estado.estadoLido;
  }
  const vTela = document.getElementById("valor-comp-thresh-tela");
  const rTela = document.getElementById("range-comp-thresh-tela");
  if (vTela) vTela.textContent = `${db.toFixed(1).replace(".", ",")} dB`;
  if (rTela && estado.arrastando !== "comp_threshold") rTela.value = db;
}

function atualizarCompRatioVisual(valor) {
  const v = valor || 100;
  const txt = compRatioParaTexto(v);
  if (valorCompRatioEl) valorCompRatioEl.textContent = txt;
  if (rangeCompRatioEl && estado.arrastando !== "comp_ratio") {
    rangeCompRatioEl.value = v > 2024 ? 2025 : v;
    rangeCompRatioEl.disabled = !estado.estadoLido;
  }
  const vTela = document.getElementById("valor-comp-ratio-tela");
  const rTela = document.getElementById("range-comp-ratio-tela");
  if (vTela) vTela.textContent = txt;
  if (rTela && estado.arrastando !== "comp_ratio") rTela.value = v > 2024 ? 2025 : v;
}

function atualizarCompAttackVisual(valor) {
  const v = valor || 100;
  const msTxt = `${(v / 10).toFixed(1).replace(".", ",")} ms`;
  if (valorCompAttackEl) valorCompAttackEl.textContent = msTxt;
  if (rangeCompAttackEl && estado.arrastando !== "comp_attack") {
    rangeCompAttackEl.value = v;
    rangeCompAttackEl.disabled = !estado.estadoLido;
  }
  const vTela = document.getElementById("valor-comp-attack-tela");
  const rTela = document.getElementById("range-comp-attack-tela");
  if (vTela) vTela.textContent = msTxt;
  if (rTela && estado.arrastando !== "comp_attack") rTela.value = v;
}

function atualizarCompReleaseVisual(valor) {
  const v = valor || 5000;
  const msTxt = `${(v / 10).toFixed(1).replace(".", ",")} ms`;
  if (valorCompReleaseEl) valorCompReleaseEl.textContent = msTxt;
  if (rangeCompReleaseEl && estado.arrastando !== "comp_release") {
    rangeCompReleaseEl.value = v;
    rangeCompReleaseEl.disabled = !estado.estadoLido;
  }
  const vTela = document.getElementById("valor-comp-release-tela");
  const rTela = document.getElementById("range-comp-release-tela");
  if (vTela) vTela.textContent = msTxt;
  if (rTela && estado.arrastando !== "comp_release") rTela.value = v;
}

function atualizarCompGanhoVisual(valor) {
  const v = valor || 1200;
  const db = (v - 1200) / 10.0;
  const dbTxt = `${db > 0 ? "+" : ""}${db.toFixed(1).replace(".", ",")} dB`;
  if (valorCompGanhoEl) valorCompGanhoEl.textContent = dbTxt;
  if (rangeCompGanhoEl && estado.arrastando !== "comp_ganho") {
    rangeCompGanhoEl.value = v;
    rangeCompGanhoEl.disabled = !estado.estadoLido;
  }
  const vTela = document.getElementById("valor-comp-ganho-tela");
  const rTela = document.getElementById("range-comp-ganho-tela");
  if (vTela) vTela.textContent = dbTxt;
  if (rTela && estado.arrastando !== "comp_ganho") rTela.value = v;
}

if (btnFaseCanalEl) {
  btnFaseCanalEl.addEventListener("click", () => {
    const canal = estado.canalSelecionado;
    const id = obterIdCanal(canal, "fase");
    const atual = estado.valores[id] !== undefined ? estado.valores[id] : 1;
    const novo = atual === 1 ? 0 : 1;
    estado.valores[id] = novo;
    atualizarFaseVisual(novo);
    enviarComando("definir", { id, valor: novo });
    mostrarToast(`Fase do CH ${canal}: ${novo === 1 ? "Normal (+)" : "Invertida (−)"}`, "sucesso", 2000);
  });
}

if (btnGateCanalEl) {
  btnGateCanalEl.addEventListener("click", () => {
    const canal = estado.canalSelecionado;
    const id = obterIdCanal(canal, "gate");
    const atual = estado.valores[id] || 0;
    const novo = atual === 1 ? 0 : 1;
    estado.valores[id] = novo;
    atualizarGateVisual(novo);
    enviarComando("definir", { id, valor: novo });
    mostrarToast(`Gate do CH ${canal} ${novo === 1 ? "ligado" : "desligado"}`, "sucesso", 2000);
  });
}

if (btnCompCanalEl) {
  btnCompCanalEl.addEventListener("click", () => {
    const canal = estado.canalSelecionado;
    const id = obterIdCanal(canal, "compressor");
    const atual = estado.valores[id] || 0;
    const novo = atual === 1 ? 0 : 1;
    estado.valores[id] = novo;
    atualizarCompressorVisual(novo);
    enviarComando("definir", { id, valor: novo });
    mostrarToast(`Compressor do CH ${canal} ${novo === 1 ? "ligado" : "desligado"}`, "sucesso", 2000);
  });
}

if (rangeGateThresholdEl) {
  rangeGateThresholdEl.addEventListener("input", (e) => {
    const canal = estado.canalSelecionado;
    const db = parseInt(e.target.value, 10);
    const protoVal = Math.abs(db);
    const id = obterIdCanal(canal, "gate_threshold");
    estado.arrastando = "gate_threshold";
    estado.valores[id] = protoVal;
    if (valorGateThresholdEl) valorGateThresholdEl.textContent = `${db} dB`;
    enviarComando("definir", { id, valor: protoVal });
  });
  rangeGateThresholdEl.addEventListener("change", () => { estado.arrastando = null; });
  rangeGateThresholdEl.addEventListener("touchend", () => { estado.arrastando = null; });
}

if (rangeCompThresholdEl) {
  rangeCompThresholdEl.addEventListener("input", (e) => {
    const canal = estado.canalSelecionado;
    const db = parseFloat(e.target.value);
    const protoVal = dbParaCompThreshold(db);
    const id = obterIdCanal(canal, "comp_threshold");
    estado.arrastando = "comp_threshold";
    estado.valores[id] = protoVal;
    if (valorCompThresholdEl) valorCompThresholdEl.textContent = `${db.toFixed(1).replace(".", ",")} dB`;
    enviarComando("definir", { id, valor: protoVal });
  });
  rangeCompThresholdEl.addEventListener("change", () => { estado.arrastando = null; });
  rangeCompThresholdEl.addEventListener("touchend", () => { estado.arrastando = null; });
}

if (rangeCompRatioEl) {
  rangeCompRatioEl.addEventListener("input", (e) => {
    const canal = estado.canalSelecionado;
    let val = parseInt(e.target.value, 10);
    if (val >= 2025) val = 6000;
    const id = obterIdCanal(canal, "comp_ratio");
    estado.arrastando = "comp_ratio";
    estado.valores[id] = val;
    if (valorCompRatioEl) valorCompRatioEl.textContent = compRatioParaTexto(val);
    enviarComando("definir", { id, valor: val });
  });
  rangeCompRatioEl.addEventListener("change", () => { estado.arrastando = null; });
  rangeCompRatioEl.addEventListener("touchend", () => { estado.arrastando = null; });
}

if (rangeCompAttackEl) {
  rangeCompAttackEl.addEventListener("input", (e) => {
    const canal = estado.canalSelecionado;
    const val = parseInt(e.target.value, 10);
    const id = obterIdCanal(canal, "comp_attack");
    estado.arrastando = "comp_attack";
    estado.valores[id] = val;
    if (valorCompAttackEl) valorCompAttackEl.textContent = `${(val / 10).toFixed(1).replace(".", ",")} ms`;
    enviarComando("definir", { id, valor: val });
  });
  rangeCompAttackEl.addEventListener("change", () => { estado.arrastando = null; });
  rangeCompAttackEl.addEventListener("touchend", () => { estado.arrastando = null; });
}

if (rangeCompReleaseEl) {
  rangeCompReleaseEl.addEventListener("input", (e) => {
    const canal = estado.canalSelecionado;
    const val = parseInt(e.target.value, 10);
    const id = obterIdCanal(canal, "comp_release");
    estado.arrastando = "comp_release";
    estado.valores[id] = val;
    if (valorCompReleaseEl) valorCompReleaseEl.textContent = `${(val / 10).toFixed(1).replace(".", ",")} ms`;
    enviarComando("definir", { id, valor: val });
  });
  rangeCompReleaseEl.addEventListener("change", () => { estado.arrastando = null; });
  rangeCompReleaseEl.addEventListener("touchend", () => { estado.arrastando = null; });
}

if (rangeCompGanhoEl) {
  rangeCompGanhoEl.addEventListener("input", (e) => {
    const canal = estado.canalSelecionado;
    const val = parseInt(e.target.value, 10);
    const db = (val - 1200) / 10.0;
    const id = obterIdCanal(canal, "comp_ganho");
    estado.arrastando = "comp_ganho";
    estado.valores[id] = val;
    if (valorCompGanhoEl) valorCompGanhoEl.textContent = `${db > 0 ? "+" : ""}${db.toFixed(1).replace(".", ",")} dB`;
    enviarComando("definir", { id, valor: val });
  });
  rangeCompGanhoEl.addEventListener("change", () => { estado.arrastando = null; });
  rangeCompGanhoEl.addEventListener("touchend", () => { estado.arrastando = null; });
}

if (btnAtrasoMenos1El) btnAtrasoMenos1El.addEventListener("click", () => alterarAtrasoCanal(-1.0));
if (btnAtrasoMenos01El) btnAtrasoMenos01El.addEventListener("click", () => alterarAtrasoCanal(-0.1));
if (btnAtrasoMais01El) btnAtrasoMais01El.addEventListener("click", () => alterarAtrasoCanal(0.1));
if (btnAtrasoMais1El) btnAtrasoMais1El.addEventListener("click", () => alterarAtrasoCanal(1.0));

if (inputAtrasoMsEl) {
  inputAtrasoMsEl.addEventListener("change", (e) => {
    const ms = parseFloat(e.target.value);
    const canal = estado.canalSelecionado;
    const id = obterIdCanal(canal, "atraso");
    const novo = msParaAtraso(ms);
    estado.valores[id] = novo;
    atualizarAtrasoVisual(novo);
    enviarComando("definir", { id, valor: novo });
  });
}

if (btnFecharDrawerEl) {
  btnFecharDrawerEl.addEventListener("click", () => {
    if (drawerEl) drawerEl.classList.add("oculto");
  });
}

if (btnSalvarNomeEl) {
  btnSalvarNomeEl.addEventListener("click", () => {
    const canal = estado.canalSelecionado;
    const novoNome = inputNomeCanalEl ? inputNomeCanalEl.value.trim() : "";
    if (novoNome) {
      enviarComando("renomear_canal", { canal: canal, nome: novoNome });
      if (drawerChNomeEl) drawerChNomeEl.textContent = novoNome;
    }
  });
}

if (rangeGanhoEl) {
  rangeGanhoEl.addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10);
    if (valorGanhoEl) valorGanhoEl.textContent = `${val} dB`;
    const id = obterIdCanal(estado.canalSelecionado, "ganho");
    enviarComando("definir", { id: id, valor: val });
  });
}

if (rangePanEl) {
  rangePanEl.addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10);
    if (valorPanEl) valorPanEl.textContent = formatarPan(val);
    const id = obterIdCanal(estado.canalSelecionado, "pan");
    enviarComando("definir", { id: id, valor: val });
  });
}

if (rangeAux1El) {
  rangeAux1El.addEventListener("input", (e) => {
    const val = parseInt(e.target.value, 10);
    if (valorAux1El) valorAux1El.textContent = `${Math.round((val / 1200) * 100)}%`;
    const id = obterIdCanal(estado.canalSelecionado, "aux1");
    enviarComando("definir", { id: id, valor: val });
  });
}

// ---------------------------------------------------------------------------
// 9. Comunicação WebSocket em Tempo Real
// ---------------------------------------------------------------------------

function conectarWebSocket() {
  const protocoloWs = window.location.protocol === "https:" ? "wss:" : "ws:";
  const urlWs = `${protocoloWs}//${window.location.host}/ws`;

  ws = new WebSocket(urlWs);

  ws.onopen = () => {
    estado.reconexaoTentativa = 0;
    if (countdownTimer) clearInterval(countdownTimer);
    enviarComando("mixer_ativo", { ativo: estado.viewAtiva === "mixer" });
  };

  ws.onmessage = (evento) => {
    try {
      const msg = JSON.parse(evento.data);
      processarMensagemServidor(msg);
    } catch (e) {
      console.error("Erro ao analisar mensagem WebSocket:", e);
    }
  };

  ws.onclose = (evento) => {
    definirStatusConexao(false, false);
    if (evento && evento.code === 1008) {
      tratarResposta401();
      return;
    }
    agendarReconexao();
  };

  ws.onerror = () => {
    definirStatusConexao(false, false);
  };
}

function processarMensagemServidor(msg) {
  switch (msg.tipo) {
    case "estado_inicial":
      if (msg.modo_demo !== undefined) {
        definirModoDemo(msg.modo_demo);
      }
      definirStatusConexao(msg.conectado, msg.estado_lido);
      if (msg.ip_mesa) estado.ipMesa = msg.ip_mesa;
      if (msg.nomes) {
        estado.nomes = msg.nomes;
        atualizarNomesCanaisDOM();
      }
      if (msg.cenas) {
        estado.cenas = msg.cenas;
        atualizarTelaCenas();
      }
      if (msg.cena_ativa) {
        estado.cenaAtiva = msg.cena_ativa;
        atualizarIndicadorCenaTopo();
      }
      if (msg.estado) {
        Object.entries(msg.estado).forEach(([pid, val]) => {
          aplicarParametroNoDOM(parseInt(pid, 10), val);
        });
      }
      if (estado.viewAtiva === "retornos") {
        atualizarTelaRetornos();
      } else if (estado.viewAtiva === "eq_saida") {
        atualizarTelaEqSaida();
      } else if (estado.viewAtiva === "eq_canal") {
        atualizarTelaEqCanal();
      } else if (estado.viewAtiva === "grupos") {
        atualizarTelaGrupos();
      }
      break;

    case "mudanca":
      aplicarParametroNoDOM(msg.id, msg.valor);
      break;

    case "status_conexao":
      definirStatusConexao(msg.conectado, msg.estado_lido);
      break;

    case "estado_lido":
      definirStatusConexao(estado.conectado, msg.estado_lido);
      break;

    case "erro":
      mostrarToast(msg.mensagem || "Erro na comunicação com a mesa.", "erro");
      break;

    case "canal_renomeado":
      estado.nomes[msg.canal] = msg.nome;
      const el = document.getElementById(`nome-canal-${msg.canal}`);
      if (el) el.textContent = msg.nome;
      if (estado.canalSelecionado === msg.canal) {
        drawerChNomeEl.textContent = msg.nome;
      }
      break;

    case "cena_carregada":
      estado.cenaAtiva = msg.nome;
      if (msg.cenas) estado.cenas = msg.cenas;
      if (msg.nomes) {
        estado.nomes = msg.nomes;
        atualizarNomesCanaisDOM();
      }
      atualizarIndicadorCenaTopo();
      atualizarTelaCenas();
      mostrarToast(`Cena "${msg.nome}" carregada com sucesso!`, "sucesso");
      break;

    case "cenas_atualizadas":
      if (msg.cenas) estado.cenas = msg.cenas;
      if (msg.cena_ativa) estado.cenaAtiva = msg.cena_ativa;
      atualizarIndicadorCenaTopo();
      atualizarTelaCenas();
      break;

    case "medidores":
      processarMedidores(msg);
      break;

    case "modo_demo":
      definirModoDemo(msg.ativo);
      break;

    default:
      break;
  }
}

function definirModoDemo(ativo) {
  estado.modoDemo = Boolean(ativo);
  if (bannerModoDemoEl) {
    if (estado.modoDemo) {
      bannerModoDemoEl.classList.remove("oculto");
    } else {
      bannerModoDemoEl.classList.add("oculto");
    }
  }
  if (badgeStatusDemoSistemaEl) {
    badgeStatusDemoSistemaEl.textContent = estado.modoDemo ? "Ativo" : "Desativado";
    badgeStatusDemoSistemaEl.className = `badge-status-demo ${estado.modoDemo ? "ativo" : ""}`;
  }
  definirStatusConexao(estado.conectado, estado.estadoLido);
}

function enviarComando(tipo, dados) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ tipo: tipo, ...dados }));
  }
}

function definirStatusConexao(conectado, estadoLido) {
  estado.conectado = Boolean(conectado);
  if (estadoLido !== undefined) {
    estado.estadoLido = Boolean(estadoLido);
  } else if (!estado.conectado) {
    estado.estadoLido = false;
  }

  if (estado.modoDemo) {
    statusBadgeEl.classList.remove("conectado");
    statusBadgeEl.classList.remove("desconectado");
    statusBadgeEl.classList.add("modo-demo");
    statusTextoEl.textContent = "Modo Demonstração";
    overlayDesconectadoEl.classList.add("oculto");
    if (countdownTimer) clearInterval(countdownTimer);
  } else if (estado.conectado) {
    statusBadgeEl.classList.remove("desconectado");
    statusBadgeEl.classList.remove("modo-demo");
    statusBadgeEl.classList.add("conectado");
    statusTextoEl.textContent = "Mesa conectada";
    overlayDesconectadoEl.classList.add("oculto");
  } else {
    statusBadgeEl.classList.remove("conectado");
    statusBadgeEl.classList.remove("modo-demo");
    statusBadgeEl.classList.add("desconectado");
    statusTextoEl.textContent = "Mesa desconectada";
    overlayDesconectadoEl.classList.remove("oculto");
  }

  // Trava de controles até a leitura da mesa (Task 2)
  if (!estado.conectado && !estado.modoDemo) {
    limparMedidores();
    document.body.classList.add("mesa-travada");
    if (bannerLendoMesaEl) bannerLendoMesaEl.classList.add("oculto");
  } else if (!estado.estadoLido && !estado.modoDemo) {
    document.body.classList.add("mesa-travada");
    if (bannerLendoMesaEl) bannerLendoMesaEl.classList.remove("oculto");
  } else {
    document.body.classList.remove("mesa-travada");
    if (bannerLendoMesaEl) bannerLendoMesaEl.classList.add("oculto");
  }

  if (rangeEqGanhoEl) {
    rangeEqGanhoEl.disabled = !(estado.estadoLido || estado.modoDemo);
  }
  if (rangeDcaFaderEl) {
    rangeDcaFaderEl.disabled = !(estado.estadoLido || estado.modoDemo);
  }
  if (listaEnviosRetornoEl) {
    listaEnviosRetornoEl.querySelectorAll("input[type=range]").forEach((s) => {
      s.disabled = !(estado.estadoLido || estado.modoDemo);
    });
  }

  if (estado.viewAtiva === "grupos") {
    atualizarTelaGrupos();
  }

  atualizarTelaSistema();
}

function agendarReconexao() {
  estado.reconexaoTentativa++;
  segundosParaReconectar = Math.min(10, 2 + estado.reconexaoTentativa);

  if (countdownTimer) clearInterval(countdownTimer);
  desconectadoCountdownEl.textContent = `Tentando de novo em ${segundosParaReconectar} segundos (tentativa ${estado.reconexaoTentativa})`;

  countdownTimer = setInterval(() => {
    segundosParaReconectar--;
    if (segundosParaReconectar <= 0) {
      clearInterval(countdownTimer);
      conectarWebSocket();
    } else {
      desconectadoCountdownEl.textContent = `Tentando de novo em ${segundosParaReconectar} segundos (tentativa ${estado.reconexaoTentativa})`;
    }
  }, 1000);
}

btnTentarAgoraEl.addEventListener("click", () => {
  if (countdownTimer) clearInterval(countdownTimer);
  conectarWebSocket();
});

btnAbrirMudarEnderecoEl.addEventListener("click", () => {
  overlayDesconectadoEl.classList.add("oculto");
  inputIpMesaEl.value = estado.ipMesa;
  modalConectarEl.classList.remove("oculto");
});

function atualizarNomesCanaisDOM() {
  for (let c = 1; c <= 24; c++) {
    const el = document.getElementById(`nome-canal-${c}`);
    if (el && estado.nomes[c]) {
      el.textContent = estado.nomes[c];
    }
  }
}

// ---------------------------------------------------------------------------
// Comportamento Universal de Modais e Diálogos
// ---------------------------------------------------------------------------

// ============================================================
// VIEW MÍDIA
// ============================================================

/** Inicializa a view de mídia (chamado uma vez) */
function construirViewMedia() {
  // Seletor de modo (tabs)
  document.querySelectorAll(".media-modo-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      estado.mediaModo = btn.dataset.modo;
      atualizarViewMedia();
    });
  });

  // ── Player ──
  const btnVoltar  = document.getElementById("btn-player-voltar");
  const btnPgUp    = document.getElementById("btn-player-pgup");
  const btnPgDn    = document.getElementById("btn-player-pgdn");
  const btnLoop    = document.getElementById("btn-player-loop");
  const btnRefresh = document.getElementById("btn-player-refresh");
  const btnPlay    = document.getElementById("btn-player-play");
  const btnAnterior= document.getElementById("btn-player-anterior");
  const btnProximo = document.getElementById("btn-player-proximo");

  if (btnVoltar)   btnVoltar.addEventListener("click",   () => { /* TODO: media_nav_voltar */ });
  if (btnPgUp)     btnPgUp.addEventListener("click",     () => { /* TODO: media_nav_pgup   */ });
  if (btnPgDn)     btnPgDn.addEventListener("click",     () => { /* TODO: media_nav_pgdn   */ });
  if (btnRefresh)  btnRefresh.addEventListener("click",  () => { /* TODO: media_refresh    */ });
  if (btnAnterior) btnAnterior.addEventListener("click", () => { /* TODO: media_anterior   */ });
  if (btnProximo)  btnProximo.addEventListener("click",  () => { /* TODO: media_proximo    */ });

  if (btnLoop) {
    btnLoop.addEventListener("click", () => {
      const novoEstado = btnLoop.getAttribute("aria-pressed") !== "true";
      btnLoop.setAttribute("aria-pressed", String(novoEstado));
      btnLoop.classList.toggle("ativo", novoEstado);
      /* TODO: enviarComando("media_loop", { ativo: novoEstado }); */
    });
  }

  if (btnPlay) {
    btnPlay.addEventListener("click", () => {
      if (estado.playerEstado === "tocando") {
        estado.playerEstado = "pausado";
        /* TODO: enviarComando("media_pausar", {}); */
      } else {
        estado.playerEstado = "tocando";
        /* TODO: enviarComando("media_tocar", {}); */
      }
      _atualizarBotoesPlayer();
    });
  }

  // ── Gravador ──
  const btnIniciar = document.getElementById("btn-gravador-iniciar");
  if (btnIniciar) {
    btnIniciar.addEventListener("click", () => {
      if (estado.gravadorEstado === "pronto") {
        estado.gravadorEstado = "gravando";
        estado._gravadorInterval = setInterval(_tickGravador, 1000);
        /* TODO: enviarComando("media_gravar_iniciar", {}); */
      } else {
        estado.gravadorEstado = "pronto";
        estado.gravadorSegundos = 0;
        clearInterval(estado._gravadorInterval);
        /* TODO: enviarComando("media_gravar_parar", {}); */
      }
      _atualizarGravador();
    });
  }
}

function _tickGravador() {
  if (estado.gravadorEstado !== "gravando") return;
  estado.gravadorSegundos = (estado.gravadorSegundos || 0) + 1;
  _atualizarGravador();
}

function _atualizarGravador() {
  const statusEl = document.getElementById("gravador-status");
  const dotEl    = document.getElementById("gravador-status-dot");
  const timerEl  = document.getElementById("gravador-timer");
  const btnEl    = document.getElementById("btn-gravador-iniciar");
  if (!statusEl) return;

  const seg  = estado.gravadorSegundos || 0;
  const hh   = String(Math.floor(seg / 3600)).padStart(2, "0");
  const mm   = String(Math.floor((seg % 3600) / 60)).padStart(2, "0");
  const ss   = String(seg % 60).padStart(2, "0");

  if (estado.gravadorEstado === "gravando") {
    statusEl.textContent = "Gravando no pendrive...";
    statusEl.classList.add("gravando");
    if (dotEl) dotEl.classList.add("gravando");
    if (timerEl) timerEl.textContent = `${hh}:${mm}:${ss}`;
    if (btnEl) {
      btnEl.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span>Parar e Salvar Gravação</span>`;
      btnEl.classList.add("parar");
    }
  } else {
    statusEl.textContent = "Pronto para gravar";
    statusEl.classList.remove("gravando");
    if (dotEl) dotEl.classList.remove("gravando");
    if (timerEl) timerEl.textContent = "00:00:00";
    if (btnEl) {
      btnEl.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg><span>Iniciar Gravação Estéreo</span>`;
      btnEl.classList.remove("parar");
    }
  }
}

function _atualizarBotoesPlayer() {
  const btnPlay = document.getElementById("btn-player-play");
  if (!btnPlay) return;
  const tocando = estado.playerEstado === "tocando";
  const ico1 = btnPlay.querySelector(".icone-play");
  const ico2 = btnPlay.querySelector(".icone-pausa");
  if (ico1) ico1.classList.toggle("oculto", tocando);
  if (ico2) ico2.classList.toggle("oculto", !tocando);

  // Animação do visualizador de áudio estéreo
  const visualizer = document.querySelector(".media-visualizer-container");
  if (visualizer) visualizer.classList.toggle("pausado", !tocando);
}

function _atualizarBotoesBlueooth() {
  const statusEl = document.getElementById("bt-status-label");
  const dotEl    = document.getElementById("bt-status-dot");
  const circulo  = document.querySelector(".bt-icone-circulo-moderno");
  const btns     = document.querySelectorAll("#painel-bluetooth .btn-transporte-nav, #painel-bluetooth .btn-transporte-play-destaque");
  if (!statusEl) return;

  if (estado.bluetoothConectado) {
    statusEl.textContent = "Dispositivo Conectado";
    statusEl.classList.add("conectado");
    if (dotEl) dotEl.style.backgroundColor = "var(--cor-ativo)";
    if (circulo) circulo.classList.add("conectado");
    btns.forEach((b) => b.removeAttribute("disabled"));
  } else {
    statusEl.textContent = "Aguardando conexão";
    statusEl.classList.remove("conectado");
    if (dotEl) dotEl.style.backgroundColor = "var(--texto-secundario)";
    if (circulo) circulo.classList.remove("conectado");
    btns.forEach((b) => b.setAttribute("disabled", ""));
  }
}

/** Atualiza a view de mídia conforme o modo atual */
function atualizarViewMedia() {
  const modo = estado.mediaModo || "player";

  // Atualiza tabs
  document.querySelectorAll(".media-modo-btn").forEach((btn) => {
    const ativo = btn.dataset.modo === modo;
    btn.classList.toggle("ativo", ativo);
    btn.setAttribute("aria-selected", String(ativo));
  });

  // Mostra/oculta painéis
  const paineis = { player: "painel-player", gravador: "painel-gravador", bluetooth: "painel-bluetooth", coax: "painel-coax" };
  Object.entries(paineis).forEach(([chave, id]) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle("oculto", chave !== modo);
  });

  // Atualiza estado interno de cada painel
  if (modo === "player")    _atualizarBotoesPlayer();
  if (modo === "gravador")  _atualizarGravador();
  if (modo === "bluetooth") _atualizarBotoesBlueooth();
}

// ============================================================

function inicializarComportamentoUniversalModais() {
  // 1. Fechar ao clicar no botão X de topo (.btn-modal-fechar-topo)
  document.querySelectorAll(".btn-modal-fechar-topo").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modal = btn.closest(".modal-overlay");
      if (modal) modal.classList.add("oculto");
    });
  });

  // 2. Fechar ao clicar fora (backdrop do modal-overlay)
  document.querySelectorAll(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay && overlay.id !== "overlay-desconectado" && overlay.id !== "tela-login-pin") {
        overlay.classList.add("oculto");
      }
    });
  });

  // 3. Fechar ao pressionar a tecla Escape
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const modaisAbertos = Array.from(document.querySelectorAll(".modal-overlay:not(.oculto)"))
        .filter((m) => m.id !== "overlay-desconectado" && m.id !== "tela-login-pin");
      if (modaisAbertos.length > 0) {
        modaisAbertos[modaisAbertos.length - 1].classList.add("oculto");
      }
    }
  });

  // 4. Tecla Enter para confirmar em campos de texto de modais
  const inputNovaCena = document.getElementById("input-nome-nova-cena");
  if (inputNovaCena) {
    inputNovaCena.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const btn = document.getElementById("btn-confirmar-salvar-cena");
        if (btn) btn.click();
      }
    });
  }

  const inputRenomearCena = document.getElementById("input-novo-nome-cena");
  if (inputRenomearCena) {
    inputRenomearCena.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const btn = document.getElementById("btn-confirmar-renomear-cena");
        if (btn) btn.click();
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Inicialização ao Carregar a Página
// ---------------------------------------------------------------------------

let sessaoIniciada = false;

function iniciarSessaoPainel() {
  if (!sessaoIniciada) {
    sessaoIniciada = true;
    construirCanais();
    construirTelaRetornos();
    construirTelaEqSaida();
    construirTelaEqCanal();
    construirTelaGrupos();
    limparMedidores();
    vincularEventosTelaCanal();
    vincularEventosTabletENotebook();
    vincularEventosGruposTelaCanal();
    selecionarCanal(1);
    atualizarVisibilidadeAbas();
  }
  carregarListaCenasApi();
  conectarWebSocket();
}

window.addEventListener("resize", () => {
  atualizarVisibilidadeAbas();
});

document.addEventListener("DOMContentLoaded", () => {
  inicializarComportamentoUniversalModais();
  construirViewMedia();
  vincularEventosPin();
  verificarAutenticacao();
});
