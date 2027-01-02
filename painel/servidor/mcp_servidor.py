"""Servidor MCP (Model Context Protocol) para controle seguro da Mesa Digital Duonn AXIOS 24S por IA.

Arquitetura e Salvaguardas Rígidas:
1. Comunicação Exclusivamente via API HTTP local (http://127.0.0.1:8000/api):
   - Não abre conexão direta com a mesa física (evitando conflito de múltiplos clientes no hardware).
   - Se o painel local não estiver respondendo, falha com clareza.
2. Autenticação Segura:
   - Utiliza token próprio via variável de ambiente MESA_API_TOKEN ou MESA_MCP_TOKEN.
   - Não lê PINs em texto puro de arquivos locais.
3. Telemetria e Leituras 100% Reais:
   - Todas as consultas leem o estado real e medidores expostos pela API.
   - Nenhum valor fictício ou mock em memória é reportado à IA.
4. Travas Estritas Sem Override (Segurança Física e Acústica):
   - Teto Inviolável de 0.0 dB: A IA NUNCA ajusta faders acima de 0.0 dB (ganho unitário), seja em canais, master ou retornos AUX.
   - Proibição Absoluta de Ligar 48V: A IA NUNCA liga Phantom Power 48V. O acionamento de 48V e ganhos acima de 0.0 dB
     devem ser feitos exclusivamente por uma pessoa diretamente no painel físico ou web. A IA pode apenas desligar o 48V.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any, Dict, List, Optional, Union

import httpx
from mcp.server.fastmcp import FastMCP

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


class ClienteAPIMesaMCP:
    """Cliente HTTP dedicado para comunicação do MCP com a API local da mesa."""

    def __init__(self, api_url: Optional[str] = None, token: Optional[str] = None):
        url_padrao = os.getenv("MESA_API_URL", "http://127.0.0.1:8000/api")
        self.api_url = (api_url or url_padrao).rstrip("/")
        self.token = token or os.getenv("MESA_API_TOKEN") or os.getenv("MESA_MCP_TOKEN")

    def _headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        return headers

    async def _requisicao(self, metodo: str, caminho: str, **kwargs) -> Any:
        """Executa requisição HTTP contra a API com tratamento de erros robusto."""
        url = f"{self.api_url}{caminho}"
        headers = {**self._headers(), **kwargs.pop("headers", {})}
        timeout = kwargs.pop("timeout", 4.0)

        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.request(metodo, url, headers=headers, **kwargs)
        except httpx.ConnectError:
            raise RuntimeError(
                f"ERRO DE CONEXÃO: O servidor do painel da mesa não está respondendo em {self.api_url}. "
                "Inicie o aplicativo Mesa Digital (ou o servidor FastAPI local) antes de enviar comandos MCP."
            )
        except httpx.TimeoutException:
            raise TimeoutError(f"Tempo esgotado ao aguardar resposta da API da mesa ({url}).")
        except Exception as e:
            raise RuntimeError(f"Falha na comunicação com a API da mesa: {e}")

        if resp.status_code == 401:
            raise PermissionError(
                "Autenticação necessária: token não fornecido ou inválido. "
                "Defina a variável de ambiente MESA_API_TOKEN com uma chave de sessão autorizada."
            )
        elif resp.status_code == 403:
            detalhe = resp.json().get("detail", "Permissão negada.") if resp.headers.get("content-type") == "application/json" else resp.text
            raise PermissionError(f"Acesso negado: {detalhe}")
        elif resp.status_code >= 400:
            detalhe = resp.text
            try:
                dados = resp.json()
                detalhe = dados.get("detail", dados.get("mensagem", detalhe))
            except Exception:
                pass
            raise ValueError(f"A API da mesa rejeitou o comando (HTTP {resp.status_code}): {detalhe}")

        return resp.json()

    # Operações da API

    async def obter_status(self) -> Dict[str, Any]:
        return await self._requisicao("GET", "/info")

    async def consultar_canais(self) -> List[Dict[str, Any]]:
        dados_estado = await self._requisicao("GET", "/estado")
        estado_map = dados_estado.get("estado", {})
        nomes_map = dados_estado.get("nomes", {})

        canais: List[Dict[str, Any]] = []
        for ch in range(1, TOTAL_CANAIS + 1):
            id_fader = obter_id(ch, "fader")
            val_fader = estado_map.get(str(id_fader), 0)
            id_mute = obter_id(ch, "mute")
            mutado = (estado_map.get(str(id_mute), 1) == 0)
            id_48v = obter_id(ch, "48v")
            v48 = (estado_map.get(str(id_48v), 0) == 1)

            db = fader_para_db(val_fader)
            pct = round(fader_para_porcentagem(val_fader))
            nome = nomes_map.get(str(ch), f"Canal {ch}")

            canais.append({
                "canal": ch,
                "nome": nome,
                "fader_db": db,
                "fader_pct": pct,
                "fader_porcento": pct,
                "mutado": mutado,
                "48v": v48,
                "phantom_48v": v48,
            })

        # Adiciona Master L/R
        val_master = estado_map.get(str(ID_MASTER_FADER_L), 0)
        master_mutado = (estado_map.get(str(ID_MASTER_MUTE_L), 1) == 0)
        canais.append({
            "canal": "master",
            "nome": f"Master L/R ({nomes_map['master']})" if nomes_map.get("master") else "Master L/R",
            "fader_db": fader_para_db(val_master),
            "fader_pct": round(fader_para_porcentagem(val_master)),
            "fader_porcento": round(fader_para_porcentagem(val_master)),
            "mutado": master_mutado,
            "48v": False,
            "phantom_48v": False,
        })

        return canais

    async def definir_parametro(self, id_param: int, valor: int) -> Dict[str, Any]:
        validar_parametro(id_param, valor)
        return await self._requisicao("POST", "/definir", json={"id": id_param, "valor": valor})

    async def mutar_canal(self, canal: Union[int, str], mutado: bool) -> Dict[str, Any]:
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
                raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
            id_mute = obter_id(canal, "mute")
            await self.definir_parametro(id_mute, val_mute)
            return {"sucesso": True, "canal": canal, "mutado": mutado}

        raise ValueError(f"Canal inválido '{canal}'. Use 1..24, 'master' ou 'aux1'..'aux8'.")

    async def ajustar_fader(self, canal: Union[int, str], db: float) -> Dict[str, Any]:
        # Salvaguarda rígida: Teto de 0.0 dB sem override para a IA
        if db > 0.0:
            raise ValueError(
                f"OPERAÇÃO BLOQUEADA (TETO DE 0.0 dB): Faders acima de 0.0 dB são estritamente "
                f"proibidos via IA/MCP ({db:+.1f} dB solicitado). Para evitar microfonia estridente "
                f"e danos acústicos no templo, níveis de ganho acima de 0.0 dB devem ser ajustados "
                f"exclusivamente por um operador humano diretamente no painel."
            )

        valor_fader = 0 if db < FADER_MIN_DB else db_para_fader(db)

        if isinstance(canal, str):
            c_norm = canal.strip().lower()
            if c_norm in ("main", "master"):
                await self.definir_parametro(ID_MASTER_FADER_L, valor_fader)
                await self.definir_parametro(ID_MASTER_FADER_R, valor_fader)
                return {"sucesso": True, "canal": "master", "db": db}
            elif c_norm.startswith("aux") and c_norm[3:].isdigit():
                k = int(c_norm[3:])
                if 1 <= k <= NUM_AUX:
                    id_fader = BASE_AUX_MASTER_FADER + (k - 1) * PASSO_AUX_MASTER
                    await self.definir_parametro(id_fader, valor_fader)
                    return {"sucesso": True, "canal": f"aux{k}", "db": db}
            elif c_norm.isdigit():
                canal = int(c_norm)

        if isinstance(canal, int):
            if not (1 <= canal <= TOTAL_CANAIS):
                raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
            id_fader = obter_id(canal, "fader")
            await self.definir_parametro(id_fader, valor_fader)
            return {"sucesso": True, "canal": canal, "db": db}

        raise ValueError(f"Canal inválido '{canal}'. Use 1..24, 'master' ou 'aux1'..'aux8'.")

    async def ajustar_fader_relativo(self, canal: Union[int, str], delta_db: float) -> Dict[str, Any]:
        # Lê nível REAL atual via API
        canais = await self.consultar_canais()
        db_atual = FADER_MIN_DB
        if isinstance(canal, int) or (isinstance(canal, str) and canal.isdigit()):
            ch_num = int(canal)
            for c in canais:
                if c.get("canal") == ch_num:
                    db_atual = c.get("fader_db") or FADER_MIN_DB
                    break
        elif isinstance(canal, str) and canal.lower() in ("main", "master"):
            for c in canais:
                if str(c.get("canal")).lower() in ("main", "master"):
                    db_atual = c.get("fader_db") or FADER_MIN_DB
                    break

        novo_db = round(db_atual + delta_db, 1)
        if novo_db > 0.0:
            raise ValueError(
                f"OPERAÇÃO BLOQUEADA (TETO DE 0.0 dB): O ajuste relativo de {delta_db:+.1f} dB "
                f"faria o fader atingir {novo_db:+.1f} dB (acima de 0.0 dB). A IA não tem permissão "
                f"para ultrapassar 0.0 dB. Ajuste manualmente no painel se necessário."
            )
        novo_db = max(FADER_MIN_DB, min(0.0, novo_db))

        res = await self.ajustar_fader(canal, novo_db)
        res["db_anterior"] = db_atual
        res["db_novo"] = novo_db
        return res

    async def silenciar_tudo(self) -> Dict[str, Any]:
        return await self._requisicao("POST", "/silenciar-tudo")

    async def desmutar_tudo(self) -> Dict[str, Any]:
        return await self._requisicao("POST", "/desmutar-tudo")

    async def ativar_48v(self, canal: int, ativo: bool) -> Dict[str, Any]:
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")

        # Proibição Absoluta: A IA NUNCA pode ligar 48V
        if ativo:
            raise ValueError(
                f"OPERAÇÃO BLOQUEADA (PHANTOM POWER 48V): A IA é estritamente proibida de ligar o 48V "
                f"no canal {canal} para evitar danos irreversíveis a microfones de fita e instrumentos desbalanceados. "
                f"O 48V deve ser ligado exclusivamente por uma pessoa através do painel físico ou web."
            )

        # Desligar 48V é permitido por ser uma medida de proteção/segurança
        return await self._requisicao(
            "POST", "/canal/48v", json={"canal": canal, "ligar": False, "confirmacao": True}
        )

    async def ajustar_envio_aux(self, aux: int, canal: int, db: float) -> Dict[str, Any]:
        if not (1 <= aux <= NUM_AUX):
            raise ValueError(f"Auxiliar AUX {aux} inválido (1..{NUM_AUX}).")
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")

        if db > 0.0:
            raise ValueError(
                f"OPERAÇÃO BLOQUEADA (TETO DE 0.0 dB EM RETORNO AUX {aux}): O envio do canal {canal} para {db:+.1f} dB "
                f"ultrapassa o limite seguro de 0.0 dB. Para proteger a audição dos músicos e evitar realimentação "
                f"no palco, envios acima de 0 dB só podem ser feitos por um operador humano no painel."
            )

        valor_envio = 0 if db < FADER_MIN_DB else min(1200, db_para_fader(db))
        id_aux = obter_id(canal, f"aux{aux}")
        return await self.definir_parametro(id_aux, valor_envio)

    async def consultar_retorno_aux(self, aux: int) -> Dict[str, Any]:
        if not (1 <= aux <= NUM_AUX):
            raise ValueError(f"Auxiliar AUX {aux} inválido (1..{NUM_AUX}).")
        estado_resp = await self._requisicao("GET", "/estado")
        valores = estado_resp.get("estado", {})
        nomes_map = estado_resp.get("nomes", {})

        id_master = BASE_AUX_MASTER_FADER + (aux - 1) * PASSO_AUX_MASTER
        id_mute = 1678 + (aux - 1) * PASSO_AUX_MASTER

        val_master = valores.get(str(id_master), valores.get(id_master, 0))
        val_mute = valores.get(str(id_mute), valores.get(id_mute, MUTE_ABERTO))

        envios = []
        for ch in range(1, TOTAL_CANAIS + 1):
            id_envio = obter_id(ch, f"aux{aux}")
            val = valores.get(str(id_envio), valores.get(id_envio, 0))
            if val > 0:
                envios.append({
                    "canal": ch,
                    "nome": nomes_map.get(str(ch), f"Canal {ch}"),
                    "db": fader_para_db(val),
                    "porcentagem": fader_para_porcentagem(val),
                })

        return {
            "aux": aux,
            "nome": nomes_map.get(f"aux{aux}") or f"AUX {aux}",
            "master_db": fader_para_db(val_master),
            "master_mutado": (val_mute == MUTE_MUTADO),
            "canais_ativos": envios,
        }

    async def listar_cenas(self) -> List[Dict[str, Any]]:
        return await self._requisicao("GET", "/cenas")

    async def carregar_cena(self, nome: str) -> Dict[str, Any]:
        try:
            return await self._requisicao(
                "POST", f"/cenas/{nome}/carregar", json={"confirmar_48v": False}, timeout=10.0
            )
        except ValueError as e:
            msg = str(e)
            if "409" in msg or "48" in msg:
                raise ValueError(
                    f"OPERAÇÃO BLOQUEADA: A cena '{nome}' necessita ativar o Phantom Power 48V. "
                    f"A IA não tem permissão para ligar 48V por segurança de hardware. "
                    f"Um operador humano deve carregar esta cena diretamente pelo painel."
                ) from e
            raise

    async def salvar_cena(self, nome: str, descricao: str = "") -> Dict[str, Any]:
        return await self._requisicao("POST", "/cenas", json={"nome": nome, "meta": descricao})

    async def consultar_eq_canal(self, canal: int) -> Dict[str, Any]:
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        return await self._requisicao("GET", f"/canal/{canal}/eq")

    async def zerar_eq_canal(self, canal: int) -> Dict[str, Any]:
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        return await self._requisicao("POST", f"/canal/{canal}/eq/zerar-ganhos")

    async def ajustar_corte_graves_hpf(
        self, canal: int, freq_hz: float = 100.0, atenuacao_db: float = -6.0, bypass: bool = False
    ) -> Dict[str, Any]:
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        freq_hz = max(20.0, min(400.0, freq_hz))
        ganho = 0.0 if bypass else max(-12.0, min(0.0, atenuacao_db))
        return await self.ajustar_eq_banda(canal, banda=1, freq_hz=freq_hz, ganho_db=ganho, q=1.0)

    async def ajustar_eq_banda(
        self, canal: int, banda: int, freq_hz: float, ganho_db: float, q: float = 1.0
    ) -> Dict[str, Any]:
        if not (1 <= canal <= TOTAL_CANAIS):
            raise ValueError(f"Canal {canal} inválido (1..{TOTAL_CANAIS}).")
        if not (1 <= banda <= NUM_BANDAS_EQ_CANAL):
            raise ValueError(f"Banda {banda} inválida (1..{NUM_BANDAS_EQ_CANAL}).")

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
        info = await self.obter_status()
        if not info.get("conectado") and not info.get("modo_demo"):
            return {
                "medidores": {},
                "alertas_clipping": ["AVISO: Mesa física desconectada — telemetria de áudio indisponível."],
                "seguro": False,
            }

        estado_resp = await self._requisicao("GET", "/estado")
        medidores = estado_resp.get("medidores", {})
        alertas = []
        for ch in range(1, TOTAL_CANAIS + 1):
            nivel = medidores.get(f"ch{ch}", 0.0)
            if nivel > 0.90:
                alertas.append(f"ALERTA: Canal {ch} próximo do clipping (nível={nivel*100:.0f}%).")

        return {
            "medidores": medidores,
            "alertas_clipping": alertas,
            "seguro": len(alertas) == 0,
        }


# Instância global do cliente e do servidor MCP
cliente_api_mcp = ClienteAPIMesaMCP()
mcp = FastMCP(
    "MesaDigitalAXIOS24S",
    instructions=(
        "Servidor MCP oficial para controle seguro da mesa digital de som Duonn AXIOS 24S. "
        "Opera exclusivamente conectado à API local do painel e exige autorização humana para comandos críticos."
    ),
)


# ==============================================================================
# FERRAMENTAS MCP (TOOLS)
# ==============================================================================


@mcp.tool()
async def obter_status_mesa() -> str:
    """Retorna o status operacional atual da mesa de som lido diretamente da API."""
    status = await cliente_api_mcp.obter_status()
    return json.dumps(status, indent=2, ensure_ascii=False)


@mcp.tool()
async def consultar_canais() -> str:
    """Retorna uma tabela formatada com o estado real de todos os 24 canais (nome, fader dB, mute e 48V)."""
    canais = await cliente_api_mcp.consultar_canais()
    linhas = [
        "| Ch | Nome | Fader dB | Fader % | Mute | 48V |",
        "|:---:|:---|:---:|:---:|:---:|:---:|",
    ]
    for c in canais:
        db_str = "-inf" if c.get("fader_db") is None else f"{c['fader_db']:+.1f} dB"
        mute_str = "MUTADO" if c.get("mutado") else "ABERTO"
        p48_str = "ON" if c.get("phantom_48v") else "OFF"
        linhas.append(f"| {c['canal']} | {c.get('nome', '')} | {db_str} | {c.get('fader_porcento', 0)}% | {mute_str} | {p48_str} |")
    return "\n".join(linhas)


@mcp.tool()
async def mutar_canal(canal: Union[int, str], mutado: bool) -> str:
    """Muta (mutado=True) ou desmuta (mutado=False) um canal específico (1..24, 'master' ou 'aux1'..'aux8')."""
    res = await cliente_api_mcp.mutar_canal(canal, mutado)
    estado = "mutado" if mutado else "desmutado"
    return f"Canal {res['canal']} {estado} com sucesso."


@mcp.tool()
async def ajustar_fader(canal: Union[int, str], db: float) -> str:
    """Ajusta o fader em decibéis (-70.0 dB a 0.0 dB).

    Trava de Segurança: Valores acima de 0.0 dB são estritamente bloqueados para a IA e devem ser ajustados no painel.
    """
    res = await cliente_api_mcp.ajustar_fader(canal, db)
    return f"Fader do canal {res['canal']} ajustado para {res['db']:+.1f} dB."


@mcp.tool()
async def ajustar_fader_relativo(canal: Union[int, str], delta_db: float) -> str:
    """Incrementa ou decrementa o nível real do fader em dB (limitado ao teto seguro de 0.0 dB)."""
    res = await cliente_api_mcp.ajustar_fader_relativo(canal, delta_db)
    return (
        f"Fader do canal {res['canal']} alterado de {res['db_anterior']:+.1f} dB "
        f"para {res['db_novo']:+.1f} dB ({delta_db:+.1f} dB)."
    )
    return (
        f"Fader do canal {res['canal']} alterado de {res['db_anterior']:+.1f} dB "
        f"para {res['db_novo']:+.1f} dB ({delta_db:+.1f} dB)."
    )


@mcp.tool()
async def silenciar_tudo() -> str:
    """BOTÃO DE PÂNICO REAL: Muta instantaneamente todos os canais e o Master através da API da mesa."""
    res = await cliente_api_mcp.silenciar_tudo()
    return f"EMERGÊNCIA EXECUTADA: {res.get('mensagem', 'Todos os canais foram mutados.')}"


@mcp.tool()
async def desmutar_tudo() -> str:
    """Restaura a mixagem desmutando todos os canais e o Master através da API."""
    res = await cliente_api_mcp.desmutar_tudo()
    return f"NORMALIZAÇÃO EXECUTADA: {res.get('mensagem', 'Mixagem desmutada.')}"


@mcp.tool()
async def ativar_48v(canal: int, ativo: bool) -> str:
    """Desativa Phantom Power 48V (ativo=False).

    Trava de Segurança: Ligar 48V (ativo=True) é terminantemente proibido para a IA e deve ser feito no painel.
    """
    res = await cliente_api_mcp.ativar_48v(canal, ativo)
    estado = "ativado" if ativo else "desativado"
    return f"Phantom Power 48V {estado} no canal {res['canal']} via sequência segura."


@mcp.tool()
async def ajustar_envio_aux(aux: int, canal: int, db: float) -> str:
    """Ajusta o envio de áudio do canal (1..24) para o retorno/monitor AUX (1..8), até o limite de 0.0 dB."""
    await cliente_api_mcp.ajustar_envio_aux(aux, canal, db)
    return f"Envio do Canal {canal} para AUX {aux} ajustado para {db:+.1f} dB."


@mcp.tool()
async def consultar_retorno_aux(aux: int) -> str:
    """Retorna os níveis reais de envio para um retorno específico (AUX 1..8)."""
    info = await cliente_api_mcp.consultar_retorno_aux(aux)
    return json.dumps(info, indent=2, ensure_ascii=False)


@mcp.tool()
async def listar_cenas() -> str:
    """Lista as cenas salvas na API do sistema."""
    cenas = await cliente_api_mcp.listar_cenas()
    return json.dumps(cenas, indent=2, ensure_ascii=False)


@mcp.tool()
async def carregar_cena(nome: str) -> str:
    """Carrega uma cena salva com transição suave de faders gerenciada pelo backend.

    Trava de Segurança: A IA nunca confirma acionamento de 48V. Se a cena exigir 48V,
    ela deve ser carregada diretamente pelo operador humano através do painel.
    """
    await cliente_api_mcp.carregar_cena(nome)
    return f"Cena '{nome}' carregada com sucesso."


@mcp.tool()
async def salvar_cena(nome: str, descricao: str = "") -> str:
    """Grava o snapshot do estado REAL atual da mesa como uma nova cena."""
    await cliente_api_mcp.salvar_cena(nome, descricao=descricao)
    return f"Cena '{nome}' salva com sucesso através da API."


@mcp.tool()
async def consultar_eq_canal(canal: int) -> str:
    """Retorna a configuração real do equalizador (HPF e 4 bandas) do canal."""
    info = await cliente_api_mcp.consultar_eq_canal(canal)
    return json.dumps(info, indent=2, ensure_ascii=False)


@mcp.tool()
async def zerar_eq_canal(canal: int) -> str:
    """Reseta todos os ganhos de equalização do canal para 0.0 dB (flat)."""
    await cliente_api_mcp.zerar_eq_canal(canal)
    return f"Equalizador do Canal {canal} zerado para 0 dB flat."


@mcp.tool()
async def ajustar_corte_graves_hpf(
    canal: int, freq_hz: float = 100.0, atenuacao_db: float = -6.0, bypass: bool = False
) -> str:
    """Aplica corte de graves cirúrgico na Banda 1 do canal (20..400 Hz)."""
    await cliente_api_mcp.ajustar_corte_graves_hpf(
        canal, freq_hz=freq_hz, atenuacao_db=atenuacao_db, bypass=bypass
    )
    if bypass:
        return f"Corte de graves no canal {canal} desativado."
    return f"Corte de graves no canal {canal} aplicado: {freq_hz:.0f} Hz com {atenuacao_db:+.1f} dB."


@mcp.tool()
async def ajustar_eq_banda(
    canal: int, banda: int, freq_hz: float, ganho_db: float, q: float = 1.0
) -> str:
    """Ajusta uma banda de equalização paramétrica (1..4) do canal."""
    res = await cliente_api_mcp.ajustar_eq_banda(canal, banda, freq_hz, ganho_db, q=q)
    return f"EQ Canal {canal} Banda {banda}: {freq_hz:.0f} Hz, {ganho_db:+.1f} dB, Q={q:.1f} aplicado."


@mcp.tool()
async def verificar_medidores() -> str:
    """Lê a telemetria real dos medidores da mesa e alerta sobre risco de clipping."""
    res = await cliente_api_mcp.verificar_medidores()
    if res.get("alertas_clipping"):
        return "\n".join(res["alertas_clipping"])
    return "Níveis de áudio operando dentro da margem de segurança (sem clipping detectado)."


# ==============================================================================
# RECURSOS (MCP RESOURCES)
# ==============================================================================


@mcp.resource("mesa://status")
async def resource_status() -> str:
    return await obter_status_mesa()


@mcp.resource("mesa://canais")
async def resource_canais() -> str:
    return await consultar_canais()


@mcp.resource("mesa://cenas")
async def resource_cenas() -> str:
    return await listar_cenas()


# ==============================================================================
# PROMPTS GUIADOS (MCP PROMPTS)
# ==============================================================================


@mcp.prompt("diagnosticar_microfonia")
def prompt_microfonia(canal_ou_aux: str = "") -> str:
    alvo = f" no canal/retorno '{canal_ou_aux}'" if canal_ou_aux else ""
    return (
        f"Você é um engenheiro de som especialista em áudio ao vivo e acústica em templos e igrejas. "
        f"O operador está enfrentando realimentação acústica (microfonia){alvo}.\n\n"
        "Procedimento seguro obrigatório:\n"
        "1. Nunca tente elevar faders acima de 0.0 dB.\n"
        "2. Se grave (100-250 Hz), aplique corte de graves (ajustar_corte_graves_hpf).\n"
        "3. Se agudo (2.5k a 5 kHz), aplique corte estreito (Q alto ~3.0 a 5.0) com ajustar_eq_banda.\n"
        "4. Em caso de microfonia incontrolável no sistema, recomende acionar silenciar_tudo."
    )


@mcp.prompt("passagem_de_som")
def prompt_passagem_de_som(canal: int = 1, instrumento: str = "voz") -> str:
    return (
        f"Você é um técnico de som experiente orientando um voluntário na passagem de som do canal {canal} ({instrumento}).\n\n"
        "Roteiro de 5 passos:\n"
        "1. Segurança: Mantenha o canal mutado antes de conectar instrumentos.\n"
        "2. Phantom Power: A IA não pode ligar 48V. Se for microfone condensador, peça para o operador ligar no painel físico/web.\n"
        "3. Estrutura de Ganho: Ajuste o pré-amplificador para picos entre -18 e -12 dBFS.\n"
        "4. Filtro Passa-Alta: Para voz, ative o corte em 80-100 Hz.\n"
        "5. Retorno: Ajuste os monitores dentro de níveis seguros de audição."
    )


if __name__ == "__main__":
    mcp.run(transport="stdio")
