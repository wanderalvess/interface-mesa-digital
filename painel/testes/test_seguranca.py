"""Proteções contra acesso indevido e abuso (revisão de segurança de 2026-12-23).

Cada teste guarda uma brecha que existia ou uma proteção nova:
- comando do WebSocket sem conferência de permissão (demonstração);
- documentação da API aberta sem login;
- PIN em texto nos arquivos; PIN de fábrica antigo, que é público;
- limite de tentativas que zerava ao acertar um PIN;
- sessão que continuava valendo depois de trocar a senha ou desativar o usuário;
- pedidos vindos de outro site (DNS rebinding e CSRF), corpo gigante, cabeçalhos de segurança;
- mensagens de erro com detalhe interno; nomes de cena perigosos no Windows.
"""
from __future__ import annotations

import json
import re

import pytest
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from painel.servidor import api as api_mod
from painel.servidor import auth as auth_mod
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.cenas import sanitizar_nome_arquivo
from painel.servidor.seguranca import LimitadorDeTaxa, hashes_de_scripts_embutidos, host_permitido, origem_confere

PIN_ADMIN = "123456"  # o do config de teste (conftest)
SENHA = "senha-de-teste"


def _de_fora(ip: str = "192.168.1.77") -> TestClient:
    return TestClient(app, client=(ip, 50000))


def _admin(c: TestClient) -> dict:
    r = c.post("/api/login", json={"pin": PIN_ADMIN})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _criar(c: TestClient, h: dict, **dados) -> None:
    corpo = {"id": "operador1", "nome": "Operador", "papel": "operador", "senha": SENHA, **dados}
    r = c.post("/api/usuarios", json=corpo, headers=h)
    assert r.status_code == 200, r.text


# --- acesso indevido -----------------------------------------------------------------------------


def test_websocket_musico_nao_liga_a_demonstracao():
    """A demonstração tira o painel da mesa de verdade: pelo WebSocket qualquer sessão conseguia ligar."""
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h, id="musico1", papel="musico")
        token = c.post("/api/login", json={"usuario": "musico1", "senha": SENHA}).json()["token"]
        with c.websocket_connect(f"/ws?token={token}") as ws:  # o token do endereço vale antes do cookie do admin
            inicial = ws.receive_json()
            assert inicial["tipo"] == "estado_inicial" and inicial["usuario"]["papel"] == "musico"
            ws.send_json({"tipo": "modo_demo", "ativo": True})
            while True:
                resposta = ws.receive_json()
                if resposta["tipo"] != "medidores":
                    break
            assert resposta["tipo"] == "erro_permissao"
        assert api_mod.gerenciador_modo_demo.ativo is False


@pytest.mark.parametrize("caminho", ["/docs", "/redoc", "/openapi.json"])
def test_documentacao_da_api_nao_fica_aberta(caminho):
    with TestClient(app) as c:
        assert c.get(caminho).status_code == 404


def test_usuario_comum_nao_vira_admin_pelas_permissoes():
    """Mandar "admin": true nas permissões de um operador não cria um administrador escondido."""
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h, permissoes={"admin": True, "master": True, "chave_inventada": 1})
        guardado = gerenciador_auth.usuarios["operador1"]["permissoes"]
        assert guardado["admin"] is False and "chave_inventada" not in guardado
        op = {"Authorization": f"Bearer {c.post('/api/login', json={'usuario': 'operador1', 'senha': SENHA}).json()['token']}"}
        assert c.get("/api/usuarios", headers=op).status_code == 403
        assert c.put("/api/usuarios/operador1", json={"permissoes": {"admin": True}}, headers=h).status_code == 200
        assert c.get("/api/usuarios", headers=op).status_code == 403


def test_admin_true_perdido_no_arquivo_nao_vale():
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h)
        gerenciador_auth.usuarios["operador1"]["permissoes"]["admin"] = True  # arquivo antigo ou editado à mão
        op = {"Authorization": f"Bearer {c.post('/api/login', json={'usuario': 'operador1', 'senha': SENHA}).json()['token']}"}
        assert c.get("/api/usuarios", headers=op).status_code == 403


