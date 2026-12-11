"""Macros (H2): validação dos passos, execução com permissões, Desfazer e backup."""
import asyncio
import time

import pytest
from fastapi.testclient import TestClient

from painel.servidor import api as api_mod
from painel.servidor import macros as M
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.protocolo import obter_id, obter_id_mute_group

SENHA = "senha-de-teste-123"


def _macro(nome="Só pastor", passos=None):
    return {"nome": nome, "passos": passos or [{"tipo": "mute", "canal": 1, "ligado": True}]}


# ---------------------------------------------------------------------------- modelo

class TestPassos:
    def test_mute_vira_0_e_aberto_vira_1(self):
        assert M.pares_do_passo(M.Passo(tipo="mute", canal=3, ligado=True)) == [(obter_id(3, "mute"), 0)]
        assert M.pares_do_passo(M.Passo(tipo="mute", canal=3, ligado=False)) == [(obter_id(3, "mute"), 1)]

    def test_silenciar_tudo_cobre_24_canais_e_master(self):
        pares = M.pares_do_passo(M.Passo(tipo="silenciar_tudo"))
        assert len(pares) == 26 and all(v == 0 for _, v in pares)

    @pytest.mark.parametrize("passo", [
        {"tipo": "mute", "canal": 0, "ligado": True},
        {"tipo": "mute", "canal": 25, "ligado": True},
        {"tipo": "mute", "canal": 1},
        {"tipo": "fader", "canal": 1},
        {"tipo": "fader", "canal": 1, "valor": 9999},
        {"tipo": "envio", "canal": 1, "valor": 800},
        {"tipo": "envio", "canal": 1, "aux": 9, "valor": 800},
        {"tipo": "mute_group", "grupo": 5, "ligado": True},
        {"tipo": "mute_group", "grupo": 1},
        {"tipo": "48v", "canal": 1, "ligado": True},       # não existe passo de 48 V
        {"tipo": "ganho", "canal": 1, "valor": 100},
    ])
    def test_passo_invalido_e_recusado(self, passo):
        with pytest.raises(Exception):
            M.Passo(**passo)

    def test_macro_precisa_de_nome_passos_e_cor_valida(self):
        with pytest.raises(Exception):
            M.MacroNova(nome="", passos=[{"tipo": "silenciar_tudo"}])
        with pytest.raises(Exception):
            M.MacroNova(nome="x", passos=[])
        with pytest.raises(Exception):
            M.MacroNova(nome="x", cor="vermelho", passos=[{"tipo": "silenciar_tudo"}])
        assert M.MacroNova(nome="x", cor="#FF0000", passos=[{"tipo": "silenciar_tudo"}])


# ---------------------------------------------------------------------------- execução (mesa de mentira)

class MesaFalsa:
    def __init__(self):
        self.estado = {}
        self.escritas = []
        self.grupos = []

    async def definir_suave(self, pid, valor, duracao_ms=500, passos=10):
        self.escritas.append((pid, valor))
        self.estado[pid] = valor

    async def definir_ativar_mute_group(self, k, ativo):
        self.grupos.append((k, ativo))
        self.estado[obter_id_mute_group(k, "ativar")] = 1 if ativo else 0


def _gm(tmp_path):
    return M.GerenciadorMacros(tmp_path / "macros.json")


SEMPRE = lambda token, pid: True  # noqa: E731
NUNCA = lambda token, pid: False  # noqa: E731


