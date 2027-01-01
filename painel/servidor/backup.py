"""Backup completo do painel em um arquivo .zip (tarefa H3).

Guarda o que a pessoa configurou (cenas, presets, nomes de canais, perfis de acesso e macros) e restaura escolhendo o quê e como (substituir ou somar).

Ficam DE FORA, de propósito: PIN e senhas (usuarios.json, config.json), sessões e a última mesa.
Um backup pode ser mandado por WhatsApp; ele nunca leva credenciais.

Regras de segurança da restauração:
1. O arquivo é conferido por inteiro ANTES de gravar qualquer coisa (tamanho, formato, cada item).
2. Se um item falhar na validação, nada é gravado.
3. Se a gravação falhar no meio, os itens já gravados voltam ao que eram (melhor esforço).
"""

from __future__ import annotations

import io
import json
import logging
import zipfile
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Protocol

from painel.servidor.auth import PERFIS_EDITAVEIS, _gravar_json_atomico, validar_edicao_perfil
from painel.servidor.cenas import sanitizar_nome_arquivo
from painel.servidor.macros import MacroNova
from painel.servidor.presets import PresetNovo
from painel.servidor.protocolo import NUM_AUX, TOTAL_CANAIS

logger = logging.getLogger("backup")

FORMATO = 1
MAX_ZIP_BYTES = 20 * 1024 * 1024
MAX_DESCOMPRIMIDO_BYTES = 60 * 1024 * 1024
MAX_CENAS = 500
MODOS = ("substituir", "somar")

# O que fica fora do arquivo, mostrado na tela para ninguém ter surpresa.
FICA_DE_FORA = "PIN e senhas, usuários, endereço da mesa e sessões abertas"


class ErroBackup(ValueError):
    """Arquivo inválido ou pedido inconsistente (vira 400 na API, com mensagem em português)."""


class ItemBackup(Protocol):
    id: str
    rotulo: str
    descricao: str

    def exportar(self) -> Any: ...
    def contar_atual(self) -> int: ...
    def contar(self, dados: Any) -> int: ...
    def validar(self, dados: Any) -> List[str]: ...
    def restaurar(self, dados: Any, modo: str) -> int: ...


# --- itens ---------------------------------------------------------------------------------------


class ItemCenas:
    id = "cenas"
    rotulo = "Cenas"
    descricao = "Cenas salvas neste painel (valores de faders, mutes, envios e nomes)."

    def __init__(self, dir_cenas: Callable[[], Path]):
        self._dir = dir_cenas

    def exportar(self) -> Dict[str, Any]:
        saida: Dict[str, Any] = {}
        for caminho in sorted(self._dir().glob("*.json")):
            try:
                saida[caminho.stem] = json.loads(caminho.read_text(encoding="utf-8"))
            except Exception as e:
                logger.warning("Cena %s ignorada no backup: %s", caminho.name, e)
        return saida

    def contar_atual(self) -> int:
        return len(list(self._dir().glob("*.json")))

    def contar(self, dados: Any) -> int:
        return len(dados) if isinstance(dados, dict) else 0

    def validar(self, dados: Any) -> List[str]:
        if not isinstance(dados, dict):
            return ["cenas: formato inesperado"]
        if len(dados) > MAX_CENAS:
            return [f"cenas: mais de {MAX_CENAS} cenas"]
        erros: List[str] = []
        for chave, cena in dados.items():
            if not isinstance(cena, dict) or not isinstance(cena.get("nome"), str) or not cena["nome"].strip():
                erros.append(f"cenas: a cena '{chave}' não tem nome")
                continue
            valores = cena.get("valores")
            if not isinstance(valores, dict):
                erros.append(f"cenas: a cena '{cena['nome']}' não tem valores")
                continue
            for k, v in valores.items():
                try:
                    int(k)
                    int(v)
                except (TypeError, ValueError):
                    erros.append(f"cenas: valor inválido na cena '{cena['nome']}'")
                    break
        return erros

    def restaurar(self, dados: Dict[str, Any], modo: str) -> int:
        pasta = self._dir()
        pasta.mkdir(parents=True, exist_ok=True)
        alvos = {sanitizar_nome_arquivo(c["nome"]): c for c in dados.values()}
        gravadas = 0
        for stem, cena in alvos.items():
            caminho = pasta / f"{stem}.json"
            if modo == "somar" and caminho.exists():
                continue
            _gravar_json_atomico(caminho, cena)
            gravadas += 1
        if modo == "substituir":
            for caminho in pasta.glob("*.json"):
                if caminho.stem not in alvos:
                    caminho.unlink()
        return gravadas


