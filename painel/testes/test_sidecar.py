"""Sidecar Node.js do firmware 1.0.3+ (ferramentas/sidecar_handshake.mjs) e o uso dele no ClienteMesa.

Nunca toca a mesa real: usa uma "mesa falsa" local (websockets) que manda o desafio 0xA1 capturado na mesa de verdade.
Pulados se faltar Node, o módulo ws ou os arquivos do WASM do fabricante (ficam fora do git).
"""

import asyncio
import shutil
import subprocess
import time

import pytest
import websockets

from painel.servidor import mesa as mesa_mod
from painel.servidor.mesa import ClienteMesa, SidecarErro

RAIZ = mesa_mod._RAIZ_PROJETO
SIDECAR = mesa_mod.CAMINHO_SIDECAR
TEM_TUDO = (
    shutil.which("node") is not None
    and SIDECAR.exists()
    and (RAIZ / "ferramentas" / "node_modules" / "ws").exists()
    and (RAIZ / "software-original" / "oraculo_wasm" / "blob13.out").exists()
)
precisa_sidecar = pytest.mark.skipif(not TEM_TUDO, reason="Node, módulo ws ou WASM do fabricante ausentes")

DESAFIO = bytes.fromhex(
    "8026a10200006eefabedf64b4d1ae4573c98ae9304d568aaf376c73e128c3ec1a4e4fb1fd4b4f67f"
)
CONFIRMA = bytes.fromhex("8005a302029155")
IP_FALSO = "127.0.0.2"  # fora de ENDERECOS_LOCAIS: força o caminho do sidecar


class MesaFalsa:
    """Mesa 1.0.3 de mentira: desafio A1, espera A2, responde A3. `modo`: 'ok' | 'fecha1008' | 'muda' | 'antiga' (sem desafio)."""

    def __init__(self, modo: str = "ok"):
        self.modo = modo
        self.recebidos: list[bytes] = []
        self.conexoes = 0
        self.servidor = None
        self.porta = 0

    async def _tratar(self, ws):
        self.conexoes += 1
        if self.modo == "fecha1008":
            await ws.close(1008, "origin")
            return
        if self.modo == "antiga":  # firmware anterior ao 1.0.3: não pede handshake, só recebe
            try:
                async for msg in ws:
                    self.recebidos.append(bytes(msg))
            except websockets.ConnectionClosed:
                pass
            return
        await ws.send(DESAFIO)
        try:
            async for msg in ws:
                self.recebidos.append(bytes(msg))
                if self.modo == "ok" and len(msg) > 2 and msg[2] == 0xA2:
                    await ws.send(CONFIRMA)
        except websockets.ConnectionClosed:
            pass

    async def __aenter__(self):
        self.servidor = await websockets.serve(self._tratar, IP_FALSO, 0, max_size=None)
        self.porta = self.servidor.sockets[0].getsockname()[1]
        return self

    async def __aexit__(self, *a):
        self.servidor.close()
        await self.servidor.wait_closed()


async def esperar(cond, tempo=40.0):
    fim = time.monotonic() + tempo
    while time.monotonic() < fim:
        if cond():
            return True
        await asyncio.sleep(0.1)
    return cond()


@pytest.fixture
def com_sidecar(monkeypatch):
    monkeypatch.setattr(ClienteMesa, "usar_sidecar", True)


@precisa_sidecar
@pytest.mark.asyncio
async def test_sidecar_faz_handshake_e_so_entrega_com_a_mesa_pronta(com_sidecar):
    async with MesaFalsa() as mesa:
        async with ClienteMesa(ip=IP_FALSO, porta=mesa.porta, intervalo_batimento=0.3, reconexao_inicial=0.5) as c:
            assert await esperar(lambda: c.conectado)
            # O Python só conectou no proxy depois do 0xA3: a mesa já recebeu a resposta 0xA2.
            assert any(m[2] == 0xA2 for m in mesa.recebidos)
            assert await esperar(lambda: any(m[2] == 0x06 for m in mesa.recebidos))  # quadros do Python passam
            assert c.firmware == "novo"  # pediu o handshake: 1.0.3 ou mais novo
            proc = c._sidecar_proc
            assert proc is not None and proc.poll() is None
        assert c._sidecar_proc is None
        assert await esperar(lambda: proc.poll() is not None, 10)  # parar() não deixa sidecar órfão


@precisa_sidecar
@pytest.mark.asyncio
async def test_mesa_inalcancavel_nao_marca_conectado_nem_deixa_sidecar(com_sidecar):
    # Porta fechada: o sidecar falha (ERRO sem-conexao) e o painel NÃO pode aparecer como conectado.
    c = ClienteMesa(ip=IP_FALSO, porta=1, reconexao_inicial=0.5, reconexao_max=1.0)
    await c.iniciar()
    try:
        await asyncio.sleep(6)
        assert c.conectado is False
        assert c.total_reconexoes == 0  # nunca chegou a conectar no proxy
    finally:
        await c.parar()
    assert c._sidecar_proc is None


