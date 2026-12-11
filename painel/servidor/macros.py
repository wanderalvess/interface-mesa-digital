"""Macros: um toque, vários comandos (tarefa H2).

Uma macro é uma lista de passos simples (mutar canal, fader, envio, grupo de mute, silenciar tudo).
Não existe passo de 48 V nem de rotas/ganho: o que liga fantasma ou muda o caminho do sinal fica de
fora de propósito.

O passo "cena" carrega uma cena guardada (uma por macro, sempre o primeiro passo, para os outros
ajustarem por cima). Ele exige a permissão de carregar cenas, respeita os canais protegidos e é
recusado se a cena mudar o 48 V de algum canal: isso continua só na tela Cenas, com confirmação.

Segurança, na ordem em que acontece ao executar:
1. Todos os passos viram pares (parâmetro, valor) e passam pela MESMA validação de qualquer escrita
   (`validar_parametro`) e pela MESMA permissão do usuário (`pode_param`). Um passo recusado cancela a
   macro inteira, antes de a mesa receber qualquer comando.
2. O valor anterior de tudo o que a macro vai mexer é guardado para o "Desfazer" (um nível).
3. Fader sobe em rampa (mesa.definir_suave), nunca de uma vez.
"""

from __future__ import annotations

import re
import threading
from pathlib import Path
from dataclasses import dataclass
from typing import Any, Awaitable, Callable, Dict, List, Literal, Optional, Tuple

from pydantic import BaseModel, Field, model_validator

from painel.servidor.auth import _gravar_json_atomico
from painel.servidor.protocolo import (
    NUM_AUX,
    NUM_MUTE_GROUPS,
    TOTAL_CANAIS,
    obter_id,
    obter_id_mute_group,
    validar_parametro,
)

MAX_MACROS = 100
MAX_PASSOS = 60
MUTE_MUTADO = 0  # na mesa, mute 0 = mutado e 1 = com som
MUTE_ABERTO = 1
COR_VALIDA = re.compile(r"^#[0-9a-fA-F]{6}$")


class Passo(BaseModel):
    tipo: Literal["mute", "fader", "envio", "mute_group", "silenciar_tudo", "cena"]
    cena: Optional[str] = Field(default=None, max_length=80, description="cena: nome da cena guardada")
    canal: Optional[int] = None
    aux: Optional[int] = None
    grupo: Optional[int] = None
    ligado: Optional[bool] = Field(default=None, description="mute: True = mutar; mute_group: True = ativar")
    valor: Optional[int] = Field(default=None, description="fader e envio: valor da mesa")

    @model_validator(mode="after")
    def _conferir(self) -> "Passo":
        t = self.tipo
        if t in ("mute", "fader", "envio"):
            if self.canal is None or not (1 <= self.canal <= TOTAL_CANAIS):
                raise ValueError(f"Passo '{t}': canal inválido (1 a {TOTAL_CANAIS}).")
        if t == "mute" and self.ligado is None:
            raise ValueError("Passo 'mute': diga se é para mutar ou abrir o canal.")
        if t in ("fader", "envio") and self.valor is None:
            raise ValueError(f"Passo '{t}': falta o valor.")
        if t == "envio" and (self.aux is None or not (1 <= self.aux <= NUM_AUX)):
            raise ValueError(f"Passo 'envio': AUX inválido (1 a {NUM_AUX}).")
        if t == "mute_group":
            if self.grupo is None or not (1 <= self.grupo <= NUM_MUTE_GROUPS):
                raise ValueError(f"Passo 'mute_group': grupo inválido (1 a {NUM_MUTE_GROUPS}).")
            if self.ligado is None:
                raise ValueError("Passo 'mute_group': diga se é para ativar ou desativar.")
        if t == "cena" and not (self.cena or "").strip():
            raise ValueError("Passo 'cena': falta o nome da cena.")
        for pid, valor in pares_do_passo(self):
            try:
                validar_parametro(pid, valor)
            except ValueError as e:
                raise ValueError(f"Passo '{t}': {e}")
        return self


class MacroNova(BaseModel):
    nome: str = Field(min_length=1, max_length=40)
    cor: Optional[str] = None
    descricao: str = Field(default="", max_length=200)
    passos: List[Passo] = Field(min_length=1, max_length=MAX_PASSOS)

    @model_validator(mode="after")
    def _cor(self) -> "MacroNova":
        if self.cor is not None and not COR_VALIDA.match(self.cor):
            raise ValueError("A cor deve ser no formato #RRGGBB.")
        cenas = [i for i, p in enumerate(self.passos) if p.tipo == "cena"]
        if len(cenas) > 1:
            raise ValueError("Uma macro carrega no máximo uma cena.")
        if cenas and cenas[0] != 0:
            raise ValueError("O passo 'Carregar cena' precisa ser o primeiro: os outros passos ajustam por cima dela.")
        return self


