"""Medição acústica básica (Fase 1 do briefing): RTA, resposta por sweep e RT60.

Só usa numpy (sem scipy). A parte de DSP é pura e testável; a captura de áudio
(sounddevice) fica isolada em funções pequenas, e existe um modo simulado que
gera uma "sala" sintética para testar tudo sem microfone nem som tocando.

Nada aqui fala com a mesa. Tocar o sweep numa caixa de verdade é feito só pela
rota da API, com aviso de volume e confirmação do operador.
"""

from __future__ import annotations

import threading
import time
from typing import Any, Dict, List, Optional

import numpy as np

FS_PADRAO = 48000

# Centros de 1/3 de oitava (série ISO), de 25 Hz a 20 kHz.
CENTROS_TERCO = [
    25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800,
    1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500,
    16000, 20000,
]
BANDAS_OITAVA = [125, 250, 500, 1000, 2000, 4000]

NIVEL_MIN_DB = -60.0
NIVEL_MAX_DB = -6.0
NIVEL_PADRAO_DB = -30.0


class ErroMedicao(Exception):
    """Erro que pode ser mostrado ao operador em linguagem simples."""


# ---------------------------------------------------------------------------
# RTA em 1/3 de oitava
# ---------------------------------------------------------------------------

def espectro_terco_oitava(sinal: np.ndarray, fs: int = FS_PADRAO) -> Dict[str, Any]:
    """Nível por banda de 1/3 de oitava, em dBFS (senoide de amplitude 1 = 0 dBFS)."""
    x = np.asarray(sinal, dtype=np.float64).ravel()
    if x.size < 1024:
        raise ErroMedicao("Pouco áudio para analisar.")
    x = x - np.mean(x)
    janela = np.hanning(x.size)
    espectro = np.fft.rfft(x * janela)
    # Normaliza para que uma senoide de amplitude 1 dê potência 1 no pico.
    pot = (np.abs(espectro) / (np.sum(janela) / 2.0)) ** 2
    freqs = np.fft.rfftfreq(x.size, 1.0 / fs)
    # Largura de banda equivalente da janela (em bins): sem isto a soma conta o vazamento duas vezes.
    enbw = x.size * np.sum(janela ** 2) / np.sum(janela) ** 2

    niveis: List[Optional[float]] = []
    for fc in CENTROS_TERCO:
        f1, f2 = fc / 2 ** (1 / 6), fc * 2 ** (1 / 6)
        if f2 > fs / 2:
            niveis.append(None)
            continue
        sel = (freqs >= f1) & (freqs < f2)
        p = float(np.sum(pot[sel])) / enbw
        niveis.append(round(10 * np.log10(p + 1e-14), 1))
    pico = float(np.max(np.abs(x)))
    return {
        "centros": CENTROS_TERCO,
        "db": niveis,
        "pico_dbfs": round(20 * np.log10(pico + 1e-9), 1),
    }


# ---------------------------------------------------------------------------
# Detecção de microfonia (realimentação) no RTA
# ---------------------------------------------------------------------------

EXCESSO_MICROFONIA_DB = 20.0     # quanto o pico precisa se destacar do entorno
PISO_MICROFONIA_DBFS = -65.0     # abaixo disso é ruído, não microfonia
LEITURAS_PARA_AVISAR = 5         # o mesmo tom precisa persistir (≈ 1 s a 4 leituras por segundo)
TOLERANCIA_FREQ = 0.03           # 3 % (menos de 1/20 de oitava): é o mesmo tom
LEITURAS_TOM_FIRME = 12          # tom estável por ≈ 3 s também é suspeito (mesmo sem subir)
LEITURAS_SEM_TOM = 3             # um tom pode sumir por até 3 leituras (alto-falante e sala oscilam) sem perder a contagem


def _centro_terco_mais_proximo(freq: float) -> float:
    return min(CENTROS_TERCO, key=lambda c: abs(np.log2(freq / c)))


