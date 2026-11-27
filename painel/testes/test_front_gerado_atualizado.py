"""Os arquivos que o front novo gera a partir do servidor precisam estar em dia.

Se este teste falhar, o contrato da API ou os perfis padrão mudaram no servidor e o front
ainda tem a cópia antiga. Para corrigir: em painel/frontend, rode `npm run gerar`
e inclua os arquivos de src/api/gerado no commit.
"""
import importlib.util
from pathlib import Path

RAIZ_PAINEL = Path(__file__).resolve().parent.parent
SCRIPT = RAIZ_PAINEL / "scripts" / "gerar_para_front.py"
GERADO = RAIZ_PAINEL / "frontend" / "src" / "api" / "gerado"


def _carregar_gerador():
    spec = importlib.util.spec_from_file_location("gerar_para_front", SCRIPT)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


def test_arquivos_gerados_estao_em_dia():
    esperado = _carregar_gerador().conteudos()
    desatualizados = []
    for nome, texto in esperado.items():
        arquivo = GERADO / nome
        if not arquivo.exists() or arquivo.read_text(encoding="utf-8") != texto:
            desatualizados.append(nome)
    assert not desatualizados, (
        f"Desatualizados: {desatualizados}. Rode `npm run gerar` em painel/frontend e inclua no commit."
    )
