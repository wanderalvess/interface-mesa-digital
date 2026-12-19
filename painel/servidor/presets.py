"""Presets de canal: ajustes prontos de EQ (5 bandas), gate e compressor.

Um preset guarda os valores em unidades de gente (Hz, dB, ms) e este módulo converte para os
valores da mesa (ver PROTOCOLO.md). Por construção ele NUNCA mexe em ganho, fader, pan, mute,
48 V nem envios. O corta-graves (HPF) e o tipo da banda são só leitura no protocolo: o preset
traz o corta-graves apenas como sugestão em texto.
"""

from __future__ import annotations

import re
import threading
import unicodedata
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

from pydantic import BaseModel, Field

from painel.servidor import protocolo as P
from painel.servidor.auth import _gravar_json_atomico

NUM_BANDAS = 5
MAX_PRESETS_DO_USUARIO = 200


class BandaEq(BaseModel):
    freq_hz: int = Field(ge=P.EQ_CANAL_FREQ_MIN, le=P.EQ_CANAL_FREQ_MAX)
    ganho_db: float = Field(ge=-12.0, le=12.0)
    q: float = Field(ge=P.EQ_CANAL_Q_MIN / 100, le=P.EQ_CANAL_Q_MAX / 100)


class Gate(BaseModel):
    ligado: bool
    threshold_db: float = Field(ge=-P.GATE_THRESHOLD_MAX, le=-P.GATE_THRESHOLD_MIN)


class Compressor(BaseModel):
    ligado: bool
    threshold_db: float = Field(ge=-60.0, le=0.0)
    ratio: float = Field(ge=1.0, le=P.COMP_RATIO_MAX_NUMERICO / 100, description="1:N; ignorado se ratio_infinito")
    ratio_infinito: bool = False
    attack_ms: float = Field(ge=P.COMP_ATTACK_MIN / 10, le=P.COMP_ATTACK_MAX / 10)
    release_ms: float = Field(ge=P.COMP_RELEASE_MIN / 10, le=P.COMP_RELEASE_MAX / 10)
    ganho_db: float = Field(ge=(P.COMP_GANHO_MIN - 1200) / 10, le=(P.COMP_GANHO_MAX - 1200) / 10)


class AjustesCanal(BaseModel):
    eq: List[BandaEq] = Field(min_length=NUM_BANDAS, max_length=NUM_BANDAS)
    gate: Gate
    compressor: Compressor
    corta_graves_sugerido_hz: Optional[int] = Field(default=None, ge=20, le=1000, description="Só texto: o painel não escreve o HPF")


class PresetNovo(BaseModel):
    nome: str = Field(min_length=1, max_length=40)
    categoria: str = Field(default="Meus", min_length=1, max_length=30)
    descricao: str = Field(default="", max_length=200)
    ajustes: AjustesCanal


class Preset(PresetNovo):
    id: str
    fabrica: bool = False


# --- conversão ---------------------------------------------------------------------------------

def _limitar(v: float, minimo: float, maximo: float) -> float:
    return max(minimo, min(maximo, v))


def ids_do_canal(canal: int) -> List[int]:
    """Todos os IDs que um preset escreve neste canal."""
    return [pid for pid, _ in para_parametros(canal, AJUSTES_NEUTROS)]


def para_parametros(canal: int, a: AjustesCanal) -> List[Tuple[int, int]]:
    """(id, valor) na ordem de escrita: primeiro os valores, por último liga/desliga."""
    pares: List[Tuple[int, int]] = []
    for b, banda in enumerate(a.eq, start=1):
        pares.append((P.obter_id_eq_canal(canal, "freq", b), P.eq_hz_para_freq(banda.freq_hz)))
        pares.append((P.obter_id_eq_canal(canal, "ganho", b), int(round(500 + banda.ganho_db * 10))))
        pares.append((P.obter_id_eq_canal(canal, "q", b), int(round(banda.q * 100))))
    pares.append((P.obter_id(canal, "gate_threshold"), int(round(-a.gate.threshold_db))))
    c = a.compressor
    mag = int(round(-c.threshold_db * 10))
    pares.append((P.obter_id(canal, "comp_threshold"), 0 if mag <= 0 else 0x8000 | mag))
    ratio = P.COMP_RATIO_INFINITY if c.ratio_infinito else int(round(c.ratio * 100))
    pares.append((P.obter_id(canal, "comp_ratio"), ratio))
    pares.append((P.obter_id(canal, "comp_attack"), int(round(c.attack_ms * 10))))
    pares.append((P.obter_id(canal, "comp_release"), int(round(c.release_ms * 10))))
    pares.append((P.obter_id(canal, "comp_ganho"), int(round(1200 + c.ganho_db * 10))))
    pares.append((P.obter_id(canal, "gate"), 1 if a.gate.ligado else 0))
    pares.append((P.obter_id(canal, "compressor"), 1 if c.ligado else 0))
    return pares


