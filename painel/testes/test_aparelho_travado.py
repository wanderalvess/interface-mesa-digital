"""Um celular sem sinal não pode congelar a tela dos outros aparelhos."""

import asyncio
import time

import pytest

from painel.servidor.api import GerenciadorWebSockets


class Aparelho:
    def __init__(self, demora: float = 0.0):
        self.demora, self.recebidas, self.fechado = demora, [], False

    async def accept(self):
        pass

    async def send_text(self, texto):
        await asyncio.sleep(self.demora)
        self.recebidas.append(texto)

    async def close(self, code=1000, reason=None):
        self.fechado = True


async def _gerenciador(*aparelhos):
    g = GerenciadorWebSockets()
    for a in aparelhos:
        await g.conectar(a, token="t")
        g.ouvintes_rta.add(a)
        g.ouvintes_gr.add(a)
    return g


@pytest.mark.asyncio
@pytest.mark.parametrize("envio", ["broadcast", "broadcast_medidores", "broadcast_rta", "broadcast_gr"])
async def test_celular_sem_sinal_nao_congela_os_outros(envio):
    travado, bom = Aparelho(demora=3600), Aparelho()
    g = await _gerenciador(travado, bom)
    t0 = time.monotonic()
    for n in range(20):
        await asyncio.wait_for(getattr(g, envio)({"n": n}), 5)
    assert len(bom.recebidas) == 20
    assert time.monotonic() - t0 < 2.5  # espera uma vez só, não a cada mensagem
    # Fechado de verdade: se o sinal voltar, ele reconecta e relê tudo, em vez de ficar com a tela parada no tempo.
    await asyncio.sleep(0)
    assert travado.fechado
    assert all(travado not in lista and bom in lista for lista in (g.conexoes, g.ouvintes_mixer, g.ouvintes_rta, g.ouvintes_gr))


@pytest.mark.asyncio
async def test_celular_lento_continua_conectado_e_recebe_na_ordem():
    lento, bom = Aparelho(demora=0.05), Aparelho()
    g = await _gerenciador(lento, bom)
    await asyncio.gather(*(g.broadcast({"n": n}) for n in range(5)))
    assert lento.recebidas == bom.recebidas == ['{"n": %d}' % n for n in range(5)]
    assert not lento.fechado and lento in g.conexoes
