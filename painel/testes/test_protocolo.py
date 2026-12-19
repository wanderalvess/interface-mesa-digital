"""Testes unitários do módulo de protocolo da mesa AXIOS 24S.

Valida os critérios de aceite da Etapa 1 do plano de desenvolvimento:
- Cálculo exato de CRC com amostras reais de PROTOCOLO.md
- Geração de quadro_set e quadro_leitura
- Leitura e decodificação de quadros
- Mapa de IDs por canal e master
- Regras estritas de segurança (rejeição de IDs desconhecidos e valores fora de faixa)
"""

import pytest

from painel.servidor.protocolo import (
    calcular_crc,
    decodificar_quadro,
    eh_id_permitido,
    fader_para_porcentagem,
    ler_quadros,
    ler_um_quadro,
    obter_id,
    obter_parametro,
    obter_todos_ids,
    porcentagem_para_fader,
    quadro_batimento,
    quadro_leitura,
    quadro_mudanca,
    quadro_resposta_batimento,
    quadro_set,
    validar_crc,
    validar_parametro,
    TIPO_CONSULTA,
    TIPO_ESCRITA,
    TIPO_MUDANCA,
)


class TestCrc:
    """Testes de integridade e cálculo de CRC-16/MODBUS com amostras reais."""

    def test_crc_amostras_reais(self):
        # Amostras documentadas em PROTOCOLO.md
        # 1. Escrita fader CH24 = 843 (0x034b) -> CRC 4eff
        corpo_fader = bytes.fromhex("80070305de034b")
        assert calcular_crc(corpo_fader).to_bytes(2, "big").hex() == "4eff"

        # 2. Escrita mute CH24 = 1 -> CRC 89df
        corpo_mute = bytes.fromhex("80070305dc0001")
        assert calcular_crc(corpo_mute).to_bytes(2, "big").hex() == "89df"

        # 3. Batimento do cliente -> CRC 7f13
        corpo_batimento = bytes.fromhex("80070600000000")
        assert calcular_crc(corpo_batimento).to_bytes(2, "big").hex() == "7f13"

        # 4. Resposta da mesa ao batimento -> CRC 63f5
        corpo_resp = bytes.fromhex("800b060000000000000000")
        assert calcular_crc(corpo_resp).to_bytes(2, "big").hex() == "63f5"

        # 5. Pedido/consulta tipo 0x06 (IDs 0x000d, 0x001a, 0x0027) -> CRC 4081
        corpo_consulta = bytes.fromhex("800906000d001a0027")
        assert calcular_crc(corpo_consulta).to_bytes(2, "big").hex() == "4081"

    def test_validar_crc_quadro_valido(self):
        quadro = bytes.fromhex("80070305de034b4eff")
        assert validar_crc(quadro) is True

    def test_validar_crc_quadro_corrompido(self):
        # CRC alterado
        quadro_corrompido = bytes.fromhex("80070305de034b0000")
        assert validar_crc(quadro_corrompido) is False

    def test_validar_crc_quadro_curto(self):
        assert validar_crc(b"\x80\x01") is False

    def test_validar_crc_cabecalho_errado(self):
        assert validar_crc(bytes.fromhex("81070305de034b4eff")) is False

    def test_validar_crc_tamanho_errado(self):
        # LEN diz 0x08, mas o quadro tem 9 bytes (LEN deveria ser 0x07)
        assert validar_crc(bytes.fromhex("80080305de034b4eff")) is False


class TestCriteriosAceiteEtapa1:
    """Valida os critérios de aceite explícitos da seção 6 do plano."""

    def test_criterio_fader_canal_24(self):
        # quadro_set(0x05de, 0x034b).hex() == "80070305de034b4eff"
        quadro = quadro_set(0x05DE, 0x034B)
        assert quadro.hex() == "80070305de034b4eff"

    def test_criterio_mute_canal_24(self):
        # quadro_set(0x05dc, 1).hex() == "80070305dc000189df"
        quadro = quadro_set(0x05DC, 1)
        assert quadro.hex() == "80070305dc000189df"


class TestSegurancaParametros:
    """Validação de segurança da Seção 4 (rejeição de IDs desconhecidos e faixas)."""

    def test_rejeita_id_desconhecido(self):
        id_invalido = 0x9999
        assert not eh_id_permitido(id_invalido)

        with pytest.raises(ValueError, match="não está na lista permitida"):
            validar_parametro(id_invalido, 100)

        with pytest.raises(ValueError, match="não está na lista permitida"):
            quadro_set(id_invalido, 100)

    def test_rejeita_fader_fora_da_faixa(self):
        id_fader = obter_id(1, "fader")  # 0x004c
        # Acima de 1300
        with pytest.raises(ValueError, match="fora da faixa permitida"):
            quadro_set(id_fader, 1301)
        # Negativo
        with pytest.raises(ValueError, match="fora da faixa permitida"):
            quadro_set(id_fader, -1)

    def test_rejeita_mute_fora_da_faixa(self):
        id_mute = obter_id(1, "mute")  # 0x004a
        with pytest.raises(ValueError, match="fora da faixa permitida"):
            quadro_set(id_mute, 2)
        with pytest.raises(ValueError, match="fora da faixa permitida"):
            quadro_set(id_mute, -1)

    def test_rejeita_pan_fora_da_faixa(self):
        id_pan = obter_id(1, "pan")  # 0x004b
        with pytest.raises(ValueError, match="fora da faixa permitida"):
            quadro_set(id_pan, 201)

    def test_rejeita_ganho_fora_da_faixa(self):
        id_ganho = obter_id(1, "ganho")  # 0x0048
        with pytest.raises(ValueError, match="fora da faixa permitida"):
            quadro_set(id_ganho, 64)

    def test_rejeita_aux1_fora_da_faixa(self):
        id_aux1 = obter_id(1, "aux1")  # 0x004d
        with pytest.raises(ValueError, match="fora da faixa permitida"):
            quadro_set(id_aux1, 1201)

    def test_rejeita_solo_invalido(self):
        id_solo = obter_id(1, "solo")  # 0x0057
        with pytest.raises(ValueError, match="Solo aceita apenas 0"):
            quadro_set(id_solo, 1)
        with pytest.raises(ValueError, match="Solo aceita apenas 0"):
            quadro_set(id_solo, 500)
        with pytest.raises(ValueError, match="Solo aceita apenas 0"):
            quadro_set(id_solo, 1199)

    def test_aceita_solo_0_e_1200(self):
        id_solo = obter_id(1, "solo")  # 0x0057
        q0 = quadro_set(id_solo, 0)
        q1200 = quadro_set(id_solo, 1200)
        assert len(q0) == 9
        assert len(q1200) == 9


