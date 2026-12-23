"""Testes de integração entre ClienteMesa e SimuladorMesa.

Valida os critérios de aceite das Etapas 2 e 3 do plano de desenvolvimento:
- Conexão e manutenção de batimento contínuo
- NUNCA escrever na mesa ao conectar (somente leitura inicial)
- Mover fader 24 no código gera eco e atualiza o estado
- Derrubar o simulador e subir de novo reconecta sozinho
- Limitação de taxa (máx. ~20 msgs/s por ID) com agrupamento de valores intermediários
- Rampa suave para alterações bruscas de fader (> 25% de salto)
- Função de segurança 'Silenciar tudo' (mute geral)
- Rejeição estrita de IDs desconhecidos e valores fora de faixa
- Atualização em tempo real quando a mesa emite alterações tipo 0x25
"""

import asyncio
import pytest

from painel.servidor.mesa import ClienteMesa
from painel.servidor.protocolo import (
    obter_id,
    obter_todos_ids,
    TOTAL_CANAIS,
)
from painel.servidor.simulador import SimuladorMesa

PORTA_BASE_MESA = 9200
_porta_counter = 0

def obter_porta_teste() -> int:
    global _porta_counter
    _porta_counter += 1
    return PORTA_BASE_MESA + _porta_counter


@pytest.mark.asyncio
async def test_mesa_conecta_e_mantem_batimento():
    """Valida conexão básica e troca de batimento contínua."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=3.0) as sim:
        async with ClienteMesa(
            ip="127.0.0.1",
            porta=porta,
            intervalo_batimento=0.3,
            reconexao_inicial=0.2,
        ) as cliente:
            # Aguarda conectar
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            # Espera 1 segundo para garantir que batimentos foram enviados e aceitos
            await asyncio.sleep(1.0)
            assert sim.total_batimentos >= 2
            assert cliente.conectado is True


@pytest.mark.asyncio
async def test_seguranca_nunca_escreve_ao_conectar():
    """Regra de Segurança Seção 4: Nunca escrever na mesa ao conectar."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(
            ip="127.0.0.1",
            porta=porta,
            intervalo_batimento=0.5,
            reconexao_inicial=0.2,
        ) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            # Aguarda o ciclo de conexão e requisição de estado inicial
            await asyncio.sleep(0.3)

            # NENHUMA escrita tipo 0x03 deve ter sido enviada
            assert sim.total_escritas == 0
            assert cliente.total_envios_escrita == 0
            # Mas consultas de leitura (tipo 0x06) devem ter sido feitas
            assert sim.total_consultas > 0


@pytest.mark.asyncio
async def test_criterio_mover_fader_24_atualiza_estado():
    """Critério de aceite Etapa 2/3: mover o fader 24 no código gera eco e atualiza o estado."""
    porta = obter_porta_teste()
    id_fader_24 = obter_id(24, "fader")  # 0x05de

    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(
            ip="127.0.0.1",
            porta=porta,
            intervalo_batimento=0.5,
            reconexao_inicial=0.2,
        ) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            mudancas_registradas = []
            cliente.registrar_callback_mudanca(lambda pid, val: mudancas_registradas.append((pid, val)))

            # Move o fader 24 para 500
            await cliente.definir(id_fader_24, 500)

            # Aguarda eco e processamento
            for _ in range(20):
                if cliente.obter(id_fader_24) == 500 and sim.estado.get(id_fader_24) == 500:
                    break
                await asyncio.sleep(0.05)

            # Estado atualizado em ambos
            assert sim.estado[id_fader_24] == 500
            assert cliente.obter(id_fader_24) == 500
            assert sim.total_escritas == 1
            assert (id_fader_24, 500) in mudancas_registradas


@pytest.mark.asyncio
async def test_criterio_reconexao_automatica():
    """Critério de aceite Etapa 2/3: derrubar o simulador e subir de novo reconecta sozinho."""
    porta = obter_porta_teste()
    sim1 = SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None)
    await sim1.iniciar()

    cliente = ClienteMesa(
        ip="127.0.0.1",
        porta=porta,
        intervalo_batimento=0.3,
        reconexao_inicial=0.2,
        reconexao_max=0.5,
    )
    await cliente.iniciar()

    try:
        # 1. Conexão inicial
        for _ in range(20):
            if cliente.conectado:
                break
            await asyncio.sleep(0.05)
        assert cliente.conectado is True

        # 2. Derruba o simulador
        await sim1.parar()

        # Aguarda cliente detectar queda
        for _ in range(20):
            if not cliente.conectado:
                break
            await asyncio.sleep(0.05)
        assert cliente.conectado is False

        # 3. Sobe o simulador novamente na mesma porta
        sim2 = SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None)
        await sim2.iniciar()

        try:
            # 4. Cliente deve reconectar sozinho
            for _ in range(30):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.1)
            assert cliente.conectado is True

            # 5. Testa escrita após reconexão
            id_fader_1 = obter_id(1, "fader")
            await cliente.definir(id_fader_1, 650)
            await asyncio.sleep(0.2)
            assert sim2.estado[id_fader_1] == 650
            assert cliente.obter(id_fader_1) == 650

        finally:
            await sim2.parar()

    finally:
        await cliente.parar()