def picos_tonais(sinal: np.ndarray, fs: int = FS_PADRAO) -> List[Dict[str, float]]:
    """Tons que se destacam muito do entorno (candidatos a microfonia), de 100 Hz a 10 kHz."""
    x = np.asarray(sinal, dtype=np.float64).ravel()
    if x.size < 4096:
        return []
    x = x - np.mean(x)
    janela = np.hanning(x.size)
    pot = (np.abs(np.fft.rfft(x * janela)) / (np.sum(janela) / 2.0)) ** 2
    db = 10 * np.log10(pot + 1e-14)
    freqs = np.fft.rfftfreq(x.size, 1.0 / fs)
    largura = 41  # bins; ≈ 120 Hz com 16384 amostras a 48 kHz
    base = np.median(np.lib.stride_tricks.sliding_window_view(np.pad(db, largura // 2, mode="edge"), largura), axis=1)
    excesso = db - base
    achados: List[Dict[str, float]] = []
    for i in range(2, db.size - 2):
        if not (100.0 <= freqs[i] <= 10000.0):
            continue
        if excesso[i] >= EXCESSO_MICROFONIA_DB and db[i] >= PISO_MICROFONIA_DBFS and db[i] == np.max(db[i - 2:i + 3]):
            achados.append({"freq": float(freqs[i]), "db": float(db[i])})
    return achados


class DetectorMicrofonia:
    """Acompanha tons ao longo das leituras do RTA: um tom que fica e cresce é microfonia."""

    def __init__(self) -> None:
        self._trilhas: List[Dict[str, float]] = []

    def reiniciar(self) -> None:
        self._trilhas = []

    def atualizar(self, sinal: np.ndarray, fs: int = FS_PADRAO) -> List[Dict[str, Any]]:
        novas: List[Dict[str, float]] = []
        usadas: set = set()
        for pico in picos_tonais(sinal, fs):
            trilha = next(
                (t for t in self._trilhas
                 if id(t) not in usadas and abs(pico["freq"] / t["freq"] - 1) <= TOLERANCIA_FREQ),
                None,
            )
            if trilha is None:
                novas.append({"freq": pico["freq"], "db": pico["db"], "db_inicio": pico["db"],
                              "leituras": 1, "faltas": 0})
            else:
                usadas.add(id(trilha))
                trilha["freq"], trilha["db"] = pico["freq"], pico["db"]
                trilha["leituras"] += 1
                trilha["faltas"] = 0
                novas.append(trilha)
        # Tom que sumiu nesta leitura continua por até LEITURAS_SEM_TOM leituras; depois disso, cai.
        for t in self._trilhas:
            if id(t) in usadas:
                continue
            t["faltas"] += 1
            if t["faltas"] <= LEITURAS_SEM_TOM:
                novas.append(t)
        self._trilhas = novas[:20]
        avisos: List[Dict[str, Any]] = []
        for t in self._trilhas:
            if t["faltas"] > 0:  # só avisa o que está presente nesta leitura
                continue
            subindo = t["db"] - t["db_inicio"] >= 3.0
            if (t["leituras"] >= LEITURAS_PARA_AVISAR and subindo) or t["leituras"] >= LEITURAS_TOM_FIRME:
                centro = _centro_terco_mais_proximo(t["freq"])
                avisos.append({
                    "freq": round(t["freq"], 1),
                    "db": round(t["db"], 1),
                    "subindo": bool(subindo),
                    "banda_eq": centro,
                })
        return sorted(avisos, key=lambda a: -a["db"])[:3]


# ---------------------------------------------------------------------------
# Sweep exponencial e deconvolução (método de Farina)
# ---------------------------------------------------------------------------

def gerar_sweep(fs: int = FS_PADRAO, duracao: float = 6.0, f1: float = 20.0, f2: float = 20000.0):
    """Devolve (sweep, filtro_inverso). O sweep tem amplitude 1; aplique o ganho depois."""
    f2 = min(f2, fs / 2 * 0.95)
    n = int(duracao * fs)
    t = np.arange(n) / fs
    razao = np.log(f2 / f1)
    k = 2 * np.pi * f1 * duracao / razao
    l_ = duracao / razao
    sweep = np.sin(k * (np.exp(t / l_) - 1.0))
    # Entrada/saída suaves (evita estalo na caixa).
    rampa = int(0.02 * fs)
    sweep[:rampa] *= np.linspace(0, 1, rampa)
    sweep[-rampa:] *= np.linspace(1, 0, rampa)
    # Inverso: sweep invertido no tempo com decaimento de 6 dB/oitava.
    inverso = sweep[::-1] * np.exp(-t / l_)
    # Normaliza para que a deconvolução do próprio sweep dê pico 1.
    auto = _conv_fft(sweep, inverso)
    inverso = inverso / np.max(np.abs(auto))
    return sweep, inverso


def _conv_fft(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    n = a.size + b.size - 1
    m = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(a, m) * np.fft.rfft(b, m), m)[:n]


def _deconvolver(gravado: np.ndarray, inverso: np.ndarray, fs: int):
    """Devolve (resultado da deconvolução, índice do pico do impulso)."""
    y = np.asarray(gravado, dtype=np.float64).ravel()
    y = y - np.mean(y)
    conv = _conv_fft(y, inverso)
    # O pico do impulso fica perto do índice len(sweep)-1 (+ atraso do sistema).
    centro = len(inverso) - 1
    inicio = max(centro - int(0.5 * fs), 0)
    pico = int(np.argmax(np.abs(conv[inicio:]))) + inicio
    return conv, pico


def resposta_ao_impulso(gravado: np.ndarray, inverso: np.ndarray, fs: int = FS_PADRAO,
                        duracao_max: float = 3.0) -> np.ndarray:
    """Deconvolui a gravação e recorta a resposta ao impulso a partir do pico."""
    conv, pico = _deconvolver(gravado, inverso, fs)
    ini = max(pico - int(0.005 * fs), 0)
    fim = min(pico + int(duracao_max * fs), conv.size)
    ir = conv[ini:fim]
    if ir.size < int(0.1 * fs):
        raise ErroMedicao("A gravação ficou curta demais para achar o impulso.")
    return ir


def tempo_de_chegada_ms(gravado: np.ndarray, inverso: np.ndarray, fs: int = FS_PADRAO,
                        silencio_inicial: float = 0.5) -> float:
    """Quando o som direto chegou ao microfone, em ms, contado do início do sweep tocado.

    Inclui a latência fixa da placa de som, igual em todas as medições com a mesma placa:
    por isso só a DIFERENÇA entre duas caixas medidas com o microfone parado vale.
    """
    _, pico = _deconvolver(gravado, inverso, fs)
    return round((pico - (len(inverso) - 1) - int(silencio_inicial * fs)) / fs * 1000, 2)


VELOCIDADE_SOM_M_S = 343.0


def comparar_chegadas(chegada_a_ms: float, chegada_b_ms: float,
                      nome_a: str = "Caixa A", nome_b: str = "Caixa B") -> Dict[str, Any]:
    """Quanto atrasar a caixa cujo som chega primeiro para as duas chegarem juntas ao microfone."""
    dif = round(abs(chegada_a_ms - chegada_b_ms), 2)
    if dif > 200:
        raise ErroMedicao("Diferença grande demais (mais de 200 ms): confira se o microfone ficou parado e se as duas medições valem.")
    adiantada = nome_a if chegada_a_ms < chegada_b_ms else nome_b
    metros = round(dif / 1000 * VELOCIDADE_SOM_M_S, 1)
    if dif < 0.5:
        texto = "As duas caixas chegam juntas ao microfone. Não precisa de atraso."
        adiantada = None
    else:
        texto = (f"O som de {adiantada} chega {dif:.1f} ms antes (cerca de {metros:.1f} m a mais de distância). "
                 f"Coloque {dif:.1f} ms de atraso em {adiantada} para as duas chegarem juntas.")
    return {"diferenca_ms": dif, "distancia_m": metros, "atrasar": adiantada, "texto": texto}


# ---------------------------------------------------------------------------
# Resposta de frequência
# ---------------------------------------------------------------------------

def resposta_de_frequencia(ir: np.ndarray, fs: int = FS_PADRAO, suavizacao_oitava: float = 1 / 6,
                           pontos_por_oitava: int = 12) -> Dict[str, Any]:
    """Magnitude (dB) em pontos log-espaçados, suavizada, relativa à média de 500 Hz–2 kHz."""
    n_janela = min(ir.size, int(0.5 * fs))
    h = ir[:n_janela].copy()
    fade = max(n_janela // 5, 1)
    h[-fade:] *= np.hanning(2 * fade)[fade:]
    m = 1 << int(np.ceil(np.log2(max(h.size, 8192))))
    mag = np.abs(np.fft.rfft(h, m)) + 1e-12
    freqs = np.fft.rfftfreq(m, 1.0 / fs)

    f_ini, f_fim = 20.0, min(20000.0, fs / 2 * 0.95)
    n_pts = int(np.log2(f_fim / f_ini) * pontos_por_oitava) + 1
    f_out = f_ini * 2 ** (np.arange(n_pts) / pontos_por_oitava)
    pot = mag ** 2
    db = []
    for f in f_out:
        a, b = f / 2 ** (suavizacao_oitava / 2), f * 2 ** (suavizacao_oitava / 2)
        sel = (freqs >= a) & (freqs <= b)
        if not np.any(sel):
            idx = int(np.argmin(np.abs(freqs - f)))
            p = pot[idx]
        else:
            p = np.mean(pot[sel])
        db.append(10 * np.log10(p))
    db = np.array(db)
    ref_sel = (f_out >= 500) & (f_out <= 2000)
    db = db - np.mean(db[ref_sel])
    return {"freq": [round(float(f), 1) for f in f_out], "db": [round(float(v), 1) for v in db]}


# ---------------------------------------------------------------------------
# RT60 (integral de Schroeder), clareza C50/C80
# ---------------------------------------------------------------------------

def _filtro_oitava(ir: np.ndarray, fc: float, fs: int) -> np.ndarray:
    m = 1 << (ir.size - 1).bit_length()
    espectro = np.fft.rfft(ir, m)
    freqs = np.fft.rfftfreq(m, 1.0 / fs)
    f1, f2 = fc / np.sqrt(2), fc * np.sqrt(2)
    # Máscara com bordas suaves (cosseno) de 1/6 de oitava.
    mascara = np.zeros_like(freqs)
    corpo = (freqs >= f1) & (freqs <= f2)
    mascara[corpo] = 1.0
    borda = 2 ** (1 / 6)
    sub = (freqs >= f1 / borda) & (freqs < f1)
    mascara[sub] = 0.5 - 0.5 * np.cos(np.pi * np.log(freqs[sub] / (f1 / borda)) / np.log(borda))
    sup = (freqs > f2) & (freqs <= f2 * borda)
    mascara[sup] = 0.5 + 0.5 * np.cos(np.pi * np.log(freqs[sup] / f2) / np.log(borda))
    return np.fft.irfft(espectro * mascara, m)[: ir.size]


def _decaimento_schroeder(h: np.ndarray, fs: int):
    """Curva de decaimento em dB (0 no início) já descontado o ruído de fundo."""
    e = h ** 2
    cauda = e[int(0.9 * e.size):]
    ruido = float(np.mean(cauda)) if cauda.size else 0.0
    # Só trata a cauda como ruído de fundo se ela for "plana". Se ainda estiver caindo, é reverberação.
    if cauda.size > 4:
        a, b = np.mean(cauda[: cauda.size // 2]), np.mean(cauda[cauda.size // 2:])
        if a > 2.0 * (b + 1e-30):
            ruido = 0.0
    e = np.maximum(e - ruido, 0.0)
    # Corta onde a energia suavizada some (ruído engolindo o decaimento).
    jan = max(int(0.01 * fs), 1)
    suave = np.convolve(e, np.ones(jan) / jan, mode="same")
    pico = int(np.argmax(suave))
    abaixo = np.where(suave[pico:] <= suave[pico] * 1e-9 + ruido * 0.3)[0]
    fim = pico + int(abaixo[0]) if abaixo.size else e.size
    e = e[:max(fim, jan * 2)]
    s = np.cumsum(e[::-1])[::-1]
    if s[0] <= 0:
        return None
    return 10 * np.log10(s / s[0] + 1e-12)


def _tempo_por_regressao(curva: np.ndarray, fs: int, db_ini: float, db_fim: float) -> Optional[float]:
    if curva is None or curva.min() > db_fim:
        return None
    i0 = int(np.argmax(curva <= db_ini))
    i1 = int(np.argmax(curva <= db_fim))
    if i1 - i0 < int(0.005 * fs):
        return None
    t = np.arange(i0, i1) / fs
    coef = np.polyfit(t, curva[i0:i1], 1)
    if coef[0] >= 0:
        return None
    return float(-60.0 / coef[0])


def analisar_rt60(ir: np.ndarray, fs: int = FS_PADRAO) -> Dict[str, Any]:
    """RT60 por banda de oitava (a partir de T20, usando T30 quando o sinal permite) e clareza."""
    bandas = []
    for fc in BANDAS_OITAVA:
        if fc * np.sqrt(2) > fs / 2:
            continue
        h = _filtro_oitava(ir, fc, fs)
        curva = _decaimento_schroeder(h, fs)
        t20 = _tempo_por_regressao(curva, fs, -5.0, -25.0)
        t30 = _tempo_por_regressao(curva, fs, -5.0, -35.0)
        bandas.append({
            "freq": fc,
            "rt60": round(t30 if t30 is not None else t20, 2) if (t30 or t20) else None,
            "base": "T30" if t30 else ("T20" if t20 else None),
        })
    e = ir ** 2
    pico = int(np.argmax(e))
    total = float(np.sum(e[pico:])) + 1e-30

    def clareza(ms: float) -> float:
        n = pico + int(ms / 1000 * fs)
        cedo = float(np.sum(e[pico:n]))
        tarde = max(total - cedo, 1e-30)
        return round(10 * np.log10(cedo / tarde + 1e-30), 1)

    medias = [b["rt60"] for b in bandas if b["freq"] in (500, 1000) and b["rt60"]]
    return {
        "bandas": bandas,
        "rt60_medio": round(float(np.mean(medias)), 2) if medias else None,
        "c50_db": clareza(50),
        "c80_db": clareza(80),
    }


def relacao_sinal_ruido_db(ir: np.ndarray) -> float:
    e = ir ** 2
    n = e.size
    ruido = float(np.mean(e[int(0.9 * n):])) + 1e-30
    return round(10 * np.log10(float(np.max(e)) / ruido), 1)


# ---------------------------------------------------------------------------
# Diagnóstico em linguagem simples
# ---------------------------------------------------------------------------

def gerar_diagnostico(rt_info: Dict[str, Any], resp: Dict[str, Any], snr_db: float,
                      pico_gravacao_dbfs: float) -> List[Dict[str, str]]:
    avisos: List[Dict[str, str]] = []

    def add(nivel: str, texto: str) -> None:
        avisos.append({"nivel": nivel, "texto": texto})

    if pico_gravacao_dbfs > -1.0:
        add("alerta", "A gravação encostou no limite (saturou). Abaixe o volume do teste ou o ganho do microfone e meça de novo.")
    if snr_db < 25:
        add("alerta", f"Pouca diferença entre o sinal e o ruído da sala ({snr_db:.0f} dB). O resultado de reverberação pode estar errado. Suba um pouco o volume do teste ou faça silêncio na igreja.")

    rt = rt_info.get("rt60_medio")
    if rt is None:
        add("alerta", "Não consegui calcular a reverberação (sinal fraco demais).")
    elif rt >= 2.0:
        add("alerta", f"Reverberação muito longa ({rt:.1f} s). A fala fica confusa. Equalizador não resolve isso: ajuda apontar as caixas para o público, baixar o volume geral, usar cortinas pesadas ou painéis absorventes nos vidros.")
    elif rt >= 1.4:
        add("atencao", f"Reverberação alta ({rt:.1f} s) para fala. Vale reduzir o volume dos retornos e direcionar bem as caixas.")
    elif rt >= 0.5:
        add("ok", f"Reverberação em faixa boa ({rt:.1f} s).")
    else:
        add("ok", f"Sala bem 'seca' ({rt:.1f} s).")

    freq = np.array(resp["freq"])
    db = np.array(resp["db"])
    graves = float(np.mean(db[(freq >= 63) & (freq <= 200)])) if np.any((freq >= 63) & (freq <= 200)) else 0.0
    agudos = float(np.mean(db[(freq >= 4000) & (freq <= 10000)])) if np.any((freq >= 4000) & (freq <= 10000)) else 0.0
    if graves > 6:
        add("atencao", "Graves bem mais fortes que o resto: o som pode ficar 'embolado'. Considere cortar um pouco abaixo de 200 Hz.")
    elif graves < -8:
        add("atencao", "Graves fracos nesta posição do microfone.")
    if agudos > 6:
        add("atencao", "Agudos fortes (os vidros refletem muito os agudos). Considere reduzir um pouco acima de 4 kHz.")
    elif agudos < -10:
        add("atencao", "Agudos fracos nesta posição do microfone.")

    add("info", "Esta é uma medição básica de um ponto da sala. Para decidir ajustes, meça em vários lugares (frente, meio e fundo).")
    return avisos


# ---------------------------------------------------------------------------
# Sala simulada (para testar sem microfone)
# ---------------------------------------------------------------------------

def simular_ir_sala(fs: int = FS_PADRAO, rt60_por_banda: Optional[Dict[int, float]] = None,
                    duracao: float = 3.0, atraso_direto_ms: float = 10.0, semente: int = 1) -> np.ndarray:
    """Resposta ao impulso sintética: som direto + cauda de ruído com decaimento por banda."""
    rt60_por_banda = rt60_por_banda or {125: 2.4, 250: 2.2, 500: 2.0, 1000: 1.9, 2000: 1.6, 4000: 1.3}
    rng = np.random.default_rng(semente)
    n = int(duracao * fs)
    t = np.arange(n) / fs
    ruido = rng.standard_normal(n)
    cauda = np.zeros(n)
    for fc, rt in rt60_por_banda.items():
        banda = _filtro_oitava(ruido, fc, fs)
        cauda += banda * np.exp(-6.9078 * t / rt)
    cauda *= 0.15 / (np.max(np.abs(cauda)) + 1e-12)
    ir = np.zeros(n)
    d = int(atraso_direto_ms / 1000 * fs)
    ir[d] = 1.0
    ir[d + int(0.004 * fs):] += cauda[: n - d - int(0.004 * fs)]
    return ir


def simular_gravacao(sweep_tocado: np.ndarray, fs: int = FS_PADRAO, semente: int = 2) -> np.ndarray:
    """O que um microfone 'ouviria' na sala simulada, com ruído de fundo baixo."""
    ir = simular_ir_sala(fs=fs)
    y = 0.1 * _conv_fft(sweep_tocado, ir)  # microfone longe da caixa (-20 dB)
    rng = np.random.default_rng(semente)
    return y + rng.standard_normal(y.size) * 10 ** (-100 / 20)


def sinal_rta_simulado(fs: int = FS_PADRAO, n: int = 16384) -> np.ndarray:
    """Ruído rosa com uma 'montanha' em 1 kHz, para demonstrar o RTA."""
    rng = np.random.default_rng()
    branco = rng.standard_normal(n)
    esp = np.fft.rfft(branco)
    f = np.fft.rfftfreq(n, 1.0 / fs)
    f[0] = 1.0
    esp = esp / np.sqrt(f)
    esp *= 1 + 2.0 * np.exp(-0.5 * (np.log2(f / 1000) / 0.35) ** 2)
    x = np.fft.irfft(esp, n)
    return 0.05 * x / (np.std(x) + 1e-12)


# ---------------------------------------------------------------------------
# Dispositivos e captura (sounddevice)
# ---------------------------------------------------------------------------

def _sd():
    try:
        import sounddevice as sd  # type: ignore
        return sd
    except Exception as e:  # pragma: no cover - depende da máquina
        raise ErroMedicao(f"Biblioteca de áudio indisponível neste computador ({e}).")


def listar_dispositivos() -> Dict[str, Any]:
    try:
        sd = _sd()
        devs = sd.query_devices()
        apis = sd.query_hostapis()
    except ErroMedicao as e:
        return {"disponivel": False, "motivo": str(e), "entradas": [], "saidas": []}
    except Exception as e:  # pragma: no cover
        return {"disponivel": False, "motivo": f"Não consegui listar os dispositivos de áudio ({e}).",
                "entradas": [], "saidas": []}
    entradas, saidas = [], []
    for i, d in enumerate(devs):
        item = {"id": i, "nome": d["name"], "api": apis[d["hostapi"]]["name"],
                "taxa": int(d.get("default_samplerate", FS_PADRAO))}
        if d["max_input_channels"] > 0:
            entradas.append({**item, "canais": d["max_input_channels"]})
        if d["max_output_channels"] > 0:
            saidas.append({**item, "canais": d["max_output_channels"]})
    return {"disponivel": True, "entradas": entradas, "saidas": saidas}


class ServicoRTA:
    """Mantém a captura contínua do microfone para o RTA (ou gera sinal simulado)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._stream = None
        self._buffer = np.zeros(16384, dtype=np.float32)
        self.simulado = False
        self.ativo = False
        self.fs = FS_PADRAO
        self.ultimo_pedido = 0.0
        self.detector = DetectorMicrofonia()

    def iniciar(self, dispositivo: Optional[int], simulado: bool) -> None:
        self.parar()
        self.detector.reiniciar()
        self.simulado = simulado
        if simulado:
            self.ativo = True
            return
        sd = _sd()

        def callback(indata, frames, _t, _status):
            with self._lock:
                bloco = indata[:, 0]
                self._buffer = np.concatenate([self._buffer[bloco.size:], bloco])[-16384:]

        try:
            self._stream = sd.InputStream(device=dispositivo, channels=1, samplerate=self.fs,
                                          callback=callback)
            self._stream.start()
        except Exception as e:
            self._stream = None
            raise ErroMedicao(f"Não consegui abrir a entrada de áudio escolhida ({e}).")
        self.ativo = True

    def parar(self) -> None:
        if self._stream is not None:
            try:
                self._stream.stop()
                self._stream.close()
            except Exception:
                pass
        self._stream = None
        self.ativo = False

    def ler(self) -> Dict[str, Any]:
        if not self.ativo:
            raise ErroMedicao("O RTA não está ligado.")
        self.ultimo_pedido = time.time()
        if self.simulado:
            dados = sinal_rta_simulado(self.fs)
        else:
            with self._lock:
                dados = self._buffer.copy()
        r = espectro_terco_oitava(dados, self.fs)
        r["simulado"] = self.simulado
        with self._lock:
            r["microfonia"] = self.detector.atualizar(dados, self.fs)
        return r


def medir_sweep(entrada: Optional[int], saida: Optional[int], nivel_db: float, simulado: bool,
                fs: int = FS_PADRAO, duracao: float = 6.0) -> Dict[str, Any]:
    """Toca o sweep, grava, e devolve resposta de frequência, RT60 e diagnóstico."""
    if not (NIVEL_MIN_DB <= nivel_db <= NIVEL_MAX_DB):
        raise ErroMedicao(f"Nível do teste fora do limite seguro ({NIVEL_MIN_DB:.0f} a {NIVEL_MAX_DB:.0f} dBFS).")
    sweep, inverso = gerar_sweep(fs, duracao)
    ganho = 10 ** (nivel_db / 20)
    # 0,5 s de silêncio antes e 3 s depois (o fim da reverberação precisa ser gravado).
    tocar = np.concatenate([np.zeros(int(0.5 * fs)), sweep * ganho, np.zeros(int(3.0 * fs))])

    if simulado:
        gravado = simular_gravacao(tocar, fs)[: tocar.size]
    else:
        sd = _sd()
        try:
            gravado = sd.playrec(tocar[:, None].astype(np.float32), samplerate=fs, channels=1,
                                 device=(entrada, saida), blocking=True)[:, 0]
        except Exception as e:
            raise ErroMedicao(f"Falha ao tocar/gravar o teste ({e}). Confira se a entrada e a saída estão certas.")

    pico = float(np.max(np.abs(gravado)))
    pico_db = round(20 * np.log10(pico + 1e-9), 1)
    if pico < 1e-4:
        raise ErroMedicao("A gravação veio em silêncio. Confira o microfone, o cabo e se a caixa está ligada.")
    ir = resposta_ao_impulso(gravado, inverso * 1.0, fs)
    chegada_ms = tempo_de_chegada_ms(gravado, inverso * 1.0, fs)
    resp = resposta_de_frequencia(ir, fs)
    rt = analisar_rt60(ir, fs)
    snr = relacao_sinal_ruido_db(ir)

    # Envelope da resposta ao impulso (para o gráfico), em dB, 5 ms por ponto, 1,2 s.
    passo = int(0.005 * fs)
    n_env = min(ir.size // passo, 240)
    env = [10 * np.log10(float(np.max(ir[i * passo:(i + 1) * passo] ** 2)) + 1e-14) for i in range(n_env)]
    topo = max(env)
    envelope = [round(v - topo, 1) for v in env]

    return {
        "simulado": simulado,
        "nivel_db": nivel_db,
        "pico_gravacao_dbfs": pico_db,
        "snr_db": snr,
        "chegada_ms": chegada_ms,
        "resposta": resp,
        "rt60": rt,
        "envelope_ms": 5,
        "envelope_db": envelope,
        "diagnostico": gerar_diagnostico(rt, resp, snr, pico_db),
    }


rta = ServicoRTA()