class TestExecucao:
    def test_executa_na_ordem_e_guarda_o_antes(self, tmp_path):
        g = _gm(tmp_path)
        mesa = MesaFalsa()
        m1, m2 = obter_id(1, "mute"), obter_id(2, "mute")
        mesa.estado[m1], mesa.estado[m2] = 1, 1
        macro = g.salvar(M.MacroNova(nome="duas", passos=[{"tipo": "mute", "canal": 1, "ligado": True}, {"tipo": "mute", "canal": 2, "ligado": True}]))
        r = asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True))
        assert mesa.escritas == [(m1, 0), (m2, 0)] and r["comandos"] == 2
        assert g.ultimo_desfazer["valores"] == {m1: 1, m2: 1}

    def test_desfazer_devolve_o_que_era(self, tmp_path):
        g = _gm(tmp_path)
        mesa = MesaFalsa()
        f = obter_id(1, "fader")
        mesa.estado[f] = 900
        macro = g.salvar(M.MacroNova(nome="baixa", passos=[{"tipo": "fader", "canal": 1, "valor": 400}]))
        asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True))
        assert mesa.estado[f] == 400
        r = asyncio.run(g.desfazer(mesa, "t", SEMPRE, lambda t: True))
        assert mesa.estado[f] == 900 and r["desfeita"] == "baixa" and g.ultimo_desfazer is None

    def test_desfazer_sem_nada_e_erro(self, tmp_path):
        with pytest.raises(M.ErroMacro):
            asyncio.run(_gm(tmp_path).desfazer(MesaFalsa(), "t", SEMPRE, lambda t: True))

    def test_passo_sem_permissao_cancela_tudo_antes_de_escrever(self, tmp_path):
        g = _gm(tmp_path)
        mesa = MesaFalsa()
        so_canal_1 = lambda token, pid: pid == obter_id(1, "mute")  # noqa: E731
        macro = g.salvar(M.MacroNova(nome="duas", passos=[{"tipo": "mute", "canal": 1, "ligado": True}, {"tipo": "mute", "canal": 2, "ligado": True}]))
        with pytest.raises(M.ErroMacro) as e:
            asyncio.run(g.executar(macro, mesa, "t", so_canal_1, lambda t: True))
        assert e.value.permissao is True and "Passo 2" in str(e.value)
        assert mesa.escritas == [] and g.ultimo_desfazer is None

    def test_grupo_de_mute_exige_a_permissao_dele(self, tmp_path):
        g = _gm(tmp_path)
        macro = g.salvar(M.MacroNova(nome="grupo", passos=[{"tipo": "mute_group", "grupo": 2, "ligado": True}]))
        with pytest.raises(M.ErroMacro):
            asyncio.run(g.executar(macro, MesaFalsa(), "t", SEMPRE, lambda t: False))
        mesa = MesaFalsa()
        asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True))
        assert mesa.grupos == [(2, True)]
        asyncio.run(g.desfazer(mesa, "t", SEMPRE, lambda t: True))
        assert mesa.grupos[-1] == (2, False)

    def test_mute_sem_leitura_conta_como_mutado_no_desfazer(self, tmp_path):
        g = _gm(tmp_path)
        mesa = MesaFalsa()
        macro = g.salvar(M.MacroNova(nome="abre", passos=[{"tipo": "mute", "canal": 5, "ligado": False}]))
        asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True))
        asyncio.run(g.desfazer(mesa, "t", SEMPRE, lambda t: True))
        assert mesa.estado[obter_id(5, "mute")] == 0  # sem leitura, o "antes" é mutado (o mais seguro)

    def test_bit_pre_pos_do_envio_nao_vaza_para_o_desfazer(self, tmp_path):
        g = _gm(tmp_path)
        mesa = MesaFalsa()
        e = obter_id(1, "aux1")
        mesa.estado[e] = 0x8000 | 700
        macro = g.salvar(M.MacroNova(nome="envio", passos=[{"tipo": "envio", "canal": 1, "aux": 1, "valor": 300}]))
        asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True))
        assert g.ultimo_desfazer["valores"][e] == 700


class TestGuardar:
    def test_salvar_listar_editar_excluir(self, tmp_path):
        g = _gm(tmp_path)
        a = g.salvar(M.MacroNova(**_macro("A")))
        b = g.salvar(M.MacroNova(**_macro("B")))
        assert [m.id for m in g.listar()] == [a.id, b.id] and a.id != b.id
        g.atualizar(a.id, M.MacroNova(**_macro("A2")))
        assert [m.nome for m in g.listar()] == ["A2", "B"]
        assert g.excluir(a.id) and not g.excluir(a.id)
        assert [m.nome for m in g.listar()] == ["B"]

    def test_nome_repetido_e_recusado(self, tmp_path):
        g = _gm(tmp_path)
        g.salvar(M.MacroNova(**_macro("Igual")))
        with pytest.raises(M.ErroMacro):
            g.salvar(M.MacroNova(**_macro("igual")))

    def test_arquivo_estragado_nao_derruba(self, tmp_path):
        (tmp_path / "macros.json").write_text("{isso nao e json", encoding="utf-8")
        assert _gm(tmp_path).listar() == []