class TestMapaIDs:
    """Valida o mapeamento por canais conforme PROTOCOLO.md."""

    def test_mapa_canal_1(self):
        assert obter_id(1, "ganho") == 0x0048
        assert obter_id(1, "mute") == 0x004A
        assert obter_id(1, "pan") == 0x004B
        assert obter_id(1, "fader") == 0x004C
        assert obter_id(1, "aux1") == 0x004D
        assert obter_id(1, "solo") == 0x0057
        assert obter_id(1, "solo2") == 0x0058

    def test_mapa_canal_2(self):
        # Passo de 62 (0x3E)
        assert obter_id(2, "ganho") == 0x0086
        assert obter_id(2, "mute") == 0x0088
        assert obter_id(2, "pan") == 0x0089
        assert obter_id(2, "fader") == 0x008A
        assert obter_id(2, "aux1") == 0x008B
        assert obter_id(2, "solo") == 0x0095
        assert obter_id(2, "solo2") == 0x0096

    def test_mapa_canal_24(self):
        # Passo de 62 * 23 = 1426 (0x0592)
        assert obter_id(24, "ganho") == 0x05DA
        assert obter_id(24, "mute") == 0x05DC
        assert obter_id(24, "pan") == 0x05DD
        assert obter_id(24, "fader") == 0x05DE
        assert obter_id(24, "aux1") == 0x05DF
        assert obter_id(24, "solo") == 0x05E9
        assert obter_id(24, "solo2") == 0x05EA

    def test_mapa_master(self):
        assert obter_id("master", "fader_l") == 0x09F4
        assert obter_id("master", "fader_r") == 0x0A61
        assert obter_id("master", "mute_l") == 0x09F6
        assert obter_id("master", "mute_r") == 0x0A63

    def test_total_parametros_permitidos(self):
        todos = obter_todos_ids()
        # 24 canais * 50 controles = 1200 controles de canal:
        #   (ganho, mute, pan, fader, 48v, gate, gate_threshold, fase, compressor, comp_ratio, comp_attack, comp_release, comp_threshold, comp_ganho,
        #    atraso, aux1..8, main_l, main_r, fx1, fx2, solo1, solo2,
        #    hp_freq, 5 bandas * 4 parâmetros [tipo, freq, ganho, q] = 21 parâmetros de EQ por canal)
        # Master: 2 faders, 2 mutes, 4 solos, 2 atrasos, 2 bypasses, 2 HP, 2 LP, 56 bandas = 72 controles
        # DCA 1..4: 4 * 4 (liga, fader, mask 1..16, mask 17..24) = 16 controles
        # Grupos de Mute 1..4: 4 * 3 (ativar, mask 1..16, mask 17..24) = 12 controles
        # Mídia: 3 controles (status, trava, modo) = 3 controles
        # GEQ da saída (2 lados * (15 bandas + ON)) = 32, Hi-Z dos CH1 e CH2 = 2, LINKs (somente leitura) = 2: 35 controles
        # Total = 1338 parâmetros permitidos
        assert len(todos) == 2417  # 2385 + 32: USB de gravação REC IN (0x0ADF..0x0AEE) e REC OUT (0x0AEF..0x0AFE), mapeado em 2026-12-19; 2371 + 14: gerador de sinal SIGNAL (liga, modo, frequência, volume e 10 destinos, mesa real 2026-12-19); 2355 + 16: fase e modo (subgrupo, limiter, ceiling) dos 8 AUX e atraso do AUX gravável (firmware 1.0.3); 2337 + 18: GEQ de insert A e B (firmware 1.0.3); 2331 + 6: solo do DIGI (4), modo de solo e limpar solo (firmware 1.0.3); 2223 + 108: balance dos envios (26 fontes × 4 pares) e PAN dos 4 pares de AUX linkados (firmware 1.0.3); 2221 + 2: RTA da mesa (0x0CD7) e canal selecionado (0x003A), firmware 1.0.3; 2149 + 72: detector e sidechain do gate e do compressor dos 24 canais (firmware 1.0.3, app oficial 2026-12-18); 2117 + 32: roteamento SYSTEM > INPUT (24) e OUTPUT (8), IDs 0x0B2F..0x0B48 e 0x0B49..0x0B50 (mesa real 2026-12-15); 2113 + 4: máscara dos AUX 5..8 dos 4 grupos de mute (base+2, 2026-12-15); 2041 + 72: processamento do DIGI L e R (gate, compressor, bypass/HP/LP/modos e 5 bandas do EQ; canais 25 e 26, mesa real 2026-12-15); 2017 + 24: bypass do EQ dos 24 canais (ID 0x0064 + 62*(c-1), 0 = bypass ligado; mesa real 2026-12-15); 2013 + 4: tipo/inclinação do HP e do LP do Master L e R (2026-12-14); 1993 + 20: tipo/inclinação do HP e do LP dos AUX 1..8 e dos FX1/FX2 (2026-12-14); 1945 + 48: tipo/inclinação do HP e do LP dos 24 canais (2026-12-14); 1945 = 1921 + 24: LP dos 24 canais (2026-12-14), HP/LP dos FX liberados (sem mudar a contagem); 1885 + 36: tipo (leitura), parâmetros 1 e 2 e PEQ (bypass, HP, LP, 4 bandas) dos retornos FX1 e FX2 (2026-12-14); 1701 + 184: bypass, HP, LP e PEQ de 7 bandas dos AUX 1..8 liberados (2026-12-14); 1683 + 18: envios do DIGI para AUX1..8 e MAIN (2026-12-06); 1611 + 72: gate attack, decay e hold dos 24 canais (2026-12-05); antes +6: DIGI pan, atraso e fase
        for pid in todos:
            info = obter_parametro(pid)
            assert info is not None
            assert info.min_val <= info.max_val

    def test_eq_aux_escrita_liberada(self):
        """EQ dos AUX (confirmado na mesa real em 2026-12-14): HP, LP, PEQ e bypass gravam; fora da faixa é recusado."""
        from painel.servidor.protocolo import validar_parametro
        for k in (1, 8):
            F = 0x068C + 0x6D * (k - 1)
            validar_parametro(F + 0xF, 1)
            validar_parametro(F + 0x12, 100)
            validar_parametro(F + 0x12, 0x8000 | 196)
            validar_parametro(F + 0x14, 20000)
            validar_parametro(F + 0x16, 1000)
            validar_parametro(F + 0x17 + 4 * 6, 620)
            validar_parametro(F + 0x18, 100)
            for pid, ruim in ((F + 0x12, 500), (F + 0x14, 10), (F + 0x17, 700), (F + 0x17 + 4, 300), (F + 0x18, 5), (F + 0x16, 30000)):
                with pytest.raises(ValueError):
                    validar_parametro(pid, ruim)
            # tipo da banda (F+0x15) e GEQ tipo/freq/Q continuam fora da lista
            for pid in (F + 0x15, F + 0x31, F + 0x32, F + 0x34, F + 0x13):
                with pytest.raises(ValueError):
                    validar_parametro(pid, 1)

    def test_atraso_do_canal_faixa_e_conversoes(self):
        """Valida endereçamento de atraso (0x005C), faixa 0..100 (10,0 ms, máximo real da mesa) e conversão 0,1 ms."""
        from painel.servidor.protocolo import (
            BASE_ATRASO,
            ATRASO_CANAL_MAX,
            atraso_para_ms,
            ms_para_atraso,
            validar_parametro,
        )
        assert ATRASO_CANAL_MAX == 100
        for c in (1, 24):
            id_atraso = BASE_ATRASO + 62 * (c - 1)
            assert obter_id(c, "atraso") == id_atraso
            assert obter_id(c, "delay") == id_atraso

            # Faixa válida: 0 a 100 (10,0 ms)
            validar_parametro(id_atraso, 0)
            validar_parametro(id_atraso, 46)
            validar_parametro(id_atraso, 100)

            # Fora da faixa: rejeitado
            with pytest.raises(ValueError):
                validar_parametro(id_atraso, -1)
            with pytest.raises(ValueError):
                validar_parametro(id_atraso, 101)

        # Conversões: 100 = 10,0 ms
        assert atraso_para_ms(0) == 0.0
        assert atraso_para_ms(100) == 10.0
        assert atraso_para_ms(46) == 4.6
        assert atraso_para_ms(100) == 10.0

        assert ms_para_atraso(0.0) == 0
        assert ms_para_atraso(10.0) == 100
        assert ms_para_atraso(4.6) == 46
        assert ms_para_atraso(10.0) == 100
        assert ms_para_atraso(100.0) == 100  # acima do máximo fica limitado em 10,0 ms

    def test_chaves_do_canal_gate_fase_compressor(self):
        """Valida endereçamento, faixas (0..1) e valores padrão de gate, fase e compressor."""
        from painel.servidor.protocolo import (
            BASE_GATE,
            BASE_FASE,
            BASE_COMPRESSOR,
            validar_parametro,
        )
        for c in (1, 24):
            off = 62 * (c - 1)
            id_gate = BASE_GATE + off
            id_fase = BASE_FASE + off
            id_comp = BASE_COMPRESSOR + off

            assert obter_id(c, "gate") == id_gate
            assert obter_id(c, "fase") == id_fase
            assert obter_id(c, "compressor") == id_comp

            # Faixa válida: 0 e 1
            validar_parametro(id_gate, 0)
            validar_parametro(id_gate, 1)
            validar_parametro(id_fase, 0)
            validar_parametro(id_fase, 1)
            validar_parametro(id_comp, 0)
            validar_parametro(id_comp, 1)

            # Fora da faixa: rejeita
            with pytest.raises(ValueError):
                validar_parametro(id_gate, 2)
            with pytest.raises(ValueError):
                validar_parametro(id_fase, 2)
            with pytest.raises(ValueError):
                validar_parametro(id_comp, 2)

    def test_eq_parametrico_canal_enderecos_e_validacao(self):
        """Valida EQ paramétrico do canal (5 bandas + HP), bit 15 e faixas seguras."""
        from painel.servidor.protocolo import (
            BASE_CANAL_HP_FREQ,
            BASE_CANAL_EQ_BANDA,
            NUM_BANDAS_EQ_CANAL,
            EQ_CANAL_GANHO_MIN,
            EQ_CANAL_GANHO_MAX,
            EQ_CANAL_Q_MIN,
            EQ_CANAL_Q_MAX,
            EQ_CANAL_FREQ_MIN,
            EQ_CANAL_FREQ_MAX,
            obter_id_eq_canal,
            validar_parametro,
        )

        # 1. Endereçamento CH1
        assert obter_id(1, "hp_freq") == 0x0067
        assert obter_id_eq_canal(1, "hp") == 0x0067
        assert obter_id_eq_canal(1, "tipo", 1) == 0x006A
        assert obter_id_eq_canal(1, "freq", 1) == 0x006B
        assert obter_id_eq_canal(1, "ganho", 1) == 0x006C
        assert obter_id_eq_canal(1, "q", 1) == 0x006D

        # CH1 Banda 2
        assert obter_id_eq_canal(1, "freq", 2) == 0x006F
        # CH1 Banda 3 Ganho
        assert obter_id_eq_canal(1, "ganho", 3) == 0x0074

        # 2. HP é gravável só de 20 a 400 Hz; o bit 15 (filtro desligado) é aceito junto com a frequência
        info_hp = obter_parametro(0x0067)
        assert info_hp is not None
        assert info_hp.somente_leitura is False
        validar_parametro(0x0067, 100)
        validar_parametro(0x0067, 0x8000 | 196)
        for fora in (19, 401, 0x8000 | 4010, 20000):  # 0x8000|4010 = 401,0 Hz (bit 15 = décimos de Hz)
            with pytest.raises(ValueError, match="fora da faixa"):
                validar_parametro(0x0067, fora)
        # o vizinho 0x68 é o tipo/inclinação do LP (gravável desde 2026-12-14); 0x66 é o do HP
        validar_parametro(0x0068, 21)
        validar_parametro(0x0066, 20)

        # 3. Tipo: as bandas 1 e 5 aceitam só sino (7) ou a prateleira delas (6 e 5); as bandas 2..4 seguem só leitura
        info_t1 = obter_parametro(0x006A)
        assert info_t1 is not None
        assert info_t1.somente_leitura is False
        validar_parametro(0x006A, 7)
        validar_parametro(0x006A, 6)
        for invalido in (0, 5, 8):
            with pytest.raises(ValueError, match="inválido"):
                validar_parametro(0x006A, invalido)
        validar_parametro(obter_id_eq_canal(1, "tipo", 5), 5)
        with pytest.raises(ValueError, match="inválido"):
            validar_parametro(obter_id_eq_canal(1, "tipo", 5), 6)
        with pytest.raises(ValueError, match="somente leitura"):
            validar_parametro(obter_id_eq_canal(1, "tipo", 3), 7)

        # 4. Frequência (20..20000 Hz, aceita bit 15 ligado)
        id_f1 = obter_id_eq_canal(1, "freq", 1)
        validar_parametro(id_f1, 20)
        validar_parametro(id_f1, 1000)
        validar_parametro(id_f1, 20000)
        # Bit 15 ativo (0x8000 = filtro desligado)
        validar_parametro(id_f1, 1000 | 0x8000)
        # Fora da faixa
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_f1, 19)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_f1, 20001)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_f1, 10 | 0x8000)

        # 5. Ganho (380..620 = -12 a +12 dB)
        id_g1 = obter_id_eq_canal(1, "ganho", 1)
        validar_parametro(id_g1, 380)
        validar_parametro(id_g1, 500)
        validar_parametro(id_g1, 620)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_g1, 379)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_g1, 621)

        # 6. Q (10..1000 = 0,10 a 10,00)
        id_q1 = obter_id_eq_canal(1, "q", 1)
        validar_parametro(id_q1, 10)
        validar_parametro(id_q1, 100)
        validar_parametro(id_q1, 1000)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_q1, 9)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_q1, 1001)

        # 7. Canais seguintes respeitam offset (62 * (c - 1))
        # CH2 HP = 0x0067 + 62 = 0x00A5
        assert obter_id_eq_canal(2, "hp") == 0x00A5
        # CH24 B5 Q = 0x006A + 4*4 + 3 + 62*23 = 0x007D + 1426 = 1551 (0x060F)
        assert obter_id_eq_canal(24, "q", 5) == 0x060F

    def test_dca_enderecos_e_mascaras(self):
        """Valida endereçamento dos 4 Grupos DCA (fader, máscaras) e bits de canal."""
        from painel.servidor.protocolo import (
            BASE_DCA,
            NUM_DCAS,
            obter_id_dca,
            validar_parametro,
        )

        # DCA 1: 0x0BCC (+0 fader, +3 mask 1..16, +4 mask 17..24)
        assert obter_id_dca(1, "fader") == 0x0BCC
        assert obter_id_dca(1, "mask_low") == 0x0BCF
        assert obter_id_dca(1, "mask_high") == 0x0BD0

        # DCA 2: 0x0BCC + 9 = 0x0BD5
        assert obter_id_dca(2, "fader") == 0x0BD5
        assert obter_id_dca(2, "mask_low") == 0x0BD8
        assert obter_id_dca(2, "mask_high") == 0x0BD9

        # DCA 3: 0x0BD5 + 9 = 0x0BDE
        assert obter_id_dca(3, "fader") == 0x0BDE
        assert obter_id_dca(3, "mask_low") == 0x0BE1
        assert obter_id_dca(3, "mask_high") == 0x0BE2

        # DCA 4: 0x0BDE + 9 = 0x0BE7
        assert obter_id_dca(4, "fader") == 0x0BE7
        assert obter_id_dca(4, "mask_low") == 0x0BEA
        assert obter_id_dca(4, "mask_high") == 0x0BEB

        # Fader faixa 0..1300
        validar_parametro(0x0BCC, 0)
        validar_parametro(0x0BCC, 1200)
        validar_parametro(0x0BCC, 1300)
        with pytest.raises(ValueError):
            validar_parametro(0x0BCC, 1301)

        # Máscara 1..16 (faixa 0..65535, CH9 = bit 8 = 256)
        id_mlow_1 = obter_id_dca(1, "mask_low")
        validar_parametro(id_mlow_1, 1 << 8)  # CH9 = 256
        assert (1 << (9 - 1)) == 256
        assert (1 << (1 - 1)) == 1
        assert (1 << (16 - 1)) == 32768
        validar_parametro(id_mlow_1, 65535)
        with pytest.raises(ValueError):
            validar_parametro(id_mlow_1, 65536)

        # Máscara 17..24 (faixa 0..255, CH24 = bit 7 = 128)
        id_mhigh_1 = obter_id_dca(1, "mask_high")
        validar_parametro(id_mhigh_1, 1 << 7)  # CH24 = 128
        assert (1 << (24 - 17)) == 128
        assert (1 << (17 - 17)) == 1
        validar_parametro(id_mhigh_1, 255)
        with pytest.raises(ValueError):
            validar_parametro(id_mhigh_1, 256)

    def test_grupos_de_mute_enderecos_e_mascaras(self):
        """Valida endereçamento dos 4 Grupos de Mute e máscaras."""
        from painel.servidor.protocolo import (
            BASE_MUTE_GROUP,
            NUM_MUTE_GROUPS,
            obter_id_mute_group,
            validar_parametro,
        )

        # MG 1: base 0x0BF2 (+0 mask 1..16, +1 mask 17..24)
        assert obter_id_mute_group(1, "mask_low") == 0x0BF2
        assert obter_id_mute_group(1, "mask_high") == 0x0BF3

        # MG 2: base 0x0BF2 + 5 = 0x0BF7
        assert obter_id_mute_group(2, "mask_low") == 0x0BF7
        assert obter_id_mute_group(2, "mask_high") == 0x0BF8

        # MG 3: base 0x0BF7 + 5 = 0x0BFC
        assert obter_id_mute_group(3, "mask_low") == 0x0BFC
        assert obter_id_mute_group(3, "mask_high") == 0x0BFD

        # MG 4: base 0x0BFC + 5 = 0x0C01
        assert obter_id_mute_group(4, "mask_low") == 0x0C01
        assert obter_id_mute_group(4, "mask_high") == 0x0C02

        # Validações de faixa
        validar_parametro(0x0BF2, 65535)
        with pytest.raises(ValueError):
            validar_parametro(0x0BF2, 65536)

        validar_parametro(0x0BF3, 128)  # CH24 no MG 1
        validar_parametro(0x0BF3, 255)
        validar_parametro(0x0BF3, 0x0F00)  # bits 8..15 = DIGI, FX e AUX1..4 (mesa real, 2026-12-15)
        with pytest.raises(ValueError):
            validar_parametro(0x0BF3, 65536)