def test_permissoes_com_tipo_errado_sao_recusadas():
    with TestClient(app) as c:
        h = _admin(c)
        r = c.post("/api/usuarios", json={"id": "torto", "nome": "T", "papel": "operador", "senha": SENHA, "permissoes": {"canais": "tudo"}}, headers=h)
        assert r.status_code == 400
        assert c.post("/api/usuarios", json={"id": "torto", "nome": "T", "papel": "chefe", "senha": SENHA}, headers=h).status_code == 400
        assert c.post("/api/usuarios", json={"id": "a b/c", "nome": "T", "papel": "operador", "senha": SENHA}, headers=h).status_code == 400


# --- PINs e senhas -------------------------------------------------------------------------------


def test_pin_e_senha_nunca_ficam_em_texto_nos_arquivos(tmp_path):
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h, pin="4821")
        assert c.post("/api/login", json={"pin": "4821"}).json()["usuario"]["id"] == "operador1"
    usuarios = gerenciador_auth.arq_usuarios.read_text(encoding="utf-8")
    config = gerenciador_auth.arq_config.read_text(encoding="utf-8")
    # O resumo (sorteado) pode conter "4821" por acaso: procura o PIN como valor inteiro, não como pedaço de um número maior.
    solto = lambda pin, texto: re.search(rf"(?<![0-9a-f]){pin}(?![0-9a-f])", texto)
    assert '"pin"' not in usuarios and not solto("4821", usuarios) and SENHA not in usuarios
    assert '"pin"' not in config and not solto(PIN_ADMIN, config)
    assert json.loads(config)["pin_hash"].startswith("pbkdf2$")


def test_arquivo_antigo_com_pin_em_texto_e_convertido(tmp_path):
    arq = tmp_path / "antigo" / "usuarios.json"
    arq.parent.mkdir()
    (arq.parent / "config.json").write_text(json.dumps({"pin": "483920"}), encoding="utf-8")
    arq.write_text(json.dumps({"admin": {"id": "admin", "nome": "Administrador", "papel": "admin", "senha_hash": "", "pin": "483920", "permissoes": {}, "ativo": True}}), encoding="utf-8")
    g = auth_mod.GerenciadorAutenticacao(arq_config=arq.parent / "config.json", arq_usuarios=arq)
    assert "pin" not in g.usuarios["admin"] and g.usuarios["admin"]["pin_hash"]
    assert "483920" in arq.read_text(encoding="utf-8")  # carregar não regrava o arquivo sozinho
    g.gravar_migracao_pendente()
    assert "483920" not in arq.read_text(encoding="utf-8")
    token, usuario = g.autenticar_pin("483920", "192.168.1.9")
    assert usuario["id"] == "admin" and g.validar_token(token)


def test_senha_antiga_continua_valendo_e_e_regravada_mais_forte(monkeypatch):
    antigo = "00" * 16 + ":" + auth_mod._derivar(SENHA, "00" * 16, auth_mod.ITERACOES_ANTIGAS)
    assert auth_mod.verificar_hash_senha(SENHA, antigo) and not auth_mod.verificar_hash_senha("outra", antigo)
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h)
        monkeypatch.setattr(auth_mod, "ITERACOES_SENHA", auth_mod.ITERACOES_ANTIGAS * 2)  # o conftest usa poucas voltas
        gerenciador_auth.usuarios["operador1"]["senha_hash"] = antigo
        assert c.post("/api/login", json={"usuario": "operador1", "senha": SENHA}).status_code == 200
        assert gerenciador_auth.usuarios["operador1"]["senha_hash"].startswith("pbkdf2$")
        assert c.post("/api/login", json={"usuario": "operador1", "senha": SENHA}).status_code == 200


def test_hash_adulterado_nao_trava_nem_autentica():
    assert not auth_mod.verificar_hash_senha("x", "pbkdf2$999999999999$00$00")
    assert not auth_mod.verificar_hash_senha("x", "pbkdf2$abc$zz$zz")
    assert not auth_mod.verificar_hash_senha("x", "")


