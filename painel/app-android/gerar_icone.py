"""Gera o ícone do app (três faders âmbar sobre fundo escuro) nos tamanhos do Android.

Uso (na raiz do projeto):  painel/.venv/Scripts/python.exe painel/app-android/gerar_icone.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

RES = Path(__file__).resolve().parent / "android" / "app" / "src" / "main" / "res"
FUNDO = (12, 14, 18, 255)
ESTRIA = (58, 64, 76, 255)
AMBAR = (224, 158, 58, 255)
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
        d.rounded_rectangle((x - 0.085 * s, y - 0.055 * s, x + 0.085 * s, y + 0.055 * s), radius=int(0.03 * s), fill=AMBAR)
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
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0C0E12</color>\n</resources>\n',
    encoding="utf-8",
)
# o primeiro plano agora é PNG: o vetor padrão do Capacitor sai de cena
vetor = RES / "drawable-v24" / "ic_launcher_foreground.xml"
if vetor.exists():
    vetor.unlink()
print("ícones gerados")