class TestMontagemQuadros:
    """Testes de montagem de quadros de consulta, batimento e mudança."""

    def test_quadro_batimento(self):
        quadro = quadro_batimento()
        assert quadro.hex() == "800706000000007f13"
        assert validar_crc(quadro) is True

    def test_quadro_resposta_batimento(self):
        quadro = quadro_resposta_batimento()
        assert quadro.hex() == "800b06000000000000000063f5"
        assert validar_crc(quadro) is True

    def test_quadro_leitura(self):
        # Amostra real de consulta de 3 IDs: 0x000d, 0x001a, 0x0027
        quadro = quadro_leitura([0x000D, 0x001A, 0x0027])
        assert quadro.hex() == "800906000d001a00274081"
        assert validar_crc(quadro) is True

    def test_quadro_leitura_vazia_rejeitada(self):
        with pytest.raises(ValueError, match="não pode estar vazia"):
            quadro_leitura([])

    def test_quadro_mudanca(self):
        # Monta quadro 0x25 com dois pares (0x0057=1200, 0x0058=0)
        quadro = quadro_mudanca([(0x0057, 1200), (0x0058, 0)])
        assert len(quadro) == 13  # 3 cabecalho + 8 dados + 2 crc
        assert quadro[0] == 0x80
        assert quadro[1] == 0x0B  # 13 - 2 = 11 (0x0b)
        assert quadro[2] == TIPO_MUDANCA
        assert validar_crc(quadro) is True