class ItemPresets:
    id = "presets"
    rotulo = "Presets de canal"
    descricao = "Os presets de EQ, gate e compressor que você criou (os de fábrica não entram)."

    def __init__(self, gerenciador: Any):
        self._g = gerenciador

    def exportar(self) -> List[Dict[str, Any]]:
        return [p.model_dump() for p in self._g.listar()["meus"]]

    def contar_atual(self) -> int:
        return len(self._g.listar()["meus"])

    def contar(self, dados: Any) -> int:
        return len(dados) if isinstance(dados, list) else 0

    def validar(self, dados: Any) -> List[str]:
        if not isinstance(dados, list):
            return ["presets: formato inesperado"]
        erros: List[str] = []
        nomes = set()
        for i, p in enumerate(dados):
            try:
                novo = PresetNovo(**p) if isinstance(p, dict) else None
            except Exception:
                novo = None
            if novo is None:
                erros.append(f"presets: o preset {i + 1} é inválido")
                continue
            chave = novo.nome.strip().lower()
            if chave in nomes:
                erros.append(f"presets: nome repetido '{novo.nome}'")
            nomes.add(chave)
        return erros

    def restaurar(self, dados: List[Dict[str, Any]], modo: str) -> int:
        if modo == "substituir":
            for atual in list(self._g.listar()["meus"]):
                self._g.excluir(atual.id)
        existentes = {p.nome.strip().lower() for p in self._g.listar()["meus"]}
        gravados = 0
        for p in dados:
            novo = PresetNovo(**p)
            if novo.nome.strip().lower() in existentes:
                continue
            self._g.salvar(novo)
            gravados += 1
        return gravados


# Chaves de canais.json além dos números dos canais: retornos, grupos (DCA e mute) e a saída principal.
CHAVES_DE_NOMES = frozenset(
    [f"aux{n}" for n in range(1, NUM_AUX + 1)]
    + [f"{tipo}{n}" for tipo in ("dca", "mute") for n in range(1, 5)]
    + ["master", "master_l", "master_r"]
)


class ItemNomes:
    id = "nomes"
    rotulo = "Nomes de canais, AUX, grupos e Master"
    descricao = "Os nomes que você deu aos canais, aos retornos, aos grupos e à saída principal."

    def __init__(self, nomes: Callable[[], Dict[str, str]], salvar: Callable[[Dict[str, str]], None]):
        self._nomes = nomes
        self._salvar = salvar

    @staticmethod
    def _chave_valida(k: str) -> bool:
        if k.isdigit():
            return 1 <= int(k) <= TOTAL_CANAIS
        return k in CHAVES_DE_NOMES

    def exportar(self) -> Dict[str, str]:
        return dict(self._nomes())

    def contar_atual(self) -> int:
        return len(self._nomes())

    def contar(self, dados: Any) -> int:
        return len(dados) if isinstance(dados, dict) else 0

    def validar(self, dados: Any) -> List[str]:
        if not isinstance(dados, dict):
            return ["nomes: formato inesperado"]
        return [
            f"nomes: '{k}' não é um canal, AUX, grupo ou saída válido"
            for k, v in dados.items()
            if not isinstance(k, str) or not self._chave_valida(k) or not isinstance(v, str)
        ]

    def restaurar(self, dados: Dict[str, str], modo: str) -> int:
        atual = self._nomes()
        novos = {k: v.strip()[:30] for k, v in dados.items() if v.strip()}
        if modo == "substituir":
            atual.clear()
            atual.update(novos)
            gravados = len(novos)
        else:
            faltam = {k: v for k, v in novos.items() if k not in atual}
            atual.update(faltam)
            gravados = len(faltam)
        self._salvar(atual)
        return gravados