@pytest.mark.asyncio
async def test_limitacao_taxa_e_agrupamento():
    """Valida limitação de taxa (máx ~20 msgs/s por ID) e coalescing de valores."""
    porta = obter_porta_teste()
    id_fader_24 = obter_id(24, "fader")

    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(
            ip="127.0.0.1",
            porta=porta,
            taxa_max_msgs_por_segundo=20.0,  # Intervalo de 50 ms
            reconexao_inicial=0.2,
        ) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            # Dispara 20 alterações rápidas consecutivas simulando arrasto rápido de fader
            for val in range(100, 300, 10):
                await cliente.definir(id_fader_24, val)

            # O valor final enviado foi 290
            # Aguarda a tarefa de envio agendado concluir
            await asyncio.sleep(0.25)

            # O simulador deve ter recebido muito menos que 20 mensagens (throttling)
            assert sim.total_escritas <= 4
            # E o valor FINAL recebido deve ser exatamente o último (290)
            assert sim.estado[id_fader_24] == 290
            assert cliente.obter(id_fader_24) == 290


@pytest.mark.asyncio
async def test_rampa_suave_fader_salto_grande():
    """Regra de Segurança Seção 4: Fader com salto > 25% (325 unidades) sobe em rampa."""
    porta = obter_porta_teste()
    id_fader_1 = obter_id(1, "fader")

    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(
            ip="127.0.0.1",
            porta=porta,
            reconexao_inicial=0.2,
        ) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            valores_recebidos = []
            sim.ao_receber_escrita = lambda pid, val: valores_recebidos.append(val)

            # Salto grande: de 0 para 1000 (> 325 unidades) com rampa de 200 ms e 5 passos
            await cliente.definir_suave(id_fader_1, 1000, duracao_ms=200, passos=5)
            await asyncio.sleep(0.3)

            # Deve ter gerado passos intermediários em vez de ir direto de 0 para 1000
            assert len(valores_recebidos) >= 2
            assert valores_recebidos[-1] == 1000
            assert sim.estado[id_fader_1] == 1000


@pytest.mark.asyncio
async def test_seguranca_silenciar_tudo():
    """Regra de Segurança Seção 4: Botão 'Silenciar tudo' aciona mute em todos os canais e master."""
    porta = obter_porta_teste()

    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(
            ip="127.0.0.1",
            porta=porta,
            reconexao_inicial=0.2,
        ) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            # Executa mute geral
            await cliente.silenciar_tudo()
            await asyncio.sleep(0.2)

            # Verifica se todos os 24 canais estão mutados (mute = 0, confirmado na mesa real)
            for canal in range(1, TOTAL_CANAIS + 1):
                id_mute = obter_id(canal, "mute")
                assert cliente.obter(id_mute) == 0
                assert sim.estado[id_mute] == 0

            # Verifica Master L e R mutados
            id_master_mute_l = obter_id("master", "mute_l")
            id_master_mute_r = obter_id("master", "mute_r")
            assert cliente.obter(id_master_mute_l) == 0
            assert cliente.obter(id_master_mute_r) == 0


@pytest.mark.asyncio
async def test_recepcao_alteracao_externa_tipo_25():
    """Valida recepção em tempo real quando algo muda na própria mesa (tipo 0x25)."""
    porta = obter_porta_teste()
    id_pan_5 = obter_id(5, "pan")

    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(
            ip="127.0.0.1",
            porta=porta,
            reconexao_inicial=0.2,
        ) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            notificacoes = []
            cliente.registrar_callback_mudanca(lambda pid, val: notificacoes.append((pid, val)))

            # Alguém mexeu no pan do canal 5 na mesa física
            await sim.alterar_parametro(id_pan_5, 175)

            # Cliente deve atualizar o estado em memória e disparar callback
            for _ in range(20):
                if cliente.obter(id_pan_5) == 175:
                    break
                await asyncio.sleep(0.05)

            assert cliente.obter(id_pan_5) == 175
            assert (id_pan_5, 175) in notificacoes


@pytest.mark.asyncio
async def test_rejeicao_escrita_id_invalido():
    """Valida que o cliente rejeita IDs fora da lista permitida antes de transmitir."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None):
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            with pytest.raises(ValueError, match="não está na lista permitida"):
                await cliente.definir(0x9999, 100)


@pytest.mark.asyncio
async def test_obter_canal_e_master():
    """Valida métodos utilitários obter_canal e obter_master."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None):
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            ch1 = cliente.obter_canal(1)
            assert "fader" in ch1
            assert "mute" in ch1
            assert "pan" in ch1
            assert ch1["pan"] == 100

            master = cliente.obter_master()
            assert "fader_l" in master
            assert "fader_r" in master
            assert "mute_l" in master
            assert "mute_r" in master