class CenasFalsas:
    """Uma cena de mentira: `valores` é o que ela escreve; `carregar` escreve direto na mesa falsa."""

    def __init__(self, mesa, valores, pode=True, erro=None):
        self.mesa, self.valores, self._pode, self.erro, self.carregadas = mesa, valores, pode, erro, []

    def servico(self):
        return M.ServicoCenas(pode=lambda t: self._pode, previa=self._previa, carregar=self._carregar)

    def _previa(self, nome):
        if self.erro:
            raise M.ErroMacro(self.erro)
        return dict(self.valores)

    async def _carregar(self, nome):
        self.carregadas.append(nome)
        self.mesa.estado.update(self.valores)


class TestPassoCena:
    def test_cena_so_uma_e_sempre_primeiro(self):
        cena = {"tipo": "cena", "cena": "Culto"}
        mute = {"tipo": "mute", "canal": 1, "ligado": True}
        assert M.MacroNova(nome="x", passos=[cena, mute])
        with pytest.raises(Exception):
            M.MacroNova(nome="x", passos=[mute, cena])
        with pytest.raises(Exception):
            M.MacroNova(nome="x", passos=[cena, cena])
        with pytest.raises(Exception):
            M.Passo(tipo="cena", cena="  ")

    def test_carrega_a_cena_antes_dos_outros_passos_e_desfaz_tudo(self, tmp_path):
        g, mesa = _gm(tmp_path), MesaFalsa()
        f1, f2, m1 = obter_id(1, "fader"), obter_id(2, "fader"), obter_id(1, "mute")
        mesa.estado.update({f1: 900, f2: 800, m1: 1})
        cenas = CenasFalsas(mesa, {f1: 1200, f2: 1100})
        macro = g.salvar(M.MacroNova(nome="culto", passos=[{"tipo": "cena", "cena": "Culto"}, {"tipo": "mute", "canal": 1, "ligado": True}]))
        r = asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True, cenas.servico()))
        assert cenas.carregadas == ["Culto"] and r["comandos"] == 3
        assert mesa.estado[f1] == 1200 and mesa.estado[m1] == 0
        asyncio.run(g.desfazer(mesa, "t", SEMPRE, lambda t: True, cenas.servico()))
        assert (mesa.estado[f1], mesa.estado[f2], mesa.estado[m1]) == (900, 800, 1)

    def test_sem_permissao_de_cena_nada_e_escrito(self, tmp_path):
        g, mesa = _gm(tmp_path), MesaFalsa()
        cenas = CenasFalsas(mesa, {obter_id(1, "fader"): 1200}, pode=False)
        macro = g.salvar(M.MacroNova(nome="culto", passos=[{"tipo": "cena", "cena": "Culto"}]))
        with pytest.raises(M.ErroMacro) as e:
            asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True, cenas.servico()))
        assert e.value.permissao and cenas.carregadas == [] and mesa.escritas == []

    def test_cena_recusada_cancela_a_macro_inteira(self, tmp_path):
        g, mesa = _gm(tmp_path), MesaFalsa()
        cenas = CenasFalsas(mesa, {}, erro="A cena muda o 48 V")
        macro = g.salvar(M.MacroNova(nome="culto", passos=[{"tipo": "cena", "cena": "Culto"}, {"tipo": "mute", "canal": 1, "ligado": True}]))
        with pytest.raises(M.ErroMacro):
            asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True, cenas.servico()))
        assert cenas.carregadas == [] and mesa.escritas == [] and g.ultimo_desfazer is None

    def test_desfazer_exige_a_permissao_de_cena(self, tmp_path):
        g, mesa = _gm(tmp_path), MesaFalsa()
        f1 = obter_id(1, "fader")
        mesa.estado[f1] = 900
        cenas = CenasFalsas(mesa, {f1: 1200})
        macro = g.salvar(M.MacroNova(nome="culto", passos=[{"tipo": "cena", "cena": "Culto"}]))
        asyncio.run(g.executar(macro, mesa, "t", SEMPRE, lambda t: True, cenas.servico()))
        cenas._pode = False
        with pytest.raises(M.ErroMacro):
            asyncio.run(g.desfazer(mesa, "t", SEMPRE, lambda t: True, cenas.servico()))
        assert mesa.estado[f1] == 1200


# ---------------------------------------------------------------------------- API

