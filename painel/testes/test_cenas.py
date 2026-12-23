"""Testes automatizados do módulo de Cenas (Etapa 5).

Verifica:
1. Criação e persistência de arquivos JSON em painel/cenas/.
2. Carregamento de cena com rampa suave de faders (~3 segundos).
3. Renomear e excluir cenas.
4. Endpoints REST da API FastAPI para gerenciamento de cenas.
5. Sincronização em tempo real via WebSocket.
"""

from __future__ import annotations

import asyncio
import json
import shutil
import socket
import tempfile
from pathlib import Path

import pytest
from starlette.testclient import TestClient

from painel.servidor.api import app, gerenciador_cenas, nomes_canais
from painel.servidor.cenas import GerenciadorCenas, sanitizar_nome_arquivo
from painel.servidor.mesa import ClienteMesa
from painel.servidor.protocolo import obter_id, obter_todos_ids
from painel.servidor.simulador import SimuladorMesa


@pytest.fixture
def dir_cenas_temporario():
    """Cria pasta temporária para testes isolados de cenas."""
    temp_dir = tempfile.mkdtemp()
    caminho = Path(temp_dir)
    yield caminho
    shutil.rmtree(temp_dir, ignore_errors=True)


class TestGerenciadorCenas:
    """Testes unitários da classe GerenciadorCenas."""

    def test_nao_cria_cenas_de_exemplo(self, dir_cenas_temporario):
        """Cenas inventadas escreveriam valores falsos na mesa real: proibido."""
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        assert gerenciador.listar_cenas() == []
        assert gerenciador.cena_ativa is None

    def test_salvar_e_obter_cena(self, dir_cenas_temporario):
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)

        valores = {obter_id(1, "fader"): 800, obter_id(1, "mute"): 0}
        nomes = {"1": "Voz Líder"}

        res = gerenciador.salvar_cena("Cena Especial", valores, nomes)
        assert res["nome"] == "Cena Especial"
        assert res["ativo"] is True

        cena = gerenciador.obter_cena("Cena Especial")
        assert cena is not None
        assert cena["nome"] == "Cena Especial"
        assert cena["valores"][str(obter_id(1, "fader"))] == 800
        assert cena["nomes_canais"]["1"] == "Voz Líder"

    def test_renomear_cena(self, dir_cenas_temporario):
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        gerenciador.salvar_cena("Antiga", {}, {})

        res = gerenciador.renomear_cena("Antiga", "Nova")
        assert res["nome"] == "Nova"

        assert gerenciador.obter_cena("Antiga") is None
        assert gerenciador.obter_cena("Nova") is not None

    def test_excluir_cena(self, dir_cenas_temporario):
        gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        gerenciador.salvar_cena("Para Deletar", {}, {})

        assert gerenciador.excluir_cena("Para Deletar") is True
        assert gerenciador.obter_cena("Para Deletar") is None
        assert gerenciador.excluir_cena("Inexistente") is False

    @pytest.mark.asyncio
    async def test_carregar_cena_com_rampa_suave(self, dir_cenas_temporario):
        """Valida que faders sobem suavemente com rampa ao carregar cena."""
        # Porta livre escolhida na hora: uma porta fixa colidia com outros programas da máquina.
        with socket.socket() as soquete:
            soquete.bind(("127.0.0.1", 0))
            porta = soquete.getsockname()[1]
        simulador = SimuladorMesa(host="127.0.0.1", porta=porta)
        await simulador.iniciar()

        try:
            mesa = ClienteMesa(
                ip="127.0.0.1",
                porta=porta,
                intervalo_batimento=0.2,
                taxa_max_msgs_por_segundo=100.0,
            )
            await mesa.iniciar()
            await asyncio.sleep(0.3)

            # Inicia fader do canal 1 em 0
            id_fader = obter_id(1, "fader")
            id_mute = obter_id(1, "mute")
            mesa.estado[id_fader] = 0
            mesa.estado[id_mute] = 1

            gerenciador = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
            valores_cena = {id_fader: 900, id_mute: 0}
            gerenciador.salvar_cena("Cena Rampa", valores_cena, {"1": "Microfone Teste"})

            # Carrega cena com rampa acelerada para o teste (200 ms, 5 passos)
            res = await gerenciador.carregar_cena(
                "Cena Rampa",
                mesa,
                duracao_fader_ms=200,
                passos_rampa=5,
            )

            assert res["sucesso"] is True
            # Ao final da rampa, o fader deve ter atingido o valor alvo 900
            assert mesa.estado[id_fader] == 900
            assert mesa.estado[id_mute] == 0
            assert gerenciador.cena_ativa == "Cena Rampa"

            await mesa.parar()
        finally:
            await simulador.parar()