class ItemPerfis:
    id = "perfis"
    rotulo = "Perfis de acesso"
    descricao = "O que cada perfil (operador, voluntário…) pode mexer. Não leva usuários nem senhas."

    def __init__(self, auth: Any):
        self._auth = auth

    def exportar(self) -> Dict[str, Any]:
        return {p: dict(v) for p, v in self._auth.perfis_personalizados.items()}

    def contar_atual(self) -> int:
        return len(self._auth.perfis_personalizados)

    def contar(self, dados: Any) -> int:
        return len(dados) if isinstance(dados, dict) else 0

    def validar(self, dados: Any) -> List[str]:
        if not isinstance(dados, dict):
            return ["perfis: formato inesperado"]
        erros: List[str] = []
        for papel, valores in dados.items():
            if papel not in PERFIS_EDITAVEIS:
                erros.append(f"perfis: '{papel}' não é um perfil editável")
                continue
            try:
                validar_edicao_perfil(valores)
            except Exception:
                erros.append(f"perfis: o perfil '{papel}' tem valores inválidos")
        return erros

    def restaurar(self, dados: Dict[str, Any], modo: str) -> int:
        if modo == "substituir":
            for papel in list(self._auth.perfis_personalizados):
                if papel not in dados:
                    self._auth.restaurar_perfil(papel)
        gravados = 0
        for papel, valores in dados.items():
            if modo == "somar" and papel in self._auth.perfis_personalizados:
                continue
            self._auth.salvar_perfil(papel, valores)
            gravados += 1
        return gravados


class ItemMacros:
    id = "macros"
    rotulo = "Macros"
    descricao = "Os atalhos de um toque (vários comandos de uma vez)."

    def __init__(self, gerenciador: Callable[[], Any]):
        self._g = gerenciador

    def exportar(self) -> List[Dict[str, Any]]:
        return [m.model_dump(exclude={"id"}, exclude_none=True) for m in self._g().listar()]

    def contar_atual(self) -> int:
        return len(self._g().listar())

    def contar(self, dados: Any) -> int:
        return len(dados) if isinstance(dados, list) else 0

    def validar(self, dados: Any) -> List[str]:
        if not isinstance(dados, list):
            return ["macros: formato inesperado"]
        erros: List[str] = []
        nomes = set()
        for i, m in enumerate(dados):
            try:
                nova = MacroNova(**m) if isinstance(m, dict) else None
            except Exception:
                nova = None
            if nova is None:
                erros.append(f"macros: a macro {i + 1} é inválida")
                continue
            chave = nova.nome.strip().lower()
            if chave in nomes:
                erros.append(f"macros: nome repetido '{nova.nome}'")
            nomes.add(chave)
        return erros

    def restaurar(self, dados: List[Dict[str, Any]], modo: str) -> int:
        g = self._g()
        if modo == "substituir":
            for atual in g.listar():
                g.excluir(atual.id)
        existentes = {m.nome.strip().lower() for m in g.listar()}
        gravadas = 0
        for m in dados:
            nova = MacroNova(**m)
            if nova.nome.strip().lower() in existentes:
                continue
            g.salvar(nova)
            gravadas += 1
        return gravadas


# --- pacote e orquestração -------------------------------------------------------------------------


@dataclass
class Pacote:
    formato: int
    criado_em: str
    versao_painel: str
    itens: Dict[str, Any] = field(default_factory=dict)