class Macro(MacroNova):
    id: str


def pares_do_passo(p: Passo) -> List[Tuple[int, int]]:
    """Parâmetros e valores que o passo escreve na mesa (mute group fica de fora: tem comando próprio)."""
    if p.tipo == "mute" and p.canal is not None and p.ligado is not None:
        return [(obter_id(p.canal, "mute"), MUTE_MUTADO if p.ligado else MUTE_ABERTO)]
    if p.tipo == "fader" and p.canal is not None and p.valor is not None:
        return [(obter_id(p.canal, "fader"), p.valor)]
    if p.tipo == "envio" and p.canal is not None and p.aux is not None and p.valor is not None:
        return [(obter_id(p.canal, f"aux{p.aux}"), p.valor)]
    if p.tipo == "silenciar_tudo":
        ids = [obter_id(c, "mute") for c in range(1, TOTAL_CANAIS + 1)]
        ids += [obter_id("master", "mute_l"), obter_id("master", "mute_r")]
        return [(pid, MUTE_MUTADO) for pid in ids]
    return []


class ErroMacro(ValueError):
    """Pedido recusado antes de mexer na mesa (vira 400 ou 403 na API)."""

    def __init__(self, mensagem: str, permissao: bool = False):
        super().__init__(mensagem)
        self.permissao = permissao


@dataclass
class ServicoCenas:
    """O que a macro precisa das cenas (a API monta; nos testes é de mentira).

    `previa` devolve o que a cena vai escrever (parâmetro -> valor), já sem os canais protegidos,
    e levanta ErroMacro se a cena não existe, a mesa não foi lida ou a cena muda o 48 V.
    """

    pode: Callable[[str], bool]
    previa: Callable[[str], Dict[int, int]]
    carregar: Callable[[str], Awaitable[Any]]


