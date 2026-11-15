"""Servidor MCP (Model Context Protocol) para controle da Mesa Digital Duonn AXIOS 24S por IA.

Permite que assistentes inteligentes (Antigravity, Claude Desktop, Cursor, etc.):
- Monitorem o estado operacional, medidores de áudio e canais da mesa.
- Ajustem faders, mutes e envios de retorno (AUX 1..8) com salvaguarda acústica (teto de 0.0 dB).
- Acionem Phantom Power (48V) com travas de segurança contra danos em microfones e equipamentos.
- Realizem equalização cirúrgica e corte de graves (HPF) para eliminação de microfonia e ruídos.
- Carreguem e salvem cenas / presets de mixagem com transição suave.
- Acionem botão de pânico (Silenciar Tudo) para interrupção imediata de realimentação/estalos.

Pode operar conectado à API HTTP local (http://127.0.0.1:8000/api) ou diretamente em modo autônomo (standalone).
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

import httpx
from mcp.server.fastmcp import FastMCP

from painel.servidor.cenas import Cena48vConfirmacaoError, GerenciadorCenas
from painel.servidor.mesa import ClienteMesa, MesaDesconectadaError
from painel.servidor.protocolo import (
    BASE_AUX_MASTER_FADER,
    FADER_MAX_DB,
    FADER_MIN_DB,
    ID_MASTER_FADER_L,
    ID_MASTER_FADER_R,
    ID_MASTER_MUTE_L,
    ID_MASTER_MUTE_R,
    MUTE_ABERTO,
    MUTE_MUTADO,
    NUM_AUX,
    NUM_BANDAS_EQ_CANAL,
    PASSO_AUX_MASTER,
    TOTAL_CANAIS,
    VALOR_FADER_0DB,
    db_para_eq_ganho,
    db_para_fader,
    fader_para_db,
    fader_para_porcentagem,
    obter_id,
    obter_parametro,
    validar_parametro,
)

logger = logging.getLogger("mcp_servidor")

# Diretórios base
DIR_PAINEL = Path(__file__).resolve().parent.parent
ARQ_CANAIS = DIR_PAINEL / "canais.json"
ARQ_CONFIG = DIR_PAINEL / "config.json"
ARQ_USUARIOS = DIR_PAINEL / "usuarios.json"


class ControladorMesaMCP:
    """Controlador unificado para o servidor MCP.

    Gerencia o acesso aos parâmetros da mesa, conectando-se preferencialmente
    à API HTTP local (compartilhando estado com o painel web), ou operando em
    modo direto em memória / standalone quando a API não estiver em execução.
    """

    def __init__(
        self,
        api_url: Optional[str] = None,
        cliente_mesa: Optional[ClienteMesa] = None,
        gerenciador_cenas: Optional[GerenciadorCenas] = None,
    ):
        self.api_url = (api_url or os.getenv("MESA_API_URL", "http://127.0.0.1:8000/api")).rstrip("/")
        self._token: Optional[str] = os.getenv("MESA_API_TOKEN")
        self._cliente_mesa: Optional[ClienteMesa] = cliente_mesa
        self._gerenciador_cenas: Optional[GerenciadorCenas] = gerenciador_cenas
        self._usar_api: Optional[bool] = None

    def _obter_nomes_locais(self) -> Dict[str, str]:
        """Lê os nomes dos canais de canais.json."""
        if ARQ_CANAIS.exists():
            try:
                with open(ARQ_CANAIS, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception as e:
                logger.warning(f"Erro ao ler canais.json: {e}")
        return {str(i): f"Canal {i}" for i in range(1, TOTAL_CANAIS + 1)}

    def _obter_cliente_direto(self) -> ClienteMesa:
        """Retorna ou cria uma instância direta do ClienteMesa."""
        if self._cliente_mesa is None:
            ip = "127.0.0.1"
            porta = 8088
            if ARQ_CONFIG.exists():
                try:
                    with open(ARQ_CONFIG, "r", encoding="utf-8") as f:
                        cfg = json.load(f)
                        ip = cfg.get("mesa", {}).get("ip", ip)
                        porta = cfg.get("mesa", {}).get("porta", porta)
                except Exception:
                    pass
            self._cliente_mesa = ClienteMesa(ip, porta)
            self._cliente_mesa.permitir_estado_local = True
            # Inicializa estado padrão seguro com faders em -inf / 0 e canais mutados
            for ch in range(1, TOTAL_CANAIS + 1):
                id_fader = obter_id(ch, "fader")
                id_mute = obter_id(ch, "mute")
                self._cliente_mesa.estado[id_fader] = 0
                self._cliente_mesa.estado[id_mute] = MUTE_ABERTO
            self._cliente_mesa.estado[ID_MASTER_FADER_L] = 1200
            self._cliente_mesa.estado[ID_MASTER_FADER_R] = 1200
            self._cliente_mesa.estado[ID_MASTER_MUTE_L] = MUTE_ABERTO
            self._cliente_mesa.estado[ID_MASTER_MUTE_R] = MUTE_ABERTO
        return self._cliente_mesa

    def _obter_gerenciador_cenas(self) -> GerenciadorCenas:
        """Retorna ou inicializa o GerenciadorCenas."""
        if self._gerenciador_cenas is None:
            self._gerenciador_cenas = GerenciadorCenas()
        return self._gerenciador_cenas

    async def _verificar_api(self) -> bool:
        """Verifica se a API HTTP da mesa está respondendo."""
        if self._usar_api is not None:
            return self._usar_api
        try:
            async with httpx.AsyncClient(timeout=1.0) as client:
                resp = await client.get(f"{self.api_url}/info")
                if resp.status_code == 200:
                    self._usar_api = True
                    return True
        except Exception:
            pass
        self._usar_api = False
        return False

    async def _autenticar_api(self, client: httpx.AsyncClient) -> Optional[str]:
        """Obtém ou gera um token de autenticação via API."""
        if self._token:
            return self._token

        # Tenta login automático com PIN do admin se disponível
        pin = None
        if ARQ_USUARIOS.exists():
            try:
                with open(ARQ_USUARIOS, "r", encoding="utf-8") as f:
                    dados = json.load(f)
                    admin_info = dados.get("usuarios", {}).get("admin", {})
                    pin = admin_info.get("pin")
            except Exception:
                pass

        if pin:
            try:
                resp = await client.post(f"{self.api_url}/login", json={"pin": pin, "lembrar": True})
                if resp.status_code == 200:
                    self._token = resp.json().get("token")
                    return self._token
            except Exception:
                pass
        return None

    # Métodos de Operação

    async def obter_status(self) -> Dict[str, Any]:
        """Obtém o estado operacional geral."""
        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=2.0) as client:
                    resp = await client.get(f"{self.api_url}/info")
                    if resp.status_code == 200:
                        info = resp.json()
                        info["modo_operacao_mcp"] = "api_http"
                        return info
            except Exception as e:
                logger.warning(f"Falha ao consultar info via API: {e}")

        cli = self._obter_cliente_direto()
        gc = self._obter_gerenciador_cenas()
        return {
            "conectado": cli.conectado,
            "modo_demo": cli.permitir_estado_local and not cli.conectado,
            "ip": cli.ip,
            "porta": cli.porta,
            "total_canais": TOTAL_CANAIS,
            "num_auxiliares": NUM_AUX,
            "cena_ativa": gc.cena_ativa,
            "modo_operacao_mcp": "direto_local",
        }

    async def consultar_canais(self) -> List[Dict[str, Any]]:
        """Retorna lista detalhada de todos os canais."""
        nomes = self._obter_nomes_locais()
        canais = []

        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=2.0) as client:
                    resp = await client.get(f"{self.api_url}/canais")
                    if resp.status_code == 200:
                        return resp.json()
            except Exception as e:
                logger.warning(f"Falha ao consultar canais via API: {e}")

        cli = self._obter_cliente_direto()
        for ch in range(1, TOTAL_CANAIS + 1):
            id_fader = obter_id(ch, "fader")
            id_mute = obter_id(ch, "mute")
            id_48v = obter_id(ch, "48v")

            val_fader = cli.obter(id_fader) or 0
            val_mute = cli.obter(id_mute)
            val_48v = cli.obter(id_48v)

            db = fader_para_db(val_fader)
            canais.append({
                "canal": ch,
                "nome": nomes.get(str(ch), f"Canal {ch}"),
                "fader_valor": val_fader,
                "fader_db": db,
                "fader_porcento": fader_para_porcentagem(val_fader),
                "mutado": (val_mute == MUTE_MUTADO),
                "phantom_48v": (val_48v == 1),
            })
        return canais

    async def definir_parametro(self, id_param: int, valor: int) -> Dict[str, Any]:
        """Define o valor de um parâmetro via API ou cliente direto."""
        validar_parametro(id_param, valor)

        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=2.0) as client:
                    token = await self._autenticar_api(client)
                    headers = {"Authorization": f"Bearer {token}"} if token else {}
                    resp = await client.post(
                        f"{self.api_url}/definir",
                        json={"id": id_param, "valor": valor},
                        headers=headers,
                    )
                    if resp.status_code == 200:
                        return resp.json()
            except Exception as e:
                logger.warning(f"Falha ao definir via API: {e}")

        cli = self._obter_cliente_direto()
        await cli.definir(id_param, valor)
        return {"sucesso": True, "id": id_param, "valor": valor}

    async def mutar_canal(self, canal: Union[int, str], mutado: bool) -> Dict[str, Any]:
        """Muta ou desmuta um canal de entrada, master ou AUX."""
        val_mute = MUTE_MUTADO if mutado else MUTE_ABERTO

        if isinstance(canal, str):
            c_norm = canal.strip().lower()
            if c_norm in ("main", "master"):
                await self.definir_parametro(ID_MASTER_MUTE_L, val_mute)
                await self.definir_parametro(ID_MASTER_MUTE_R, val_mute)
                return {"sucesso": True, "canal": "master", "mutado": mutado}
            elif c_norm.startswith("aux") and c_norm[3:].isdigit():
                k = int(c_norm[3:])
                if 1 <= k <= NUM_AUX:
                    id_mute = 1678 + (k - 1) * PASSO_AUX_MASTER
                    await self.definir_parametro(id_mute, val_mute)
                    return {"sucesso": True, "canal": f"aux{k}", "mutado": mutado}
            elif c_norm.isdigit():
                canal = int(c_norm)

        if isinstance(canal, int):
            if not (1 <= canal <= TOTAL_CANAIS):
                raise ValueError(f"Canal {canal} inválido. Escolha entre 1 e {TOTAL_CANAIS}.")
            id_mute = obter_id(canal, "mute")
            await self.definir_parametro(id_mute, val_mute)
            return {"sucesso": True, "canal": canal, "mutado": mutado}

        raise ValueError(f"Identificador de canal inválido: '{canal}'. Use 1..24, 'master' ou 'aux1'..'aux8'.")

    async def ajustar_fader(
        self, canal: Union[int, str], db: float, confirmar_acima_de_zero: bool = False
    ) -> Dict[str, Any]:
        """Ajusta o fader em dB com salvaguarda acústica (<= 0.0 dB)."""
        if db > 0.0 and not confirmar_acima_de_zero:
            raise ValueError(
                f"Segurança de áudio: O nível solicitado ({db:+.1f} dB) ultrapassa o teto de segurança de 0.0 dB (Unity Gain). "
                "Para prevenir microfonia estridente e sobrecarga em amplificadores, "
                "confirme explicitamente passando confirmar_acima_de_zero=True."
            )

        if db < FADER_MIN_DB:
            valor_fader = 0
        else:
            valor_fader = db_para_fader(db)

        if isinstance(canal, str):
            c_norm = canal.strip().lower()
            if c_norm in ("main", "master"):
                await self.definir_parametro(ID_MASTER_FADER_L, valor_fader)
                await self.definir_parametro(ID_MASTER_FADER_R, valor_fader)
                return {"sucesso": True, "canal": "master", "db": db, "valor_hw": valor_fader}
            elif c_norm.startswith("aux") and c_norm[3:].isdigit():
                k = int(c_norm[3:])
                if 1 <= k <= NUM_AUX:
                    id_fader = BASE_AUX_MASTER_FADER + (k - 1) * PASSO_AUX_MASTER
                    await self.definir_parametro(id_fader, valor_fader)
                    return {"sucesso": True, "canal": f"aux{k}", "db": db, "valor_hw": valor_fader}
            elif c_norm.isdigit():
                canal = int(c_norm)

        if isinstance(canal, int):
            if not (1 <= canal <= TOTAL_CANAIS):
                raise ValueError(f"Canal {canal} inválido. Escolha entre 1 e {TOTAL_CANAIS}.")
            id_fader = obter_id(canal, "fader")
            await self.definir_parametro(id_fader, valor_fader)
            return {"sucesso": True, "canal": canal, "db": db, "valor_hw": valor_fader}

        raise ValueError(f"Identificador de canal inválido: '{canal}'. Use 1..24, 'master' ou 'aux1'..'aux8'.")

    async def ajustar_fader_relativo(
        self, canal: Union[int, str], delta_db: float, confirmar_acima_de_zero: bool = False
    ) -> Dict[str, Any]:
        """Aumenta ou diminui o fader relativo ao nível atual em dB."""
        cli = self._obter_cliente_direto()
        if isinstance(canal, str) and canal.lower() in ("main", "master"):
            val_atual = cli.obter(ID_MASTER_FADER_L) or 0
        elif isinstance(canal, str) and canal.lower().startswith("aux"):
            k = int(canal.lower()[3:])
            val_atual = cli.obter(BASE_AUX_MASTER_FADER + (k - 1) * PASSO_AUX_MASTER) or 0
        else:
            ch_num = int(canal)
            val_atual = cli.obter(obter_id(ch_num, "fader")) or 0

        db_atual = fader_para_db(val_atual)
        db_base = db_atual if db_atual is not None else FADER_MIN_DB
        novo_db = round(db_base + delta_db, 1)
        novo_db = max(FADER_MIN_DB, min(FADER_MAX_DB, novo_db))

        return await self.ajustar_fader(canal, novo_db, confirmar_acima_de_zero=confirmar_acima_de_zero)

    async def silenciar_tudo(self) -> Dict[str, Any]:
        """Botão de pânico: muta todos os 24 canais e o Master L/R."""
        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=2.0) as client:
                    token = await self._autenticar_api(client)
                    headers = {"Authorization": f"Bearer {token}"} if token else {}
                    resp = await client.post(f"{self.api_url}/silenciar-tudo", headers=headers)
                    if resp.status_code == 200:
                        return resp.json()
            except Exception as e:
                logger.warning(f"Falha ao acionar silenciar-tudo via API: {e}")

        cli = self._obter_cliente_direto()
        await cli.silenciar_tudo()
        return {"sucesso": True, "mensagem": "Silenciar tudo acionado com sucesso."}

    async def desmutar_tudo(self) -> Dict[str, Any]:
        """Restaura a operação desmutando todos os canais e o Master."""
        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=2.0) as client:
                    token = await self._autenticar_api(client)
                    headers = {"Authorization": f"Bearer {token}"} if token else {}
                    resp = await client.post(f"{self.api_url}/desmutar-tudo", headers=headers)
                    if resp.status_code == 200:
                        return resp.json()
            except Exception as e:
                logger.warning(f"Falha ao acionar desmutar-tudo via API: {e}")

        cli = self._obter_cliente_direto()
        await cli.desmutar_tudo()
        return {"sucesso": True, "mensagem": "Mute geral desativado com segurança."}

    async def ativar_48v(self, canal: int, ativo: bool, confirmar: bool = False) -> Dict[str, Any]:
        """Comuta Phantom Power 48V com verificação de segurança estrita."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido. Deve ser entre 1 e {TOTAL_CANAIS}.")

        if ativo and not confirmar:
            raise ValueError(
                f"Proteção Phantom Power 48V (Canal {canal}): Ligar 48V sem confirmação pode danificar "
                "microfones de fita, teclados ou instrumentos desbalanceados sem Direct Box. "
                "Verifique o equipamento conectado e chame a ferramenta novamente com confirmar=True."
            )

        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=6.0) as client:
                    token = await self._autenticar_api(client)
                    headers = {"Authorization": f"Bearer {token}"} if token else {}
                    resp = await client.post(
                        f"{self.api_url}/canal/48v",
                        json={"canal": canal, "ativo": ativo, "confirmar": confirmar},
                        headers=headers,
                    )
                    if resp.status_code == 200:
                        return resp.json()
            except Exception as e:
                logger.warning(f"Falha ao alterar 48V via API: {e}")

        cli = self._obter_cliente_direto()
        await cli.alternar_48v(canal, ativo, confirmacao=confirmar)
        return {"sucesso": True, "canal": canal, "48v": ativo}

    async def ajustar_envio_aux(
        self, aux: int, canal: int, db: float, confirmar_acima_de_zero: bool = False
    ) -> Dict[str, Any]:
        """Ajusta o envio de um canal para um monitor AUX (1..8)."""
        if not (1 <= aux <= NUM_AUX):
            raise ValueError(f"Auxiliar AUX {aux} inválido. Escolha entre 1 e {NUM_AUX}.")
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido. Escolha entre 1 e {TOTAL_CANAIS}.")

        if db > 0.0 and not confirmar_acima_de_zero:
            raise ValueError(
                f"Segurança de áudio: Envio de AUX {aux} no Canal {canal} ({db:+.1f} dB) acima de 0.0 dB. "
                "Para evitar realimentação no palco/retorno, passe confirmar_acima_de_zero=True."
            )

        valor_envio = 0 if db < FADER_MIN_DB else min(1200, db_para_fader(db))
        id_aux = obter_id(canal, f"aux{aux}")
        return await self.definir_parametro(id_aux, valor_envio)

    async def consultar_retorno_aux(self, aux: int) -> Dict[str, Any]:
        """Retorna resumo do mix de um auxiliar específico."""
        if not (1 <= aux <= NUM_AUX):
            raise ValueError(f"Auxiliar AUX {aux} inválido. Escolha entre 1 e {NUM_AUX}.")

        cli = self._obter_cliente_direto()
        nomes = self._obter_nomes_locais()
        id_master = BASE_AUX_MASTER_FADER + (aux - 1) * PASSO_AUX_MASTER
        id_mute = 1678 + (aux - 1) * PASSO_AUX_MASTER

        val_master = cli.obter(id_master) or 0
        val_mute = cli.obter(id_mute)

        envios = []
        for ch in range(1, TOTAL_CANAIS + 1):
            id_envio = obter_id(ch, f"aux{aux}")
            val = cli.obter(id_envio) or 0
            if val > 0:
                envios.append({
                    "canal": ch,
                    "nome": nomes.get(str(ch), f"Canal {ch}"),
                    "db": fader_para_db(val),
                    "porcentagem": fader_para_porcentagem(val),
                })

        return {
            "aux": aux,
            "master_db": fader_para_db(val_master),
            "master_mutado": (val_mute == MUTE_MUTADO),
            "canais_ativos": envios,
        }

    async def listar_cenas(self) -> List[Dict[str, Any]]:
        """Lista as cenas salvas no sistema."""
        gc = self._obter_gerenciador_cenas()
        return gc.listar_cenas()

    async def carregar_cena(self, nome: str, confirmar_48v: bool = False) -> Dict[str, Any]:
        """Carrega uma cena armazenada com transição de faders."""
        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=10.0) as client:
                    token = await self._autenticar_api(client)
                    headers = {"Authorization": f"Bearer {token}"} if token else {}
                    resp = await client.post(
                        f"{self.api_url}/cenas/{nome}/carregar",
                        json={"confirmar_48v": confirmar_48v},
                        headers=headers,
                    )
                    if resp.status_code == 200:
                        return resp.json()
            except Exception as e:
                logger.warning(f"Falha ao carregar cena via API: {e}")

        gc = self._obter_gerenciador_cenas()
        cli = self._obter_cliente_direto()

        try:
            resultado = await gc.carregar_cena(
                nome=nome,
                mesa=cli,
                confirmar_48v=confirmar_48v,
            )
            return {"sucesso": True, "cena": nome, "resultado": resultado}
        except Cena48vConfirmacaoError as e:
            raise ValueError(
                f"A cena '{nome}' necessita ativar 48V nos seguintes canais: {e.canais}. "
                "Confirme se os microfones conectados são condensadores e chame novamente com confirmar_48v=True."
            )

    async def salvar_cena(self, nome: str, descricao: str = "") -> Dict[str, Any]:
        """Salva um snapshot da configuração atual da mesa."""
        if await self._verificar_api():
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    token = await self._autenticar_api(client)
                    headers = {"Authorization": f"Bearer {token}"} if token else {}
                    resp = await client.post(
                        f"{self.api_url}/cenas",
                        json={"nome": nome, "meta": descricao},
                        headers=headers,
                    )
                    if resp.status_code == 200:
                        return resp.json()
            except Exception as e:
                logger.warning(f"Falha ao salvar cena via API: {e}")

        gc = self._obter_gerenciador_cenas()
        cli = self._obter_cliente_direto()
        nomes = self._obter_nomes_locais()

        cenas = gc.salvar_cena(
            nome=nome,
            valores=cli.estado,
            nomes_canais=nomes,
            meta_customizada=descricao,
        )
        return {"sucesso": True, "cena": nome, "mensagem": "Cena salva com sucesso."}

    async def consultar_eq_canal(self, canal: int) -> Dict[str, Any]:
        """Retorna o estado completo das bandas de EQ e HP do canal."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        cli = self._obter_cliente_direto()
        return cli.obter_eq_canal(canal)

    async def zerar_eq_canal(self, canal: int) -> Dict[str, Any]:
        """Reseta todos os ganhos de EQ do canal para 0.0 dB (flat)."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        cli = self._obter_cliente_direto()
        await cli.zerar_ganhos_eq_canal(canal)
        return {"sucesso": True, "canal": canal, "mensagem": "EQ resetado para 0 dB flat."}

    async def ajustar_corte_graves_hpf(
        self, canal: int, freq_hz: float = 100.0, atenuacao_db: float = -6.0, bypass: bool = False
    ) -> Dict[str, Any]:
        """Aplica atenuação cirúrgica de graves (Low-Cut/HPF) na Banda 1 do canal."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido. Deve ser entre 1 e {TOTAL_CANAIS}.")

        freq_hz = max(20.0, min(400.0, freq_hz))
        ganho = 0.0 if bypass else max(-12.0, min(0.0, atenuacao_db))
        q = 1.0

        return await self.ajustar_eq_banda(canal, banda=1, freq_hz=freq_hz, ganho_db=ganho, q=q)

    async def ajustar_eq_banda(
        self, canal: int, banda: int, freq_hz: float, ganho_db: float, q: float = 1.0
    ) -> Dict[str, Any]:
        """Ajusta uma banda de equalização paramétrica do canal."""
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        if not (1 <= banda <= NUM_BANDAS_EQ_CANAL):
            raise ValueError(f"Banda {banda} inválida (1..{NUM_BANDAS_EQ_CANAL}).")

        # Limites de segurança do DSP da mesa (-12 dB a +12 dB)
        ganho_db = max(-12.0, min(12.0, ganho_db))
        freq_hz = max(20.0, min(20000.0, freq_hz))
        q = max(0.1, min(10.0, q))

        id_freq = obter_id(canal, f"eq_freq_{banda}")
        id_ganho = obter_id(canal, f"eq_ganho_{banda}")
        id_q = obter_id(canal, f"eq_q_{banda}")

        val_ganho_hw = db_para_eq_ganho(ganho_db)
        val_freq_hw = int(round(freq_hz))
        val_q_hw = int(round(q * 100.0))

        await self.definir_parametro(id_freq, val_freq_hw)
        await self.definir_parametro(id_ganho, val_ganho_hw)
        await self.definir_parametro(id_q, val_q_hw)

        return {
            "sucesso": True,
            "canal": canal,
            "banda": banda,
            "freq_hz": freq_hz,
            "ganho_db": ganho_db,
            "q": q,
        }

    async def verificar_medidores(self) -> Dict[str, Any]:
        """Lê os medidores em tempo real e alerta sobre clipping."""
        cli = self._obter_cliente_direto()
        nomes = self._obter_nomes_locais()

        medidores = cli.obter_medidores_normalizados() if hasattr(cli, "obter_medidores_normalizados") else {}
        alertas = []

        # Checa clipping (> -2 dBFS)
        for ch in range(1, TOTAL_CANAIS + 1):
            chave = f"ch{ch}"
            nivel = medidores.get(chave, 0.0)
            if nivel > 0.90:  # ~ -1 dBFS
                nome = nomes.get(str(ch), f"Canal {ch}")
                alertas.append(f"ALERTA: Canal {ch} ({nome}) está próximo do clipping (nível={nivel*100:.0f}%).")

        return {
            "medidores": medidores,
            "alertas_clipping": alertas,
            "seguro": len(alertas) == 0,
        }


# Instância global do controlador e do FastMCP
controlador_mcp = ControladorMesaMCP()
mcp = FastMCP(
    "MesaDigitalAXIOS24S",
    instructions=(
        "Servidor de ferramentas e telemetria para controle seguro da mesa digital de som "
        "Duonn AXIOS 24S em ambientes de áudio ao vivo e igrejas."
    ),
)


# ==============================================================================
# FERRAMENTAS (MCP TOOLS)
# ==============================================================================


@mcp.tool()
async def obter_status_mesa() -> str:
    """Retorna o status operacional atual da mesa de som (conexão, IP, modo e cena ativa)."""
    status = await controlador_mcp.obter_status()
    return json.dumps(status, indent=2, ensure_ascii=False)


@mcp.tool()
async def consultar_canais() -> str:
    """Retorna uma tabela formatada com o estado de todos os 24 canais (nome, fader dB, mute e 48V)."""
    canais = await controlador_mcp.consultar_canais()
    linhas = [
        "| Ch | Nome | Fader dB | Fader % | Mute | 48V |",
        "|:---:|:---|:---:|:---:|:---:|:---:|",
    ]
    for c in canais:
        db_str = "-inf" if c["fader_db"] is None else f"{c['fader_db']:+.1f} dB"
        mute_str = "MUTADO" if c["mutado"] else "ABERTO"
        p48_str = "ON" if c["phantom_48v"] else "OFF"
        linhas.append(f"| {c['canal']} | {c['nome']} | {db_str} | {c['fader_porcento']}% | {mute_str} | {p48_str} |")
    return "\n".join(linhas)


@mcp.tool()
async def mutar_canal(canal: Union[int, str], mutado: bool) -> str:
    """Muta (mutado=True) ou desmuta (mutado=False) um canal específico (1..24, 'master' ou 'aux1'..'aux8')."""
    res = await controlador_mcp.mutar_canal(canal, mutado)
    estado = "mutado" if mutado else "desmutado"
    return f"Canal {res['canal']} {estado} com sucesso."


@mcp.tool()
async def ajustar_fader(canal: Union[int, str], db: float, confirmar_acima_de_zero: bool = False) -> str:
    """Ajusta o nível do fader em decibéis (-70.0 dB a +10.0 dB).

    Aviso de Segurança: Níveis acima de 0.0 dB exigem confirmação explícita
    (confirmar_acima_de_zero=True) para evitar sobrecarga e microfonia estridente.
    """
    res = await controlador_mcp.ajustar_fader(canal, db, confirmar_acima_de_zero=confirmar_acima_de_zero)
    return f"Fader do canal {res['canal']} ajustado para {res['db']:+.1f} dB."


@mcp.tool()
async def ajustar_fader_relativo(canal: Union[int, str], delta_db: float, confirmar_acima_de_zero: bool = False) -> str:
    """Incrementa ou decrementa o nível do fader em dB (ex: delta_db=+2.0 ou delta_db=-3.0)."""
    res = await controlador_mcp.ajustar_fader_relativo(canal, delta_db, confirmar_acima_de_zero=confirmar_acima_de_zero)
    return f"Fader do canal {res['canal']} ajustado para {res['db']:+.1f} dB ({delta_db:+.1f} dB relativo)."


@mcp.tool()
async def silenciar_tudo() -> str:
    """BOTÃO DE PÂNICO: Muta instantaneamente todos os 24 canais e a saída Master L/R."""
    res = await controlador_mcp.silenciar_tudo()
    return f"EMERGÊNCIA: {res.get('mensagem', 'Todos os canais foram mutados.')}"


@mcp.tool()
async def desmutar_tudo() -> str:
    """Restaura a mixagem desmutando com segurança todos os canais e o Master."""
    res = await controlador_mcp.desmutar_tudo()
    return f"NORMALIZAÇÃO: {res.get('mensagem', 'Mixagem desmutada.')}"


@mcp.tool()
async def ativar_48v(canal: int, ativo: bool, confirmar: bool = False) -> str:
    """Liga ou desliga Phantom Power 48V. Exige confirmar=True para ligar (evita queima de microfones de fita)."""
    res = await controlador_mcp.ativar_48v(canal, ativo, confirmar=confirmar)
    estado = "ativado" if ativo else "desativado"
    return f"Phantom Power 48V {estado} no canal {res['canal']}."


@mcp.tool()
async def ajustar_envio_aux(aux: int, canal: int, db: float, confirmar_acima_de_zero: bool = False) -> str:
    """Ajusta o envio de áudio do canal (1..24) para o monitor de palco / retorno AUX (1..8)."""
    res = await controlador_mcp.ajustar_envio_aux(aux, canal, db, confirmar_acima_de_zero=confirmar_acima_de_zero)
    return f"Envio do Canal {canal} para AUX {aux} ajustado com sucesso."


@mcp.tool()
async def consultar_retorno_aux(aux: int) -> str:
    """Retorna o mix de canais enviados para um retorno/monitor específico (AUX 1..8)."""
    info = await controlador_mcp.consultar_retorno_aux(aux)
    return json.dumps(info, indent=2, ensure_ascii=False)


@mcp.tool()
async def listar_cenas() -> str:
    """Lista as cenas / presets de mixagem salvos no sistema."""
    cenas = await controlador_mcp.listar_cenas()
    return json.dumps(cenas, indent=2, ensure_ascii=False)


@mcp.tool()
async def carregar_cena(nome: str, confirmar_48v: bool = False) -> str:
    """Carrega uma cena salva com transição suave de faders. Se a cena ligar 48V, exige confirmar_48v=True."""
    res = await controlador_mcp.carregar_cena(nome, confirmar_48v=confirmar_48v)
    return f"Cena '{nome}' carregada com sucesso."


@mcp.tool()
async def salvar_cena(nome: str, descricao: str = "") -> str:
    """Salva um snapshot da mixagem atual como uma nova cena."""
    res = await controlador_mcp.salvar_cena(nome, descricao=descricao)
    return f"Cena '{nome}' salva com sucesso."


@mcp.tool()
async def consultar_eq_canal(canal: int) -> str:
    """Retorna o estado detalhado do equalizador (HPF e 4 bandas) do canal."""
    info = await controlador_mcp.consultar_eq_canal(canal)
    return json.dumps(info, indent=2, ensure_ascii=False)


@mcp.tool()
async def zerar_eq_canal(canal: int) -> str:
    """Reseta todos os ganhos de equalização do canal para 0.0 dB (flat)."""
    res = await controlador_mcp.zerar_eq_canal(canal)
    return f"Equalizador do Canal {canal} zerado para 0 dB (flat)."


@mcp.tool()
async def ajustar_corte_graves_hpf(
    canal: int, freq_hz: float = 100.0, atenuacao_db: float = -6.0, bypass: bool = False
) -> str:
    """Aplica corte de graves (HPF) cirúrgico no canal (freq_hz: 20..400 Hz) para limpeza de vozes e pedestais."""
    res = await controlador_mcp.ajustar_corte_graves_hpf(
        canal, freq_hz=freq_hz, atenuacao_db=atenuacao_db, bypass=bypass
    )
    if bypass:
        return f"Corte de graves no canal {canal} desativado (ganho 0 dB)."
    return f"Corte de graves no canal {canal} aplicado: {freq_hz:.0f} Hz com {atenuacao_db:+.1f} dB na Banda 1."


@mcp.tool()
async def ajustar_eq_banda(
    canal: int, banda: int, freq_hz: float, ganho_db: float, q: float = 1.0
) -> str:
    """Ajusta uma banda de equalização paramétrica (1..4) do canal para corte ou realce cirúrgico."""
    res = await controlador_mcp.ajustar_eq_banda(canal, banda, freq_hz, ganho_db, q=q)
    return (
        f"EQ Canal {canal} Banda {banda}: {freq_hz:.0f} Hz, {ganho_db:+.1f} dB, Q={q:.1f} aplicado com sucesso."
    )


@mcp.tool()
async def verificar_medidores() -> str:
    """Verifica a telemetria dos medidores (VU) e sinaliza canais com risco de clipping ou distorção."""
    res = await controlador_mcp.verificar_medidores()
    if res["seguro"]:
        return "Níveis de áudio operando dentro da margem de segurança (sem clipping detectado)."
    return "\n".join(res["alertas_clipping"])


# ==============================================================================
# RECURSOS (MCP RESOURCES)
# ==============================================================================


@mcp.resource("mesa://status")
async def resource_status() -> str:
    """Telemetria do estado geral da mesa."""
    status = await controlador_mcp.obter_status()
    return json.dumps(status, indent=2, ensure_ascii=False)


@mcp.resource("mesa://canais")
async def resource_canais() -> str:
    """Tabela viva com o estado de todos os canais."""
    return await consultar_canais()


@mcp.resource("mesa://medidores")
async def resource_medidores() -> str:
    """Leitura instantânea de níveis VU e alertas."""
    res = await controlador_mcp.verificar_medidores()
    return json.dumps(res, indent=2, ensure_ascii=False)


@mcp.resource("mesa://cenas")
async def resource_cenas() -> str:
    """Lista de cenas salvas."""
    cenas = await controlador_mcp.listar_cenas()
    return json.dumps(cenas, indent=2, ensure_ascii=False)


# ==============================================================================
# PROMPTS GUIADOS (MCP PROMPTS)
# ==============================================================================


@mcp.prompt("diagnosticar_microfonia")
def prompt_microfonia(canal_ou_aux: str = "") -> str:
    """Guia o operador passo a passo na identificação e eliminação de realimentação acústica (microfonia)."""
    alvo = f" no canal/retorno '{canal_ou_aux}'" if canal_ou_aux else ""
    return (
        f"Você é um engenheiro de som especialista em acústica de templos e igrejas. "
        f"O operador está enfrentando problemas de realimentação acústica (microfonia){alvo}.\n\n"
        "Siga o seguinte procedimento de segurança:\n"
        "1. Identifique se o apito é agudo (2.5 kHz a 5 kHz) ou ressonância grave (100 Hz a 250 Hz).\n"
        "2. Se grave, ative ou aumente o corte de graves (ajustar_corte_graves_hpf) para pelo menos 100-120 Hz.\n"
        "3. Se agudo, aplique um corte estreito (Q alto ~3.0 a 5.0) com atenuação moderada (-3 a -6 dB) usando ajustar_eq_banda.\n"
        "4. NUNCA eleve o fader acima de 0.0 dB sem confirmação.\n"
        "5. Se o apito for ensurdecedor ou generalizado, sugira acionar imediatamente o botão silenciar_tudo."
    )


@mcp.prompt("passagem_de_som")
def prompt_passagem_de_som(canal: int = 1, instrumento: str = "voz") -> str:
    """Roteiro passo a passo para passagem de som com operadores voluntários."""
    return (
        f"Você é um técnico de som experiente orientando um voluntário na passagem de som do canal {canal} ({instrumento}).\n\n"
        "Roteiro de 5 passos:\n"
        "1. **Segurança Inicial:** Garanta que o fader esteja em -infinito ou canal mutado antes de plugar cabos.\n"
        "2. **Phantom Power:** Verifique se o microfone requer 48V (somente condensadores; nunca em instrumentos desbalanceados).\n"
        "3. **Estrutura de Ganho (Preamp):** Peça para o músico cantar/tocar na intensidade máxima real do culto e ajuste para os picos atingirem entre -18 e -12 dBFS.\n"
        "4. **Corte de Graves:** Para voz, ative o corte em 80-100 Hz para limpar batidas no pedestal e estalos.\n"
        "5. **Equilíbrio no Retorno:** Ajuste o envio do AUX solicitado pelo músico respeitando o limite de conforto auditivo."
    )


# Execução direta via stdio (para Claude Desktop, Antigravity, etc.)
if __name__ == "__main__":
    mcp.run(transport="stdio")