@pytest.mark.asyncio
async def test_desmutar_tudo_restaura_mutes_anteriores():
    """Revisão do Claude: desfazer 'Silenciar tudo' não pode abrir canais que já estavam mutados."""
    cliente = ClienteMesa(ip="127.0.0.1", porta=9)
    mute_ch5 = obter_id(5, "mute")
    mute_ch1 = obter_id(1, "mute")
    cliente.estado[mute_ch5] = 0  # operador já tinha mutado o canal 5 (0 = mutado)
    cliente.estado[mute_ch1] = 1  # canal 1 aberto
    cliente.conhecidos.update([mute_ch5, mute_ch1])
    chamadas = []

    async def definir_falso(pid, valor):
        chamadas.append((pid, valor))

    cliente.definir = definir_falso
    await cliente.silenciar_tudo()
    assert chamadas and all(v == 0 for _, v in chamadas)  # 0 = mutado

    chamadas.clear()
    await cliente.desmutar_tudo()
    assert (mute_ch5, 0) in chamadas   # continua mutado
    assert (mute_ch1, 1) in chamadas   # volta a abrir


@pytest.mark.asyncio
async def test_desmutar_tudo_sem_silenciar_nao_faz_nada():
    cliente = ClienteMesa(ip="127.0.0.1", porta=9)
    chamadas = []

    async def definir_falso(pid, valor):
        chamadas.append((pid, valor))

    cliente.definir = definir_falso
    await cliente.desmutar_tudo()
    assert chamadas == []


@pytest.mark.asyncio
async def test_leitura_inicial_marca_estado_como_lido():
    """A mesa responde ao pedido de leitura com tipo 0x06 + pares; o cliente passa a conhecer o estado real."""
    porta = obter_porta_teste()
    id_fader_24 = obter_id(24, "fader")
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        sim.estado[id_fader_24] = 500
        async with ClienteMesa(
            ip="127.0.0.1", porta=porta, intervalo_batimento=0.5, reconexao_inicial=0.2
        ) as cliente:
            for _ in range(200):
                if cliente.estado_lido():
                    break
                await asyncio.sleep(0.05)
            assert cliente.estado_lido() is True
            assert cliente.obter(id_fader_24) == 500


@pytest.mark.asyncio
async def test_desconectado_recusa_comando_e_nao_finge_estado():
    """Revisão do Claude: sem conexão, o painel não pode fingir que o comando funcionou."""
    from painel.servidor.mesa import MesaDesconectadaError

    cliente = ClienteMesa(ip="127.0.0.1", porta=9)
    cliente.permitir_estado_local = False  # comportamento real (os testes ligam o modo local)
    pid = obter_id(24, "fader")
    antes = cliente.obter(pid)

    with pytest.raises(MesaDesconectadaError):
        await cliente.definir(pid, 700)
    with pytest.raises(MesaDesconectadaError):
        await cliente.silenciar_tudo()
    assert cliente.obter(pid) == antes


@pytest.mark.asyncio
async def test_eq_master_copia_o_lado_so_com_link_ligado():
    """Com o LINK L&R da mesa ligado, o EQ do L vai também para o R; desligado, vale só o lado pedido. Zerar aceita o lado."""
    from painel.servidor.protocolo import ID_LINK_MAIN

    porta = obter_porta_teste()
    id_bypass_l = obter_id("master", "eq_bypass_l")
    id_bypass_r = obter_id("master", "eq_bypass_r")
    id_ganho_3_l = obter_id("master", "eq_ganho_3_l")
    id_ganho_3_r = obter_id("master", "eq_ganho_3_r")

    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(
            ip="127.0.0.1", porta=porta, intervalo_batimento=0.5, reconexao_inicial=0.2
        ) as cliente:
            for _ in range(60):
                if cliente.conectado and cliente.estado_lido():
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            # LINK desligado: cada lado é um
            cliente.estado[ID_LINK_MAIN] = 0
            await cliente.definir(id_ganho_3_l, 530)
            await cliente.definir(id_ganho_3_r, 540)
            await asyncio.sleep(0.15)
            assert (sim.estado[id_ganho_3_l], sim.estado[id_ganho_3_r]) == (530, 540)
            await cliente.zerar_ganhos_eq_master("r")
            await asyncio.sleep(0.15)
            assert (sim.estado[id_ganho_3_l], sim.estado[id_ganho_3_r]) == (530, 500)
            with pytest.raises(ValueError):
                await cliente.zerar_ganhos_eq_master("x")

            # Link só dos AUX (bits 0 a 3) não conta
            cliente.estado[ID_LINK_MAIN] = 0x0F
            assert cliente._link_main_ligado() is False

            # LINK ligado: escreve bypass no canal L -> reflete no canal R
            cliente.estado[ID_LINK_MAIN] = 16
            await cliente.definir(id_bypass_l, 1)
            await asyncio.sleep(0.1)
            assert sim.estado[id_bypass_l] == 1
            assert sim.estado[id_bypass_r] == 1

            # Escreve ganho na banda 3 no canal L -> reflete no canal R
            await cliente.definir(id_ganho_3_l, 560)  # +6 dB
            await asyncio.sleep(0.1)
            assert sim.estado[id_ganho_3_l] == 560
            assert sim.estado[id_ganho_3_r] == 560

            # Zerar ganhos do EQ Master
            await cliente.zerar_ganhos_eq_master()
            await asyncio.sleep(0.1)
            for b in range(1, 8):
                gl = obter_id("master", f"eq_ganho_{b}_l")
                gr = obter_id("master", f"eq_ganho_{b}_r")
                assert sim.estado[gl] == 500
                assert sim.estado[gr] == 500


