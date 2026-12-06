"""Lança uma nova versão do painel: roda os testes, atualiza a versão e o CHANGELOG,
cria o commit e a tag e envia ao GitHub. O GitHub Actions compila o .exe e cria a Release.

Uso (na pasta do projeto):
    python ferramentas/lancar_versao.py patch        # 1.0.0 -> 1.0.1 (correções)
    python ferramentas/lancar_versao.py minor        # 1.0.1 -> 1.1.0 (novidades)
    python ferramentas/lancar_versao.py major        # 1.1.0 -> 2.0.0 (mudança grande)
    python ferramentas/lancar_versao.py 1.4.2        # versão exata
    Opções: --sem-testes  --sem-push  --simular (só mostra o que faria)
"""
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ARQ_VERSAO = RAIZ / "painel" / "servidor" / "versao.py"
ARQ_CHANGELOG = RAIZ / "CHANGELOG.md"
PY = RAIZ / "painel" / ".venv" / "Scripts" / "python.exe"
CABECALHO = "# Histórico de versões\n\n"


def sh(*args, check=True):
    r = subprocess.run(args, cwd=RAIZ, text=True, capture_output=True, encoding="utf-8", errors="replace")
    if check and r.returncode != 0:
        print(r.stdout or "", r.stderr or "")
        sys.exit(f"Falhou: {' '.join(args)}")
    return (r.stdout or "").strip()


def versao_atual():
    return re.search(r'VERSAO\s*=\s*"([^"]+)"', ARQ_VERSAO.read_text(encoding="utf-8")).group(1)


def proxima(atual, modo):
    if re.fullmatch(r"\d+\.\d+\.\d+", modo):
        return modo
    a, b, c = (int(x) for x in atual.split("."))
    if modo == "patch":
        return f"{a}.{b}.{c + 1}"
    if modo == "minor":
        return f"{a}.{b + 1}.0"
    if modo == "major":
        return f"{a + 1}.0.0"
    sys.exit("Use patch, minor, major ou um número como 1.2.3")


def notas(desde_tag):
    faixa = f"{desde_tag}..HEAD" if desde_tag else "HEAD"
    linhas = sh("git", "log", faixa, "--no-merges", "--pretty=format:%s").splitlines()
    linhas = [x for x in linhas if not x.startswith("Versão ")]
    return "\n".join(f"- {x}" for x in linhas) or "- Ajustes e correções."


def conferir_front():
    """Tipos, lint, testes e build do front novo. O build (painel/web/novo) vai dentro do .exe: se ele
    mudar ao refazer, o que está no git estava desatualizado e a versão não pode sair assim."""
    front = RAIZ / "painel" / "frontend"
    if not (front / "package.json").exists():
        return
    print("Conferindo o front novo (tipos, lint, testes e build)...")
    for comando in ("npm run typecheck", "npm run lint", "npm test", "npm run build"):
        if subprocess.run(comando, cwd=front, shell=True).returncode != 0:
            sys.exit(f"'{comando}' falhou no front: versão NÃO lançada.")
    mudou = sh("git", "status", "--porcelain", "painel/web/novo")
    if mudou:
        sys.exit("O build do front mudou ao refazer (estava desatualizado no git). Faça o commit de painel/web/novo e rode de novo:\n" + mudou)


def atualizar_versao_do_app(atual, nova):
    """Mantém iguais à versão do painel: o versionName do APK (versionCode sobe 1) e o package.json do front e do app."""
    gradle = RAIZ / "painel" / "app-android" / "android" / "app" / "build.gradle"
    if gradle.exists():
        t = gradle.read_text(encoding="utf-8")
        t = re.sub(r'versionName "[^"]*"', f'versionName "{nova}"', t, count=1)
        t = re.sub(r"versionCode (\d+)", lambda m: f"versionCode {int(m.group(1)) + 1}", t, count=1)
        gradle.write_text(t, encoding="utf-8")
    arquivos = []
    for pasta in ("frontend", "app-android"):
        for nome in ("package.json", "package-lock.json"):
            f = RAIZ / "painel" / pasta / nome
            if f.exists():
                # no package.json só a 1ª ocorrência é a do projeto; no lock são as duas primeiras
                n = 1 if nome == "package.json" else 2
                t = f.read_text(encoding="utf-8")
                f.write_text(t.replace(f'"version": "{atual}"', f'"version": "{nova}"', n), encoding="utf-8")
                arquivos.append(str(f.relative_to(RAIZ)))
    return arquivos


def main():
    args =[a for a in sys.argv[1:] if not a.startswith("--")]
    flags = {a for a in sys.argv[1:] if a.startswith("--")}
    if len(args) != 1:
        print(__doc__)
        sys.exit(1)
    atual = versao_atual()
    nova = proxima(atual, args[0])
    tag = f"v{nova}"
    if sh("git", "tag", "--list", tag):
        sys.exit(f"A tag {tag} já existe.")
    sujo = [x for x in sh("git", "status", "--porcelain").splitlines()
            if not x.startswith("??") and "software-original/" not in x]
    if sujo and "--simular" not in flags:
        print("Há alterações não commitadas. Faça o commit antes de lançar:\n" + "\n".join(sujo[:15]))
        sys.exit(1)
    anterior = sh("git", "describe", "--tags", "--abbrev=0", "--match", "v*", check=False) or None
    texto = notas(anterior)
    print(f"Versão {atual} -> {nova} (tag {tag}). Anterior: {anterior or 'nenhuma'}\nNotas:\n{texto}\n")
    if "--simular" in flags:
        print("Simulação: nada foi alterado.")
        return
    if "--sem-testes" not in flags:
        print("Rodando os testes (leva alguns minutos)...")
        r = subprocess.run([str(PY), "-m", "pytest", "painel/testes", "-q", "-k", "not TestModoDemonstracao",
                            "-p", "no:cacheprovider"], cwd=RAIZ)
        if r.returncode != 0:
            sys.exit("Testes falharam: versão NÃO lançada.")
        conferir_front()
    ARQ_VERSAO.write_text(ARQ_VERSAO.read_text(encoding="utf-8").replace(f'"{atual}"', f'"{nova}"'), encoding="utf-8")
    extras = atualizar_versao_do_app(atual, nova)
    cab = f"## {nova} - {date.today().isoformat()}\n\n{texto}\n\n"
    antigo = ARQ_CHANGELOG.read_text(encoding="utf-8") if ARQ_CHANGELOG.exists() else CABECALHO
    if antigo.startswith(CABECALHO):
        novo = CABECALHO + cab + antigo[len(CABECALHO):]
    else:
        novo = CABECALHO + cab + antigo
    ARQ_CHANGELOG.write_text(novo, encoding="utf-8")
    sh("git", "add", "painel/servidor/versao.py", "CHANGELOG.md", "painel/app-android/android/app/build.gradle", *extras)
    sh("git", "commit", "-m", f"Versão {nova}")
    sh("git", "tag", "-a", tag, "-m", f"Versão {nova}")
    if "--sem-push" in flags:
        print(f"Pronto localmente. Para enviar: git push origin HEAD && git push origin {tag}")
        return
    sh("git", "push", "origin", "HEAD")
    sh("git", "push", "origin", tag)
    print("Enviado. Acompanhe a compilação em: https://github.com/wanderalvess/interface-mesa-digital/actions")
    print("Quando terminar, o instalador aparece em Releases.")


main()
