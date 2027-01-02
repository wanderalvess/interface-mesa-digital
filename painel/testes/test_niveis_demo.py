"""Níveis dos medidores do Modo Demonstração (música de treino a 96 BPM)."""
from painel.servidor.api import byte_do_nivel_demo, niveis_demo


def test_todos_os_canais_de_1_a_16_dentro_da_faixa():
    for t in (0.0, 0.1, 1.3, 7.77, 42.0):
        n = niveis_demo(t)
        assert sorted(n) == list(range(1, 17))
        assert all(0 <= v <= 240 for v in n.values())


def test_bumbo_bate_no_tempo_e_cai():
    passo = 60 / 96 / 4
    no_tempo = niveis_demo(0.0)[1]          # passo 0: bumbo toca
    depois = niveis_demo(passo * 0.9)[1]    # fim do passo: já caiu
    fora = niveis_demo(passo * 1.0)[1]      # passo 1: bumbo quieto
    assert no_tempo > depois
    assert fora < no_tempo


def test_caixa_so_nos_tempos_2_e_4():
    passo = 60 / 96 / 4
    assert niveis_demo(passo * 4)[2] > niveis_demo(passo * 2)[2]
    assert niveis_demo(passo * 12)[2] > niveis_demo(passo * 8)[2]


def test_demo_prepara_canais_1_a_16_com_som():
    """Faders em -10 dB e mute 1 (com som) nos canais que tocam; o resto fica quieto."""
    from painel.servidor.api import GerenciadorModoDemo
    from painel.servidor.protocolo import ID_MASTER_FADER_L, ID_MASTER_MUTE_L, obter_id
    from painel.servidor.simulador import SimuladorMesa

    g = GerenciadorModoDemo()
    g.simulador = SimuladorMesa(porta=0)
    g._preparar_estado_demo()
    est = g.simulador.estado
    for ch in range(1, 17):
        assert est[obter_id(ch, "fader")] == 1100
        assert est[obter_id(ch, "mute")] == 1
    assert est[obter_id(20, "fader")] == 0
    assert est[ID_MASTER_FADER_L] == 1200 and est[ID_MASTER_MUTE_L] == 1


def test_nivel_da_demo_vira_byte_que_o_medidor_mostra():
    """0..240 direto como byte ficava abaixo do piso da mesa (181): o medidor da demonstração nunca saía de "sem sinal"."""
    from painel.servidor.protocolo import BYTE_SEM_SINAL, normalizar_nivel

    bytes_ = [byte_do_nivel_demo(v) for v in range(0, 241)]
    assert bytes_ == sorted(bytes_)
    assert all(BYTE_SEM_SINAL <= b < 255 for b in bytes_)
    assert normalizar_nivel(byte_do_nivel_demo(0)) == 0.0
    assert 0.5 < normalizar_nivel(byte_do_nivel_demo(190)) < 0.8


def test_medidores_da_demo_mexem_e_o_master_respeita_o_mute():
    from painel.servidor.api import GerenciadorModoDemo
    from painel.servidor.protocolo import BYTE_SEM_SINAL, ID_MEDIDOR_MASTER, extrair_byte_canal, id_medidor_canal, normalizar_nivel, obter_id
    from painel.servidor.simulador import SimuladorMesa

    g = GerenciadorModoDemo()
    g.simulador = SimuladorMesa(porta=0)
    g._preparar_estado_demo()
    g._aplicar_niveis(niveis_demo(0.0))
    med = g.simulador.medidores
    assert normalizar_nivel(extrair_byte_canal(med[id_medidor_canal(1)], 1)) > 0.4  # bumbo no tempo
    assert (med[ID_MEDIDOR_MASTER] & 0xFF) > BYTE_SEM_SINAL
    for ch in range(1, 17):
        g.simulador.estado[obter_id(ch, "mute")] = 0  # 0 = mutado
    g._aplicar_niveis(niveis_demo(0.0))
    assert (med[ID_MEDIDOR_MASTER] & 0xFF) == BYTE_SEM_SINAL