def de_parametros(canal: int, estado: Dict[int, int]) -> AjustesCanal:
    """Lê os ajustes atuais do canal a partir do estado da mesa (valores fora da faixa são limitados)."""
    eq = []
    for b in range(1, NUM_BANDAS + 1):
        freq = P.eq_freq_para_hz(estado.get(P.obter_id_eq_canal(canal, "freq", b), 1000))
        ganho = estado.get(P.obter_id_eq_canal(canal, "ganho", b), 500)
        q = estado.get(P.obter_id_eq_canal(canal, "q", b), 100)
        eq.append(BandaEq(
            freq_hz=int(_limitar(freq, P.EQ_CANAL_FREQ_MIN, P.EQ_CANAL_FREQ_MAX) + 0.5),
            ganho_db=_limitar((ganho - 500) / 10, -12, 12),
            q=_limitar(q / 100, P.EQ_CANAL_Q_MIN / 100, P.EQ_CANAL_Q_MAX / 100),
        ))
    thr_gate = estado.get(P.obter_id(canal, "gate_threshold"), P.GATE_THRESHOLD_MAX)
    thr_comp = estado.get(P.obter_id(canal, "comp_threshold"), 0)
    thr_comp_db = -((thr_comp & 0x7FFF) / 10) if thr_comp & 0x8000 else 0.0
    ratio = estado.get(P.obter_id(canal, "comp_ratio"), 100)
    return AjustesCanal(
        eq=eq,
        gate=Gate(
            ligado=estado.get(P.obter_id(canal, "gate"), 0) == 1,
            threshold_db=_limitar(-thr_gate, -P.GATE_THRESHOLD_MAX, -P.GATE_THRESHOLD_MIN),
        ),
        compressor=Compressor(
            ligado=estado.get(P.obter_id(canal, "compressor"), 0) == 1,
            threshold_db=_limitar(thr_comp_db, -60, 0),
            ratio=_limitar(ratio / 100, 1, P.COMP_RATIO_MAX_NUMERICO / 100),
            ratio_infinito=ratio >= P.COMP_RATIO_INFINITY,  # 1.0.3: 4000 = ∞ (1.0.2: 6000)
            attack_ms=_limitar(estado.get(P.obter_id(canal, "comp_attack"), 100) / 10, P.COMP_ATTACK_MIN / 10, P.COMP_ATTACK_MAX / 10),
            release_ms=_limitar(estado.get(P.obter_id(canal, "comp_release"), 5000) / 10, P.COMP_RELEASE_MIN / 10, P.COMP_RELEASE_MAX / 10),
            ganho_db=_limitar((estado.get(P.obter_id(canal, "comp_ganho"), 1200) - 1200) / 10, -12, 12),
        ),
    )


def validar_parametros(pares: Iterable[Tuple[int, int]]) -> None:
    """Segunda trava: cada (id, valor) passa pela mesma validação de qualquer escrita na mesa."""
    for pid, valor in pares:
        P.validar_parametro(pid, valor)


# --- presets de fábrica e do usuário -----------------------------------------------------------

def _neutro() -> AjustesCanal:
    freqs = (100, 400, 1000, 3000, 10000)  # padrão do EQ do canal no app da mesa
    return AjustesCanal(
        eq=[BandaEq(freq_hz=f, ganho_db=0, q=1.0) for f in freqs],
        gate=Gate(ligado=False, threshold_db=-80),
        compressor=Compressor(ligado=False, threshold_db=0, ratio=1, attack_ms=10, release_ms=500, ganho_db=0),
    )


AJUSTES_NEUTROS = _neutro()


def _slug(texto: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", sem_acento.lower()).strip("-")[:30] or "preset"


class GerenciadorPresets:
    """Presets do usuário num arquivo JSON (gravação atômica); os de fábrica vêm do código."""

    def __init__(self, arquivo: Path):
        self.arquivo = arquivo
        self._trava = threading.Lock()

    def _ler(self) -> List[Preset]:
        if not self.arquivo.exists():
            return []
        import json

        try:
            dados = json.loads(self.arquivo.read_text(encoding="utf-8"))
            return [Preset(**p) for p in dados.get("presets", [])]
        except Exception:
            return []  # arquivo estragado não derruba o painel; o próximo salvar regrava

    def listar(self) -> Dict[str, List[Preset]]:
        from painel.servidor.presets_fabrica import PRESETS_FABRICA

        return {"fabrica": list(PRESETS_FABRICA), "meus": self._ler()}

    def obter(self, preset_id: str) -> Optional[Preset]:
        todos = self.listar()
        return next((p for p in todos["fabrica"] + todos["meus"] if p.id == preset_id), None)

    def salvar(self, novo: PresetNovo) -> Preset:
        with self._trava:
            meus = self._ler()
            if len(meus) >= MAX_PRESETS_DO_USUARIO:
                raise ValueError(f"Limite de {MAX_PRESETS_DO_USUARIO} presets atingido. Exclua algum antes.")
            nome = novo.nome.strip()
            if any(p.nome.strip().lower() == nome.lower() for p in meus):
                raise ValueError(f'Já existe um preset chamado "{nome}".')
            base = f"meu-{_slug(nome)}"
            ids = {p.id for p in meus}
            pid, n = base, 2
            while pid in ids:
                pid, n = f"{base}-{n}", n + 1
            preset = Preset(id=pid, fabrica=False, nome=nome, categoria=novo.categoria.strip() or "Meus",
                            descricao=novo.descricao.strip(), ajustes=novo.ajustes)
            meus.append(preset)
            _gravar_json_atomico(self.arquivo, {"presets": [p.model_dump() for p in meus]})
            return preset

    def excluir(self, preset_id: str) -> bool:
        with self._trava:
            meus = self._ler()
            restantes = [p for p in meus if p.id != preset_id]
            if len(restantes) == len(meus):
                return False
            _gravar_json_atomico(self.arquivo, {"presets": [p.model_dump() for p in restantes]})
            return True