class TestLeituraQuadros:
    """Testes de decodificação e parsing de fluxos binários."""

    def test_ler_quadro_escrita(self):
        dados = bytes.fromhex("80070305de034b4eff")
        quadros = ler_quadros(dados)
        assert len(quadros) == 1
        q = quadros[0]
        assert q.tipo == TIPO_ESCRITA
        assert q.eh_escrita is True
        assert q.pares == [(0x05DE, 0x034B)]

    def test_ler_quadro_mudanca_multiplos_pares(self):
        quadro_original = quadro_mudanca([(0x004C, 500), (0x008A, 750)])
        quadros = ler_quadros(quadro_original)
        assert len(quadros) == 1
        q = quadros[0]
        assert q.tipo == TIPO_MUDANCA
        assert q.eh_mudanca is True
        assert q.pares == [(0x004C, 500), (0x008A, 750)]

    def test_ler_quadro_batimento(self):
        quadros = ler_quadros(quadro_batimento())
        assert len(quadros) == 1
        q = quadros[0]
        assert q.tipo == TIPO_CONSULTA
        assert q.eh_batimento is True
        assert q.ids == [0x0000, 0x0000]

    def test_ler_quadros_concatenados(self):
        q1 = bytes.fromhex("80070305de034b4eff")
        q2 = bytes.fromhex("80070305dc000189df")
        q3 = quadro_batimento()
        fluxo = q1 + q2 + q3

        quadros = ler_quadros(fluxo)
        assert len(quadros) == 3
        assert quadros[0].pares == [(0x05DE, 0x034B)]
        assert quadros[1].pares == [(0x05DC, 1)]
        assert quadros[2].eh_batimento is True

    def test_ler_quadro_com_lixo_antes(self):
        lixo = b"\x01\x02\x03\x99"
        q = bytes.fromhex("80070305de034b4eff")
        quadros = ler_quadros(lixo + q)
        assert len(quadros) == 1
        assert quadros[0].pares == [(0x05DE, 0x034B)]

    def test_ler_um_quadro_incompleto(self):
        # Metade de um quadro
        parcial = bytes.fromhex("80070305")
        q, resto = ler_um_quadro(parcial)
        assert q is None
        assert resto == parcial


class TestConversoesFader:
    """Testes de conversão entre escala interna (0..1300) e porcentagem (0..100%)."""

    def test_fader_para_porcentagem(self):
        assert fader_para_porcentagem(0) == 0.0
        assert fader_para_porcentagem(1300) == 100.0
        assert fader_para_porcentagem(650) == 50.0
        # Clamping
        assert fader_para_porcentagem(-10) == 0.0
        assert fader_para_porcentagem(1500) == 100.0

    def test_porcentagem_para_fader(self):
        assert porcentagem_para_fader(0.0) == 0
        assert porcentagem_para_fader(100.0) == 1300
        assert porcentagem_para_fader(50.0) == 650
        # Clamping
        assert porcentagem_para_fader(-5.0) == 0
        assert porcentagem_para_fader(120.0) == 1300


def test_resposta_de_leitura_real_da_mesa():
    """Amostra capturada na mesa real (2026-11-12): pedido de 4 IDs, resposta tipo 0x06 com pares."""
    from painel.servidor.protocolo import ler_quadros

    resposta = bytes.fromhex("801306004c000000480000004a000105de01f4ab9f")
    quadros = ler_quadros(resposta)
    assert len(quadros) == 1
    assert quadros[0].tipo == 0x06
    assert dict(quadros[0].pares) == {0x004C: 0, 0x0048: 0, 0x004A: 1, 0x05DE: 500}


# Pontos medidos na mesa real (tela x valor lido), 2026-11-12: ferramentas/calibrar.py
PONTOS_CALIBRACAO_FADER = [
    (-70.0, 500), (-60.0, 600), (-41.7, 783), (-40.0, 800), (-30.0, 900), (-25.0, 950),
    (-18.3, 1017), (-15.0, 1050), (-11.7, 1083), (0.0, 1200), (0.7, 1207), (1.4, 1214),
    (4.3, 1243), (5.0, 1250), (7.0, 1270), (8.0, 1280), (10.0, 1300),
]


@pytest.mark.parametrize("db,valor", PONTOS_CALIBRACAO_FADER)
def test_calibracao_fader_pontos_reais(db, valor):
    from painel.servidor.protocolo import db_para_fader, fader_para_db

    assert fader_para_db(valor) == db
    assert db_para_fader(db) == valor


def test_fader_zero_e_menos_infinito_e_limites():
    from painel.servidor.protocolo import db_para_fader, fader_para_db

    assert fader_para_db(0) is None
    assert db_para_fader(None) == 0
    assert db_para_fader(-200) == 500   # abaixo de -70 dB fica em -70 dB (o painel nunca manda valor fora da faixa)
    assert db_para_fader(50) == 1300    # acima de +10 dB fica no topo


def test_novos_controles_canal_obter_id_e_faixas():
    from painel.servidor.protocolo import obter_id, obter_parametro, validar_parametro

    # Canal 1
    assert obter_id(1, "48v") == 0x0041
    assert obter_id(1, "aux1") == 0x004D
    assert obter_id(1, "aux2") == 0x004E
    assert obter_id(1, "aux8") == 0x0054
    assert obter_id(1, "main_l") == 0x0055
    assert obter_id(1, "main_r") == 0x0056
    assert obter_id(1, "fx1") == 0x0059
    assert obter_id(1, "fx2") == 0x005A

    # Canal 24 (off = 62 * 23 = 1426 = 0x0592)
    off24 = 62 * 23
    assert obter_id(24, "48v") == 0x0041 + off24
    assert obter_id(24, "aux1") == 0x004D + off24
    assert obter_id(24, "aux8") == 0x0054 + off24
    assert obter_id(24, "main_l") == 0x0055 + off24
    assert obter_id(24, "main_r") == 0x0056 + off24
    assert obter_id(24, "fx1") == 0x0059 + off24
    assert obter_id(24, "fx2") == 0x005A + off24

    # Faixas
    validar_parametro(obter_id(1, "48v"), 0)
    validar_parametro(obter_id(1, "48v"), 1)
    with pytest.raises(ValueError):
        validar_parametro(obter_id(1, "48v"), 2)

    validar_parametro(obter_id(1, "aux1"), 0)
    validar_parametro(obter_id(1, "aux1"), 1200)
    with pytest.raises(ValueError):
        validar_parametro(obter_id(1, "aux1"), 1201)

    validar_parametro(obter_id(1, "main_l"), 1200)
    validar_parametro(obter_id(1, "main_r"), 1200)


def test_conversao_envio_porcentagem():
    from painel.servidor.protocolo import envio_para_porcentagem, porcentagem_para_envio

    assert envio_para_porcentagem(0) == 0.0
    assert envio_para_porcentagem(600) == 50.0
    assert envio_para_porcentagem(1200) == 100.0
    assert envio_para_porcentagem(-10) == 0.0
    assert envio_para_porcentagem(1500) == 100.0

    assert porcentagem_para_envio(0.0) == 0
    assert porcentagem_para_envio(50.0) == 600
    assert porcentagem_para_envio(100.0) == 1200
    assert porcentagem_para_envio(-10.0) == 0
    assert porcentagem_para_envio(150.0) == 1200