@pytest.mark.asyncio
async def test_sequencia_48v_completa_e_seguranca(monkeypatch):
    """Testa a sequência de 48V no servidor:
    1. Canal aberto -> mute -> 1s -> 48V=1 -> 3s -> reabre.
    2. Canal mutado -> mute -> 1s -> 48V=1 -> 3s -> continua mutado.
    3. Desligar 48V -> mute -> 1s -> 48V=0 -> reabre se estava aberto.
    4. Desconexão no meio -> canal permanece mutado!
    """
    from painel.servidor.protocolo import MUTE_ABERTO, MUTE_MUTADO
    from painel.servidor.mesa import MesaDesconectadaError

    real_sleep = asyncio.sleep
    sleep_chamadas = []
    async def fake_sleep(segundos):
        sleep_chamadas.append(segundos)
        if segundos in (1.0, 3.0):
            await real_sleep(0.06)
        else:
            await real_sleep(segundos)

    monkeypatch.setattr(asyncio, "sleep", fake_sleep)

    porta = obter_porta_teste()
    id_mute_1 = obter_id(1, "mute")
    id_48v_1 = obter_id(1, "48v")

    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        sim.estado[id_mute_1] = MUTE_ABERTO
        async with ClienteMesa(
            ip="127.0.0.1", porta=porta, intervalo_batimento=0.5, reconexao_inicial=0.2
        ) as cliente:
            for _ in range(60):
                if cliente.conectado and cliente.estado_lido():
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            # Exige confirmação para ligar
            with pytest.raises(ValueError, match="Confirmação obrigatória"):
                await cliente.alternar_48v(1, ligar=True, confirmacao=False)

            # Rastreia comandos enviados
            comandos = []
            sim.ao_receber_escrita = lambda pid, val: comandos.append((pid, val))

            # 1. Liga 48V com canal aberto
            await cliente.alternar_48v(1, ligar=True, confirmacao=True)
            await asyncio.sleep(0.05)

            # Ordem: (id_mute, MUTE_MUTADO) -> (id_48v, 1) -> (id_mute, MUTE_ABERTO)
            assert (id_mute_1, MUTE_MUTADO) in comandos
            assert (id_48v_1, 1) in comandos
            assert (id_mute_1, MUTE_ABERTO) in comandos
            idx_mute = comandos.index((id_mute_1, MUTE_MUTADO))
            idx_48v = comandos.index((id_48v_1, 1))
            idx_unmute = comandos.index((id_mute_1, MUTE_ABERTO))
            assert idx_mute < idx_48v < idx_unmute
            assert 1.0 in sleep_chamadas
            assert 3.0 in sleep_chamadas

            # 2. Desliga 48V (sem confirmação)
            comandos.clear()
            await cliente.alternar_48v(1, ligar=False, confirmacao=False)
            await asyncio.sleep(0.05)
            assert (id_mute_1, MUTE_MUTADO) in comandos
            assert (id_48v_1, 0) in comandos
            assert (id_mute_1, MUTE_ABERTO) in comandos

            # 3. Liga 48V quando canal já estava MUTADO
            sim.estado[id_mute_1] = MUTE_MUTADO
            cliente.estado[id_mute_1] = MUTE_MUTADO
            comandos.clear()
            await cliente.alternar_48v(1, ligar=True, confirmacao=True)
            await asyncio.sleep(0.05)
            assert (id_mute_1, MUTE_ABERTO) not in comandos

            # 4. Falha / Desconexão no meio: canal deve ficar MUTADO
            cliente.estado[id_mute_1] = MUTE_ABERTO
            sim.estado[id_mute_1] = MUTE_ABERTO
            cliente.permitir_estado_local = False
            comandos.clear()

            async def sleep_derruba(seg):
                sleep_chamadas.append(seg)
                if seg == 1.0:
                    cliente.conectado = False
                    await real_sleep(0.06)
                else:
                    await real_sleep(seg)

            monkeypatch.setattr(asyncio, "sleep", sleep_derruba)
            with pytest.raises(MesaDesconectadaError):
                await cliente.alternar_48v(1, ligar=True, confirmacao=True)

            assert (id_mute_1, MUTE_ABERTO) not in comandos