def test_pin_de_fabrica_antigo_nao_entra_pela_rede_nem_pode_ser_escolhido():
    """O PIN fixo das primeiras versões está no histórico do repositório (público)."""
    publico = next(iter(auth_mod.PINS_PUBLICOS))
    gerenciador_auth.usuarios["admin"]["pin_hash"] = gerenciador_auth._hash_de_pin(publico)  # instalação antiga
    with _de_fora() as c:
        r = c.post("/api/login", json={"pin": publico})
        assert r.status_code == 401 and "conhecido publicamente" in r.json()["detail"]
        assert c.post("/api/login", json={"usuario": "admin", "senha": publico}).status_code == 401
    with TestClient(app, client=("127.0.0.1", 50000)) as local:
        r = local.post("/api/login", json={"pin": publico})  # no próprio computador ainda entra, para poder trocar
        assert r.status_code == 200
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        assert local.post("/api/usuarios/admin/redefinir-senha", json={"novo_pin": publico}, headers=h).status_code == 400


@pytest.mark.parametrize("pin", ["1111", "1234", "654321", "7890", "12a4", "123", "1234567"])
def test_pin_fraco_ou_invalido_e_recusado(pin):
    with TestClient(app) as c:
        h = _admin(c)
        r = c.post("/api/usuarios", json={"id": "fraco", "nome": "F", "papel": "operador", "pin": pin}, headers=h)
        assert r.status_code in (400, 422), r.text


def test_dois_usuarios_nao_podem_ter_o_mesmo_pin():
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h, pin="4821")
        r = c.post("/api/usuarios", json={"id": "outro", "nome": "O", "papel": "operador", "pin": "4821"}, headers=h)
        assert r.status_code == 400 and "outro usuário" in r.json()["detail"]


def test_trocar_o_pin_do_admin_invalida_o_pin_antigo():
    """Antes o PIN antigo continuava entrando, porque uma cópia dele ficava no config.json."""
    with TestClient(app) as c:
        h = _admin(c)
        assert c.post("/api/usuarios/admin/redefinir-senha", json={"novo_pin": "904175"}, headers=h).status_code == 200
        assert c.post("/api/login", json={"pin": "904175"}).status_code == 200
        assert c.post("/api/login", json={"pin": PIN_ADMIN}).status_code == 401


def test_senha_curta_ou_gigante_e_recusada():
    with TestClient(app) as c:
        h = _admin(c)
        assert c.post("/api/usuarios", json={"id": "curto", "nome": "C", "papel": "operador", "senha": "abc"}, headers=h).status_code == 400
        assert c.post("/api/usuarios", json={"id": "longo", "nome": "L", "papel": "operador", "senha": "a" * 5000}, headers=h).status_code == 422
        assert c.post("/api/login", json={"usuario": "admin", "senha": "a" * 5000}).status_code == 422


def test_lista_de_usuarios_nao_mostra_resumo_de_senha_nem_de_pin():
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h, pin="4821")
        texto = c.get("/api/usuarios", headers=h).text
        assert "pbkdf2" not in texto and "senha_hash" not in texto and "pin_hash" not in texto and "pin_mascarado" not in texto


# --- limite de tentativas -------------------------------------------------------------------------


def test_acertar_um_pin_nao_zera_os_erros():
    """Quem tem um PIN válido (um músico) não pode usá-lo para tentar o PIN do administrador sem parar."""
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h, pin="4821")
    gerenciador_auth.limpar_tentativas()
    with _de_fora() as c:
        for _ in range(2):
            assert c.post("/api/login", json={"pin": "999990"}).status_code == 401
            assert c.post("/api/login", json={"pin": "999991"}).status_code == 401
            assert c.post("/api/login", json={"pin": "4821"}).status_code == 200  # antes zerava a conta aqui
        assert c.post("/api/login", json={"pin": "999992"}).status_code == 401  # 5º erro: bloqueia
        assert c.post("/api/login", json={"pin": "4821"}).status_code == 429