@pytest.fixture
def clientes(tmp_path, monkeypatch):
    monkeypatch.setattr(gerenciador_auth, "arq_usuarios", tmp_path / "usuarios.json")
    monkeypatch.setattr(gerenciador_auth, "usuarios", {})
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", SENHA)
    gerenciador_auth.limpar_tentativas()
    with TestClient(app) as c:
        def entrar(usuario):
            r = c.post("/api/login", json={"usuario": usuario, "senha": SENHA})
            assert r.status_code == 200, r.text
            return {"Authorization": f"Bearer {r.json()['token']}"}

        h = {"admin": entrar("admin")}
        so1 = {"master": False, "canais": [1], "retornos": [], "equalizador": False, "dinamica": False, "preamp": False,
               "mute_groups": False, "cenas_salvar": False, "cenas_carregar": False, "ajustes_canal": False, "admin": False}
        for uid, papel, perms in [("oper", "operador", None), ("so1", "operador", so1)]:
            corpo = {"id": uid, "nome": uid, "papel": papel, "senha": SENHA}
            if perms:
                corpo["permissoes"] = perms
            assert c.post("/api/usuarios", headers=h["admin"], json=corpo).status_code == 200
            h[uid] = entrar(uid)
        yield c, h
    gerenciador_auth.limpar_tentativas()


class TestApi:
    def test_so_administrador_cria_edita_e_exclui(self, clientes):
        c, h = clientes
        assert c.post("/api/macros", headers=h["oper"], json=_macro()).status_code == 403
        r = c.post("/api/macros", headers=h["admin"], json=_macro())
        assert r.status_code == 200
        mid = r.json()["macro"]["id"]
        assert c.put(f"/api/macros/{mid}", headers=h["oper"], json=_macro("X")).status_code == 403
        assert c.put(f"/api/macros/{mid}", headers=h["admin"], json=_macro("Novo nome")).json()["macro"]["nome"] == "Novo nome"
        assert c.delete(f"/api/macros/{mid}", headers=h["oper"]).status_code == 403
        assert c.delete(f"/api/macros/{mid}", headers=h["admin"]).status_code == 200
        assert c.delete(f"/api/macros/{mid}", headers=h["admin"]).status_code == 404

    def test_macro_invalida_nao_e_gravada(self, clientes):
        c, h = clientes
        r = c.post("/api/macros", headers=h["admin"], json=_macro(passos=[{"tipo": "mute", "canal": 99, "ligado": True}]))
        assert r.status_code == 422
        assert c.get("/api/macros", headers=h["admin"]).json()["macros"] == []

    def test_executar_e_desfazer_de_ponta_a_ponta(self, clientes):
        c, h = clientes
        pid = obter_id(1, "mute")
        api_mod.mesa_cliente.estado[pid] = 1
        mid = c.post("/api/macros", headers=h["admin"], json=_macro()).json()["macro"]["id"]
        assert c.get("/api/macros", headers=h["oper"]).json()["desfazer"] is None
        r = c.post(f"/api/macros/{mid}/executar", headers=h["oper"])
        assert r.status_code == 200, r.text
        assert api_mod.mesa_cliente.estado[pid] == 0
        assert c.get("/api/macros", headers=h["oper"]).json()["desfazer"] == "Só pastor"
        time.sleep(0.3)  # a mesa agrupa escritas rápidas no mesmo parâmetro; na prática o Desfazer vem segundos depois
        assert c.post("/api/macros/desfazer", headers=h["oper"]).status_code == 200
        assert api_mod.mesa_cliente.estado[pid] == 1
        assert c.post("/api/macros/desfazer", headers=h["oper"]).status_code == 400

    def test_usuario_sem_permissao_no_canal_recebe_403_e_nada_muda(self, clientes):
        c, h = clientes
        p1, p2 = obter_id(1, "mute"), obter_id(2, "mute")
        api_mod.mesa_cliente.estado[p1] = 1
        api_mod.mesa_cliente.estado[p2] = 1
        mid = c.post("/api/macros", headers=h["admin"], json=_macro(passos=[
            {"tipo": "mute", "canal": 1, "ligado": True}, {"tipo": "mute", "canal": 2, "ligado": True}])).json()["macro"]["id"]
        r = c.post(f"/api/macros/{mid}/executar", headers=h["so1"])
        assert r.status_code == 403
        assert api_mod.mesa_cliente.estado[p1] == 1 and api_mod.mesa_cliente.estado[p2] == 1

    def test_macro_inexistente(self, clientes):
        c, h = clientes
        assert c.post("/api/macros/nao-existe/executar", headers=h["admin"]).status_code == 404

    def test_sem_sessao_nao_executa(self, clientes):
        c, h = clientes
        mid = c.post("/api/macros", headers=h["admin"], json=_macro()).json()["macro"]["id"]
        c.cookies.clear()  # o login também deixa cookie de sessão no cliente de teste
        assert c.post(f"/api/macros/{mid}/executar").status_code in (401, 403)

    def test_macros_entram_no_backup_e_voltam(self, clientes):
        c, h = clientes
        c.post("/api/macros", headers=h["admin"], json=_macro("Culto", [{"tipo": "silenciar_tudo"}]))
        arq = c.get("/api/backup/exportar", headers=h["admin"]).content
        for m in api_mod.gerenciador_macros.listar():
            api_mod.gerenciador_macros.excluir(m.id)
        assert c.get("/api/macros", headers=h["admin"]).json()["macros"] == []
        r = c.post("/api/backup/restaurar?itens=macros:substituir", headers=h["admin"], content=arq)
        assert r.status_code == 200, r.text
        assert [m["nome"] for m in c.get("/api/macros", headers=h["admin"]).json()["macros"]] == ["Culto"]