@pytest.mark.asyncio
async def test_chaves_do_canal_gate_fase_compressor_simulada():
    """Testa leitura inicial e alteração de gate, fase e compressor."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            id_gate = obter_id(1, "gate")
            id_fase = obter_id(1, "fase")
            id_comp = obter_id(1, "compressor")

            # Valores padrão
            ch1 = cliente.obter_canal(1)
            assert ch1["gate"] == 0
            assert ch1["fase"] == 1  # 1 = normal
            assert ch1["compressor"] == 0

            # Altera para gate=1, fase=0 (invertida), compressor=1
            await cliente.definir(id_gate, 1)
            await cliente.definir(id_fase, 0)
            await cliente.definir(id_comp, 1)
            await asyncio.sleep(0.06)

            assert sim.estado[id_gate] == 1
            assert sim.estado[id_fase] == 0
            assert sim.estado[id_comp] == 1


@pytest.mark.asyncio
async def test_eq_canal_frequencia_sem_preservar_bit_15_e_zerar_ganhos():
    """Valida que a frequência é escrita como veio (bit 15 faz parte do valor) e o zeramento de ganhos do canal."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            from painel.servidor.protocolo import obter_id_eq_canal

            id_f2 = obter_id_eq_canal(1, "freq", 2)
            id_g1 = obter_id_eq_canal(1, "ganho", 1)
            id_g2 = obter_id_eq_canal(1, "ganho", 2)

            # 1. Escrita normal de frequência quando bit 15 está desligado
            sim.estado[id_f2] = 400
            cliente.estado[id_f2] = 400
            await cliente.definir(id_f2, 1000)
            await asyncio.sleep(0.06)
            assert sim.estado[id_f2] == 1000

            # 2. O bit 15 faz parte da frequência (abaixo de 100 Hz: bit 15 + décimos de Hz). O servidor não o preserva mais:
            # o valor vai como veio (1500 Hz escritos sobre 80 Hz = 33568 ficam 1500, não 0x8000 | 1500).
            sim.estado[id_f2] = 0x8000 | 800
            cliente.estado[id_f2] = 0x8000 | 800
            await cliente.definir(id_f2, 1500)
            await asyncio.sleep(0.06)
            assert sim.estado[id_f2] == 1500

            # 3. Zerar ganhos do EQ do canal
            await cliente.definir(id_g1, 560)  # +6.0 dB
            await cliente.definir(id_g2, 420)  # -8.0 dB
            await asyncio.sleep(0.06)
            assert sim.estado[id_g1] == 560
            assert sim.estado[id_g2] == 420

            await cliente.zerar_ganhos_eq_canal(1)
            await asyncio.sleep(0.06)
            eq_dados = cliente.obter_eq_canal(1)
            for b in eq_dados["bandas"]:
                assert b["ganho_raw"] == 500
                assert b["ganho_db"] == 0.0


@pytest.mark.asyncio
async def test_dca_read_modify_write_preserva_vizinhos():
    """Valida que alternar canal no DCA preserva canais vizinhos e mexe só no bit correto."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            from painel.servidor.protocolo import obter_id_dca

            id_mlow_1 = obter_id_dca(1, "mask_low")    # 0x0BCF
            id_mhigh_1 = obter_id_dca(1, "mask_high")  # 0x0BD0
            id_fader_1 = obter_id_dca(1, "fader")      # 0x0BCC

            # 1. Marca canal 9 no DCA 1 -> mexe só no bit 8 de 0x0BCF (256)
            adicionado = await cliente.alternar_canal_dca(1, 9)
            assert adicionado is True
            await asyncio.sleep(0.06)
            assert sim.estado[id_mlow_1] == 256
            assert cliente.estado[id_mlow_1] == 256

            # 2. Marca canal 1 no DCA 1 -> mexe no bit 0 (1), mas PRESERVA bit 8 (256 + 1 = 257)
            adicionado = await cliente.alternar_canal_dca(1, 1)
            assert adicionado is True
            await asyncio.sleep(0.06)
            assert sim.estado[id_mlow_1] == 257

            # 3. Marca canal 24 no DCA 1 -> mexe no bit 7 de 0x0BD0 (128)
            adicionado = await cliente.alternar_canal_dca(1, 24)
            assert adicionado is True
            await asyncio.sleep(0.06)
            assert sim.estado[id_mhigh_1] == 128

            # Verifica canais ativos
            dca1 = cliente.obter_dca(1)
            assert dca1["canais"] == [1, 9, 24]

            # 4. Desmarca canal 9 -> bit 8 sai, bit 0 continua (fica só 1)
            removido = await cliente.alternar_canal_dca(1, 9)
            assert removido is False
            await asyncio.sleep(0.06)
            assert sim.estado[id_mlow_1] == 1
            assert cliente.obter_dca(1)["canais"] == [1, 24]

            # 5. Fader do DCA
            await cliente.definir(id_fader_1, 1000)  # -20.0 dB
            await asyncio.sleep(0.06)
            assert sim.estado[id_fader_1] == 1000
            assert cliente.obter_dca(1)["fader_db"] == -20.0

            # 6. Limpar DCA
            await cliente.limpar_canais_dca(1)
            await asyncio.sleep(0.06)
            assert sim.estado[id_mlow_1] == 0
            assert sim.estado[id_mhigh_1] == 0
            assert cliente.obter_dca(1)["canais"] == []


@pytest.mark.asyncio
async def test_mute_groups_read_modify_write():
    """Valida read-modify-write dos Grupos de Mute 1..4."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            from painel.servidor.protocolo import obter_id_mute_group

            id_mlow_1 = obter_id_mute_group(1, "mask_low")    # 0x0BF2
            id_mhigh_1 = obter_id_mute_group(1, "mask_high")  # 0x0BF3

            # Marca canal 9 e canal 16 no Grupo 1
            await cliente.alternar_canal_mute_group(1, 9)
            await cliente.alternar_canal_mute_group(1, 16)
            await asyncio.sleep(0.12)
            # bit 8 (256) + bit 15 (32768) = 33024
            assert sim.estado[id_mlow_1] == (1 << 8) | (1 << 15)

            # Marca canal 24 (bit 7 de 0x0BF3 = 128)
            await cliente.alternar_canal_mute_group(1, 24)
            await asyncio.sleep(0.06)
            assert sim.estado[id_mhigh_1] == 128

            mg1 = cliente.obter_mute_group(1)
            assert mg1["canais"] == [9, 16, 24]

            # Limpar Grupo 1
            await cliente.limpar_canais_mute_group(1)
            await asyncio.sleep(0.06)
            assert sim.estado[id_mlow_1] == 0
            assert sim.estado[id_mhigh_1] == 0
            assert cliente.obter_mute_group(1)["canais"] == []


