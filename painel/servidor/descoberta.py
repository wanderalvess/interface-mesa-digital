"""Descoberta da mesa na rede, sem digitar IP.

Como procura (e por que é seguro para uma mesa de culto):
  1. Monta a lista de endereços: os conhecidos (cabo 192.168.1.1, Wi-Fi da mesa 172.14.45.1 e o
     endereço configurado) e a faixa /24 de cada placa de rede deste computador. Nada fora da
     rede local é olhado.
  2. Testa só se a porta de controle da mesa (8088) está aberta: uma conexão TCP que fecha na hora,
     igual ao "Testar conexão" que já existe. NÃO abre WebSocket, porque a mesa aceita um controle
     por vez e isso poderia derrubar o app original ou o próprio painel.
  3. Nos que têm a porta aberta, confirma que é a mesa pedindo a página dela por HTTP comum na
     porta 80 (a mesa serve o app dela ali, com o título "AXIOS24S"). Sem WebSocket. Qualquer título
     "AXIOS…" conta como mesa da Duonn e o título vira o modelo: a interface nova da Duonn (2027) se
     chama "AXIOS32", e um firmware novo da 24S pode trocar o título. Quem decide se o painel pode
     usar aquele modelo é a tela (o painel só conhece os IDs da 24S).
  4. O aparelho que o painel já está usando não é tocado: aparece como "conectada".

A mesa só é trocada quando a pessoa escolhe "Usar esta mesa" (rota que já existe).
"""

from __future__ import annotations

import asyncio
import ipaddress
import re
import socket
import time
from dataclasses import asdict, dataclass
from typing import Awaitable, Callable, Iterable, List, Optional, Sequence, Union

PORTA_MESA = 8088
PORTA_HTTP = 80
ASSINATURA_PAGINA = b"<title>axios24s</title>"  # o modelo que o painel conhece
_TITULO_DA_MESA = re.compile(rb"<title>\s*(axios[a-z0-9 _-]{0,16}?)\s*</title>", re.IGNORECASE)
ENDERECOS_CONHECIDOS = ("192.168.1.1", "172.14.45.1")  # cabo de rede e Wi-Fi da própria mesa

REDE_WIFI_DA_MESA = ipaddress.ip_network("172.14.45.0/24")  # a mesa cria este Wi-Fi (fora das faixas privadas)
MAX_PLACAS = 4  # faixas /24 de no máximo 4 placas de rede
MAX_ENDERECOS = 1024  # trava de segurança: nunca olha mais que isso numa busca
CONCORRENCIA = 128
TEMPO_TCP = 0.4  # s por endereço (rede local responde em milissegundos)
TEMPO_HTTP = 1.5
TEMPO_TOTAL = 20.0
BYTES_DA_PAGINA = 4096


@dataclass
class Achado:
    ip: str
    porta: int
    confirmada: bool  # a página do aparelho é a de uma mesa AXIOS (o modelo fica em `modelo`)
    conectada: bool  # é a mesa que o painel está usando agora
    configurada: bool  # é o endereço salvo no config.json
    tempo_ms: Optional[float]
    rotulo: str
    modelo: Optional[str] = None  # título da página da mesa, ex.: "AXIOS24S" ou "AXIOS32" (None se não leu)

    def para_dict(self) -> dict:
        return asdict(self)


# --- lista de endereços ------------------------------------------------------------------------

def ips_locais() -> List[str]:
    """IPv4 das placas de rede deste computador (sem 127.x e sem 169.254.x)."""
    achados: List[str] = []
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            achados.append(info[4][0])
    except OSError:
        pass
    # Placa da rota principal (mesmo que o nome do computador não resolva para ela).
    for destino in ("192.168.255.255", "10.255.255.255", "172.14.45.255"):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.2)
            s.connect((destino, 9))
            achados.append(s.getsockname()[0])
            s.close()
        except OSError:
            pass
    unicos: List[str] = []
    for ip in achados:
        try:
            a = ipaddress.ip_address(ip)
        except ValueError:
            continue
        if a.is_loopback or a.is_link_local or a.is_unspecified or ip in unicos:
            continue
        unicos.append(ip)
    return unicos


def rede_pode_ser_varrida(ip: str) -> bool:
    """Só faixas privadas (10.x, 172.16-31.x, 192.168.x) e o Wi-Fi da própria mesa.

    Uma placa com endereço público (ex.: VPN como Radmin 26.x.x.x) dá acesso a computadores de
    outras pessoas: essas faixas nunca são varridas.
    """
    try:
        a = ipaddress.IPv4Address(ip)
    except ValueError:
        return False
    return a.is_private and not a.is_loopback and not a.is_link_local or a in REDE_WIFI_DA_MESA


def redes_varridas(ips_das_placas: Iterable[str]) -> List[str]:
    """As faixas /24 que a busca vai olhar (para mostrar na tela e explicar quando não acha nada)."""
    redes: List[str] = []
    for ip in ips_das_placas:
        if rede_pode_ser_varrida(ip) and len(redes) < MAX_PLACAS:
            r = str(ipaddress.ip_network(f"{ip}/24", strict=False))
            if r not in redes:
                redes.append(r)
    return redes