class TestApiCena:
    def _cena(self, c, h, valores):
        import json
        nome = "Macro de teste"
        arq = api_mod.gerenciador_cenas.dir_cenas / f"{nome}.json"
        arq.write_text(json.dumps({"nome": nome, "valores": {str(k): v for k, v in valores.items()}, "nomes_canais": {}}), encoding="utf-8")
        return nome, arq

    def _lida(self, monkeypatch):
        monkeypatch.setattr(api_mod.mesa_cliente, "estado_lido", lambda: True)
        monkeypatch.setattr(api_mod.mesa_cliente, "permitir_estado_local", True)

    def test_macro_com_cena_de_ponta_a_ponta(self, clientes, monkeypatch):
        c, h = clientes
        f5 = obter_id(5, "fader")
        nome, arq = self._cena(c, h, {f5: 1000})
        try:
            r = c.post("/api/macros", headers=h["admin"], json=_macro("Abrir culto", [{"tipo": "cena", "cena": nome}]))
            assert r.status_code == 200, r.text
            mid = r.json()["macro"]["id"]
            self._lida(monkeypatch)
            r = c.post(f"/api/macros/{mid}/executar", headers=h["admin"], json={})
            assert r.status_code == 200, r.text
            assert api_mod.mesa_cliente.estado[f5] == 1000
            # quem não pode carregar cenas não executa
            assert c.post(f"/api/macros/{mid}/executar", headers=h["so1"], json={}).status_code == 403
            c.delete(f"/api/macros/{mid}", headers=h["admin"])
        finally:
            arq.unlink(missing_ok=True)

    def test_cena_que_muda_48v_e_recusada(self, clientes, monkeypatch):
        c, h = clientes
        v = obter_id(5, "48v")
        self._lida(monkeypatch)
        atual = api_mod.mesa_cliente.estado.get(v, 0)
        nome, arq = self._cena(c, h, {v: 0 if atual else 1})
        try:
            mid = c.post("/api/macros", headers=h["admin"], json=_macro("Com 48 V", [{"tipo": "cena", "cena": nome}])).json()["macro"]["id"]
            r = c.post(f"/api/macros/{mid}/executar", headers=h["admin"], json={})
            assert r.status_code == 400 and "48 V" in r.text
            assert api_mod.mesa_cliente.estado.get(v, 0) == atual
            c.delete(f"/api/macros/{mid}", headers=h["admin"])
        finally:
            arq.unlink(missing_ok=True)

    def test_cena_apagada_da_erro_claro(self, clientes):
        c, h = clientes
        mid = c.post("/api/macros", headers=h["admin"], json=_macro("Sumiu", [{"tipo": "cena", "cena": "Não existe 123"}])).json()["macro"]["id"]
        r = c.post(f"/api/macros/{mid}/executar", headers=h["admin"], json={})
        assert r.status_code == 400 and "não existe" in r.text
        c.delete(f"/api/macros/{mid}", headers=h["admin"])