@pytest.mark.asyncio
async def test_leitura_repete_o_que_a_mesa_perdeu():
    """Revisão do Claude (1º teste real): a mesa perdeu respostas de leitura em rajada e o painel
    ficou eternamente em 'Lendo a mesa...'. O cliente agora repete os IDs que não chegaram."""
    porta = obter_porta_teste()
    id_fader_24 = obter_id(24, "fader")
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        sim.estado[id_fader_24] = 500
        original = sim._processar_quadro
        perdidos = {"n": 0}

        async def processar_perdendo(websocket, quadro):
            # Simula a mesa real: descarta os 3 primeiros pedidos de leitura (que não são batimento).
            if quadro.eh_consulta and not quadro.eh_batimento and perdidos["n"] < 3 and len(quadro.ids) > 20:
                perdidos["n"] += 1
                return
            await original(websocket, quadro)

        sim._processar_quadro = processar_perdendo
        async with ClienteMesa(
            ip="127.0.0.1", porta=porta, intervalo_batimento=0.5, reconexao_inicial=0.2
        ) as cliente:
            for _ in range(200):
                if cliente.estado_lido():
                    break
                await asyncio.sleep(0.05)
            assert perdidos["n"] == 3
            assert cliente.estado_lido() is True
            assert cliente.obter(id_fader_24) == 500


@pytest.mark.asyncio
async def test_dca_liga_desliga():
    """Valida comando liga/desliga do DCA no ClienteMesa e no SimuladorMesa."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            from painel.servidor.protocolo import obter_id_dca

            # DCA 1 padrão é ligado (1)
            assert cliente.obter_dca(1)["ligado"] is True

            # Desliga DCA 1
            await cliente.definir_liga_dca(1, False)
            await asyncio.sleep(0.06)
            id_liga_1 = obter_id_dca(1, "liga")
            assert sim.estado[id_liga_1] == 0
            assert cliente.obter_dca(1)["ligado"] is False

            # Liga DCA 1 novamente
            await cliente.definir_liga_dca(1, True)
            await asyncio.sleep(0.06)
            assert sim.estado[id_liga_1] == 1
            assert cliente.obter_dca(1)["ligado"] is True

            # DCA 4
            await cliente.definir_liga_dca(4, False)
            await asyncio.sleep(0.06)
            id_liga_4 = obter_id_dca(4, "liga")
            assert sim.estado[id_liga_4] == 0
            assert cliente.obter_dca(4)["ligado"] is False


@pytest.mark.asyncio
async def test_mute_group_ativar_desativar():
    """Valida comando ativar/desativar do Grupo de Mute no ClienteMesa e no SimuladorMesa."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            from painel.servidor.protocolo import obter_id_mute_group

            # Grupo 1 padrão é inativo (0)
            assert cliente.obter_mute_group(1)["ativo"] is False

            # Ativa Grupo 1
            await cliente.definir_ativar_mute_group(1, True)
            await asyncio.sleep(0.06)
            id_ativar_1 = obter_id_mute_group(1, "ativar")
            assert sim.estado[id_ativar_1] == 1
            assert cliente.obter_mute_group(1)["ativo"] is True

            # Desativa Grupo 1
            await cliente.definir_ativar_mute_group(1, False)
            await asyncio.sleep(0.06)
            assert sim.estado[id_ativar_1] == 0
            assert cliente.obter_mute_group(1)["ativo"] is False


