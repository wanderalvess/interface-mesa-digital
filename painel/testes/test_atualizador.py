"""Atualização pelo painel: consulta da última Release, conferência do download e as rotas.

A rede é sempre simulada: estes testes nunca falam com o GitHub nem instalam nada de verdade.
"""
from __future__ import annotations

import hashlib
import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from painel.servidor import atualizador
from painel.servidor.api import app, gerenciador_auth
from painel.servidor.versao import VERSAO

ZIP_NOME = "MesaDigital-v9.9.9-windows.zip"
URL_ZIP = atualizador.PREFIXO_DOWNLOAD + "v9.9.9/" + ZIP_NOME


def _release(tag="v9.9.9", nome=ZIP_NOME, digest="sha256:" + "a" * 64, tamanho=1000, url=URL_ZIP):
    return {
        "tag_name": tag,
        "html_url": f"https://github.com/{atualizador.REPO}/releases/tag/{tag}",
        "body": "Novidades da versão",
        "assets": [{"name": nome, "size": tamanho, "digest": digest, "browser_download_url": url}],
    }


@pytest.fixture(autouse=True)
def _sem_cache():
    atualizador.limpar_cache()
    yield
    atualizador.limpar_cache()


def test_versao_tupla():
    assert atualizador.versao_tupla("v1.5.0") == (1, 5, 0)
    assert atualizador.versao_tupla("1.10.2") > atualizador.versao_tupla("1.9.9")  # 10 > 9 (não é texto)
    assert atualizador.versao_tupla("lixo") == (0,)


def test_versao_maior_e_nova_e_a_mesma_ou_menor_nao(monkeypatch):
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release())
    assert atualizador.consultar()["nova"] is True
    atualizador.limpar_cache()
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release(tag="v" + VERSAO))
    assert atualizador.consultar()["nova"] is False
    atualizador.limpar_cache()
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release(tag="v0.0.1"))
    assert atualizador.consultar()["nova"] is False


def test_resumo_pega_o_zip_certo_e_o_hash(monkeypatch):
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release())
    r = atualizador.consultar()
    assert r["ultima"] == "9.9.9" and r["asset"]["nome"] == ZIP_NOME and r["asset"]["sha256"] == "a" * 64
    # arquivo com outro nome não é aceito como atualização
    atualizador.limpar_cache()
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release(nome="outra-coisa.zip"))
    assert atualizador.consultar()["asset"] is None


def test_sem_internet_nao_quebra_e_tenta_de_novo_logo(monkeypatch):
    chamadas = []

    def falha(url):
        chamadas.append(url)
        raise OSError("sem rede")

    monkeypatch.setattr(atualizador, "_baixar_json", falha)
    r = atualizador.consultar()
    assert r["nova"] is False and r["erro"] and r["atual"] == VERSAO
    atualizador.consultar()  # dentro do prazo curto: usa o cache, não bate na rede de novo
    assert len(chamadas) == 1


def test_cache_evita_consultar_toda_hora(monkeypatch):
    chamadas = []
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: chamadas.append(url) or _release())
    atualizador.consultar()
    atualizador.consultar()
    assert len(chamadas) == 1
    atualizador.consultar(forcar=True)
    assert len(chamadas) == 2


def _asset(**extra):
    base = {"nome": ZIP_NOME, "url": URL_ZIP, "tamanho": 10, "sha256": hashlib.sha256(b"conteudo").hexdigest()}
    base.update(extra)
    return base


class _Resposta(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()


@pytest.mark.parametrize(
    "ajuste",
    [
        {"url": "https://exemplo.com/MesaDigital-v9.9.9-windows.zip"},  # fora do repositório
        {"url": "http://github.com/" + atualizador.REPO + "/releases/download/v9/x.zip"},  # sem https
        {"nome": "qualquer.zip"},
        {"sha256": ""},  # sem hash não instala
        {"sha256": "xyz"},
        {"tamanho": 0},
        {"tamanho": atualizador.TAMANHO_MAX + 1},
    ],
)
def test_download_recusa_o_que_nao_e_esperado(tmp_path, monkeypatch, ajuste):
    monkeypatch.setattr(atualizador.urllib.request, "urlopen", lambda *a, **k: pytest.fail("não podia baixar"))
    with pytest.raises(atualizador.ErroAtualizacao):
        atualizador._baixar_zip(_asset(**ajuste), tmp_path)


def test_download_confere_o_hash(tmp_path, monkeypatch):
    monkeypatch.setattr(atualizador.urllib.request, "urlopen", lambda *a, **k: _Resposta(b"conteudo"))
    caminho = atualizador._baixar_zip(_asset(), tmp_path)
    assert caminho.read_bytes() == b"conteudo"
    # o mesmo pedido, mas o servidor devolve outra coisa: recusa
    monkeypatch.setattr(atualizador.urllib.request, "urlopen", lambda *a, **k: _Resposta(b"adulterado"))
    with pytest.raises(atualizador.ErroAtualizacao, match="não confere"):
        atualizador._baixar_zip(_asset(), tmp_path)


def test_extracao_bloqueia_caminho_fora_da_pasta(tmp_path):
    z = tmp_path / "ruim.zip"
    with zipfile.ZipFile(z, "w") as f:
        f.writestr("../fora.txt", "x")
    with pytest.raises(atualizador.ErroAtualizacao, match="caminho inválido"):
        atualizador._extrair_seguro(z, tmp_path / "destino")
    assert not (tmp_path / "fora.txt").exists()


def test_extracao_normal(tmp_path):
    z = tmp_path / "ok.zip"
    with zipfile.ZipFile(z, "w") as f:
        f.writestr("MesaDigital/MesaDigital.exe", "x")
    (tmp_path / "destino").mkdir()
    atualizador._extrair_seguro(z, tmp_path / "destino")
    assert (tmp_path / "destino" / "MesaDigital" / "MesaDigital.exe").exists()


def test_nao_instala_fora_do_exe(monkeypatch):
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release())
    assert atualizador.pode_instalar() is False  # os testes rodam pelo Python
    with pytest.raises(atualizador.ErroAtualizacao, match="instalado"):
        atualizador.preparar_e_iniciar()