@precisa_sidecar
@pytest.mark.asyncio
async def test_mesa_que_fecha_com_1008_chega_ao_python(com_sidecar):
    async with MesaFalsa("fecha1008") as mesa:
        c = ClienteMesa(ip=IP_FALSO, porta=mesa.porta, reconexao_inicial=30.0, reconexao_max=30.0)
        await c.iniciar()
        try:
            assert await esperar(lambda: c.ultimo_codigo_fechamento == 1008)
            assert c.conectado is False
            assert mesa.conexoes == 1  # sem reconexão em laço: quem espera é o Python (backoff)
        finally:
            await c.parar()


@precisa_sidecar
@pytest.mark.asyncio
async def test_sidecar_nao_reconecta_sozinho_quando_a_mesa_cai(com_sidecar):
    async with MesaFalsa() as mesa:
        proc = subprocess.Popen(
            ["node", str(SIDECAR), IP_FALSO, str(mesa.porta), "0"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        )
        try:
            loop = asyncio.get_running_loop()
            linha = b""
            while not linha.startswith(b"PRONTO "):
                linha = await asyncio.wait_for(loop.run_in_executor(None, proc.stdout.readline), 40)
                assert linha, "sidecar saiu sem ficar pronto"
            # Fecha o stdin (como se o Python tivesse morrido): o sidecar tem de sair sozinho, sem órfão.
            proc.stdin.close()
            assert await esperar(lambda: proc.poll() is not None, 15)
            await asyncio.sleep(2)
            assert mesa.conexoes == 1
        finally:
            if proc.poll() is None:
                proc.kill()
            proc.stdout.close()


@pytest.mark.asyncio
async def test_sem_node_da_motivo_claro_e_nao_conecta(monkeypatch):
    monkeypatch.setattr(ClienteMesa, "usar_sidecar", True)

    def sem_node(*a, **k):
        raise FileNotFoundError("node")

    monkeypatch.setattr(mesa_mod.subprocess, "Popen", sem_node)
    c = ClienteMesa(ip=IP_FALSO, porta=1, reconexao_inicial=0.2, reconexao_max=0.5)
    await c.iniciar()
    try:
        assert await esperar(lambda: c.motivo_desconexao == mesa_mod.MOTIVO_SEM_NODE, 5)
        assert c.conectado is False
    finally:
        await c.parar()


@pytest.mark.asyncio
async def test_simulador_local_nao_usa_sidecar(monkeypatch):
    # Modo demonstração/simulador (127.0.0.1) fala direto, sem Node e sem Origin.
    monkeypatch.setattr(ClienteMesa, "usar_sidecar", True)

    def proibido(*a, **k):
        raise AssertionError("sidecar não deveria subir para 127.0.0.1")

    monkeypatch.setattr(mesa_mod.subprocess, "Popen", proibido)
    from painel.servidor.simulador import SimuladorMesa

    async with SimuladorMesa(host="127.0.0.1", porta=9390, timeout_batimento=3.0):
        async with ClienteMesa(ip="127.0.0.1", porta=9390, intervalo_batimento=0.3, reconexao_inicial=0.2) as c:
            assert await esperar(lambda: c.conectado, 5)


def test_sidecar_erro_carrega_codigo_e_motivo():
    e = SidecarErro("x", codigo=1008, motivo="m")
    assert e.codigo == 1008 and e.motivo == "m" and isinstance(e, OSError)


@precisa_sidecar
@pytest.mark.asyncio
async def test_mesa_sem_desafio_e_firmware_antigo_e_nada_e_escrito(com_sidecar):
    from painel.servidor.mesa import MesaSomenteLeituraError
    from painel.servidor.protocolo import obter_id

    async with MesaFalsa("antiga") as mesa:
        async with ClienteMesa(ip=IP_FALSO, porta=mesa.porta, intervalo_batimento=0.3, reconexao_inicial=0.5) as c:
            assert await esperar(lambda: c.conectado)
            assert c.firmware == "antigo"
            with pytest.raises(MesaSomenteLeituraError):
                await c.definir(obter_id(1, "fader"), 900)
            await asyncio.sleep(0.5)
            escritas = [m.hex() for m in mesa.recebidos if len(m) > 2 and m[2] == 0x03]
            # Nenhuma escrita chegou à mesa: nem a do Python nem as do motor da Duonn (ele pega a trava do player, 0x0CE5,
            # que no firmware antigo é outro ajuste).
            assert not escritas