class TestEndpointsCenasRest:
    """Testes dos endpoints REST de Cenas na API FastAPI."""

    @pytest.fixture
    def client(self, monkeypatch):
        from painel.servidor import api as api_mod
        with TestClient(app) as c:
            resp = c.post("/api/login", json={"pin": "123456"})
            assert resp.status_code == 200
            # Simula que a mesa já foi lida por completo (sem isso salvar cena é recusado).
            # Não basta marcar os IDs como lidos: a tentativa de conexão em segundo plano falha e limpa a marca no meio do teste.
            monkeypatch.setattr(api_mod.mesa_cliente, "ids_nao_lidos", lambda: [])
            yield c

    def test_salvar_cena_recusado_se_mesa_nao_foi_lida(self):
        """Revisão do Claude: salvar antes de ler a mesa gravaria valores iniciais falsos."""
        with TestClient(app) as c:
            resp_login = c.post("/api/login", json={"pin": "123456"})
            assert resp_login.status_code == 200
            resp = c.post("/api/cenas", json={"nome": "Nao Deve Salvar"})
            assert resp.status_code == 409
            assert c.get("/api/cenas").json()["cenas"] == []
            assert c.get("/api/estado").json()["estado_lido"] is False

    def test_listar_cenas_api(self, client):
        resp = client.get("/api/cenas")
        assert resp.status_code == 200
        dados = resp.json()
        assert "cenas" in dados
        assert "cena_ativa" in dados
        assert dados["cenas"] == []

    def test_obter_detalhes_cena_existente(self, client):
        assert client.post("/api/cenas", json={"nome": "Culto de domingo"}).status_code == 200
        resp = client.get("/api/cenas/Culto de domingo")
        assert resp.status_code == 200
        dados = resp.json()
        assert dados["nome"] == "Culto de domingo"
        assert "valores" in dados
        assert "nomes_canais" in dados

    def test_obter_cena_inexistente_retorna_404(self, client):
        resp = client.get("/api/cenas/Cena Fantasma Nao Existe")
        assert resp.status_code == 404

    def test_salvar_e_renomear_e_excluir_cena_api(self, client):
        # 1. Salvar
        resp_salvar = client.post("/api/cenas", json={"nome": "Cena Teste API"})
        assert resp_salvar.status_code == 200
        assert resp_salvar.json()["nome"] == "Cena Teste API"

        # 2. Renomear
        resp_renomear = client.post(
            "/api/cenas/Cena Teste API/renomear",
            json={"novo_nome": "Cena Teste API Renomeada"},
        )
        assert resp_renomear.status_code == 200
        assert resp_renomear.json()["nome"] == "Cena Teste API Renomeada"

        # 3. Excluir
        resp_del = client.delete("/api/cenas/Cena Teste API Renomeada")
        assert resp_del.status_code == 200
        assert resp_del.json()["sucesso"] is True

    def test_salvar_cena_com_nome_vazio_rejeitado(self, client):
        resp = client.post("/api/cenas", json={"nome": "   "})
        assert resp.status_code == 400

    def test_carregar_cena_api(self, client):
        assert client.post("/api/cenas", json={"nome": "Culto de domingo"}).status_code == 200
        resp = client.post("/api/cenas/Culto de domingo/carregar")
        assert resp.status_code == 200
        assert resp.json()["sucesso"] is True
        assert resp.json()["nome"] == "Culto de domingo"