def montar_lista(ips_das_placas: Iterable[str], conhecidos: Iterable[str] = ()) -> List[str]:
    """Endereços a olhar: os conhecidos primeiro, depois a faixa /24 de cada placa privada (sem o próprio IP)."""
    lista: List[str] = []
    vistos = set()

    def add(ip: str) -> None:
        if ip not in vistos and len(lista) < MAX_ENDERECOS:
            vistos.add(ip)
            lista.append(ip)

    for ip in conhecidos:
        try:
            ipaddress.IPv4Address(ip)
        except ValueError:
            continue
        add(ip)
    proprios = set(ips_das_placas)
    placas = [ip for ip in ips_das_placas if rede_pode_ser_varrida(ip)]
    for ip in placas[:MAX_PLACAS]:
        try:
            rede = ipaddress.ip_network(f"{ip}/24", strict=False)
        except ValueError:
            continue
        for h in rede.hosts():
            if str(h) not in proprios:
                add(str(h))
    return lista


# --- sondas ------------------------------------------------------------------------------------

async def porta_aberta(ip: str, porta: int, tempo: float = TEMPO_TCP) -> Optional[float]:
    """Tempo de resposta em ms se a porta aceitou a conexão; None se não. Fecha na hora."""
    t0 = time.perf_counter()
    try:
        _, escritor = await asyncio.wait_for(asyncio.open_connection(ip, porta), tempo)
    except (OSError, asyncio.TimeoutError):
        return None
    escritor.close()
    try:
        await escritor.wait_closed()
    except OSError:
        pass
    return round((time.perf_counter() - t0) * 1000.0, 1)


def modelo_no_titulo(corpo: bytes) -> Optional[str]:
    """O título "AXIOS…" da página, em maiúsculas ("AXIOS24S", "AXIOS32"); None se não é a página de uma mesa."""
    m = _TITULO_DA_MESA.search(corpo)
    return m.group(1).decode("ascii", "replace").strip().upper() if m else None


async def modelo_da_pagina(ip: str, porta_http: int = PORTA_HTTP, tempo: float = TEMPO_HTTP) -> Optional[str]:
    """Pede a página inicial por HTTP comum e devolve o modelo do título (ou None). Nunca abre WebSocket."""

    async def pedir() -> bytes:
        leitor, escritor = await asyncio.open_connection(ip, porta_http)
        try:
            escritor.write(f"GET / HTTP/1.1\r\nHost: {ip}\r\nUser-Agent: painel-mesa\r\nConnection: close\r\n\r\n".encode())
            await escritor.drain()
            return await leitor.read(BYTES_DA_PAGINA)
        finally:
            escritor.close()

    try:
        corpo = await asyncio.wait_for(pedir(), tempo)
    except (OSError, asyncio.TimeoutError):
        return None
    return modelo_no_titulo(corpo)


async def pagina_e_da_mesa(ip: str, porta_http: int = PORTA_HTTP, tempo: float = TEMPO_HTTP) -> bool:
    """A página é de uma mesa AXIOS (qualquer modelo)."""
    return await modelo_da_pagina(ip, porta_http, tempo) is not None


# --- busca -------------------------------------------------------------------------------------

async def procurar(
    ips_das_placas: Sequence[str],
    porta: int = PORTA_MESA,
    ip_conectado: Optional[str] = None,
    ip_configurado: Optional[str] = None,
    conhecidos: Sequence[str] = ENDERECOS_CONHECIDOS,
    porta_http: int = PORTA_HTTP,
    sonda_porta: Callable[..., Awaitable[Optional[float]]] = porta_aberta,
    sonda_pagina: Callable[..., Awaitable[Union[Optional[str], bool]]] = modelo_da_pagina,
    tempo_total: float = TEMPO_TOTAL,
) -> List[Achado]:
    """Procura a mesa. Devolve só quem tem a porta aberta (e o aparelho em uso, se houver)."""
    extras = [ip for ip in (ip_configurado, ip_conectado) if ip]
    lista = montar_lista(ips_das_placas, [*extras, *conhecidos])
    achados: List[Achado] = []
    limite = asyncio.Semaphore(CONCORRENCIA)

    def rotulo(ip: str) -> str:
        if ip == "192.168.1.1":
            return "cabo de rede"
        if ip == "172.14.45.1":
            return "Wi-Fi da própria mesa"
        return "rede local"

    async def olhar(ip: str) -> None:
        if ip_conectado and ip == ip_conectado:
            # A mesa em uso não é tocada: já sabemos que é ela.
            achados.append(Achado(ip, porta, True, True, ip == ip_configurado, None, rotulo(ip)))
            return
        async with limite:
            ms = await sonda_porta(ip, porta)
        if ms is None:
            return
        resposta = await sonda_pagina(ip, porta_http)
        # A sonda devolve o modelo lido no título (texto) ou só sim/não.
        modelo = resposta if isinstance(resposta, str) and resposta else None
        confirmada = modelo is not None or resposta is True
        achados.append(Achado(ip, porta, confirmada, False, ip == ip_configurado, ms, rotulo(ip), modelo))

    tarefas = [asyncio.create_task(olhar(ip)) for ip in lista]
    try:
        await asyncio.wait_for(asyncio.gather(*tarefas, return_exceptions=True), tempo_total)
    except asyncio.TimeoutError:
        for t in tarefas:
            t.cancel()
    # Confirmadas primeiro, depois a que está em uso, depois por endereço.
    achados.sort(key=lambda a: (not a.confirmada, not a.conectada, not a.configurada, ipaddress.IPv4Address(a.ip)))
    return achados