def test_eq_master_ids_e_somente_leitura():
    from painel.servidor.protocolo import (
        obter_id,
        obter_id_eq_master,
        obter_parametro,
        validar_parametro,
        ID_MASTER_EQ_L_DELAY,
        ID_MASTER_EQ_L_BYPASS,
        ID_MASTER_EQ_L_HP,
        ID_MASTER_EQ_L_LP,
        ID_MASTER_EQ_R_DELAY,
        ID_MASTER_EQ_R_BYPASS,
        ID_MASTER_EQ_R_HP,
        ID_MASTER_EQ_R_LP,
    )

    assert obter_id("master", "eq_delay_l") == ID_MASTER_EQ_L_DELAY
    assert obter_id("master", "eq_bypass_l") == ID_MASTER_EQ_L_BYPASS
    assert obter_id("master", "eq_hp_l") == ID_MASTER_EQ_L_HP
    assert obter_id("master", "eq_lp_l") == ID_MASTER_EQ_L_LP
    assert obter_id("master", "eq_delay_r") == ID_MASTER_EQ_R_DELAY
    assert obter_id("master", "eq_bypass_r") == ID_MASTER_EQ_R_BYPASS
    assert obter_id("master", "eq_hp_r") == ID_MASTER_EQ_R_HP
    assert obter_id("master", "eq_lp_r") == ID_MASTER_EQ_R_LP

    # Bypass é gravável (0 e 1)
    validar_parametro(ID_MASTER_EQ_L_BYPASS, 0)
    validar_parametro(ID_MASTER_EQ_L_BYPASS, 1)
    with pytest.raises(ValueError):
        validar_parametro(ID_MASTER_EQ_L_BYPASS, 2)

    # Atraso da saída: gravável de 0 a 100 (0,1 ms por passo; confirmado em 2026-12-05)
    validar_parametro(ID_MASTER_EQ_L_DELAY, 100)
    validar_parametro(ID_MASTER_EQ_R_DELAY, 0)
    with pytest.raises(ValueError):
        validar_parametro(ID_MASTER_EQ_L_DELAY, 101)
    # HP e LP do Master: graváveis com a mesma regra dos canais (liga 20..400 Hz / 32964 desliga; LP 20..20000 / 20600 desliga)
    for hp_id, lp_id in ((ID_MASTER_EQ_L_HP, ID_MASTER_EQ_L_LP), (ID_MASTER_EQ_R_HP, ID_MASTER_EQ_R_LP)):
        validar_parametro(hp_id, 80)
        validar_parametro(hp_id, 32964)
        validar_parametro(lp_id, 12000)
        validar_parametro(lp_id, 20600)
        for ruim in (19, 401, 32000):
            with pytest.raises(ValueError):
                validar_parametro(hp_id, ruim)
        with pytest.raises(ValueError):
            validar_parametro(lp_id, 20001)
    # tipo/inclinação: ID da frequência - 1 (mapeado na mesa real em 2026-12-14); só os 6 valores de cada
    assert [obter_id_eq_master(c, lado=l) for l in "lr" for c in ("hp_modo", "lp_modo")] == [0x0A05, 0x0A07, 0x0A72, 0x0A74]
    for l in "lr":
        for v in (8, 10, 12, 20, 22, 24):
            validar_parametro(obter_id_eq_master("hp_modo", lado=l), v)
        for v in (9, 11, 13, 21, 23, 25):
            validar_parametro(obter_id_eq_master("lp_modo", lado=l), v)
        with pytest.raises(ValueError):
            validar_parametro(obter_id_eq_master("hp_modo", lado=l), 9)
        with pytest.raises(ValueError):
            validar_parametro(obter_id_eq_master("lp_modo", lado=l), 20)

    # 7 bandas do Master L e R
    for b in range(1, 8):
        id_ganho_l = obter_id("master", f"eq_ganho_{b}_l")
        id_freq_l = obter_id("master", f"eq_freq_{b}_l")
        id_q_l = obter_id("master", f"eq_q_{b}_l")
        id_tipo_l = obter_id("master", f"eq_tipo_{b}_l")

        # Ganho é gravável de 380 a 620 (-12 a +12 dB)
        validar_parametro(id_ganho_l, 380)
        validar_parametro(id_ganho_l, 500)
        validar_parametro(id_ganho_l, 620)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_ganho_l, 379)
        with pytest.raises(ValueError, match="fora da faixa"):
            validar_parametro(id_ganho_l, 621)

        # Frequência, Q e Tipo são somente leitura
        with pytest.raises(ValueError, match="somente leitura"):
            validar_parametro(id_freq_l, 1000)
        with pytest.raises(ValueError, match="somente leitura"):
            validar_parametro(id_q_l, 100)
        with pytest.raises(ValueError, match="somente leitura"):
            validar_parametro(id_tipo_l, 1)


def test_eq_conversoes():
    from painel.servidor.protocolo import (
        eq_ganho_para_db,
        db_para_eq_ganho,
        eq_freq_para_hz,
        eq_q_para_fator,
    )

    # Ganho: 500 = 0.0 dB, 380 = -12.0 dB, 620 = +12.0 dB
    assert eq_ganho_para_db(500) == 0.0
    assert eq_ganho_para_db(380) == -12.0
    assert eq_ganho_para_db(620) == 12.0
    assert eq_ganho_para_db(560) == 6.0

    assert db_para_eq_ganho(0.0) == 500
    assert db_para_eq_ganho(-12.0) == 380
    assert db_para_eq_ganho(12.0) == 620
    assert db_para_eq_ganho(6.0) == 560
    assert db_para_eq_ganho(-15.0) == 380
    assert db_para_eq_ganho(15.0) == 620

    # Frequência: bit 15 = décimos de Hz (abaixo de 100 Hz)
    assert eq_freq_para_hz(825) == 825
    assert eq_freq_para_hz(0x8339) == 82.5
    assert eq_freq_para_hz(0x0190) == 400
    assert eq_freq_para_hz(0x09C4) == 2500

    # Q: valor / 100
    assert eq_q_para_fator(100) == 1.0
    assert eq_q_para_fator(90) == 0.9
    assert eq_q_para_fator(204) == 2.04


def test_bypass_eq_master_semantica():
    """Valida que o bypass do Master EQ aceita 0 e 1, e semântica confirmada (0=bypass ligado, 1=EQ ativo)."""
    from painel.servidor.protocolo import (
        ID_MASTER_EQ_L_BYPASS,
        ID_MASTER_EQ_R_BYPASS,
        validar_parametro,
    )
    for pid in (ID_MASTER_EQ_L_BYPASS, ID_MASTER_EQ_R_BYPASS):
        validar_parametro(pid, 0)  # 0 = bypass LIGADO (EQ fora do caminho)
        validar_parametro(pid, 1)  # 1 = EQ ativo
        with pytest.raises(ValueError):
            validar_parametro(pid, 2)
        with pytest.raises(ValueError):
            validar_parametro(pid, -1)


def test_compressor_threshold_conversoes_e_limites():
    """Valida conversões de threshold do compressor com bit 15 e round-trip."""
    from painel.servidor.protocolo import (
        BASE_COMP_THRESHOLD,
        comp_threshold_para_db,
        db_para_comp_threshold,
        validar_parametro,
    )
    # Pontos confirmados: 0,0 dB -> 0; -0,1 dB -> 0x8001; -20,0 dB -> 0x80C8; -60,0 dB -> 0x8258
    assert db_para_comp_threshold(0.0) == 0
    assert db_para_comp_threshold(0) == 0
    assert db_para_comp_threshold(-0.1) == 0x8001
    assert db_para_comp_threshold(-20.0) == 0x80C8
    assert db_para_comp_threshold(-60.0) == 0x8258

    assert comp_threshold_para_db(0) == 0.0
    assert comp_threshold_para_db(0x8001) == -0.1
    assert comp_threshold_para_db(0x80C8) == -20.0
    assert comp_threshold_para_db(0x8258) == -60.0

    # Round-trip de -60.0 a 0.0 dB em passos de 0.5 dB
    for i in range(0, 121):
        db = round(-i * 0.5, 1)
        raw = db_para_comp_threshold(db)
        assert comp_threshold_para_db(raw) == db

    # Validação de parâmetros
    id_thresh = BASE_COMP_THRESHOLD
    validar_parametro(id_thresh, 0)
    validar_parametro(id_thresh, 0x8001)
    validar_parametro(id_thresh, 0x80C8)
    validar_parametro(id_thresh, 0x8258)
    validar_parametro(id_thresh, 0x8320)  # -80,0 dB: limite do firmware 1.0.3

    # Rejeições: magnitude > 800, sem bit 15 quando negativo, ou valor > 0x8320
    with pytest.raises(ValueError):
        validar_parametro(id_thresh, 0x8321)  # magnitude 801 (-80.1 dB)
    with pytest.raises(ValueError):
        validar_parametro(id_thresh, 50)  # sem bit 15
    with pytest.raises(ValueError):
        validar_parametro(id_thresh, 0x8000)  # bit 15 com magnitude 0