class TestCena48vSegura:
    """48 V ao carregar cena passa pela sequência segura de alternar_48v."""

    def _mesa(self, monkeypatch, eventos):
        mesa = ClienteMesa(ip="127.0.0.1", porta=1)
        mesa.permitir_estado_local = True

        async def definir(pid, valor, espelhar=True):
            eventos.append(("w", pid, valor))
            mesa.estado[pid] = valor

        async def dormir(t):
            eventos.append(("sleep", t))

        monkeypatch.setattr(mesa, "definir", definir)
        monkeypatch.setattr("painel.servidor.mesa.asyncio.sleep", dormir)
        return mesa

    @pytest.mark.asyncio
    async def test_ligar_muta_espera_muda_espera_e_restaura(self, dir_cenas_temporario, monkeypatch):
        ev = []
        mesa = self._mesa(monkeypatch, ev)
        v48, mu, fa = obter_id(3, "48v"), obter_id(3, "mute"), obter_id(3, "pan")
        mesa.estado.update({v48: 0, mu: 1, fa: 100})
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        g.salvar_cena("C", {v48: 1, mu: 1, fa: 200}, {})
        await g.carregar_cena("C", mesa, duracao_fader_ms=10, passos_rampa=1, confirmar_48v=True)
        seq = [e for e in ev if e[0] == "sleep" or e[1] in (v48, mu)]
        assert seq[:5] == [("w", mu, 0), ("sleep", 1.0), ("w", v48, 1), ("sleep", 3.0), ("w", mu, 1)]
        # resto da cena só depois da sequência segura
        assert ev.index(("w", fa, 200)) > ev.index(("sleep", 3.0))
        assert mesa.estado[v48] == 1 and mesa.estado[mu] == 1

    @pytest.mark.asyncio
    async def test_canal_mutado_continua_mutado_e_desligar_so_espera_1s(self, dir_cenas_temporario, monkeypatch):
        ev = []
        mesa = self._mesa(monkeypatch, ev)
        v48, mu = obter_id(4, "48v"), obter_id(4, "mute")
        mesa.estado.update({v48: 1, mu: 0})
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        g.salvar_cena("D", {v48: 0, mu: 0}, {})
        await g.carregar_cena("D", mesa)
        sleeps = [e[1] for e in ev if e[0] == "sleep"]
        assert 3.0 not in sleeps and 1.0 in sleeps
        assert ("w", mu, 1) not in ev  # estava mutado: não reabre
        assert mesa.estado[v48] == 0

    @pytest.mark.asyncio
    async def test_48v_que_nao_muda_nao_e_tocado(self, dir_cenas_temporario, monkeypatch):
        ev = []
        mesa = self._mesa(monkeypatch, ev)
        v48, fa = obter_id(5, "48v"), obter_id(5, "ganho")
        mesa.estado.update({v48: 1, fa: 10})
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        g.salvar_cena("E", {v48: 1, fa: 20}, {})
        await g.carregar_cena("E", mesa)
        assert not any(e[0] == "w" and e[1] == v48 for e in ev)
        assert not any(e[0] == "sleep" and e[1] in (1.0, 3.0) for e in ev)

    @pytest.mark.asyncio
    async def test_mesa_desconectada_nao_escreve_nada(self, dir_cenas_temporario, monkeypatch):
        from painel.servidor.mesa import MesaDesconectadaError
        ev = []
        mesa = self._mesa(monkeypatch, ev)
        mesa.permitir_estado_local = False
        v48 = obter_id(6, "48v")
        mesa.estado[v48] = 0
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        g.salvar_cena("F", {v48: 1}, {})
        with pytest.raises(MesaDesconectadaError):
            await g.carregar_cena("F", mesa)
        assert ev == []

    @pytest.mark.asyncio
    async def test_ligar_48v_sem_confirmacao_levanta_e_nao_escreve(self, dir_cenas_temporario, monkeypatch):
        from painel.servidor.cenas import Cena48vConfirmacaoError
        ev = []
        mesa = self._mesa(monkeypatch, ev)
        v48, mu, fa = obter_id(7, "48v"), obter_id(7, "mute"), obter_id(7, "pan")
        mesa.estado.update({v48: 0, mu: 1, fa: 100})
        antes = dict(mesa.estado)
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        g.salvar_cena("G", {v48: 1, fa: 200}, {})
        with pytest.raises(Cena48vConfirmacaoError) as ei:
            await g.carregar_cena("G", mesa)
        assert ei.value.canais == [7]
        assert ev == [] and mesa.estado == antes

    @pytest.mark.asyncio
    async def test_desligar_48v_nao_pede_confirmacao(self, dir_cenas_temporario, monkeypatch):
        ev = []
        mesa = self._mesa(monkeypatch, ev)
        v48 = obter_id(8, "48v")
        mesa.estado[v48] = 1
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        g.salvar_cena("H", {v48: 0}, {})
        assert g.canais_48v_a_ligar("H", mesa) == []
        await g.carregar_cena("H", mesa)
        assert mesa.estado[v48] == 0


