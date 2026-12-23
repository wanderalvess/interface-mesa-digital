"""Proteções de borda do servidor web (valem para todas as rotas, antes de qualquer código do painel).

1. Endereço (cabeçalho Host): só atende quando o navegador pediu o painel por IP, por `localhost` ou por um nome de
   rede local. Um site da internet que aponte o próprio domínio para o IP do painel (DNS rebinding) é recusado.
2. Origem: pedidos que mudam alguma coisa (POST, PUT, PATCH, DELETE) vindos de outra página são recusados.
3. Tamanho: o corpo de um pedido tem limite (evita encher a memória do computador do painel).
4. Cabeçalhos de segurança em toda resposta (não deixa o painel ser embutido em outra página, restringe de onde
   vêm os scripts, não guarda respostas da API em cache).
5. Limitador de taxa simples, usado no WebSocket.
"""

from __future__ import annotations

import base64
import hashlib
import ipaddress
import json
import re
import time
from pathlib import Path
from typing import Callable, Iterable, List, Optional, Tuple

MAX_CORPO_PADRAO = 1 * 1024 * 1024  # 1 MB: sobra para qualquer pedido normal do painel (cena importada ≈ 100 kB)
MAX_MENSAGEM_WS = 64 * 1024  # uma mensagem do painel tem poucas dezenas de bytes
METODOS_QUE_MUDAM = frozenset({"POST", "PUT", "PATCH", "DELETE"})
SUFIXOS_DE_REDE_LOCAL = (".local", ".lan", ".home", ".home.arpa", ".internal", ".intranet", ".localdomain", ".localhost", ".test")


def nome_do_host(host: str) -> str:
    """'192.168.1.50:8000' -> '192.168.1.50'; '[::1]:8000' -> '::1'; 'PC-Igreja:8000' -> 'pc-igreja'."""
    host = (host or "").strip().lower()
    if host.startswith("["):
        return host[1:].split("]", 1)[0]
    if host.count(":") == 1:
        return host.split(":", 1)[0]
    return host


def host_permitido(host: str, extras: Iterable[str] = ()) -> bool:
    """True para IP, `localhost`, nome de uma palavra só (nome do computador) e nomes de rede local.

    Um domínio da internet (ex.: `painel.exemplo.com`) só passa se estiver em `extras`
    (chave `servidor_web.hosts_permitidos` do config.json).
    """
    nome = nome_do_host(host)
    if not nome:
        return True  # cliente sem cabeçalho Host (HTTP/1.0, scripts): não é um navegador
    try:
        ipaddress.ip_address(nome)
        return True
    except ValueError:
        pass
    if not re.fullmatch(r"[a-z0-9._-]{1,253}", nome):
        return False
    if "." not in nome or nome.endswith(SUFIXOS_DE_REDE_LOCAL):
        return True
    return nome in {str(e).strip().lower() for e in extras}


def origem_confere(origem: Optional[str], host: str) -> bool:
    """A página que fez o pedido é a do próprio painel? Sem cabeçalho Origin (scripts, navegação) passa."""
    if not origem:
        return True
    return origem.split("://", 1)[-1].lower() == (host or "").lower()


def hashes_de_scripts_embutidos(html: str) -> List[str]:
    """`'sha256-…'` de cada <script> sem `src` da página, para liberar só esses na política de conteúdo."""
    # O navegador troca CR LF por LF antes de ler a página; o hash tem de ser do texto como ele o vê.
    html = html.replace("\r\n", "\n").replace("\r", "\n")
    saida = []
    for atributos, corpo in re.findall(r"<script\b([^>]*)>(.*?)</script>", html, flags=re.S | re.I):
        if re.search(r"\bsrc\s*=", atributos, flags=re.I) or not corpo.strip():
            continue
        resumo = base64.b64encode(hashlib.sha256(corpo.encode("utf-8")).digest()).decode("ascii")
        saida.append(f"'sha256-{resumo}'")
    return saida


def politica_de_conteudo(scripts: str) -> str:
    return "; ".join([
        "default-src 'self'",
        f"script-src {scripts}",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' data: blob:",
        "font-src 'self' data:",
        "connect-src * ws: wss:",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ])


class LimitadorDeTaxa:
    """Balde de fichas: `por_segundo` em média, com rajada de até `rajada`. Um por conexão."""

    def __init__(self, por_segundo: float, rajada: float):
        self.por_segundo = float(por_segundo)
        self.rajada = float(rajada)
        self._fichas = float(rajada)
        self._ultimo = time.monotonic()

    def permitir(self) -> bool:
        agora = time.monotonic()
        self._fichas = min(self.rajada, self._fichas + (agora - self._ultimo) * self.por_segundo)
        self._ultimo = agora
        if self._fichas < 1.0:
            return False
        self._fichas -= 1.0
        return True