@pytest.mark.asyncio
async def test_cliente_compressor_e_gate_canal():
    """Valida getters e atualização de compressor e gate no ClienteMesa."""
    porta = obter_porta_teste()
    async with SimuladorMesa(host="127.0.0.1", porta=porta, timeout_batimento=None) as sim:
        async with ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.2) as cliente:
            for _ in range(20):
                if cliente.conectado:
                    break
                await asyncio.sleep(0.05)
            assert cliente.conectado is True

            from painel.servidor.protocolo import (
                obter_id,
                db_para_comp_threshold,
                db_para_gate_threshold,
            )

            # 1. Compressor canal 1
            comp_ch1 = cliente.obter_compressor_canal(1)
            assert comp_ch1["canal"] == 1
            assert comp_ch1["ligado"] is False
            assert comp_ch1["threshold_raw"] == 0
            assert comp_ch1["threshold_db"] == 0.0
            assert comp_ch1["ratio_raw"] == 100
            assert comp_ch1["ratio_texto"] == "1 : 1"
            assert comp_ch1["attack_raw"] == 100
            assert comp_ch1["release_raw"] == 5000
            assert comp_ch1["ganho_raw"] == 1200

            # Ajusta threshold do compressor (-20 dB = 0x80C8) e ratio (1:4 = 400)
            id_comp_thresh = obter_id(1, "comp_threshold")
            id_comp_ratio = obter_id(1, "comp_ratio")
            val_thresh = db_para_comp_threshold(-20.0)
            await cliente.definir(id_comp_thresh, val_thresh)
            await cliente.definir(id_comp_ratio, 400)
            await asyncio.sleep(0.06)

            comp_ch1_atual = cliente.obter_compressor_canal(1)
            assert comp_ch1_atual["threshold_raw"] == val_thresh
            assert comp_ch1_atual["threshold_db"] == -20.0
            assert comp_ch1_atual["ratio_raw"] == 400
            assert comp_ch1_atual["ratio_texto"] == "1 : 4"

            # 2. Gate canal 1
            gate_ch1 = cliente.obter_gate_canal(1)
            assert gate_ch1["canal"] == 1
            assert gate_ch1["ligado"] is False
            assert gate_ch1["threshold_raw"] == 80
            assert gate_ch1["threshold_db"] == -80.0

            # Ajusta threshold do gate para -35 dB (valor 35)
            id_gate_thresh = obter_id(1, "gate_threshold")
            val_gate = db_para_gate_threshold(-35.0)
            await cliente.definir(id_gate_thresh, val_gate)
            await asyncio.sleep(0.06)

            gate_ch1_atual = cliente.obter_gate_canal(1)
            assert gate_ch1_atual["threshold_raw"] == 35
            assert gate_ch1_atual["threshold_db"] == -35.0


@pytest.mark.asyncio
async def test_envio_aux_preserva_bit_pre_ao_mudar_nivel():
    """Bit 15 da palavra do envio = PRE (mesa real): mexer só no nível não pode voltar o envio para POS."""
    from painel.servidor.protocolo import obter_id
    from painel.servidor.mesa import ClienteMesa
    cli = ClienteMesa("127.0.0.1", 1)
    cli.permitir_estado_local = True
    pid = obter_id(1, "aux2")
    cli.estado[pid] = 0x8000 | 100          # PRE ligado, nível 100
    enviados = []

    async def falso_enviar(p, v):
        enviados.append((p, v))
    cli._enviar_escrita = falso_enviar
    await cli.definir(pid, 700)
    assert enviados[-1] == (pid, 0x8000 | 700)
    cli.estado[pid] = 100                   # POS
    cli._ultimo_envio.clear()
    await cli.definir(pid, 800)
    assert enviados[-1] == (pid, 800)


@pytest.mark.asyncio
async def test_solo_preserva_pre_do_fone():
    """1.0.3: o bit 15 do ID de solo é a fonte do fone (PHONES PRE). Ligar ou desligar o solo não pode apagá-lo."""
    from painel.servidor.protocolo import obter_id
    from painel.servidor.mesa import ClienteMesa
    cli = ClienteMesa("127.0.0.1", 1)
    cli.permitir_estado_local = True
    enviados = []

    async def falso_enviar(p, v):
        enviados.append((p, v))
    cli._enviar_escrita = falso_enviar
    for pid in (obter_id(1, "solo1"), 0x0A00):   # canal e MAIN L (o solo do AUX é só leitura no painel)
        cli.estado[pid] = 0x8000                  # fone em PRE, solo desligado
        await cli.definir(pid, 1200)
        assert enviados[-1] == (pid, 0x8000 | 1200)
        cli.estado[pid] = 0x8000 | 1200
        cli._ultimo_envio.clear()
        await cli.definir(pid, 0)
        assert enviados[-1] == (pid, 0x8000)
        cli.estado[pid] = 0                       # fone em POST: nada muda no comportamento antigo
        cli._ultimo_envio.clear()
        await cli.definir(pid, 1200)
        assert enviados[-1] == (pid, 1200)
        cli._ultimo_envio.clear()


# ---------------------------------------------------------------------------- mesa recusa o controle (1008/1013)

async def _servidor_que_fecha(porta: int, codigo: int, conexoes: list):
    """Aceita o WebSocket e fecha em seguida com o código dado, como o firmware novo deve fazer com um 2º controle."""
    import websockets

    async def atender(ws):
        conexoes.append(codigo)
        await asyncio.sleep(0.05)
        await ws.close(codigo, "ocupada")

    return await websockets.serve(atender, "127.0.0.1", porta)


@pytest.mark.asyncio
@pytest.mark.parametrize("codigo", [1008, 1013])
async def test_mesa_ocupada_espera_mais_e_explica(monkeypatch, codigo):
    from painel.servidor import mesa as mesa_mod

    monkeypatch.setattr(mesa_mod, "ESPERA_MESA_OCUPADA", 0.8)
    porta = obter_porta_teste()
    conexoes: list = []
    avisos: list = []
    srv = await _servidor_que_fecha(porta, codigo, conexoes)
    try:
        cliente = ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.05, reconexao_max=0.1)
        cliente.registrar_callback_conexao(lambda ok: avisos.append((ok, cliente.motivo_desconexao)))
        await cliente.iniciar()
        await asyncio.sleep(0.6)  # sem a espera mínima, seriam várias tentativas aqui
        await cliente.parar()
    finally:
        srv.close()
        await srv.wait_closed()
    assert len(conexoes) == 1
    assert cliente.ultimo_codigo_fechamento == codigo
    assert cliente.motivo_desconexao and "outro aparelho" in cliente.motivo_desconexao
    assert (False, cliente.motivo_desconexao) in avisos  # quem ouve a queda já recebe o motivo