class TestCena48vConfirmacaoApi:
    """409 com canais_48v_ligar; nada tocado sem confirmar_48v=true; preamp exigido."""

    @pytest.fixture
    def client(self, monkeypatch):
        from painel.servidor import api as api_mod
        with TestClient(app) as c:
            assert c.post("/api/login", json={"pin": "123456"}).status_code == 200
            # Não basta marcar os IDs como lidos: a tentativa de conexão em segundo plano falha e limpa a marca no meio do teste.
            monkeypatch.setattr(api_mod.mesa_cliente, "ids_nao_lidos", lambda: [])
            yield c

    def _preparar(self, nome, valores, estado_inicial):
        from painel.servidor import api as api_mod
        gerenciador_cenas.salvar_cena(nome, valores, {})
        api_mod.mesa_cliente.estado.update(estado_inicial)

    def test_409_sem_confirmacao_e_nada_escrito(self, client, monkeypatch):
        from painel.servidor import api as api_mod
        v48, fa = obter_id(9, "48v"), obter_id(9, "pan")
        self._preparar("Liga48", {v48: 1, fa: 300}, {v48: 0, fa: 100})
        escritas = []
        orig_def = api_mod.mesa_cliente.definir

        async def espiao(*a, **k):
            escritas.append(a)
            return await orig_def(*a, **k)

        monkeypatch.setattr(api_mod.mesa_cliente, "definir", espiao)
        antes = dict(api_mod.mesa_cliente.estado)
        r = client.post("/api/cenas/Liga48/carregar")
        assert r.status_code == 409
        corpo = r.json()
        assert corpo["canais_48v_ligar"] == [9] and corpo["detalhe"]
        assert escritas == []
        assert api_mod.mesa_cliente.estado == antes

    def test_com_confirmacao_aplica_pela_sequencia_segura(self, client, monkeypatch):
        from painel.servidor import api as api_mod
        v48, fa = obter_id(10, "48v"), obter_id(10, "pan")
        self._preparar("Liga48b", {v48: 1, fa: 300}, {v48: 0, fa: 100})
        chamadas = []
        orig = api_mod.mesa_cliente.alternar_48v

        async def espiao(canal, ligar, confirmacao=False):
            chamadas.append((canal, ligar, confirmacao))
            return await orig(canal, ligar, confirmacao)

        monkeypatch.setattr(api_mod.mesa_cliente, "alternar_48v", espiao)
        r = client.post("/api/cenas/Liga48b/carregar", json={"confirmar_48v": True})
        assert r.status_code == 200, r.text
        assert chamadas == [(10, True, True)]
        assert api_mod.mesa_cliente.estado[v48] == 1

    def test_cena_sem_48v_novo_carrega_direto(self, client):
        from painel.servidor import api as api_mod
        v48, fa = obter_id(11, "48v"), obter_id(11, "pan")
        self._preparar("Sem48", {v48: 1, fa: 300}, {v48: 1, fa: 100})
        r = client.post("/api/cenas/Sem48/carregar")
        assert r.status_code == 200

    def test_desligar_48v_nao_pede_confirmacao(self, client):
        from painel.servidor import api as api_mod
        v48 = obter_id(12, "48v")
        self._preparar("Desl48", {v48: 0}, {v48: 1})
        r = client.post("/api/cenas/Desl48/carregar")
        assert r.status_code == 200
        assert api_mod.mesa_cliente.estado[v48] == 0

    def test_perfil_sem_preamp_recebe_403_sem_aplicar(self, client, monkeypatch):
        from painel.servidor import api as api_mod
        v48, fa = obter_id(13, "48v"), obter_id(13, "pan")
        self._preparar("Liga48c", {v48: 1, fa: 300}, {v48: 0, fa: 100})
        orig = api_mod.gerenciador_auth.verificar_permissao

        def sem_preamp(token, tipo, recurso=None):
            if tipo == "preamp":
                return False
            return orig(token, tipo, recurso)

        monkeypatch.setattr(api_mod.gerenciador_auth, "verificar_permissao", sem_preamp)
        antes = dict(api_mod.mesa_cliente.estado)
        r = client.post("/api/cenas/Liga48c/carregar", json={"confirmar_48v": True})
        assert r.status_code == 403
        assert api_mod.mesa_cliente.estado == antes