def test_compressor_attack_release_ganho_limites():
    """Faixas aceitas = união 1.0.2 e 1.0.3: ataque 1..10000, liberação 50..50000, ganho 1080..1400."""
    from painel.servidor.protocolo import (
        BASE_COMP_ATTACK,
        BASE_COMP_RELEASE,
        BASE_COMP_GANHO,
        validar_parametro,
    )
    # Attack: 10..1000 (1,0..100,0 ms)
    id_att = BASE_COMP_ATTACK
    validar_parametro(id_att, 1)
    validar_parametro(id_att, 100)
    validar_parametro(id_att, 10000)
    with pytest.raises(ValueError):
        validar_parametro(id_att, 0)
    with pytest.raises(ValueError):
        validar_parametro(id_att, 10001)

    # Release: 100..20000 (10,0..2000,0 ms)
    id_rel = BASE_COMP_RELEASE
    validar_parametro(id_rel, 50)
    validar_parametro(id_rel, 5000)
    validar_parametro(id_rel, 50000)
    with pytest.raises(ValueError):
        validar_parametro(id_rel, 49)
    with pytest.raises(ValueError):
        validar_parametro(id_rel, 50001)

    # Ganho: 1080..1320 (-12..+12 dB, 1200=0dB)
    id_ganho = BASE_COMP_GANHO
    validar_parametro(id_ganho, 1080)
    validar_parametro(id_ganho, 1200)
    validar_parametro(id_ganho, 1400)
    with pytest.raises(ValueError):
        validar_parametro(id_ganho, 1079)
    with pytest.raises(ValueError):
        validar_parametro(id_ganho, 1401)


def test_compressor_ratio_conversoes_e_limites():
    """Valida pontos reais de ratio, rejeição fora de 100..5999 e != 6000."""
    from painel.servidor.protocolo import (
        BASE_COMP_RATIO,
        comp_ratio_para_texto,
        validar_parametro,
    )
    # Pontos reais exigidos
    assert comp_ratio_para_texto(100) == "1 : 1"
    assert comp_ratio_para_texto(110) == "1 : 1.1"
    assert comp_ratio_para_texto(200) == "1 : 2"
    assert comp_ratio_para_texto(330) == "1 : 3.3"
    assert comp_ratio_para_texto(1201) == "1 : 12.01"
    assert comp_ratio_para_texto(1602) == "1 : 16.02"
    assert comp_ratio_para_texto(2024) == "1 : 20.24"
    assert comp_ratio_para_texto(6000) == "∞"
    assert comp_ratio_para_texto(3100) == "1 : 31"
    assert comp_ratio_para_texto(5999) == "1 : 59.99"

    # Validação
    id_ratio = BASE_COMP_RATIO
    validar_parametro(id_ratio, 100)
    validar_parametro(id_ratio, 110)
    validar_parametro(id_ratio, 2024)
    validar_parametro(id_ratio, 2025)
    validar_parametro(id_ratio, 3100)
    validar_parametro(id_ratio, 5999)
    validar_parametro(id_ratio, 6000)

    # Fora de 100..5999 e != 6000: rejeitado
    with pytest.raises(ValueError):
        validar_parametro(id_ratio, 99)
    with pytest.raises(ValueError):
        validar_parametro(id_ratio, 6001)


def test_gate_threshold_conversoes_e_limites():
    """Valida threshold do gate (0..80, unidade 1 dB, valor = -threshold dB)."""
    from painel.servidor.protocolo import (
        BASE_GATE_THRESHOLD,
        gate_threshold_para_db,
        db_para_gate_threshold,
        validar_parametro,
    )
    assert gate_threshold_para_db(80) == -80
    assert gate_threshold_para_db(40) == -40
    assert gate_threshold_para_db(0) == 0

    assert db_para_gate_threshold(-80) == 80
    assert db_para_gate_threshold(-40) == 40
    assert db_para_gate_threshold(0) == 0

    id_gt = BASE_GATE_THRESHOLD
    validar_parametro(id_gt, 0)
    validar_parametro(id_gt, 40)
    validar_parametro(id_gt, 80)

    with pytest.raises(ValueError):
        validar_parametro(id_gt, -1)
    with pytest.raises(ValueError):
        validar_parametro(id_gt, 81)


def test_dca_liga_desliga():
    """Valida ID liga/desliga do DCA (0x0BCB + 9*(k-1)) e faixas."""
    from painel.servidor.protocolo import (
        BASE_DCA_LIGA,
        obter_id_dca,
        validar_parametro,
    )
    for k in range(1, 5):
        id_liga = BASE_DCA_LIGA + 9 * (k - 1)
        assert obter_id_dca(k, "liga") == id_liga
        assert obter_id_dca(k, "on_off") == id_liga
        validar_parametro(id_liga, 0)
        validar_parametro(id_liga, 1)
        with pytest.raises(ValueError):
            validar_parametro(id_liga, 2)
        with pytest.raises(ValueError):
            validar_parametro(id_liga, -1)


def test_mute_group_ativar():
    """Valida ID ativar Grupo de Mute (0x0BF1 + 5*(k-1)) e faixas."""
    from painel.servidor.protocolo import (
        BASE_MUTE_GROUP_ATIVAR,
        obter_id_mute_group,
        validar_parametro,
    )
    for k in range(1, 5):
        id_ativar = BASE_MUTE_GROUP_ATIVAR + 5 * (k - 1)
        assert obter_id_mute_group(k, "ativar") == id_ativar
        assert obter_id_mute_group(k, "ativo") == id_ativar
        validar_parametro(id_ativar, 0)
        validar_parametro(id_ativar, 1)
        with pytest.raises(ValueError):
            validar_parametro(id_ativar, 2)
        with pytest.raises(ValueError):
            validar_parametro(id_ativar, -1)


def test_quadro_media_comandos():
    """Valida montagem e integridade CRC dos quadros de transporte de mídia (tipo 0xF2)."""
    from painel.servidor.protocolo import (
        COMANDOS_MEDIA,
        TIPO_MEDIA,
        decodificar_quadro,
        quadro_media,
        validar_crc,
    )

    for nome, payload in COMANDOS_MEDIA.items():
        q = quadro_media(nome)
        assert len(q) == 8
        assert q[0] == 0x80
        assert q[1] == 0x06
        assert q[2] == TIPO_MEDIA
        assert q[3:6] == payload
        assert validar_crc(q) is True

        dec = decodificar_quadro(q)
        assert dec.eh_media is True
        assert dec.tipo == TIPO_MEDIA

    # Payload direto em bytes
    q_bytes = quadro_media(bytes([0x00, 0x00, 0xA8]))
    assert validar_crc(q_bytes) is True
    assert q_bytes[3:6] == b"\x00\x00\xa8"

    # Erros esperados
    with pytest.raises(ValueError):
        quadro_media("comando_inexistente")
    with pytest.raises(ValueError):
        quadro_media(b"\x00\x01")  # comprimento errado (2 bytes em vez de 3)
    with pytest.raises(TypeError):
        quadro_media(12345)


def test_parametros_media_permitidos():
    """Valida presença e faixas dos parâmetros de mídia (0x0C75, 0x0C76, 0x0C68)."""
    from painel.servidor.protocolo import (
        ID_MEDIA_MODO,
        ID_MEDIA_STATUS,
        ID_MEDIA_TRAVA,
        eh_id_permitido,
        obter_parametro,
        validar_parametro,
    )

    assert eh_id_permitido(ID_MEDIA_STATUS) is True
    assert eh_id_permitido(ID_MEDIA_TRAVA) is True
    assert eh_id_permitido(ID_MEDIA_MODO) is True

    p_trava = obter_parametro(ID_MEDIA_TRAVA)
    assert p_trava.min_val == 0
    assert p_trava.max_val == 1
    assert p_trava.somente_leitura is True
    with pytest.raises(ValueError):
        validar_parametro(ID_MEDIA_TRAVA, 1)

    p_modo = obter_parametro(ID_MEDIA_MODO)
    assert p_modo.min_val == 0
    assert p_modo.max_val == 10
    validar_parametro(ID_MEDIA_MODO, 0)
    validar_parametro(ID_MEDIA_MODO, 3)


class TestMapeamentoAppNativo:
    """IDs mapeados com o app nativo em 2026-11-13 (GEQ, Hi-Z, LINKs)."""

    def test_geq_ids_bandas_e_lado_direito(self):
        from painel.servidor.protocolo import BASE_GEQ_L, OFFSET_GEQ_R, NUM_BANDAS_GEQ, obter_parametro
        assert BASE_GEQ_L == 0x0A27
        assert BASE_GEQ_L + 4 * (NUM_BANDAS_GEQ - 1) == 0x0A5F       # banda 15 (L)
        assert BASE_GEQ_L + 4 * (NUM_BANDAS_GEQ - 1) + OFFSET_GEQ_R == 0x0ACC  # banda 15 (R)
        assert obter_parametro(0x0A94).nome == "GEQ_R_B1"

    def test_geq_valida_faixa_e_on(self):
        import pytest
        from painel.servidor.protocolo import validar_parametro, GEQ_ZERO
        validar_parametro(0x0A27, GEQ_ZERO)
        validar_parametro(0x0A02, 1)
        with pytest.raises(ValueError):
            validar_parametro(0x0A27, 2000)
        with pytest.raises(ValueError):
            validar_parametro(0x0A02, 2)

    def test_hiz_so_nos_canais_1_e_2_e_links_somente_leitura(self):
        import pytest
        from painel.servidor.protocolo import validar_parametro, obter_parametro, ID_LINK_MAIN, ID_LINK_CANAIS
        validar_parametro(0x0040, 1)
        validar_parametro(0x0040 + 62, 1)             # CH2 (confirmado: 0x007E)
        assert obter_parametro(0x0040 + 62 * 2) is None  # CH3 nao tem Hi-Z
        for pid in (ID_LINK_MAIN, ID_LINK_CANAIS):
            with pytest.raises(ValueError):
                validar_parametro(pid, 0)


