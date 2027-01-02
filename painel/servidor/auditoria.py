"""Registro de alterações do painel: quem mexeu em quê e quando.

Fica só no computador do painel (`auditoria.json`, fora do git, do instalador e do backup).
Mexidas seguidas no mesmo controle pela mesma pessoa (arrastar um fader) viram uma linha só.
Senhas e PINs nunca entram aqui: só o nome de quem fez e a descrição da ação.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Mapping, Optional

from painel.servidor.auth import _gravar_json_atomico
from painel.servidor.protocolo import obter_parametro

logger = logging.getLogger("auditoria")

LIMITE_REGISTROS = 2000
JUNTAR_ATE_S = 3.0
GRAVAR_A_CADA_S = 5.0  # arrastar um fader não vira uma gravação em disco por movimento

MENOS = "−"


def _db_texto(valor: int) -> str:
    """Fader e envio: 1200 = 0 dB, passo de 0,1 dB; 0 = menos infinito."""
    valor &= 0x7FFF
    if valor <= 0:
        return f"{MENOS}∞ dB"
    db = (valor - 1200) / 10
    sinal = "+" if db > 0 else (MENOS if db < 0 else "")
    return f"{sinal}{abs(db):.1f} dB".replace(".", ",")


def com_nome(rotulo: str, chave: str, nomes: Optional[Mapping[str, str]] = None) -> str:
    """"AUX 1 (Bateria)": o que a mesa chama e o nome dado. Sem nome, ou só com o de fábrica ("Canal 3"), fica "AUX 1"."""
    nome = str((nomes or {}).get(chave) or "").strip()
    if not nome or nome.lower() in (rotulo.lower(), f"canal {chave}"):
        return rotulo
    return f"{rotulo} ({nome})"


def _lado_da_saida(lado: str, nomes: Optional[Mapping[str, str]] = None) -> str:
    """"Master L (Caixas)"; o lado sem nome próprio usa o nome da saída inteira, como nas telas."""
    chave = f"master_{lado}" if str((nomes or {}).get(f"master_{lado}") or "").strip() else "master"
    return com_nome(f"Master {lado.upper()}", chave, nomes)


def _nome_do_alvo(canal: Any, nomes: Optional[Mapping[str, str]] = None) -> str:
    if isinstance(canal, int):
        return com_nome(f"CH {canal}", str(canal), nomes)
    c = str(canal)
    if c in ("main_l", "main_r", "master_l", "master_r"):
        return _lado_da_saida(c[-1], nomes)
    if c == "master":
        return com_nome("Master", "master", nomes)
    if c.startswith("auxpar"):
        a, b = 2 * int(c[6:]) - 1, 2 * int(c[6:])
        return f"{com_nome(f'AUX {a}', f'aux{a}', nomes)} e {com_nome(f'AUX {b}', f'aux{b}', nomes)}"
    if c.startswith("auxm"):
        return com_nome(f"AUX {c[4:]}", f"aux{c[4:]}", nomes)
    if c.startswith("dca"):
        return com_nome(f"DCA {c[3:]}", c, nomes)
    if c.startswith("mg"):
        return com_nome(f"Grupo de mute {c[2:]}", f"mute{c[2:]}", nomes)
    return c.upper()


def descrever_parametro(pid: int, valor: int, nomes: Optional[Mapping[str, str]] = None) -> str:
    """Texto da alteração de um parâmetro: "CH 3 (Tom 1) volume −10,0 dB", "CH 3 mutado"... `nomes` = nomes dados na hora."""
    p = obter_parametro(pid)
    if p is None:
        return f"parâmetro 0x{pid:04X}"
    alvo, t = _nome_do_alvo(p.canal, nomes), p.tipo
    if p.canal == "master" and p.nome.endswith(("_FADER_L", "_FADER_R", "_MUTE_L", "_MUTE_R")):
        alvo = _lado_da_saida(p.nome[-1].lower(), nomes)
    if t in ("fader", "fader_l", "fader_r", "master_fader"):
        return f"{alvo} volume {_db_texto(valor)}"
    if t in ("mute", "mute_l", "mute_r"):
        return f"{alvo} {'mutado' if valor == 0 else 'aberto'}"
    if t == "solo":
        return f"{alvo} solo {'ligado' if valor else 'desligado'}"
    if t == "48v":
        return f"{alvo} 48 V {'ligado' if valor else 'desligado'}"
    if t.startswith("aux") and t[3:].isdigit():
        return f"{alvo} envio para {com_nome(f'AUX {t[3:]}', t, nomes)} {_db_texto(valor)}"
    return f"{alvo} ajuste de {t.replace('_', ' ')}"


class GerenciadorAuditoria:
    def __init__(self, arquivo: Optional[Path], limite: int = LIMITE_REGISTROS):
        self.arquivo = arquivo
        self.limite = limite
        self._trava = threading.Lock()
        self._registros: List[Dict[str, Any]] = self._ler()
        self._sujo = False
        self._ultima_gravacao = 0.0

    def _ler(self) -> List[Dict[str, Any]]:
        if self.arquivo is None or not self.arquivo.exists():
            return []
        try:
            dados = json.loads(self.arquivo.read_text(encoding="utf-8"))
            return [
                r for r in dados.get("registros", [])
                if isinstance(r, dict) and isinstance(r.get("t"), (int, float))
                and isinstance(r.get("quem"), str) and isinstance(r.get("acao"), str)
            ][-self.limite:]
        except Exception:
            return []  # arquivo estragado não derruba o painel

    def registrar(self, quem: str, acao: str, chave: Optional[str] = None, agora: Optional[float] = None) -> None:
        agora = time.time() if agora is None else agora
        with self._trava:
            ultimo = self._registros[-1] if self._registros else None
            if chave and ultimo and ultimo.get("k") == chave and ultimo["quem"] == quem and agora - ultimo["t"] <= JUNTAR_ATE_S:
                ultimo.update({"t": agora, "acao": acao})
            else:
                novo: Dict[str, Any] = {"t": agora, "quem": quem, "acao": acao}
                if chave:
                    novo["k"] = chave
                self._registros.append(novo)
                if len(self._registros) > self.limite:
                    del self._registros[: len(self._registros) - self.limite]
            self._sujo = True
            if agora - self._ultima_gravacao >= GRAVAR_A_CADA_S or not chave:
                self._gravar(agora)

    def _gravar(self, agora: float) -> None:
        self._ultima_gravacao = agora
        self._sujo = False
        if self.arquivo is None:
            return
        try:
            _gravar_json_atomico(self.arquivo, {"registros": self._registros})
        except Exception as e:  # disco cheio ou pasta protegida: o painel segue funcionando
            logger.warning("Não foi possível gravar o registro de alterações: %s", e)

    def gravar_pendente(self) -> None:
        with self._trava:
            if self._sujo:
                self._gravar(time.time())

    def listar(self, quem: Optional[str] = None, dia: Optional[str] = None) -> List[Dict[str, Any]]:
        """Do mais novo para o mais antigo. `dia` no formato AAAA-MM-DD (hora do computador do painel)."""
        self.gravar_pendente()
        with self._trava:
            itens = [{"t": r["t"], "quem": r["quem"], "acao": r["acao"]} for r in reversed(self._registros)]
        if quem:
            itens = [r for r in itens if r["quem"] == quem]
        if dia:
            itens = [r for r in itens if datetime.fromtimestamp(r["t"]).strftime("%Y-%m-%d") == dia]
        return itens

    def pessoas(self) -> List[str]:
        with self._trava:
            return sorted({r["quem"] for r in self._registros})

    def limpar(self) -> None:
        with self._trava:
            self._registros = []
            self._gravar(time.time())
