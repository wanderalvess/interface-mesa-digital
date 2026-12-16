"""Antes e depois de atualizar o firmware da mesa: só LEITURA, nada é escrito na mesa.

  python ferramentas/atualizacao_mesa.py antes  [ip]    (ANTES_DE_ATUALIZAR.bat)
  python ferramentas/atualizacao_mesa.py depois [ip]    (DEPOIS_DE_ATUALIZAR.bat)

ANTES guarda, numa pasta com a data em software-original/atualizacoes/ (fora do git):
  - a página que a mesa serve (o app dela), com título, tamanho e impressão digital (SHA-256);
  - o que a mesa diz sobre versão, nos cabeçalhos e no texto da página;
  - uma "foto" de todos os IDs (ferramentas/varreduras/antes_AAAAMMDD.json).
DEPOIS repete tudo, compara com a última foto "antes" e diz em português se o painel ainda pode
escrever na mesa ou se é melhor só olhar. Veredito final: SEGURO / CONFERIR / NAO_ESCREVA.

Regras: uma conexão só com a mesa (feche o painel e o app original), amplificadores desligados.
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Callable, Dict, List, Optional

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))

PASTA_FOTOS = RAIZ / "ferramentas" / "varreduras"
PASTA_ATUALIZACOES = RAIZ / "software-original" / "atualizacoes"  # fora do git (software-original/ é ignorado)
MODELO_DO_PAINEL = "AXIOS24S"
IP_PADRAO = "192.168.1.1"

_TITULO = re.compile(rb"<title>\s*([^<]{0,60}?)\s*</title>", re.IGNORECASE)
_VERSAO = re.compile(rb"(?i)\b(?:version|vers.{1,2}o|firmware|build|fw)[\s\"':=_-]{0,4}v?(\d{1,4}(?:\.\d{1,4}){1,3}[A-Za-z0-9_-]{0,8})(?![A-Za-z0-9.])")


def _norm(modelo: Optional[str]) -> str:
    return re.sub(r"[\s_-]", "", (modelo or "")).upper()


def info_da_pagina(corpo: bytes, cabecalhos: Optional[Dict[str, str]] = None) -> dict:
    """Título, modelo, tamanho, SHA-256 e qualquer texto que pareça versão. Não interpreta o resto da página."""
    achou = _TITULO.search(corpo[:8192])
    titulo = achou.group(1).decode("utf-8", "replace") if achou else None
    versoes: List[str] = []
    for m in _VERSAO.finditer(corpo):
        v = m.group(1).decode("ascii", "replace").rstrip(".-_")
        if v not in versoes:
            versoes.append(v)
        if len(versoes) >= 12:
            break
    return {
        "titulo": titulo,
        "modelo": titulo.upper().replace(" ", "") if titulo and titulo.upper().startswith("AXIOS") else None,
        "tamanho": len(corpo),
        "sha256": hashlib.sha256(corpo).hexdigest(),
        "textos_de_versao": versoes,
        "cabecalhos": {k: v for k, v in (cabecalhos or {}).items() if k.lower() in ("server", "last-modified", "etag", "content-length")},
    }


def buscar_pagina(ip: str, tempo: float = 8.0) -> tuple[bytes, Dict[str, str]]:
    """GET comum na porta 80 (igual a abrir a mesa no navegador). Sem WebSocket."""
    with urllib.request.urlopen(f"http://{ip}/", timeout=tempo) as r:  # noqa: S310 (rede local, http de propósito)
        return r.read(), dict(r.headers.items())


def eh_medidor(i: int) -> bool:
    return 0x0001 <= i <= 0x0030 or 0x0C6A <= i <= 0x0C77


def comparar(base: Dict[str, int], depois: Dict[str, int], conhecidos: set[int], medidor: Callable[[int], bool] = eh_medidor) -> dict:
    """Compara duas fotos (id em hexa -> valor). Medidores são ignorados: mudam sozinhos."""
    def ids(d: Dict[str, int]) -> Dict[int, int]:
        return {int(k, 16): v for k, v in d.items() if not medidor(int(k, 16))}

    a, b = ids(base), ids(depois)
    sumiram = sorted(i for i in a if i not in b)
    novos = sorted(i for i in b if i not in a)
    mudaram = sorted(i for i in a if i in b and a[i] != b[i])
    return {
        "ids_na_base": len(a),
        "ids_depois": len(b),
        "sumiram": sumiram,
        "sumiram_conhecidos": [i for i in sumiram if i in conhecidos],
        "novos": novos,
        "novos_desconhecidos": [i for i in novos if i not in conhecidos],
        "mudaram": mudaram,
        "mudaram_conhecidos": [i for i in mudaram if i in conhecidos],
        "exemplos_mudaram": [(i, a[i], b[i]) for i in mudaram[:15]],
    }


def veredito(pagina_antes: Optional[dict], pagina_depois: dict, comp: dict) -> tuple[str, List[str]]:
    """SEGURO / CONFERIR / NAO_ESCREVA e os motivos, em português."""
    motivos: List[str] = []
    grave = False
    atencao = False
    modelo = _norm(pagina_depois.get("modelo"))
    if not modelo:
        grave = True
        motivos.append("A página da mesa não tem título AXIOS: não dá para saber o modelo.")
    elif modelo != MODELO_DO_PAINEL:
        grave = True
        motivos.append(f"O modelo agora é {pagina_depois.get('titulo')}, e este painel só conhece a {MODELO_DO_PAINEL}.")
    if pagina_antes and pagina_antes.get("titulo") != pagina_depois.get("titulo"):
        atencao = True
        motivos.append(f"O título da página mudou: {pagina_antes.get('titulo')!r} → {pagina_depois.get('titulo')!r}.")
    if comp["sumiram_conhecidos"]:
        grave = True
        motivos.append(f"{len(comp['sumiram_conhecidos'])} parâmetros que o painel usa deixaram de responder (ex.: " + ", ".join(f"0x{i:04x}" for i in comp["sumiram_conhecidos"][:5]) + ").")
    if comp["ids_depois"] < comp["ids_na_base"] * 0.9:
        grave = True
        motivos.append(f"A mesa respondeu bem menos IDs que antes ({comp['ids_depois']} de {comp['ids_na_base']}).")
    if comp["mudaram_conhecidos"]:
        atencao = True
        motivos.append(f"{len(comp['mudaram_conhecidos'])} ajustes que o painel conhece estão com valor diferente (a atualização pode ter restaurado a fábrica). Confira a mesa antes do culto.")
    if comp["novos_desconhecidos"]:
        atencao = True
        motivos.append(f"{len(comp['novos_desconhecidos'])} IDs novos respondem e o painel não conhece: recursos novos para mapear.")
    if pagina_antes and pagina_antes.get("sha256") != pagina_depois.get("sha256"):
        atencao = True
        motivos.append("A página (app) da mesa mudou: guardada para comparar com a interface nova.")
    if grave:
        return "NAO_ESCREVA", motivos
    if atencao:
        return "CONFERIR", motivos
    return "SEGURO", ["Nada mudou na leitura. Faça mesmo assim o teste guiado antes de escrever."] + motivos


MENSAGEM = {
    "SEGURO": "SEGURO PARA LER E TESTAR. Nada de estranho na leitura.",
    "CONFERIR": "CONFERIR ANTES DE USAR. O painel pode ler, mas veja os avisos antes de escrever.",
    "NAO_ESCREVA": "NÃO ESCREVA NA MESA POR ENQUANTO. Use só o app original e fale com quem faz o painel.",
}


def _varrer(rotulo: str, ip: str) -> Path:
    r = subprocess.run([sys.executable, str(RAIZ / "ferramentas" / "varredura.py"), rotulo, ip], capture_output=True, text=True)
    print(r.stdout.strip().splitlines()[-1] if r.stdout.strip() else "(sem saída da varredura)")
    arq = PASTA_FOTOS / f"{rotulo}.json"
    if r.returncode != 0 or not arq.exists():
        raise SystemExit(f"A varredura falhou. Feche o painel e o app original (a mesa aceita um controle por vez) e tente de novo.\n{r.stdout}\n{r.stderr}")
    return arq


def _pagina(ip: str, pasta: Path) -> dict:
    corpo, cab = buscar_pagina(ip)
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / "pagina-da-mesa.html").write_bytes(corpo)
    return info_da_pagina(corpo, cab)


def antes(ip: str) -> int:
    agora = datetime.now()
    carimbo = agora.strftime("%Y%m%d_%H%M")
    pasta = PASTA_ATUALIZACOES / f"antes_{carimbo}"
    print(f"== ANTES de atualizar ({agora:%d/%m/%Y %H:%M}), mesa em {ip}. Só leitura. ==")
    pag = _pagina(ip, pasta)
    print(f"Página: título {pag['titulo']!r}, {pag['tamanho']} bytes, SHA-256 {pag['sha256'][:16]}…")
    print(f"Textos de versão achados: {pag['textos_de_versao'] or 'nenhum (anote a versão que aparece na tela da mesa)'}")
    foto = _varrer(f"antes_{carimbo}", ip)
    resumo = {"quando": agora.isoformat(timespec="seconds"), "ip": ip, "foto": foto.name, "pagina": pag}
    (pasta / "resumo.json").write_text(json.dumps(resumo, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nGuardado em {pasta}")
    print("\nFalta, à mão:")
    print("  - Anotar a versão que a mesa mostra na tela (SYSTEM > VERSION) e a do app original.")
    print("  - Tirar foto da frente da mesa e do número de série (o suporte pede para mandar o procedimento).")
    print("  - Confirmar com o suporte que o arquivo é da Linha S, modelo 24S, e como voltar se falhar.")
    print("  - Guardar o arquivo do firmware fora do git (o repositório é público).")
    return 0


def _ultimo_antes() -> Optional[Path]:
    pastas = sorted(PASTA_ATUALIZACOES.glob("antes_*/resumo.json")) if PASTA_ATUALIZACOES.exists() else []
    return pastas[-1] if pastas else None


def depois(ip: str, caminho_antes: Optional[Path] = None) -> int:
    from painel.servidor.protocolo import PARAMETROS_PERMITIDOS

    resumo_arq = caminho_antes or _ultimo_antes()
    if resumo_arq is None:
        raise SystemExit("Não achei nenhum 'antes'. Rode ANTES_DE_ATUALIZAR.bat primeiro (ou diga qual com --antes PASTA).")
    resumo = json.loads(resumo_arq.read_text(encoding="utf-8"))
    base = json.loads((PASTA_FOTOS / resumo["foto"]).read_text(encoding="utf-8"))["ids"]
    agora = datetime.now()
    carimbo = agora.strftime("%Y%m%d_%H%M")
    pasta = PASTA_ATUALIZACOES / f"depois_{carimbo}"
    print(f"== DEPOIS de atualizar ({agora:%d/%m/%Y %H:%M}), comparando com {resumo_arq.parent.name}. Só leitura. ==")
    pag = _pagina(ip, pasta)
    print(f"Página: título {pag['titulo']!r}, {pag['tamanho']} bytes, SHA-256 {pag['sha256'][:16]}…")
    print(f"Textos de versão achados: {pag['textos_de_versao'] or 'nenhum'}")
    foto = _varrer(f"depois_{carimbo}", ip)
    novo = json.loads(foto.read_text(encoding="utf-8"))["ids"]
    comp = comparar(base, novo, set(PARAMETROS_PERMITIDOS))
    nivel, motivos = veredito(resumo.get("pagina"), pag, comp)
    linhas = [f"# Depois da atualização ({agora:%d/%m/%Y %H:%M})", "", f"**{MENSAGEM[nivel]}**", ""]
    linhas += [f"- {m}" for m in motivos]
    linhas += ["", f"IDs na base: {comp['ids_na_base']}; agora: {comp['ids_depois']}; mudaram: {len(comp['mudaram'])}; sumiram: {len(comp['sumiram'])}; novos: {len(comp['novos'])}."]
    if comp["exemplos_mudaram"]:
        linhas += ["", "Exemplos de valores que mudaram:"] + [f"- 0x{i:04x}: {x} → {y}" for i, x, y in comp["exemplos_mudaram"]]
    if comp["novos"]:
        linhas += ["", "IDs novos (primeiros 40): " + ", ".join(f"0x{i:04x}" for i in comp["novos"][:40])]
    texto = "\n".join(linhas) + "\n"
    (pasta / "relatorio.md").write_text(texto, encoding="utf-8")
    (pasta / "resumo.json").write_text(json.dumps({"quando": agora.isoformat(timespec="seconds"), "ip": ip, "foto": foto.name, "pagina": pag, "veredito": nivel, "comparacao": {k: v for k, v in comp.items() if k != "exemplos_mudaram"}}, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n" + texto)
    print(f"Relatório guardado em {pasta / 'relatorio.md'}")
    return {"SEGURO": 0, "CONFERIR": 1, "NAO_ESCREVA": 2}[nivel]


def main(argv: List[str]) -> int:
    if not argv or argv[0] not in ("antes", "depois"):
        print(__doc__)
        return 64
    ip = next((a for a in argv[1:] if re.fullmatch(r"\d+\.\d+\.\d+\.\d+", a)), IP_PADRAO)
    if argv[0] == "antes":
        return antes(ip)
    ant = Path(argv[argv.index("--antes") + 1]) / "resumo.json" if "--antes" in argv else None
    return depois(ip, ant)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