class GerenciadorBackup:
    def __init__(self, itens: List[ItemBackup], versao_painel: str = ""):
        self._itens: Dict[str, ItemBackup] = {i.id: i for i in itens}
        self._versao = versao_painel

    def registrar(self, item: ItemBackup) -> None:
        self._itens[item.id] = item

    # exportar
    def exportar_zip(self) -> bytes:
        agora = datetime.now().isoformat(timespec="seconds")
        dados = {i.id: i.exportar() for i in self._itens.values()}
        manifesto = {
            "formato": FORMATO,
            "criado_em": agora,
            "versao_painel": self._versao,
            "itens": {k: {"quantidade": self._itens[k].contar(v)} for k, v in dados.items()},
            "fora": FICA_DE_FORA,
        }
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifesto.json", json.dumps(manifesto, ensure_ascii=False, indent=2))
            for k, v in dados.items():
                z.writestr(f"{k}.json", json.dumps(v, ensure_ascii=False, indent=2))
        return buf.getvalue()

    # ler
    def ler_zip(self, conteudo: bytes) -> Pacote:
        if len(conteudo) > MAX_ZIP_BYTES:
            raise ErroBackup("O arquivo é grande demais para ser um backup do painel.")
        try:
            z = zipfile.ZipFile(io.BytesIO(conteudo))
        except zipfile.BadZipFile:
            raise ErroBackup("Este arquivo não é um backup do painel (não é um .zip válido).")
        with z:
            infos = {i.filename: i for i in z.infolist()}
            if sum(i.file_size for i in infos.values()) > MAX_DESCOMPRIMIDO_BYTES:
                raise ErroBackup("O arquivo é grande demais para ser um backup do painel.")
            if "manifesto.json" not in infos:
                raise ErroBackup("Este arquivo não é um backup do painel (falta o manifesto).")
            try:
                manifesto = json.loads(z.read("manifesto.json").decode("utf-8"))
                formato = int(manifesto["formato"])
            except Exception:
                raise ErroBackup("O manifesto do backup está ilegível.")
            if formato > FORMATO:
                raise ErroBackup("Este backup foi feito por uma versão mais nova do painel. Atualize o painel e tente de novo.")
            pacote = Pacote(formato, str(manifesto.get("criado_em", "")), str(manifesto.get("versao_painel", "")))
            for nome, info in infos.items():
                if nome == "manifesto.json" or info.is_dir():
                    continue
                id_item = nome[:-5] if nome.endswith(".json") else ""
                if id_item not in self._itens:
                    continue  # item desconhecido (de outra versão): ignora, não quebra
                try:
                    pacote.itens[id_item] = json.loads(z.read(nome).decode("utf-8"))
                except Exception:
                    raise ErroBackup(f"O item '{id_item}' do backup está ilegível.")
        return pacote

    # prévia
    def previa(self, pacote: Pacote) -> Dict[str, Any]:
        itens = []
        for id_item, item in self._itens.items():
            if id_item not in pacote.itens:
                continue
            dados = pacote.itens[id_item]
            itens.append({
                "id": id_item,
                "rotulo": item.rotulo,
                "descricao": item.descricao,
                "no_arquivo": item.contar(dados),
                "no_painel": item.contar_atual(),
                "erros": item.validar(dados),
            })
        return {"criado_em": pacote.criado_em, "versao_painel": pacote.versao_painel, "itens": itens, "fora": FICA_DE_FORA}

    # restaurar
    def restaurar(self, pacote: Pacote, escolhas: Dict[str, str]) -> Dict[str, int]:
        if not escolhas:
            raise ErroBackup("Escolha pelo menos um item para restaurar.")
        for id_item, modo in escolhas.items():
            if id_item not in self._itens or id_item not in pacote.itens:
                raise ErroBackup(f"O item '{id_item}' não está neste backup.")
            if modo not in MODOS:
                raise ErroBackup(f"Modo inválido para '{id_item}': use substituir ou somar.")
        erros: List[str] = []
        for id_item in escolhas:
            erros += self._itens[id_item].validar(pacote.itens[id_item])
        if erros:
            raise ErroBackup("Nada foi alterado. O backup tem problemas: " + "; ".join(erros[:5]))

        copia = {i: self._itens[i].exportar() for i in escolhas}  # para voltar atrás
        feito: Dict[str, int] = {}
        try:
            for id_item, modo in escolhas.items():
                feito[id_item] = self._itens[id_item].restaurar(pacote.itens[id_item], modo)
        except Exception as e:
            logger.error("Falha ao restaurar backup (%s); voltando ao que era.", e)
            for id_item in feito:
                try:
                    self._itens[id_item].restaurar(copia[id_item], "substituir")
                except Exception as e2:
                    logger.error("Não deu para desfazer '%s': %s", id_item, e2)
            raise ErroBackup("A restauração falhou no meio e os itens já gravados foram devolvidos ao que eram.")
        return feito


def nome_do_arquivo(agora: Optional[datetime] = None) -> str:
    return f"painel-backup-{(agora or datetime.now()).strftime('%Y%m%d-%H%M')}.zip"