class TestAuxMasterFader:
    def test_ids_confirmados(self):
        from servidor.protocolo import PARAMETROS_PERMITIDOS, BASE_AUX_MASTER_FADER, PASSO_AUX_MASTER
        assert BASE_AUX_MASTER_FADER == 0x068C
        assert BASE_AUX_MASTER_FADER + PASSO_AUX_MASTER == 0x06F9
        for k in range(1, 9):
            p = PARAMETROS_PERMITIDOS[BASE_AUX_MASTER_FADER + PASSO_AUX_MASTER * (k - 1)]
            assert p.canal == f"auxm{k}" and p.max_val == 1300 and not p.somente_leitura


def test_efeito_e_peq_dos_retornos_fx_liberados_sem_o_tipo():
    from painel.servidor.protocolo import validar_parametro

    for pid, valor in ((0x0B7C, 30), (0x0B7D, 50), (0x0BA9, 30), (0x0BAA, 78), (0x0B61, 0), (0x0B8E, 1), (0x0B69, 500), (0x0B96, 620), (0x0B6A, 100)):
        validar_parametro(pid, valor)
    for pid in (0x0B7B, 0x0BA8):  # o tipo do efeito é só leitura
        try:
            validar_parametro(pid, 9)
        except ValueError:
            continue
        raise AssertionError("o tipo do efeito não pode ser escrito")
    try:
        validar_parametro(0x0B69, 700)
    except ValueError:
        pass
    else:
        raise AssertionError("ganho fora de 380..620 devia ser rejeitado")


def test_frequencia_do_eq_abaixo_de_100_hz_usa_bit_15_e_decimos_de_hz():
    from painel.servidor.protocolo import eq_freq_para_hz, eq_hz_para_freq

    assert eq_freq_para_hz(33568) == 80
    assert eq_freq_para_hz(0x8339) == 82.5
    assert eq_freq_para_hz(400) == 400
    assert eq_freq_para_hz(12000) == 12000
    assert eq_hz_para_freq(80) == 33568
    assert eq_hz_para_freq(99.9) == 0x8000 | 999
    assert eq_hz_para_freq(100) == 100
    assert eq_hz_para_freq(10) == 0x8000 | 200  # abaixo do mínimo: limita a 20 Hz
    assert eq_hz_para_freq(40000) == 20000


def test_frequencia_do_eq_abaixo_de_100_hz_usa_bit_15_e_decimos_de_hz():
    from painel.servidor.protocolo import eq_freq_para_hz, eq_hz_para_freq

    assert eq_freq_para_hz(33568) == 80
    assert eq_freq_para_hz(400) == 400
    assert eq_freq_para_hz(12000) == 12000
    assert eq_hz_para_freq(80) == 33568
    assert eq_hz_para_freq(99.9) == 0x8000 | 999
    assert eq_hz_para_freq(100) == 100
    assert eq_hz_para_freq(10) == 0x8000 | 200  # abaixo do mínimo: limita a 20 Hz
    assert eq_hz_para_freq(40000) == 20000


def test_hp_e_lp_regra_de_ligar_e_desligar_confirmada_na_mesa():
    """Conferido no CH24 lendo o app original (2026-12-14): 32964 = HP desligado; LP até 20000 ligado, 20600 desligado."""
    from painel.servidor.protocolo import HP_DESLIGADO, LP_DESLIGADO, PARAMETROS_PERMITIDOS, obter_id, validar_parametro as validar_escrita
    hp = obter_id(1, "hp_freq")
    for ok in (100, 0x8000 | 250, 400, HP_DESLIGADO):
        validar_escrita(hp, ok)
    for ruim in (0x8000 | 100, 401, 0x8000 | 195, 0x8000 | 199):  # 19,9 Hz: a mesa aceita, o painel só grava de 20 a 400 Hz
        with pytest.raises(ValueError):
            validar_escrita(hp, ruim)
    lp = next(pid for pid, i in PARAMETROS_PERMITIDOS.items() if i.tipo == "lp_freq")
    for ok in (8000, 20000, LP_DESLIGADO):
        validar_escrita(lp, ok)
    for ruim in (19, 20001, 0x8000 | 100):
        with pytest.raises(ValueError):
            validar_escrita(lp, ruim)


def test_hp_lp_dos_fx_e_lp_do_canal_gravaveis_com_a_regra_confirmada():
    from painel.servidor.protocolo import HP_DESLIGADO, LP_DESLIGADO, obter_id, validar_parametro

    assert obter_id(24, "lp_freq") == 0x05FB  # CH24 lido na mesa em 2026-12-14
    assert obter_id(1, "lp_freq") == 0x0069
    for pid in (0x0B64, 0x0B91):  # HP do PEQ do FX1 e do FX2
        for ok in (100, 0x8000 | 250, HP_DESLIGADO):
            validar_parametro(pid, ok)
        with pytest.raises(ValueError):
            validar_parametro(pid, 401)
    for pid in (0x0B66, 0x0B93, 0x05FB):  # LP do PEQ do FX1, do FX2 e do CH24
        for ok in (8000, 20000, LP_DESLIGADO):
            validar_parametro(pid, ok)
        with pytest.raises(ValueError):
            validar_parametro(pid, 20001)


def test_tipo_e_inclinacao_do_hp_e_lp_do_canal():
    from painel.servidor.protocolo import HP_MODOS_VALIDOS, LP_MODOS_VALIDOS, PARAMETROS_PERMITIDOS, obter_id, validar_parametro

    assert obter_id(24, "hp_modo") == 0x05F8
    assert obter_id(24, "lp_modo") == 0x05FA
    assert obter_id(1, "hp_modo") == 0x0066
    assert obter_id(1, "lp_modo") == 0x0068
    assert PARAMETROS_PERMITIDOS[0x05F8].tipo == "hp_modo"
    assert PARAMETROS_PERMITIDOS[0x05FA].tipo == "lp_modo"
    for pid, validos in ((0x05F8, HP_MODOS_VALIDOS), (0x05FA, LP_MODOS_VALIDOS)):
        for v in range(0, 40):
            if v in validos:
                validar_parametro(pid, v)
            else:
                with pytest.raises(ValueError):
                    validar_parametro(pid, v)
    assert HP_MODOS_VALIDOS == (8, 10, 12, 20, 22, 24)
    assert LP_MODOS_VALIDOS == (9, 11, 13, 21, 23, 25)


def test_tipo_e_inclinacao_do_hp_e_lp_dos_aux_e_fx():
    from painel.servidor.protocolo import HP_MODOS_VALIDOS, LP_MODOS_VALIDOS, PARAMETROS_PERMITIDOS, validar_parametro

    esperados = {}
    hp_aux = [0x069D + 0x6D * (k - 1) for k in range(1, 9)]
    for k, hp in enumerate(hp_aux, start=1):
        esperados[hp] = ("hp_modo", f"auxm{k}", hp + 1)  # frequência = modo + 1
        esperados[hp + 2] = ("lp_modo", f"auxm{k}", hp + 3)
    assert hp_aux[7] == 0x0998
    for n, hp in ((1, 0x0B63), (2, 0x0B90)):
        esperados[hp] = ("hp_modo", f"fx{n}", hp + 1)
        esperados[hp + 2] = ("lp_modo", f"fx{n}", hp + 3)
    assert len(esperados) == 20
    for pid, (tipo, canal, freq) in esperados.items():
        info = PARAMETROS_PERMITIDOS[pid]
        assert (info.tipo, info.canal, info.somente_leitura) == (tipo, canal, False)
        # o ID da frequência vizinho é o HP/LP já mapeado
        assert PARAMETROS_PERMITIDOS[freq].tipo in ("hp_freq", "lp_freq", "peqfx_hp", "peqfx_lp")
        validos = HP_MODOS_VALIDOS if tipo == "hp_modo" else LP_MODOS_VALIDOS
        for v in range(0, 40):
            if v in validos:
                validar_parametro(pid, v)
            else:
                with pytest.raises(ValueError):
                    validar_parametro(pid, v)
    # não colide: cada ID de modo aparece uma única vez no mapa e os tipos dos AUX/FX existentes continuam intactos
    assert PARAMETROS_PERMITIDOS[0x0999].tipo == "hp_freq"
    assert PARAMETROS_PERMITIDOS[0x099B].tipo == "lp_freq"
    assert PARAMETROS_PERMITIDOS[0x0B64].tipo == "peqfx_hp"
    assert PARAMETROS_PERMITIDOS[0x0B93].tipo == "peqfx_lp"


