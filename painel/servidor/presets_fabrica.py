"""Presets de fábrica do painel (nossos, não copiados de nenhum outro produto).

São pontos de partida conservadores: cortes e reforços pequenos (no máximo 5 dB), para ajustar
ouvindo. Cada banda é (frequência em Hz, ganho em dB, Q). O corta-graves (HPF) é só sugestão,
porque o protocolo ainda não deixa o painel escrevê-lo.
"""

from __future__ import annotations

from typing import List, Optional, Sequence, Tuple

from painel.servidor.presets import AJUSTES_NEUTROS, AjustesCanal, BandaEq, Compressor, Gate, Preset

Banda = Tuple[int, float, float]


def _p(
    pid: str,
    nome: str,
    categoria: str,
    descricao: str,
    eq: Sequence[Banda],
    hpf: Optional[int],
    comp: Optional[Tuple[float, float, float, float, float]] = None,  # threshold dB, ratio, attack ms, release ms, ganho dB
    gate: Optional[float] = None,  # threshold dB (liga o gate)
) -> Preset:
    if comp:
        thr, ratio, atk, rel, ganho = comp
        compressor = Compressor(ligado=True, threshold_db=thr, ratio=ratio, attack_ms=atk, release_ms=rel, ganho_db=ganho)
    else:
        compressor = Compressor(ligado=False, threshold_db=0, ratio=1, attack_ms=10, release_ms=500, ganho_db=0)
    return Preset(
        id=f"fabrica-{pid}",
        fabrica=True,
        nome=nome,
        categoria=categoria,
        descricao=descricao,
        ajustes=AjustesCanal(
            eq=[BandaEq(freq_hz=f, ganho_db=g, q=q) for f, g, q in eq],
            gate=Gate(ligado=gate is not None, threshold_db=gate if gate is not None else -80),
            compressor=compressor,
            corta_graves_sugerido_hz=hpf,
        ),
    )


PRESETS_FABRICA: List[Preset] = [
    Preset(id="fabrica-neutro", fabrica=True, nome="Neutro (zerar)", categoria="Geral",
           descricao="EQ reto nas frequências padrão da mesa, gate e compressor desligados.",
           ajustes=AJUSTES_NEUTROS),
    # --- Voz ---
    _p("voz-masculina", "Voz masculina", "Voz", "Tira o embolado dos médios-graves e dá clareza. Compressão leve.",
       [(150, -1.5, 1.0), (350, -2.5, 1.4), (1000, 0, 1.0), (3500, 2.0, 1.2), (10000, 1.5, 0.7)],
       hpf=100, comp=(-18, 3, 10, 150, 3)),
    _p("voz-feminina", "Voz feminina", "Voz", "Menos peso nos graves, presença em 4 kHz e brilho suave.",
       [(200, -1.0, 1.0), (400, -2.0, 1.4), (1000, 0, 1.0), (4000, 2.0, 1.2), (12000, 1.5, 0.7)],
       hpf=150, comp=(-18, 3, 10, 150, 3)),
    _p("pregacao", "Pregação (fala)", "Voz", "Fala clara e uniforme: corta graves e médios-graves, compressão um pouco mais firme.",
       [(180, -2.0, 1.0), (400, -2.5, 1.4), (1000, 0, 1.0), (3000, 2.5, 1.0), (8000, 1.0, 0.7)],
       hpf=120, comp=(-20, 4, 5, 200, 4)),
    _p("coral", "Coral / microfone de ambiente", "Voz", "Limpa graves e médios do ambiente; compressão suave.",
       [(200, -2.0, 1.0), (500, -1.5, 1.0), (1000, 0, 1.0), (3000, 1.0, 1.0), (10000, 1.5, 0.7)],
       hpf=120, comp=(-15, 2, 20, 200, 2)),
    # --- Instrumentos ---
    _p("violao", "Violão", "Instrumentos", "Tira o 'ronco' de 250 Hz e abre os agudos das cordas.",
       [(100, 0, 1.0), (250, -3.0, 1.4), (1000, 0, 1.0), (3000, 1.5, 1.0), (10000, 2.0, 0.7)],
       hpf=80, comp=(-16, 2.5, 15, 150, 2)),
    _p("guitarra", "Guitarra", "Instrumentos", "Menos lama nos médios-graves e menos chiado em cima.",
       [(120, 0, 1.0), (400, -2.0, 1.2), (1000, 0, 1.0), (2500, 2.0, 1.0), (8000, -2.0, 0.7)],
       hpf=90),
    _p("baixo", "Baixo", "Instrumentos", "Graves firmes sem embolar; compressão para segurar a dinâmica.",
       [(80, 2.0, 1.0), (250, -3.0, 1.4), (700, 0, 1.0), (2000, 1.0, 1.0), (5000, -2.0, 0.7)],
       hpf=35, comp=(-18, 4, 20, 200, 3)),
    _p("teclado", "Teclado / piano", "Instrumentos", "Pequena limpeza nos médios-graves e um pouco de brilho.",
       [(100, 0, 1.0), (300, -1.5, 1.0), (1000, 0, 1.0), (3000, 1.0, 1.0), (10000, 1.0, 0.7)],
       hpf=60, comp=(-14, 2, 20, 200, 1)),
    # --- Bateria ---
    _p("bumbo", "Bumbo", "Bateria", "Peso em 60 Hz, corta o 'papelão' de 350 Hz e realça o ataque. Gate ligado.",
       [(60, 3.0, 1.2), (350, -5.0, 1.5), (1000, 0, 1.0), (4000, 3.0, 1.2), (10000, -2.0, 0.7)],
       hpf=35, comp=(-15, 4, 10, 100, 2), gate=-40),
    _p("caixa", "Caixa", "Bateria", "Corpo em 200 Hz, menos 'caixote' e mais estalo. Gate ligado.",
       [(200, 2.0, 1.2), (450, -2.0, 1.4), (1000, 0, 1.0), (5000, 2.0, 1.0), (10000, 1.0, 0.7)],
       hpf=90, comp=(-12, 3, 5, 100, 2), gate=-45),
    _p("tons", "Tons (bateria)", "Bateria", "Corpo nos graves, corta o 'caixote' de 400 Hz e realça o ataque. Gate ligado.",
       [(100, 2.0, 1.2), (400, -4.0, 1.4), (1000, 0, 1.0), (4000, 2.0, 1.2), (10000, 0, 0.7)],
       hpf=70, comp=(-12, 3, 10, 150, 1), gate=-45),
    _p("overhead", "Pratos / overhead", "Bateria", "Só os pratos: corta graves e abre o brilho. Sem compressor.",
       [(250, -2.0, 1.0), (500, -1.5, 1.0), (1000, 0, 1.0), (6000, 1.0, 1.0), (12000, 2.0, 0.7)],
       hpf=200),
]
