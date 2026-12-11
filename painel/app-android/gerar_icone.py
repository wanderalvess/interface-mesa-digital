"""Gera o ícone do app (três faders azuis sobre grafite, as cores do tema Forge) para o Android,
para o painel no navegador e no Windows (painel/web) e para o logotipo (logo/).

Uma arte só para tudo: o ícone do celular, o do atalho no PC e o da aba do navegador são iguais.

Uso (na raiz do projeto):  painel/.venv/Scripts/python.exe painel/app-android/gerar_icone.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

RES = Path(__file__).resolve().parent / "android" / "app" / "src" / "main" / "res"
RAIZ = Path(__file__).resolve().parents[2]
WEB = RAIZ / "painel" / "web"
FUNDO = (11, 12, 15, 255)      # #0B0C0F, fundo do tema Forge
ESTRIA = (58, 62, 74, 255)
DESTAQUE = (74, 102, 236, 255)  # #4A66EC, azul do tema Forge
BASE = 1024


def arte(com_fundo: bool, redondo: bool, escala: float) -> Image.Image:
    """Desenha em 1024 px. `escala` < 1 encolhe a arte (zona segura do ícone adaptativo)."""
    img = Image.new("RGBA", (BASE, BASE), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if com_fundo:
        if redondo:
            d.ellipse((0, 0, BASE - 1, BASE - 1), fill=FUNDO)
        else:
            d.rounded_rectangle((0, 0, BASE - 1, BASE - 1), radius=int(BASE * 0.22), fill=FUNDO)
    c = BASE / 2
    s = escala * BASE
    for i, altura in enumerate((0.30, 0.62, 0.46)):  # posição do botão de cada fader (0 = topo)
        x = c + (i - 1) * 0.27 * s
        topo, fundo = c - 0.34 * s, c + 0.34 * s
        d.rounded_rectangle((x - 0.022 * s, topo, x + 0.022 * s, fundo), radius=int(0.022 * s), fill=ESTRIA)
        y = topo + altura * (fundo - topo)
        d.rounded_rectangle((x - 0.085 * s, y - 0.055 * s, x + 0.085 * s, y + 0.055 * s), radius=int(0.03 * s), fill=DESTAQUE)
    return img


def salvar(img: Image.Image, caminho: Path, lado: int) -> None:
    img.resize((lado, lado), Image.LANCZOS).save(caminho)


for pasta, lado in (("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)):
    d = RES / f"mipmap-{pasta}"
    salvar(arte(True, False, 0.9), d / "ic_launcher.png", lado)
    salvar(arte(True, True, 0.8), d / "ic_launcher_round.png", lado)
    # primeiro plano do ícone adaptativo: tela de 108 dp, arte dentro dos 66 dp centrais
    salvar(arte(False, False, 66 / 108), d / "ic_launcher_foreground.png", round(lado * 108 / 48))

(RES / "values" / "ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0C0F</color>\n</resources>\n',
    encoding="utf-8",
)
# o primeiro plano agora é PNG: o vetor padrão do Capacitor sai de cena
vetor = RES / "drawable-v24" / "ic_launcher_foreground.xml"
if vetor.exists():
    vetor.unlink()

# Painel no navegador e no Windows: mesma arte, com o fundo arredondado.
web = arte(True, False, 0.9)
salvar(web, WEB / "icone.png", 256)
salvar(web, WEB / "icon-192.png", 192)
salvar(web, WEB / "icon-512.png", 512)
web.save(WEB / "icone.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
salvar(web, RAIZ / "logo" / "logo-mesa-digital.png", 1024)
print("ícones gerados")