class TestCanaisProtegidos:
    """H1: canal com cadeado não muda ao carregar cena."""

    def _mesa(self, monkeypatch, eventos):
        mesa = ClienteMesa(ip="127.0.0.1", porta=1)
        mesa.permitir_estado_local = True

        async def definir(pid, valor, espelhar=True):
            eventos.append((pid, valor))
            mesa.estado[pid] = valor

        async def definir_suave(pid, valor_alvo, duracao_ms=0, passos=1):
            eventos.append((pid, valor_alvo))
            mesa.estado[pid] = valor_alvo

        monkeypatch.setattr(mesa, "definir", definir)
        monkeypatch.setattr(mesa, "definir_suave", definir_suave)
        return mesa

    def test_protecao_persiste_e_valida(self, dir_cenas_temporario):
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        assert g.protegidos() == []
        assert g.definir_protegidos([5, 3, 3]) == [3, 5]
        assert GerenciadorCenas(dir_cenas=dir_cenas_temporario).protegidos() == [3, 5]
        for ruim in ([0], [25], ["1"], [True]):
            with pytest.raises(ValueError):
                g.definir_protegidos(ruim)
        assert g.protegidos() == [3, 5]

    @pytest.mark.asyncio
    async def test_canal_protegido_nao_recebe_nenhuma_escrita(self, dir_cenas_temporario, monkeypatch):
        eventos: list = []
        mesa = self._mesa(monkeypatch, eventos)
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        valores = {}
        for canal in (1, 2):
            for tipo, v in (("fader", 900), ("mute", 0), ("pan", 50), ("eq_ganho_1", 520), ("aux1", 700), ("48v", 1)):
                valores[obter_id(canal, tipo)] = v
        g.salvar_cena("X", valores, {"1": "Pastor", "2": "Louvor"})
        g.definir_protegidos([1])
        res = await g.carregar_cena("X", mesa, duracao_fader_ms=10, passos_rampa=2, confirmar_48v=True)
        escritos = {pid for pid, _ in eventos}
        assert not escritos & {pid for pid in valores if pid in {obter_id(1, t) for t in ("fader", "mute", "pan", "eq_ganho_1", "aux1", "48v")}}
        assert obter_id(2, "fader") in escritos
        assert res["canais_preservados"] == [1]
        assert "1" not in res["nomes_canais"] and res["nomes_canais"]["2"] == "Louvor"
        # a cena continua guardando o valor do canal protegido
        assert g.obter_cena("X")["valores"][str(obter_id(1, "fader"))] == 900

    def test_48v_de_canal_protegido_nao_pede_confirmacao(self, dir_cenas_temporario):
        mesa = ClienteMesa(ip="127.0.0.1", porta=1)
        g = GerenciadorCenas(dir_cenas=dir_cenas_temporario)
        g.salvar_cena("Y", {obter_id(1, "48v"): 1, obter_id(2, "48v"): 1}, {})
        g.definir_protegidos([1])
        assert g.canais_48v_a_ligar("Y", mesa) == [2]

    def test_api_protecao(self):
        with TestClient(app) as c:
            assert c.post("/api/login", json={"pin": "123456"}).status_code == 200
            antes = c.get("/api/cenas/protecao").json()["canais"]
            try:
                r = c.put("/api/cenas/protecao", json={"canais": [24, 2]})
                assert r.status_code == 200 and r.json()["canais"] == [2, 24]
                assert c.get("/api/cenas/protecao").json()["canais"] == [2, 24]
                assert c.put("/api/cenas/protecao", json={"canais": [99]}).status_code == 400
            finally:
                c.put("/api/cenas/protecao", json={"canais": antes})
        assert c is not None