def test_bloqueio_cresce_a_cada_repeticao(monkeypatch):
    relogio = [1_000_000.0]
    monkeypatch.setattr(auth_mod.time, "time", lambda: relogio[0])
    g, ip = gerenciador_auth, "192.168.1.80"
    esperado = list(auth_mod.BLOQUEIOS_SEGUNDOS) + [auth_mod.BLOQUEIOS_SEGUNDOS[-1]]
    for duracao in esperado:
        for _ in range(auth_mod.MAX_TENTATIVAS_FALHAS):
            g.registrar_falha_ip(ip)
        assert g.bloqueio_ip[ip] - relogio[0] == duracao
        with pytest.raises(Exception):
            g.verificar_bloqueio_ip(ip)
        relogio[0] += duracao + 1
        g.verificar_bloqueio_ip(ip)  # passou o tempo: liberado
    relogio[0] += auth_mod.ESQUECER_BLOQUEIOS_SEGUNDOS + 1
    for _ in range(auth_mod.MAX_TENTATIVAS_FALHAS):
        g.registrar_falha_ip(ip)
    assert g.bloqueio_ip[ip] - relogio[0] == auth_mod.BLOQUEIOS_SEGUNDOS[0]  # um dia depois volta ao 1º degrau


def test_ataque_de_varios_aparelhos_trava_a_rede_mas_nao_o_computador_do_painel():
    g = gerenciador_auth
    for i in range(auth_mod.MAX_FALHAS_REDE):
        g.registrar_falha_ip(f"10.0.{i // 200}.{i % 200 + 1}")  # cada erro de um IP diferente
    with _de_fora("192.168.1.90") as c:
        r = c.post("/api/login", json={"pin": PIN_ADMIN})
        assert r.status_code == 429 and "rede" in r.json()["detail"]
    with TestClient(app, client=("127.0.0.1", 50000)) as local:
        assert local.post("/api/login", json={"pin": PIN_ADMIN}).status_code == 200


def test_tentativa_errada_fica_no_registro_de_alteracoes():
    with _de_fora("192.168.1.91") as c:
        assert c.post("/api/login", json={"pin": "999990"}).status_code == 401
    with TestClient(app) as c:
        registros = c.get("/api/auditoria", headers=_admin(c)).json()["registros"]
        assert any(r["quem"] == "Aparelho 192.168.1.91" and "errados" in r["acao"] for r in registros)


def test_sessoes_tem_teto(monkeypatch):
    monkeypatch.setattr(auth_mod, "MAX_SESSOES", 5)
    admin = gerenciador_auth.usuarios["admin"]
    tokens = [gerenciador_auth.criar_sessao(admin) for _ in range(12)]
    assert len(gerenciador_auth.sessoes) <= 5 and gerenciador_auth.validar_token(tokens[-1])


# --- sessões --------------------------------------------------------------------------------------


def test_trocar_a_senha_encerra_as_outras_sessoes_do_usuario():
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h)
        op = {"Authorization": f"Bearer {c.post('/api/login', json={'usuario': 'operador1', 'senha': SENHA}).json()['token']}"}
        assert c.get("/api/estado", headers=op).status_code == 200
        assert c.post("/api/usuarios/operador1/redefinir-senha", json={"nova_senha": "outra-senha-9"}, headers=h).status_code == 200
        assert c.get("/api/estado", headers=op).status_code == 401
        assert c.get("/api/estado", headers=h).status_code == 200  # quem trocou continua logado


def test_admin_que_troca_a_propria_senha_nao_cai():
    with TestClient(app) as c:
        h = _admin(c)
        outra = _admin(c)
        assert c.post("/api/usuarios/admin/redefinir-senha", json={"nova_senha": "nova-senha-9"}, headers=h).status_code == 200
        assert c.get("/api/estado", headers=h).status_code == 200
        assert c.get("/api/estado", headers=outra).status_code == 401  # a sessão de outro aparelho cai