def test_instala_dispara_o_bat_separado_do_painel(tmp_path, monkeypatch):
    """Caminho feliz com tudo simulado: baixa, confere, extrai e só então dispara o .bat (com /s /r)."""
    monkeypatch.setattr(atualizador, "pode_instalar", lambda: True)
    monkeypatch.setattr(atualizador, "pasta_instalada", lambda: tmp_path / "instalado")
    conteudo = io.BytesIO()
    with zipfile.ZipFile(conteudo, "w") as f:
        f.writestr("MesaDigital/MesaDigital.exe", "x")
        f.writestr("MesaDigital/_internal/lib.dll", "x")
        f.writestr("MesaDigital/ATUALIZAR.bat", "@echo off")
    bruto = conteudo.getvalue()
    rel = _release(digest="sha256:" + hashlib.sha256(bruto).hexdigest(), tamanho=len(bruto))
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: rel)
    monkeypatch.setattr(atualizador.urllib.request, "urlopen", lambda *a, **k: _Resposta(bruto))
    lancados = []
    monkeypatch.setattr(atualizador.subprocess, "Popen", lambda args, **k: lancados.append((args, k)))
    r = atualizador.preparar_e_iniciar()
    assert r == {"iniciado": True, "versao_nova": "9.9.9"}
    args, kw = lancados[0]
    assert args[0] == "cmd.exe" and args[1] == "/c" and args[2].endswith("ATUALIZAR.bat")
    assert args[3] == str(tmp_path / "instalado") and args[4:] == ["/s", "/r"]
    assert kw["creationflags"] != 0 or not hasattr(atualizador.subprocess, "DETACHED_PROCESS")


def test_zip_sem_o_conteudo_esperado_e_recusado(monkeypatch):
    monkeypatch.setattr(atualizador, "pode_instalar", lambda: True)
    conteudo = io.BytesIO()
    with zipfile.ZipFile(conteudo, "w") as f:
        f.writestr("qualquer/coisa.txt", "x")
    bruto = conteudo.getvalue()
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release(digest="sha256:" + hashlib.sha256(bruto).hexdigest(), tamanho=len(bruto)))
    monkeypatch.setattr(atualizador.urllib.request, "urlopen", lambda *a, **k: _Resposta(bruto))
    monkeypatch.setattr(atualizador.subprocess, "Popen", lambda *a, **k: pytest.fail("não podia rodar nada"))
    with pytest.raises(atualizador.ErroAtualizacao, match="conteúdo esperado"):
        atualizador.preparar_e_iniciar()


def _login(client, usuario, senha):
    r = client.post("/api/login", json={"usuario": usuario, "senha": senha})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture
def senhas(tmp_path):
    gerenciador_auth.arq_usuarios = tmp_path / "usuarios_teste.json"
    gerenciador_auth.usuarios = {}
    gerenciador_auth.carregar_usuarios()
    gerenciador_auth.redefinir_senha("admin", "senha-de-teste")
    gerenciador_auth.limpar_tentativas()
    yield
    gerenciador_auth.limpar_tentativas()


def test_rotas_exigem_login_e_instalar_e_so_do_admin(senhas, monkeypatch):
    monkeypatch.setattr(atualizador, "_baixar_json", lambda url: _release())
    with TestClient(app) as anonimo:
        assert anonimo.get("/api/atualizacao").status_code == 401
        assert anonimo.post("/api/atualizacao/instalar").status_code == 401
    with TestClient(app) as c:
        h = _login(c, "admin", "senha-de-teste")
        r = c.get("/api/atualizacao", headers=h)
        assert r.status_code == 200 and r.json()["nova"] is True and r.json()["pode_instalar"] is False
        c.post("/api/usuarios", json={"id": "vol1", "nome": "vol1", "papel": "basico", "senha": "senha-vol1"}, headers=h)
        hv = _login(c, "vol1", "senha-vol1")
        assert c.post("/api/atualizacao/instalar", headers=hv).status_code == 403
        # admin, mas rodando pelo Python (não é o .exe): recusa com mensagem clara e não instala nada
        r = c.post("/api/atualizacao/instalar", headers=h)
        assert r.status_code == 400 and "instalado" in r.json()["detail"]