class TestArquivoDeCena:
    """Exportar e importar uma cena em arquivo (levar a outro painel sem servidor na nuvem)."""

    def _cliente(self):
        from fastapi.testclient import TestClient
        from painel.servidor.api import app
        return TestClient(app)

    def test_exporta_e_importa_com_outro_nome(self):
        from painel.servidor import api as api_mod
        from painel.servidor.protocolo import obter_id
        f3 = obter_id(3, "fader")
        with self._cliente() as c:
            h = {"Authorization": f"Bearer {c.post('/api/login', json={'pin': '123456'}).json()['token']}"}
            api_mod.gerenciador_cenas.salvar_cena("Origem", {f3: 1000}, {"3": "Voz"})
            arq = c.get("/api/cenas/Origem/exportar", headers=h).json()
            assert arq["tipo"] == "cena-mesa-axios24s" and arq["valores"][str(f3)] == 1000
            assert "pin" not in str(arq).lower()
            # mesmo nome sem "substituir": recusado
            assert c.post("/api/cenas/importar", headers=h, json=arq).status_code == 409
            arq["nome"] = "Cópia"
            arq["valores"]["999999"] = 5          # parâmetro que não existe
            arq["valores"][str(f3)] = 1000
            r = c.post("/api/cenas/importar", headers=h, json=arq)
            assert r.status_code == 200 and r.json()["ajustes"] == 1 and r.json()["descartados"] == 1
            assert api_mod.gerenciador_cenas.obter_cena("Cópia")["valores"] == {str(f3): 1000}
            # importar não mexe na mesa nem troca a cena em uso
            assert api_mod.gerenciador_cenas.cena_ativa == "Origem"

    def test_valor_fora_da_faixa_e_arquivo_vazio(self):
        from painel.servidor.protocolo import obter_id
        with self._cliente() as c:
            h = {"Authorization": f"Bearer {c.post('/api/login', json={'pin': '123456'}).json()['token']}"}
            r = c.post("/api/cenas/importar", headers=h, json={"nome": "Ruim", "valores": {str(obter_id(3, "fader")): 99999}})
            assert r.status_code == 400
            assert c.post("/api/cenas/importar", headers=h, json={"nome": "  ", "valores": {"1": 1}}).status_code == 400
            assert c.get("/api/cenas/Nao%20existe/exportar", headers=h).status_code == 404

    def test_sem_permissao_de_salvar_cenas(self):
        from painel.servidor.api import gerenciador_auth
        with self._cliente() as c:
            adm = {"Authorization": f"Bearer {c.post('/api/login', json={'pin': '123456'}).json()['token']}"}
            if "vol_arq" not in gerenciador_auth.usuarios:
                assert c.post("/api/usuarios", headers=adm, json={"id": "vol_arq", "nome": "Vol", "papel": "basico", "senha": "senha-vol-123"}).status_code == 200
            try:
                t = c.post("/api/login", json={"usuario": "vol_arq", "senha": "senha-vol-123"}).json()["token"]
                h = {"Authorization": f"Bearer {t}"}
                assert c.post("/api/cenas/importar", headers=h, json={"nome": "X", "valores": {"1": 1}}).status_code == 403
                assert c.get("/api/cenas/X/exportar", headers=h).status_code == 403
            finally:
                c.delete("/api/usuarios/vol_arq", headers=adm)