def test_desativar_usuario_encerra_a_sessao_e_fecha_o_websocket():
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h)
        token = c.post("/api/login", json={"usuario": "operador1", "senha": SENHA}).json()["token"]
        with c.websocket_connect(f"/ws?token={token}") as ws:
            assert ws.receive_json()["usuario"]["id"] == "operador1"
            assert c.put("/api/usuarios/operador1", json={"ativo": False}, headers=h).status_code == 200
            with pytest.raises(WebSocketDisconnect):
                while True:
                    ws.receive_json()
        assert c.get("/api/estado", headers={"Authorization": f"Bearer {token}"}).status_code == 401
        assert c.post("/api/login", json={"usuario": "operador1", "senha": SENHA}).status_code == 401


def test_rebaixar_o_perfil_vale_na_sessao_aberta():
    with TestClient(app) as c:
        h = _admin(c)
        _criar(c, h, papel="admin")
        op = {"Authorization": f"Bearer {c.post('/api/login', json={'usuario': 'operador1', 'senha': SENHA}).json()['token']}"}
        assert c.get("/api/usuarios", headers=op).status_code == 200
        assert c.put("/api/usuarios/operador1", json={"papel": "leitura"}, headers=h).status_code == 200
        assert c.get("/api/usuarios", headers=op).status_code == 403


# --- borda: endereço, origem, tamanho, cabeçalhos ---------------------------------------------------


@pytest.mark.parametrize("host,ok", [
    ("192.168.1.50:8000", True), ("127.0.0.1:8000", True), ("[::1]:8000", True), ("localhost:8000", True),
    ("pc-da-igreja:8000", True), ("mesa.local", True), ("testserver", True), ("", True),
    ("site-malicioso.example:8000", False), ("ataque.com", False), ("192.168.1.50.ataque.com:8000", False), ("a b", False),
])
def test_host_permitido(host, ok):
    assert host_permitido(host) is ok


def test_host_extra_do_config_e_aceito():
    assert host_permitido("painel.minhaigreja.org.br:8000", ["painel.minhaigreja.org.br"])


def test_pedido_com_dominio_de_fora_e_recusado():
    """DNS rebinding: um site da internet aponta o próprio domínio para o IP do painel."""
    with TestClient(app) as c:
        assert c.get("/api/info", headers={"host": "ataque.example:8000"}).status_code == 400
        assert c.post("/api/login", json={"pin": PIN_ADMIN}, headers={"host": "ataque.example:8000"}).status_code == 400
        with pytest.raises(WebSocketDisconnect):
            with c.websocket_connect("/ws", headers={"host": "ataque.example:8000"}):
                pass


def test_pedido_que_muda_algo_vindo_de_outra_pagina_e_recusado():
    assert origem_confere(None, "x") and origem_confere("http://192.168.1.50:8000", "192.168.1.50:8000")
    assert not origem_confere("null", "192.168.1.50:8000")
    with TestClient(app) as c:
        fora = {"Origin": "http://site-malicioso.example"}
        assert c.post("/api/login", json={"pin": PIN_ADMIN}, headers=fora).status_code == 403
        assert c.post("/api/login", json={"pin": PIN_ADMIN}, headers={"Origin": "http://testserver"}).status_code == 200
        assert c.get("/api/info", headers=fora).status_code == 200  # só ler não muda nada


def test_corpo_gigante_e_recusado():
    with TestClient(app) as c:
        h = _admin(c)
        grande = b'{"nome": "' + b"a" * (2 * 1024 * 1024) + b'"}'
        r = c.post("/api/cenas", content=grande, headers={**h, "Content-Type": "application/json"})
        assert r.status_code == 413
        # sem Content-Length confiável (envio em pedaços) também para no limite
        r = c.post("/api/cenas", content=iter([grande[:600_000], grande[600_000:]]), headers={**h, "Content-Type": "application/json"})
        assert r.status_code == 413


