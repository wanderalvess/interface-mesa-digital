"""Níveis dos medidores do Modo Demonstração (música de treino a 96 BPM)."""
from painel.servidor.api import niveis_demo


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