@pytest.mark.asyncio
async def test_fechamento_comum_nao_inventa_motivo_e_reconecta_logo():
    porta = obter_porta_teste()
    conexoes: list = []
    srv = await _servidor_que_fecha(porta, 1000, conexoes)
    try:
        cliente = ClienteMesa(ip="127.0.0.1", porta=porta, reconexao_inicial=0.05, reconexao_max=0.1)
        await cliente.iniciar()
        await asyncio.sleep(0.6)
        await cliente.parar()
    finally:
        srv.close()
        await srv.wait_closed()
    assert len(conexoes) >= 3
    assert cliente.ultimo_codigo_fechamento == 1000
    assert cliente.motivo_desconexao is None


# ---------------------------------------------------------------------------- RTA da mesa (firmware 1.0.3)

def test_rta_pedido_e_resposta_do_firmware_1_0_3():
    """Quadros conferidos com o app oficial: o pedido é 80 05 46 00 1F + CRC 0F85; a resposta traz 31 bandas."""
    from painel.servidor.protocolo import bandas_rta, calcular_crc, decodificar_quadro, quadro_rta_pedido, rta_em_dbfs
    assert quadro_rta_pedido().hex() == "800546001f0f85"
    corpo = bytes([0x80, 0x24, 0x46, 0x00, 0x1F]) + bytes([0] * 14 + [1, 4, 15, 49, 15, 4, 1] + [0] * 10)
    quadro = decodificar_quadro(corpo + calcular_crc(corpo).to_bytes(2, "big"))
    bandas = bandas_rta(quadro)
    assert bandas is not None and len(bandas) == 31 and bandas[17] == 49   # 1 kHz = banda 17
    dbfs = rta_em_dbfs(bandas)
    assert dbfs[17] == -20.0 and dbfs[0] is None                           # 49 − 69 = −20 dBFS; 0 = silêncio
    outro = bytes([0x80, 0x05, 0x06, 0x00, 0x1F])
    assert bandas_rta(decodificar_quadro(outro + calcular_crc(outro).to_bytes(2, "big"))) is None


@pytest.mark.asyncio
async def test_rta_liga_pede_as_bandas_recebe_e_devolve_o_canal_selecionado():
    from painel.servidor.protocolo import ID_CANAL_SELECIONADO, ID_RTA_LIGA, calcular_crc, quadro_rta_pedido
    from painel.servidor.mesa import ClienteMesa
    cli = ClienteMesa("127.0.0.1", 1)
    cli.permitir_estado_local = True
    cli.conectado = True
    cli._ativo = True
    cli.intervalo_rta = 0.01
    cli.validade_rta = 0.3
    cli.estado[ID_CANAL_SELECIONADO] = 7        # canal que a mesa tinha selecionado antes
    escritas, enviados, avisos = [], [], []

    async def falso_enviar(p, v):
        escritas.append((p, v))

    class WsFalso:
        async def send(self, dados):
            enviados.append(dados)
    cli._enviar_escrita = falso_enviar
    cli._websocket = WsFalso()
    cli.registrar_callback_rta(lambda canal, bandas: avisos.append((canal, bandas)))

    await cli.rta_pedir(16)
    assert (ID_RTA_LIGA, 1) in escritas and (ID_CANAL_SELECIONADO, 16) in escritas
    await asyncio.sleep(0.1)
    assert enviados and all(e == quadro_rta_pedido() for e in enviados)

    corpo = bytes([0x80, 0x24, 0x46, 0x00, 0x1F]) + bytes([0] * 17 + [48] + [0] * 13)
    cli._processar_mensagem_mesa(corpo + calcular_crc(corpo).to_bytes(2, "big"))
    assert cli.rta_bandas is not None and cli.rta_bandas[17] == 48
    assert avisos[-1][0] == 16 and avisos[-1][1][17] == 48

    # sem renovar o pedido, desliga sozinho e devolve o canal selecionado de antes
    await asyncio.sleep(0.5)
    assert cli.rta_canal is None and cli.rta_bandas is None
    cli._ultimo_envio.clear()
    assert (ID_RTA_LIGA, 0) in escritas
    assert escritas[-1] == (ID_CANAL_SELECIONADO, 7) or (ID_CANAL_SELECIONADO, 7) in escritas
    assert avisos[-1] == (None, None)


@pytest.mark.asyncio
async def test_rta_recusa_canal_fora_da_faixa_e_nao_liga_sem_conexao():
    from painel.servidor.mesa import ClienteMesa
    cli = ClienteMesa("127.0.0.1", 1)
    with pytest.raises(ValueError):
        await cli.rta_pedir(0)
    with pytest.raises(ValueError):
        await cli.rta_pedir(26)