def test_cabecalhos_de_seguranca():
    with TestClient(app) as c:
        r = c.get("/novo/")
        assert r.headers["x-content-type-options"] == "nosniff"
        assert r.headers["x-frame-options"] == "DENY"
        assert r.headers["referrer-policy"] == "no-referrer"
        csp = r.headers["content-security-policy"]
        assert "frame-ancestors 'none'" in csp and "object-src 'none'" in csp
        politica_de_scripts = next(p for p in csp.split("; ") if p.startswith("script-src"))
        assert "'unsafe-inline'" not in politica_de_scripts and "'unsafe-eval'" not in politica_de_scripts
        for h in hashes_de_scripts_embutidos(r.text):  # o script embutido da página está liberado pelo hash
            assert h in politica_de_scripts
        api = c.get("/api/info")
        assert api.headers["cache-control"] == "no-store" and "content-security-policy" in api.headers


def test_hash_de_script_embutido():
    html = '<script src="/a.js"></script><script>var a = 1;</script><script type="module" src=x></script>'
    assert hashes_de_scripts_embutidos(html) == ["'sha256-" + __import__("base64").b64encode(__import__("hashlib").sha256(b"var a = 1;").digest()).decode() + "'"]


# --- WebSocket --------------------------------------------------------------------------------------


def test_websocket_mensagem_gigante_fecha_a_conexao():
    with TestClient(app) as c:
        _admin(c)
        with c.websocket_connect("/ws") as ws:
            ws.receive_json()
            ws.send_text("x" * 100_000)
            with pytest.raises(WebSocketDisconnect):
                while True:
                    ws.receive_json()


def test_websocket_mensagem_que_nao_e_objeto_e_ignorada():
    with TestClient(app) as c:
        _admin(c)
        with c.websocket_connect("/ws") as ws:
            ws.receive_json()
            for lixo in ("[1,2,3]", '"texto"', "42", "null", "{quebrado"):
                ws.send_text(lixo)
            ws.send_json({"tipo": "definir_suave", "id": 0x004C, "valor": 500, "duracao_ms": "muito"})  # duração inválida não derruba
            ws.send_json({"tipo": "posicao", "tela": "mixer", "canal": 3})
            while True:
                if ws.receive_json()["tipo"] == "posicao_operador":
                    break


def test_limitador_de_taxa():
    limite = LimitadorDeTaxa(por_segundo=10, rajada=5)
    assert [limite.permitir() for _ in range(7)] == [True] * 5 + [False] * 2


# --- mensagens de erro e nomes de arquivo -----------------------------------------------------------


def test_erro_interno_nao_vaza_detalhe(monkeypatch):
    with TestClient(app, raise_server_exceptions=False) as c:
        h = _admin(c)

        async def quebrar(*a, **k):
            raise RuntimeError(r"falha em C:\Users\fulano\painel\segredo.py linha 42")

        monkeypatch.setattr(api_mod.mesa_cliente, "enviar_comando_media", quebrar)
        monkeypatch.setattr(api_mod, "_ultimo_comando_media", 0.0)
        r = c.post("/api/media/comando", json={"comando": sorted(api_mod.COMANDOS_MEDIA)[0]}, headers=h)
        assert r.status_code == 500 and "fulano" not in r.text and "RuntimeError" not in r.text

        monkeypatch.setattr(api_mod.gerenciador_cenas, "listar_cenas", lambda: (_ for _ in ()).throw(RuntimeError("segredo interno")))
        r = c.get("/api/cenas", headers=h)
        assert r.status_code == 500 and "segredo" not in r.text and r.json()["detail"].startswith("Erro interno")


@pytest.mark.parametrize("nome,esperado", [
    ("Culto de domingo", "Culto de domingo"),
    ("../../config", "....config"),
    ("..\\..\\usuarios", "....usuarios"),
    ("CON", "Cena CON"), ("nul.txt", "Cena nul.txt"), ("com1", "Cena com1"),
    ("a\x00b\nc", "abc"),
    ("", "Cena Sem Nome"),
])
def test_nome_de_cena_vira_nome_de_arquivo_seguro(nome, esperado):
    assert sanitizar_nome_arquivo(nome) == esperado


def test_nome_de_cena_tem_tamanho_maximo():
    assert len(sanitizar_nome_arquivo("x" * 5000)) <= 100
    with TestClient(app) as c:
        assert c.post("/api/cenas", json={"nome": "x" * 5000}, headers=_admin(c)).status_code == 422