def test_bypass_do_eq_do_canal_ids_e_valores():
    from painel.servidor.protocolo import obter_id, validar_parametro

    assert obter_id(1, "eq_bypass") == 0x0064
    assert obter_id(24, "eq_bypass") == 0x05F6  # confirmado tocando BYPASS no app original (CH24)
    for c in (1, 24):
        validar_parametro(obter_id(c, "eq_bypass"), 0)
        validar_parametro(obter_id(c, "eq_bypass"), 1)
        with pytest.raises(ValueError):
            validar_parametro(obter_id(c, "eq_bypass"), 2)


def test_processamento_do_digi_ids_e_pares_l_r():
    from painel.servidor.protocolo import PARAMETROS_PERMITIDOS as P, validar_parametro

    # DIGI L = canal 25 (base 0x0600 + ...), DIGI R = L + 0x3E; conferido contra as telas do app original em 2026-12-15.
    esperado = {
        0x0612: "gate", 0x0613: "gate_threshold", 0x0615: "gate_attack", 0x0616: "gate_decay", 0x0617: "gate_hold",
        0x062D: "compressor", 0x062E: "comp_ratio", 0x062F: "comp_attack", 0x0630: "comp_release",
        0x0631: "comp_threshold", 0x0633: "comp_ganho", 0x0634: "eq_bypass",
        0x0636: "hp_modo", 0x0637: "hp_freq", 0x0638: "lp_modo", 0x0639: "lp_freq", 0x063B: "eq_freq_1",
    }
    for pid, tipo in esperado.items():
        for off, lado in ((0, "L"), (0x3E, "R")):
            info = P[pid + off]
            assert info.canal == "digi" and info.tipo == tipo and not info.somente_leitura, (hex(pid + off), info)
            assert info.nome.startswith(f"DIGI_{lado}_")
    validar_parametro(0x062D, 1)
    validar_parametro(0x066B, 0)
    with pytest.raises(ValueError):
        validar_parametro(0x062D, 2)
    # 0x0614, 0x0632 e 0x0635 não têm dono conhecido: não podem ser gravados.
    for pid in (0x0614, 0x0632, 0x0635, 0x0652, 0x0670, 0x0673):
        assert pid not in P


def test_mute_group_mask_aux_e_mask_alta_de_16_bits():
    from painel.servidor.protocolo import obter_id_mute_group, validar_parametro

    # base do grupo k = 0x0BF1 + 5*(k-1): +1 CH1..16, +2 CH17..24 e DIGI/FX/AUX1..4, +3 AUX5..8 (mesa real, grupo 4, 2026-12-15)
    assert obter_id_mute_group(4, "mask_aux") == 0x0C03
    assert obter_id_mute_group(1, "mask_aux") == 0x0BF4
    validar_parametro(0x0C03, 0x0F)
    validar_parametro(0x0C02, 0xFF00 | 0x0F)
    with pytest.raises(ValueError):
        validar_parametro(0x0C03, 256)


def test_dinamica_1_0_3_ids_capturados_no_app_oficial():
    """Detector e sidechain do gate e do compressor (firmware 1.0.3), conferidos com o app oficial no CH9 e no CH16."""
    from painel.servidor.protocolo import obter_id, validar_parametro
    assert obter_id(9, "gate_sidechain") == 0x2232
    assert obter_id(9, "comp_sidechain") == 0x224D
    assert obter_id(9, "comp_detector") == 0x0252
    assert obter_id(16, "gate_sidechain") == 0x23E4
    assert obter_id(16, "comp_sidechain") == 0x23FF
    assert obter_id(16, "comp_detector") == 0x0404
    validar_parametro(obter_id(1, "gate_sidechain"), 25)      # DIGI
    validar_parametro(obter_id(1, "comp_detector"), 0x40)     # RMS
    import pytest
    with pytest.raises(ValueError):
        validar_parametro(obter_id(1, "comp_sidechain"), 26)


class TestFirmware103Insert:
    """GEQ de insert, fase/modo/atraso do AUX e solo (mapeados com o app oficial em 2026-12-19)."""

    def test_geq_insert_ids_e_valores(self):
        from painel.servidor.protocolo import IDS_GEQ_INSERT_BANCOS, IDS_GEQ_INSERT_CANAL

        assert IDS_GEQ_INSERT_CANAL == (0x0BAE, 0x0BAF)
        assert IDS_GEQ_INSERT_BANCOS[0] == tuple(range(0x0BB0, 0x0BB8))
        assert IDS_GEQ_INSERT_BANCOS[1] == (*range(0x0BB8, 0x0BBF), 0x0BC0)  # o B pula o 0x0BBF
        validar_parametro(0x0BAE, 0)
        validar_parametro(0x0BAF, 24)
        with pytest.raises(ValueError):
            validar_parametro(0x0BAE, 25)
        validar_parametro(0x0BB0, (17 << 8) | 0xEF)  # banda 2 = +1,7 e banda 1 = −1,7
        validar_parametro(0x0BC0, 120)               # banda 15 = +12,0 (byte baixo)
        validar_parametro(0x0BB0, (136 << 8) | 120)  # −12,0 e +12,0
        for invalido in (121, 128, 135, 0x7800 | 121, 121 << 8):
            with pytest.raises(ValueError, match="±12 dB"):
                validar_parametro(0x0BB0, invalido)
        with pytest.raises(ValueError):
            validar_parametro(0x0BBF, 0)  # o ID que o B pula não é permitido

    def test_aux_fase_modo_e_atraso(self):
        from painel.servidor.protocolo import PARAMETROS_PERMITIDOS

        # AUX3: fase 0x0767, modo 0x0769, atraso 0x076B (conferidos no app oficial)
        for pid in (0x0767, 0x0769, 0x076B):
            assert PARAMETROS_PERMITIDOS[pid].somente_leitura is False
        validar_parametro(0x0767, 0)
        with pytest.raises(ValueError):
            validar_parametro(0x0767, 2)
        validar_parametro(0x0769, 0x2000 | 0x0080 | (31 << 8))  # subgrupo + limiter + ceiling −31 dB
        with pytest.raises(ValueError, match="bits 14 e 15"):
            validar_parametro(0x0769, 0x4000)
        validar_parametro(0x076B, 400)  # 40,0 ms: máximo medido no app oficial
        with pytest.raises(ValueError):
            validar_parametro(0x076B, 401)

    def test_compressor_do_aux_gravavel(self):
        from painel.servidor.protocolo import PARAMETROS_PERMITIDOS

        # AUX7: ratio 0x0921, attack 0x0922, release 0x0923, threshold 0x0924, ganho 0x0925 (faixas medidas no app oficial)
        for pid in (0x0921, 0x0922, 0x0923, 0x0924, 0x0925):
            assert PARAMETROS_PERMITIDOS[pid].somente_leitura is False
        validar_parametro(0x0921, 4000)
        validar_parametro(0x0922, 10000)
        with pytest.raises(ValueError):
            validar_parametro(0x0922, 10001)
        validar_parametro(0x0923, 50)
        with pytest.raises(ValueError):
            validar_parametro(0x0923, 49)
        validar_parametro(0x0924, 0x8320)  # -80,0 dB
        with pytest.raises(ValueError):
            validar_parametro(0x0924, 0x8321)
        validar_parametro(0x0925, 1400)
        with pytest.raises(ValueError):
            validar_parametro(0x0925, 1199)

    def test_modo_de_solo_e_limpar(self):
        validar_parametro(0x2008, 1)
        validar_parametro(0x2009, 1)
        with pytest.raises(ValueError):
            validar_parametro(0x2008, 2)


def test_gerador_de_sinal_liberado_com_volume_limitado():
    from painel.servidor import protocolo as P

    for pid in (P.ID_GERADOR_LIGA, P.ID_GERADOR_MODO, P.ID_GERADOR_FREQ, P.ID_GERADOR_VOLUME, *range(P.ID_GERADOR_DESTINO, P.ID_GERADOR_DESTINO + 10)):
        assert P.eh_id_permitido(pid)
    P.validar_parametro(P.ID_GERADOR_VOLUME, 800)
    for pid, valor in ((P.ID_GERADOR_VOLUME, 1001), (P.ID_GERADOR_FREQ, 19), (P.ID_GERADOR_MODO, 4), (P.ID_GERADOR_LIGA, 2)):
        try:
            P.validar_parametro(pid, valor)
        except ValueError:
            continue
        raise AssertionError(f"0x{pid:04x}={valor} devia ser rejeitado")
    assert P.obter_parametro(P.ID_GERADOR_LIGA).tipo == "gerador"