class GerenciadorMacros:
    def __init__(self, arquivo: Optional[Path]):
        self.arquivo = arquivo
        self._trava = threading.Lock()
        self.ultimo_desfazer: Optional[Dict[str, Any]] = None

    # --- guardar -----------------------------------------------------------------------------
    def _ler(self) -> List[Macro]:
        if self.arquivo is None or not self.arquivo.exists():
            return []
        import json

        try:
            dados = json.loads(self.arquivo.read_text(encoding="utf-8"))
            return [Macro(**m) for m in dados.get("macros", [])]
        except Exception:
            return []  # arquivo estragado não derruba o painel; o próximo salvar regrava

    def _gravar(self, macros: List[Macro]) -> None:
        if self.arquivo is not None:
            _gravar_json_atomico(self.arquivo, {"macros": [m.model_dump() for m in macros]})

    def listar(self) -> List[Macro]:
        with self._trava:
            return self._ler()

    def obter(self, macro_id: str) -> Optional[Macro]:
        return next((m for m in self.listar() if m.id == macro_id), None)

    def _novo_id(self, ocupados: set) -> str:
        n = 1
        while f"macro{n}" in ocupados:
            n += 1
        return f"macro{n}"

    def salvar(self, nova: MacroNova) -> Macro:
        with self._trava:
            macros = self._ler()
            if len(macros) >= MAX_MACROS:
                raise ErroMacro(f"Limite de {MAX_MACROS} macros atingido.")
            if any(m.nome.strip().lower() == nova.nome.strip().lower() for m in macros):
                raise ErroMacro("Já existe uma macro com esse nome.")
            macro = Macro(id=self._novo_id({m.id for m in macros}), **nova.model_dump())
            macros.append(macro)
            self._gravar(macros)
            return macro

    def atualizar(self, macro_id: str, nova: MacroNova) -> Optional[Macro]:
        with self._trava:
            macros = self._ler()
            idx = next((i for i, m in enumerate(macros) if m.id == macro_id), None)
            if idx is None:
                return None
            if any(m.id != macro_id and m.nome.strip().lower() == nova.nome.strip().lower() for m in macros):
                raise ErroMacro("Já existe uma macro com esse nome.")
            macros[idx] = Macro(id=macro_id, **nova.model_dump())
            self._gravar(macros)
            return macros[idx]

    def excluir(self, macro_id: str) -> bool:
        with self._trava:
            macros = self._ler()
            restantes = [m for m in macros if m.id != macro_id]
            if len(restantes) == len(macros):
                return False
            self._gravar(restantes)
            if self.ultimo_desfazer and self.ultimo_desfazer.get("macro_id") == macro_id:
                self.ultimo_desfazer = None
            return True

    # --- executar ----------------------------------------------------------------------------
    async def executar(
        self,
        macro: Macro,
        mesa: Any,
        token: str,
        pode_param: Callable[[str, int], bool],
        pode_mute_groups: Callable[[str], bool],
        cenas: Optional[ServicoCenas] = None,
    ) -> Dict[str, Any]:
        """Confere tudo, guarda o "antes" e só então escreve. Devolve o resumo do que foi feito."""
        cena: Optional[str] = None
        valores_da_cena: Dict[int, int] = {}
        pares: List[Tuple[int, int]] = []
        grupos: List[Tuple[int, bool]] = []
        exigidos: List[int] = []  # parâmetros conferidos um a um (para o Desfazer exigir o mesmo)
        usa_mute_groups = False
        for i, p in enumerate(macro.passos, start=1):
            if p.tipo == "cena":
                if cenas is None:
                    raise ErroMacro(f"Passo {i}: este painel não carrega cenas por macro.")
                if not cenas.pode(token):
                    raise ErroMacro(f"Passo {i}: seu perfil não pode carregar cenas.", permissao=True)
                cena = (p.cena or "").strip()
                valores_da_cena = cenas.previa(cena)
            elif p.tipo == "mute_group":
                if not pode_mute_groups(token):
                    raise ErroMacro(f"Passo {i}: seu perfil não pode usar grupos de mute.", permissao=True)
                usa_mute_groups = True
                grupos.append((int(p.grupo or 0), bool(p.ligado)))
            elif p.tipo == "silenciar_tudo":
                if not pode_mute_groups(token):
                    raise ErroMacro(f"Passo {i}: seu perfil não pode usar Silenciar tudo.", permissao=True)
                usa_mute_groups = True
                pares += pares_do_passo(p)
            else:
                for pid, valor in pares_do_passo(p):
                    if not pode_param(token, pid):
                        raise ErroMacro(f"Passo {i}: você não tem permissão para alterar este controle.", permissao=True)
                    pares.append((pid, valor))
                    exigidos.append(pid)
        for pid, valor in pares:
            try:
                validar_parametro(pid, valor)
            except ValueError as e:
                raise ErroMacro(f"A macro tem um valor inválido: {e}")

        # O "antes": mute sem leitura vale mutado (o mais seguro), igual ao Silenciar tudo.
        antes_valores: Dict[int, int] = {}
        for pid in valores_da_cena:  # só o que a mesa já informou: o que nunca foi lido não se desfaz no chute
            if pid in mesa.estado:
                antes_valores[pid] = int(mesa.estado[pid])
        for pid, _ in pares:
            if pid not in antes_valores:
                padrao = MUTE_MUTADO
                antes_valores[pid] = int(mesa.estado.get(pid, padrao)) & 0x7FFF  # sem o bit PRE/POS dos envios
        antes_grupos: Dict[int, bool] = {}
        for k, _ in grupos:
            if k not in antes_grupos:
                antes_grupos[k] = bool(mesa.estado.get(obter_id_mute_group(k, "ativar"), 0))

        if cena is not None and cenas is not None:
            await cenas.carregar(cena)
        for pid, valor in pares:
            await mesa.definir_suave(pid, valor)
        for k, ativo in grupos:
            await mesa.definir_ativar_mute_group(k, ativo)

        self.ultimo_desfazer = {"macro_id": macro.id, "nome": macro.nome, "valores": antes_valores, "grupos": antes_grupos,
                               "exigidos": exigidos, "usa_mute_groups": usa_mute_groups, "usa_cena": cena is not None}
        return {"executada": macro.nome, "comandos": len(valores_da_cena) + len(pares) + len(grupos), "pode_desfazer": True}

    async def desfazer(
        self, mesa: Any, token: str, pode_param: Callable[[str, int], bool], pode_mute_groups: Callable[[str], bool],
        cenas: Optional[ServicoCenas] = None,
    ) -> Dict[str, Any]:
        registro = self.ultimo_desfazer
        if registro is None:
            raise ErroMacro("Não há macro para desfazer.")
        if registro["usa_mute_groups"] and not pode_mute_groups(token):
            raise ErroMacro("Você não tem permissão para desfazer esta macro.", permissao=True)
        if registro.get("usa_cena") and not (cenas is not None and cenas.pode(token)):
            raise ErroMacro("Você não tem permissão para desfazer esta macro.", permissao=True)
        for pid in registro["exigidos"]:
            if not pode_param(token, pid):
                raise ErroMacro("Você não tem permissão para desfazer esta macro.", permissao=True)
        for pid, valor in registro["valores"].items():
            await mesa.definir_suave(pid, valor)
        for k, ativo in registro["grupos"].items():
            await mesa.definir_ativar_mute_group(k, ativo)
        self.ultimo_desfazer = None
        return {"desfeita": registro["nome"]}