class MiddlewareSeguranca:
    """ASGI puro (sem BaseHTTPMiddleware): confere o pedido antes de ele chegar às rotas e carimba a resposta."""

    def __init__(
        self,
        app,
        hosts_extras: Callable[[], Iterable[str]] = lambda: (),
        limite_do_corpo: Callable[[str], int] = lambda caminho: MAX_CORPO_PADRAO,
        pagina_principal: Optional[Path] = None,
    ):
        self.app = app
        self.hosts_extras = hosts_extras
        self.limite_do_corpo = limite_do_corpo
        self.pagina_principal = pagina_principal
        self._csp_cache: Tuple[Optional[float], str] = (None, "")

    # A política da página principal libera só os scripts embutidos que estão no index.html de agora (pelo hash).
    def _csp_estrita(self) -> str:
        carimbo = None
        try:
            if self.pagina_principal is not None:
                carimbo = self.pagina_principal.stat().st_mtime
        except OSError:
            carimbo = None
        if self._csp_cache[1] and self._csp_cache[0] == carimbo:
            return self._csp_cache[1]
        hashes: List[str] = []
        if carimbo is not None:
            try:
                hashes = hashes_de_scripts_embutidos(self.pagina_principal.read_text(encoding="utf-8"))
            except OSError:
                hashes = []
        csp = politica_de_conteudo(" ".join(["'self'", "'wasm-unsafe-eval'", *hashes]))
        self._csp_cache = (carimbo, csp)
        return csp

    def _cabecalhos(self, caminho: str) -> List[Tuple[bytes, bytes]]:
        # A ajuda e a página de emergência são estáticas e têm scripts embutidos: política mais solta só nelas.
        solta = caminho.startswith("/ajuda") or caminho == "/emergencia.html"
        csp = politica_de_conteudo("'self' 'unsafe-inline'") if solta else self._csp_estrita()
        cab = [
            (b"x-content-type-options", b"nosniff"),
            (b"x-frame-options", b"DENY"),
            (b"referrer-policy", b"no-referrer"),
            (b"permissions-policy", b"camera=(), geolocation=(), payment=(), usb=()"),
            (b"content-security-policy", csp.encode("ascii")),
        ]
        if caminho.startswith("/api/"):
            cab.append((b"cache-control", b"no-store"))
        return cab

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.app(scope, receive, send)

        cabecalhos = {k.lower(): v for k, v in scope.get("headers", [])}
        host = cabecalhos.get(b"host", b"").decode("latin-1")
        # A lista extra vem do config.json: só é lida quando o endereço não passa pelas regras fixas.
        if not host_permitido(host) and not host_permitido(host, self.hosts_extras()):
            if scope["type"] == "websocket":
                return await send({"type": "websocket.close", "code": 1008, "reason": "Endereço não reconhecido"})
            return await self._recusar(send, 400, "Endereço não reconhecido. Abra o painel pelo IP do computador (ex.: http://192.168.1.50:8000).")
        if scope["type"] == "websocket":
            return await self.app(scope, receive, send)  # a origem do WebSocket é conferida na própria rota

        caminho = scope.get("path", "")
        metodo = scope.get("method", "GET").upper()
        if metodo in METODOS_QUE_MUDAM and not origem_confere(cabecalhos.get(b"origin", b"").decode("latin-1") or None, host):
            return await self._recusar(send, 403, "Pedido vindo de outra página foi recusado.")

        limite = int(self.limite_do_corpo(caminho))
        declarado = cabecalhos.get(b"content-length", b"").decode("latin-1")
        if declarado.isdigit() and int(declarado) > limite:
            return await self._recusar(send, 413, "O conteúdo enviado é grande demais.")

        recebido = 0
        resposta_iniciada = False
        estourou = False

        async def receber():
            # Corpo sem tamanho declarado (enviado em pedaços): conta o que chega e para no limite.
            # Quem responde é este middleware; para a rota, é como se o aparelho tivesse desligado.
            nonlocal recebido, estourou
            if estourou:
                return {"type": "http.disconnect"}
            mensagem = await receive()
            if mensagem["type"] == "http.request":
                recebido += len(mensagem.get("body", b""))
                if recebido > limite:
                    estourou = True
                    if not resposta_iniciada:
                        await self._recusar(send, 413, "O conteúdo enviado é grande demais.")
                    return {"type": "http.disconnect"}
            return mensagem

        extras = self._cabecalhos(caminho)

        async def enviar(mensagem):
            nonlocal resposta_iniciada
            if estourou:
                return  # a recusa (413) já foi enviada
            if mensagem["type"] == "http.response.start":
                resposta_iniciada = True
                atuais = list(mensagem.get("headers", []))
                presentes = {k.lower() for k, _ in atuais}
                atuais += [(k, v) for k, v in extras if k not in presentes]
                mensagem = {**mensagem, "headers": atuais}
            await send(mensagem)

        await self.app(scope, receber, enviar)

    @staticmethod
    async def _recusar(send, status: int, detalhe: str) -> None:
        corpo = json.dumps({"detail": detalhe}, ensure_ascii=False).encode("utf-8")
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [
                (b"content-type", b"application/json; charset=utf-8"),
                (b"content-length", str(len(corpo)).encode("ascii")),
                (b"x-content-type-options", b"nosniff"),
                (b"cache-control", b"no-store"),
            ],
        })
        await send({"type": "http.response.body", "body": corpo})
