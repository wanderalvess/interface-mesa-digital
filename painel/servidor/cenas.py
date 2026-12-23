"""Módulo de gerenciamento de Cenas (Presets) da mesa Duonn AXIOS 24S.

Implementação da Etapa 5 do plano de desenvolvimento:
- Armazenamento de cenas em arquivos JSON individuais dentro de `painel/cenas/`.
- Cada cena guarda o estado completo de todos os parâmetros permitidos (faders,
  mutes, pans, ganhos, envios aux1, solos) e os nomes dos canais.
- Carregamento de cena com segurança acústica:
  * Exige confirmação na interface.
  * Sobe os faders gradualmente em rampa (~3 segundos) via `definir_suave`
    para evitar estouro nas caixas ou microfonia súbita.
- Métodos para listar, carregar, salvar, renomear e excluir cenas.
- Criação automática de cenas padrão na inicialização se o diretório estiver vazio.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from painel.servidor.mesa import ClienteMesa, MesaDesconectadaError
from painel.servidor.protocolo import (
    TOTAL_CANAIS,
    obter_id,
    obter_parametro,
    obter_todos_ids,
    validar_parametro,
)

import sys

logger = logging.getLogger("cenas")

if getattr(sys, "frozen", False):
    DIR_BASE = Path(sys.executable).resolve().parent
    DIR_PAINEL = DIR_BASE / "painel" if (DIR_BASE / "painel").exists() else DIR_BASE
else:
    DIR_PAINEL = Path(__file__).resolve().parent.parent

DIR_CENAS = DIR_PAINEL / "cenas"
ARQ_ESTADO_CENA_ATIVA = DIR_PAINEL / "cena_ativa.txt"
ARQ_PROTECAO = DIR_PAINEL / "cenas_protegidas.json"


MAX_NOME_CENA = 100
# Nomes que o Windows trata como dispositivo (abrir "CON.json" abre o console, não um arquivo).
_NOMES_RESERVADOS = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}


def sanitizar_nome_arquivo(nome: str) -> str:
    """Gera um nome de arquivo seguro a partir do nome da cena.

    Tira separadores de pasta, caracteres de controle e o que o Windows não aceita, limita o tamanho
    e não deixa o nome ser um nome de dispositivo do Windows.
    """
    nome_limpo = re.sub(r'[\\/*?:"<>|\x00-\x1f\x7f]', "", str(nome or ""))
    nome_limpo = nome_limpo.strip()[:MAX_NOME_CENA].strip()
    if nome_limpo.split(".", 1)[0].strip().upper() in _NOMES_RESERVADOS:
        nome_limpo = f"Cena {nome_limpo}"
    return nome_limpo or "Cena Sem Nome"


class Cena48vConfirmacaoError(Exception):
    """A cena liga o 48 V em canais onde está desligado e não foi confirmado."""

    def __init__(self, canais: List[int]):
        self.canais = list(canais)
        super().__init__(f"A cena liga o 48 V nos canais {self.canais}: exige confirmação.")


class GerenciadorCenas:
    """Gerencia a persistência e aplicação de cenas da mesa de som."""

    def __init__(self, dir_cenas: Optional[Path] = None, arquivo_protecao: Optional[Path] = None):
        self.dir_cenas = dir_cenas or DIR_CENAS
        # Com `dir_cenas` próprio (testes) a proteção fica num arquivo irmão da pasta, com o nome dela; senão, o arquivo padrão do painel.
        self.arquivo_protecao = arquivo_protecao or (
            self.dir_cenas.with_name(self.dir_cenas.name + ".protecao.json") if dir_cenas else ARQ_PROTECAO
        )
        self.dir_cenas.mkdir(parents=True, exist_ok=True)
        self.cena_ativa: Optional[str] = self._ler_cena_ativa()
        self._inicializar_cenas_padrao()

    def _ler_cena_ativa(self) -> Optional[str]:
        """Lê o nome da última cena ativa persistida."""
        if ARQ_ESTADO_CENA_ATIVA.exists():
            try:
                nome = ARQ_ESTADO_CENA_ATIVA.read_text(encoding="utf-8").strip()
                if nome:
                    return nome
            except Exception as e:
                logger.warning(f"Erro ao ler cena_ativa.txt: {e}")
        return None

    def _salvar_cena_ativa(self, nome: Optional[str]) -> None:
        """Persiste o nome da cena atualmente ativa."""
        self.cena_ativa = nome
        try:
            if nome:
                ARQ_ESTADO_CENA_ATIVA.write_text(nome, encoding="utf-8")
            elif ARQ_ESTADO_CENA_ATIVA.exists():
                ARQ_ESTADO_CENA_ATIVA.unlink()
        except Exception as e:
            logger.warning(f"Erro ao persistir cena ativa: {e}")

    def _inicializar_cenas_padrao(self) -> None:
        """NÃO cria cenas de exemplo.

        REVISÃO (Claude): a versão anterior gravava cenas com faders, ganhos e
        mutes inventados. Carregar uma delas escreveria esses valores na mesa
        real. Cenas só podem vir do estado real da mesa, salvas pelo operador.
        """
        return

    def _calcular_meta(self, valores: Dict[int, int], nomes_canais: Dict[str, str]) -> str:
        """Gera uma descrição resumida da cena (data e canais com fader ativo)."""
        agora = datetime.now()
        dias_semana = [
            "segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"
        ]
        dia = dias_semana[agora.weekday()]
        hora_str = f"{agora.hour}h{agora.minute:02d}"

        # Conta quantos canais têm fader > 0 e não estão mutados
        canais_ativos = 0
        for ch in range(1, TOTAL_CANAIS + 1):
            fader_id = obter_id(ch, "fader")
            mute_id = obter_id(ch, "mute")
            fader_val = valores.get(fader_id, 0)
            mute_val = valores.get(mute_id, 0)  # 0 = mutado
            if fader_val > 0 and mute_val == 1:  # 1 = canal aberto (0 = mutado)
                canais_ativos += 1

        return f"Salva {dia}, {hora_str} · {canais_ativos} canais ativos"

    def listar_cenas(self) -> List[Dict[str, Any]]:
        """Retorna a lista de todas as cenas salvas com metadados para exibição."""
        cenas: List[Dict[str, Any]] = []
        for caminho in sorted(self.dir_cenas.glob("*.json")):
            try:
                with open(caminho, "r", encoding="utf-8") as f:
                    dados = json.load(f)
                nome = dados.get("nome", caminho.stem)
                ativo = (nome == self.cena_ativa)
                cenas.append({
                    "nome": nome,
                    "meta": dados.get("meta", ""),
                    "ativo": ativo,
                    "criado_em": dados.get("criado_em", ""),
                    "atualizado_em": dados.get("atualizado_em", ""),
                })
            except Exception as e:
                logger.error(f"Erro ao ler cena {caminho.name}: {e}")

        return cenas

    def obter_cena(self, nome: str) -> Optional[Dict[str, Any]]:
        """Retorna o conteúdo completo de uma cena pelo nome."""
        caminho = self.dir_cenas / f"{sanitizar_nome_arquivo(nome)}.json"
        if not caminho.exists():
            return None
        try:
            with open(caminho, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Erro ao carregar cena {nome}: {e}")
            return None

    def salvar_cena(
        self,
        nome: str,
        valores: Dict[int, int],
        nomes_canais: Dict[str, str],
        meta_customizada: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Salva uma nova cena ou sobrescreve uma existente de forma segura."""
        nome_limpo = sanitizar_nome_arquivo(nome)
        if not nome_limpo:
            raise ValueError("Nome de cena inválido.")

        agora_iso = datetime.now().isoformat()
        caminho = self.dir_cenas / f"{nome_limpo}.json"

        criado_em = agora_iso
        if caminho.exists():
            try:
                with open(caminho, "r", encoding="utf-8") as f:
                    antigo = json.load(f)
                    criado_em = antigo.get("criado_em", agora_iso)
            except Exception:
                pass

        # O roteamento (SYSTEM > INPUT/OUTPUT) muda o caminho do sinal: nunca vai para dentro de uma cena.
        valores = {k: v for k, v in valores.items() if not self._eh_roteamento(k)}

        meta = meta_customizada or self._calcular_meta(valores, nomes_canais)

        # Salva valores como dicionário com chaves string para JSON
        valores_str_keys = {str(k): int(v) for k, v in valores.items()}

        conteudo = {
            "nome": nome,
            "criado_em": criado_em,
            "atualizado_em": agora_iso,
            "meta": meta,
            "valores": valores_str_keys,
            "nomes_canais": nomes_canais,
        }

        with open(caminho, "w", encoding="utf-8") as f:
            json.dump(conteudo, f, ensure_ascii=False, indent=2)

        self._salvar_cena_ativa(nome)
        logger.info(f"Cena '{nome}' salva com sucesso em {caminho.name}.")

        return {
            "nome": nome,
            "meta": meta,
            "ativo": True,
            "criado_em": criado_em,
            "atualizado_em": agora_iso,
        }

    def protegidos(self) -> List[int]:
        """Canais com cadeado: carregar uma cena não mexe neles. Lido do arquivo a cada uso, nunca vem do cliente."""
        try:
            dados = json.loads(self.arquivo_protecao.read_text(encoding="utf-8"))
            lista = dados.get("canais", []) if isinstance(dados, dict) else []
            return sorted({int(c) for c in lista if isinstance(c, int) and 1 <= c <= TOTAL_CANAIS})
        except (OSError, ValueError):
            return []

    def definir_protegidos(self, canais: List[int]) -> List[int]:
        """Grava a lista de canais protegidos (1 a 24, sem repetir). Valor inválido: ValueError."""
        if not isinstance(canais, list) or any(isinstance(c, bool) or not isinstance(c, int) or not 1 <= c <= TOTAL_CANAIS for c in canais):
            raise ValueError(f"Canais protegidos: use números de 1 a {TOTAL_CANAIS}.")
        unicos = sorted(set(canais))
        from painel.servidor.auth import _gravar_json_atomico

        _gravar_json_atomico(self.arquivo_protecao, {"canais": unicos})
        return unicos

    @staticmethod
    def _eh_roteamento(pid: int) -> bool:
        pinfo = obter_parametro(int(pid))
        return pinfo is not None and pinfo.tipo in ("roteamento", "gerador")

    @staticmethod
    def _canal_do_parametro(pid: int) -> Optional[int]:
        pinfo = obter_parametro(pid)
        return pinfo.canal if pinfo is not None and isinstance(pinfo.canal, int) else None

    def canais_48v_a_ligar(self, nome: str, mesa: ClienteMesa) -> List[int]:
        """Canais cujo 48 V passaria de desligado para ligado ao carregar a cena.
        Só leitura: não escreve nada na mesa. Cena inexistente: FileNotFoundError."""
        dados = self.obter_cena(nome)
        if not dados:
            raise FileNotFoundError(f"Cena '{nome}' não encontrada.")
        canais = set()
        protegidos = set(self.protegidos())
        for k, v in dados.get("valores", {}).items():
            try:
                pid, valor = int(k), int(v)
            except (TypeError, ValueError):
                continue
            pinfo = obter_parametro(pid)
            if pinfo is not None and pinfo.tipo == "48v" and valor and mesa.estado.get(pid) != 1 and pinfo.canal not in protegidos:
                canais.add(int(pinfo.canal))
        return sorted(canais)

    async def carregar_cena(
        self,
        nome: str,
        mesa: ClienteMesa,
        duracao_fader_ms: int = 3000,
        passos_rampa: int = 15,
        confirmar_48v: bool = False,
    ) -> Dict[str, Any]:
        """Carrega uma cena e aplica todos os parâmetros na mesa física.

        Se a cena LIGA o 48 V em algum canal onde hoje está desligado e
        `confirmar_48v` for False, levanta Cena48vConfirmacaoError ANTES de
        escrever qualquer coisa (microfone dinâmico/fita pode ser danificado).

        Regra de Segurança Crítica:
        "Carregar uma cena exige confirmação e sobe os faders gradualmente."
        - Mutes, ganhos, pans e envios aux são aplicados primeiro.
        - Faders são elevados gradualmente ao longo de `duracao_fader_ms` (~3s)
          em paralelo para todos os canais, evitando saltos súbitos de volume
          que causariam estouro em caixas de som ou microfonia acidental.
        """
        dados = self.obter_cena(nome)
        if not dados:
            raise FileNotFoundError(f"Cena '{nome}' não encontrada.")

        valores_brutos = dados.get("valores", {})
        valores: Dict[int, int] = {int(k): int(v) for k, v in valores_brutos.items()}
        nomes_canais = dados.get("nomes_canais", {})
        # Cena antiga ou importada que traga roteamento: ignora (carregar cena nunca mexe no caminho do sinal).
        valores = {pid: v for pid, v in valores.items() if not self._eh_roteamento(pid)}

        # Canais com cadeado ficam como estão: nenhum parâmetro deles é aplicado (a cena continua guardando os valores).
        protegidos = set(self.protegidos())
        preservados: set = set()
        if protegidos:
            for pid in list(valores):
                ch = self._canal_do_parametro(pid)
                if ch in protegidos:
                    preservados.add(ch)
                    del valores[pid]
            nomes_canais = {k: v for k, v in nomes_canais.items() if not (str(k).isdigit() and int(k) in protegidos)}

        logger.info(f"Carregando cena '{nome}' com rampa de faders em {duracao_fader_ms} ms...")

        # Separa os parâmetros entre faders e outros
        faders_para_rampar: Dict[int, int] = {}
        outros_parametros: Dict[int, int] = {}

        for pid, valor_alvo in valores.items():
            try:
                validar_parametro(pid, valor_alvo)
            except ValueError:
                continue

            pinfo = obter_parametro(pid)
            if pinfo is not None and pinfo.tipo == "fader":
                faders_para_rampar[pid] = valor_alvo
            else:
                outros_parametros[pid] = valor_alvo

        # 0. 48 V: canais cujo 48 V VAI MUDAR passam pela sequência segura
        #    (mutar, 1 s, mudar, 3 s ao ligar, restaurar mute só se estava aberto)
        #    ANTES do resto da cena. Canais cujo 48 V não muda não são tocados.
        #    Mesa desconectada: nada é escrito.
        if not mesa.conectado and not mesa.permitir_estado_local:
            raise MesaDesconectadaError("A mesa está desconectada: a cena não foi carregada.")
        canais_48v: Dict[int, bool] = {}
        for pid in list(outros_parametros):
            pinfo = obter_parametro(pid)
            if pinfo is not None and pinfo.tipo == "48v":
                alvo = 1 if outros_parametros.pop(pid) else 0
                if mesa.estado.get(pid) != alvo:
                    canais_48v[int(pinfo.canal)] = bool(alvo)
        ligar_48v = sorted(ch for ch, lig in canais_48v.items() if lig)
        if ligar_48v and not confirmar_48v:
            raise Cena48vConfirmacaoError(ligar_48v)
        if canais_48v:
            logger.info(f"Cena '{nome}': 48 V muda nos canais {sorted(canais_48v)} (sequência segura).")
            await asyncio.gather(*[
                mesa.alternar_48v(ch, ligar, confirmacao=True)
                for ch, ligar in canais_48v.items()
            ])

        # 1. Aplica parâmetros instantâneos (mutes, ganhos, pans, auxes, solos)
        for pid, valor in outros_parametros.items():
            await mesa.definir(pid, valor)

        # 2. Aplica rampa suave concorrente em todos os faders
        async def _rampar_fader(pid: int, alvo: int):
            try:
                await mesa.definir_suave(
                    pid=pid,
                    valor_alvo=alvo,
                    duracao_ms=duracao_fader_ms,
                    passos=passos_rampa,
                )
            except Exception as e:
                logger.error(f"Erro na rampa do fader ID {pid}: {e}")

        tarefas_rampa = [
            _rampar_fader(pid, alvo)
            for pid, alvo in faders_para_rampar.items()
        ]
        if tarefas_rampa:
            await asyncio.gather(*tarefas_rampa)

        # Marca cena como ativa
        self._salvar_cena_ativa(nome)

        return {
            "sucesso": True,
            "nome": nome,
            "meta": dados.get("meta", ""),
            "nomes_canais": nomes_canais,
            "canais_preservados": sorted(preservados),
        }

    def renomear_cena(self, nome_antigo: str, novo_nome: str) -> Dict[str, Any]:
        """Renomeia o arquivo e os dados internos de uma cena existente."""
        novo_nome_limpo = sanitizar_nome_arquivo(novo_nome)
        if not novo_nome_limpo:
            raise ValueError("Novo nome de cena inválido.")

        caminho_antigo = self.dir_cenas / f"{sanitizar_nome_arquivo(nome_antigo)}.json"
        caminho_novo = self.dir_cenas / f"{novo_nome_limpo}.json"

        if not caminho_antigo.exists():
            raise FileNotFoundError(f"Cena '{nome_antigo}' não encontrada.")

        if caminho_novo.exists() and caminho_novo != caminho_antigo:
            raise FileExistsError(f"Já existe uma cena com o nome '{novo_nome}'.")

        with open(caminho_antigo, "r", encoding="utf-8") as f:
            dados = json.load(f)

        dados["nome"] = novo_nome
        dados["atualizado_em"] = datetime.now().isoformat()

        # Escreve o novo arquivo e remove o antigo se o caminho mudou
        with open(caminho_novo, "w", encoding="utf-8") as f:
            json.dump(dados, f, ensure_ascii=False, indent=2)

        if caminho_novo != caminho_antigo:
            caminho_antigo.unlink()

        if self.cena_ativa == nome_antigo:
            self._salvar_cena_ativa(novo_nome)

        return {
            "nome": novo_nome,
            "meta": dados.get("meta", ""),
            "ativo": (self.cena_ativa == novo_nome),
        }

    def excluir_cena(self, nome: str) -> bool:
        """Exclui o arquivo JSON de uma cena."""
        caminho = self.dir_cenas / f"{sanitizar_nome_arquivo(nome)}.json"
        if not caminho.exists():
            return False

        caminho.unlink()
        if self.cena_ativa == nome:
            self._salvar_cena_ativa(None)
        return True
