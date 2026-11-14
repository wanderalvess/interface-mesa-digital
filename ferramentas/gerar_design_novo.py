"""Gera as telas do design novo (design/Novo_*.dc.html) em varios temas.
Uso: python ferramentas/gerar_design_novo.py
"""
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "design")

TEMAS = {
    "classico": dict(nome="Clássico", bg="#0B2236", panel="#11304A", panel2="#17496E", border="#1E5C8A", text="#E6F1FA",
                     text2="#9FB9CE", accent="#1A74BC", on="#FFFFFF", ok="#1FA55A", mute="#D6403F", solo="#E6B800",
                     warn="#E6A100", track="#061522", knob="#D9E2EA", nav="#08192A"),
    "palco": dict(nome="Palco", bg="#0E131A", panel="#161D26", panel2="#1E2733", border="#2A3441", text="#E8ECF1",
                  text2="#98A2B0", accent="#38BDF8", on="#04141F", ok="#3FCF8E", mute="#E5484D", solo="#F5C542",
                  warn="#F5A623", track="#0A0E13", knob="#E8ECF1", nav="#0B1016"),
    "claro": dict(nome="Claro", bg="#F2F5F8", panel="#FFFFFF", panel2="#E6ECF2", border="#CBD5DF", text="#121A23",
                  text2="#566474", accent="#0B6BCB", on="#FFFFFF", ok="#15803D", mute="#C62828", solo="#B7791F",
                  warn="#B45309", track="#D5DDE6", knob="#2B3744", nav="#E9EEF3"),
    "contraste": dict(nome="Alto contraste", bg="#000000", panel="#0A0A0A", panel2="#1A1A1A", border="#FFFFFF",
                      text="#FFFFFF", text2="#E0E0E0", accent="#FFD400", on="#000000", ok="#00E676", mute="#FF4040",
                      solo="#FFEA00", warn="#FFB300", track="#3A3A3A", knob="#FFFFFF", nav="#000000"),
}

TIPO = {"geral": "ACCENT", "voz": "#4FA3F7", "cordas": "#3FCF8E", "ritmo": "#E5A93D", "teclas": "#B58CF0", "fx": "#8FA3B5"}
CANAIS = [("Voz 1", "voz"), ("Voz 2", "voz"), ("Voz 3", "voz"), ("Coral", "voz"), ("Violão", "cordas"),
          ("Guitarra", "cordas"), ("Baixo", "cordas"), ("Teclado", "teclas"), ("Bateria", "ritmo"),
          ("Bumbo", "ritmo"), ("Pedestal", "voz"), ("Pregador", "voz")]
FADER = [62, 55, 48, 50, 58, 52, 60, 54, 45, 49, 40, 66]
NIVEL = [55, 42, 0, 30, 48, 36, 60, 28, 52, 58, 0, 45]
MUTADO = {2, 10}
SOLO = {6}

HEAD = """<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>{titulo}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
body{{margin:0;font-family:'Inter',system-ui,sans-serif}}
button{{font-family:inherit;cursor:pointer}}
</style>
</helmet>
{corpo}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{ renderVals() {{ return {{}}; }} }}
</script>
</body>
</html>
"""


def pagina(nome, titulo, w, h, corpo):
    with open(os.path.join(OUT, nome), "w", encoding="utf-8") as f:
        f.write(HEAD.format(titulo=titulo, corpo=corpo, w=w, h=h))


def faixa(t, i, larg, alt_fader, grande=False):
    nome, tipo = CANAIS[i]
    mut, sol = i in MUTADO, i in SOLO
    pos = FADER[i]
    knob_h = 38 if grande else 30
    knob_top = (100 - pos) / 100 * (alt_fader - knob_h)
    nivel = 0 if mut else NIVEL[i]
    mbg = t["mute"] if mut else t["panel2"]
    mfg = "#fff" if mut else t["text"]
    sbg = t["solo"] if sol else t["panel2"]
    sfg = "#1A1305" if sol else t["text"]
    bt = 44 if grande else 36
    fs = 14 if grande else 12
    db = "−∞" if mut else f"{(pos - 70) * 0.5:+.1f}".replace("-", "−").replace(".", ",")
    return f"""<div style="flex:1 1 0;min-width:{larg}px;background:{t['panel']};border:1px solid {t['border']};border-radius:12px;padding:8px 6px 10px;display:flex;flex-direction:column;align-items:center;gap:7px;box-sizing:border-box">
<div style="width:100%;height:4px;border-radius:2px;background:{TIPO[tipo]}"></div>
<span style="font-size:{fs}px;font-weight:700;color:{t['text']};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">{nome}</span>
<span style="font-size:10px;color:{t['text2']}">CH {i + 1}</span>
<div style="display:flex;gap:6px;width:100%;justify-content:center">
<button aria-label="Silenciar {nome}" aria-pressed="{str(mut).lower()}" style="width:{bt}px;height:{bt}px;border-radius:9px;border:1px solid {t['border']};background:{mbg};color:{mfg};font-size:{fs}px;font-weight:700;padding:0">M</button>
<button aria-label="Solo {nome}" aria-pressed="{str(sol).lower()}" style="width:{bt}px;height:{bt}px;border-radius:9px;border:1px solid {t['border']};background:{sbg};color:{sfg};font-size:{fs}px;font-weight:700;padding:0">S</button>
</div>
<div style="position:relative;width:100%;height:{alt_fader}px">
<div style="position:absolute;left:34%;top:0;width:8px;height:100%;border-radius:4px;background:{t['track']}"></div>
<div style="position:absolute;right:16%;top:0;width:7px;height:100%;border-radius:3px;background:{t['track']};overflow:hidden"><div style="position:absolute;left:0;right:0;bottom:0;height:{nivel}%;background:linear-gradient(to top,{t['ok']} 0,{t['ok']} 70%,{t['warn']} 70%,{t['warn']} 90%,{t['mute']} 90%)"></div></div>
<div style="position:absolute;left:4%;width:62%;height:{knob_h}px;top:{knob_top:.0f}px;border-radius:8px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box;display:flex;align-items:center;justify-content:center"><div style="width:60%;height:2px;background:{t['bg']};opacity:.6"></div></div>
</div>
<span style="font-size:{fs}px;font-weight:700;font-variant-numeric:tabular-nums;color:{t['text']}">{db}</span>
</div>"""


def aba(t, txt, ativa):
    bg = t["accent"] if ativa else t["panel2"]
    fg = t["on"] if ativa else t["text"]
    return f'<button role="tab" aria-selected="{str(ativa).lower()}" style="min-height:44px;padding:0 16px;border-radius:10px;border:1px solid {t["border"]};background:{bg};color:{fg};font-size:14px;font-weight:700;white-space:nowrap">{txt}</button>'


def lateral(t, ativo):
    itens = ["Mixer", "Retornos", "Cenas", "Mídia", "Mais"]
    h = "".join(
        f'<a href="#" style="min-height:48px;padding:0 14px;box-sizing:border-box;border-radius:10px;display:flex;align-items:center;font-size:15px;font-weight:600;text-decoration:none;background:{t["accent"] if x == ativo else "transparent"};color:{t["on"] if x == ativo else t["text"]}">{x}</a>'
        for x in itens)
    return f"""<aside style="flex:0 0 190px;box-sizing:border-box;background:{t['nav']};border-right:1px solid {t['border']};padding:16px 12px;display:flex;flex-direction:column;gap:6px">
<div style="padding:4px 8px 14px;display:flex;flex-direction:column;gap:2px"><span style="font-size:17px;font-weight:700;color:{t['text']}">Painel da mesa</span><span style="font-size:12px;color:{t['text2']}">AXIOS 24S</span></div>
{h}
<div style="margin-top:auto;padding:12px;border:1px solid {t['border']};border-radius:12px;display:flex;align-items:center;gap:8px"><span style="width:10px;height:10px;border-radius:50%;background:{t['ok']};display:inline-block"></span><span style="font-size:13px;font-weight:600;color:{t['text']}">Mesa conectada</span></div>
</aside>"""


def cabecalho(t, titulo, sub, direita=""):
    return f"""<header style="flex:0 0 64px;box-sizing:border-box;padding:0 20px;display:flex;align-items:center;gap:14px;border-bottom:1px solid {t['border']}">
<div style="display:flex;flex-direction:column;gap:1px;flex:1;min-width:0"><h1 style="margin:0;font-size:20px;font-weight:700;color:{t['text']}">{titulo}</h1><span style="font-size:12px;color:{t['text2']}">{sub}</span></div>
{direita}
</header>"""


def btn_silenciar(t):
    return f'<button style="min-height:44px;padding:0 16px;border-radius:10px;border:1.5px solid {t["mute"]};background:transparent;color:{t["mute"]};font-size:14px;font-weight:700">Silenciar tudo</button>'


def mixer_notebook(chave):
    t = TEMAS[chave]
    faixas = "".join(faixa(t, i, 64, 440) for i in range(12))
    abas = "".join(aba(t, x, i == 0) for i, x in enumerate(["CH 1–12", "CH 13–24", "Efeitos e digital", "Retornos", "DCA"]))
    mst = f"""<div style="flex:0 0 150px;background:{t['panel']};border:1px solid {t['accent']};border-radius:12px;padding:10px;display:flex;flex-direction:column;align-items:center;gap:8px;box-sizing:border-box">
<span style="font-size:14px;font-weight:700;color:{t['text']}">MASTER</span>
<button style="min-height:40px;width:100%;border-radius:9px;border:1px solid {t['border']};background:{t['panel2']};color:{t['text']};font-size:13px;font-weight:600">L e R juntos</button>
<div style="display:flex;gap:14px;flex:1;width:100%;justify-content:center">
<div style="position:relative;width:46px;height:440px"><div style="position:absolute;left:18px;top:0;width:8px;height:100%;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;left:0;width:46px;height:40px;top:120px;border-radius:9px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div>
<div style="display:flex;gap:4px"><div style="width:8px;height:440px;border-radius:4px;background:{t['track']};position:relative;overflow:hidden"><div style="position:absolute;left:0;right:0;bottom:0;height:58%;background:linear-gradient(to top,{t['ok']} 70%,{t['warn']} 70%)"></div></div><div style="width:8px;height:440px;border-radius:4px;background:{t['track']};position:relative;overflow:hidden"><div style="position:absolute;left:0;right:0;bottom:0;height:55%;background:linear-gradient(to top,{t['ok']} 70%,{t['warn']} 70%)"></div></div></div>
</div>
<span style="font-size:16px;font-weight:700;color:{t['text']}">−3,0 dB</span>
</div>"""
    corpo = f"""<div style="width:1440px;height:900px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;overflow:hidden">
{lateral(t, 'Mixer')}
<div style="flex:1;display:flex;flex-direction:column;min-width:0">
{cabecalho(t, 'Mixer', f'Cena: Culto de domingo · Tema {t["nome"]}', f'<span style="font-size:12px;color:{t["text2"]}">3 aparelhos conectados</span>' + btn_silenciar(t))}
<main style="flex:1;display:flex;flex-direction:column;gap:14px;padding:16px 20px;min-height:0">
<div role="tablist" aria-label="Camada" style="display:flex;gap:8px">{abas}</div>
<div style="flex:1;display:flex;gap:10px;min-height:0">
<div style="flex:1;display:flex;gap:8px;min-width:0">{faixas}</div>
{mst}
</div>
</main>
</div>
</div>"""
    pagina(f"Novo_MixerNotebook_{chave}.dc.html", f"Novo · Mixer notebook · {t['nome']}", 1440, 900, corpo)


def faixa_master(t, alt, rotulo="MASTER", valor="−3,0 dB", pos=62, link=True):
    knob_h = 38
    top = (100 - pos) / 100 * (alt - knob_h)
    medidor = "".join(
        f'<div style="width:6px;height:100%;border-radius:3px;background:{t["track"]};position:relative;overflow:hidden"><div style="position:absolute;left:0;right:0;bottom:0;height:{h}%;background:linear-gradient(to top,{t["ok"]} 70%,{t["warn"]} 70%)"></div></div>'
        for h in (58, 55))
    extra = (f'<button style="width:100%;min-height:44px;border-radius:9px;border:1px solid {t["border"]};background:{t["panel2"]};color:{t["text"]};font-size:12px;font-weight:700;padding:0">L+R</button>'
             if link else '<div style="height:44px"></div>')
    return f"""<div style="flex:1 1 0;min-width:0;background:{t['panel']};border:1.5px solid {t['accent']};border-radius:12px;padding:8px 6px 10px;display:flex;flex-direction:column;align-items:center;gap:7px;box-sizing:border-box">
<div style="width:100%;height:4px;border-radius:2px;background:{t['accent']}"></div>
<span style="font-size:13px;font-weight:700;color:{t['text']}">{rotulo}</span>
<span style="font-size:10px;color:{t['text2']}">principal</span>
{extra}
<div style="position:relative;width:100%;height:{alt}px">
<div style="position:absolute;left:34%;top:0;width:8px;height:100%;border-radius:4px;background:{t['track']}"></div>
<div style="position:absolute;right:8%;top:0;height:100%;display:flex;gap:3px">{medidor}</div>
<div style="position:absolute;left:4%;width:62%;height:{knob_h}px;top:{top:.0f}px;border-radius:8px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box;display:flex;align-items:center;justify-content:center"><div style="width:60%;height:2px;background:{t['bg']};opacity:.6"></div></div>
</div>
<span style="font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;color:{t['text']}">{valor}</span>
</div>"""


def mixer_celular(chave):
    t = TEMAS[chave]
    faixas = "".join(faixa(t, i, 0, 380, grande=True) for i in range(3)) + faixa_master(t, 380)
    abas = "".join(aba(t, x, i == 0) for i, x in enumerate(["1–3", "4–6", "7–9", "10–12", "Mais"]))
    nav = "".join(
        f'<a href="#" style="flex:1;min-height:56px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;text-decoration:none;color:{t["accent"] if x == "Mixer" else t["text2"]}">{x}</a>'
        for x in ["Mixer", "Retornos", "Cenas", "Mídia", "Mais"])
    corpo = f"""<div style="width:390px;height:844px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;flex-direction:column;overflow:hidden">
<header style="flex:0 0 60px;box-sizing:border-box;padding:0 14px;display:flex;align-items:center;gap:10px;border-bottom:1px solid {t['border']}">
<span style="width:10px;height:10px;border-radius:50%;background:{t['ok']};flex:0 0 auto" title="Mesa conectada"></span>
<div style="flex:1;min-width:0;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">Mixer</span><span style="font-size:11px;color:{t['text2']};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Culto de domingo</span></div>
<button style="min-height:44px;padding:0 12px;border-radius:10px;border:1.5px solid {t['mute']};background:transparent;color:{t['mute']};font-size:13px;font-weight:700">Silenciar tudo</button>
</header>
<div role="tablist" aria-label="Canais" style="display:flex;gap:6px;padding:10px 14px 0">{abas.replace('padding:0 16px','padding:0 6px;flex:1')}</div>
<main style="flex:1;display:flex;gap:6px;padding:10px 10px;min-height:0">{faixas}</main>
<nav style="flex:0 0 60px;display:flex;border-top:1px solid {t['border']};background:{t['nav']}">{nav}</nav>
</div>"""
    pagina(f"Novo_MixerCelular_{chave}.dc.html", f"Novo · Mixer celular · {t['nome']}", 390, 844, corpo)


def meu_retorno(chave, em_pe=False):
    t = TEMAS[chave]
    linhas = ""
    itens = [("Minha voz", "voz", 72), ("Violão", "cordas", 55), ("Teclado", "teclas", 40), ("Bateria", "ritmo", 48), ("Baixo", "cordas", 44)]
    for nome, tipo, v in itens:
        linhas += f"""<div style="background:{t['panel']};border:1px solid {t['border']};border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:6px">
<div style="display:flex;justify-content:space-between;align-items:center"><span style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:700"><span style="width:6px;height:18px;border-radius:3px;background:{TIPO[tipo]}"></span>{nome}</span><span style="font-size:14px;font-weight:700;font-variant-numeric:tabular-nums">{(v - 70) * 0.5:+.0f} dB</span></div>
<div style="position:relative;height:40px"><div style="position:absolute;left:0;right:0;top:16px;height:8px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;left:0;top:16px;height:8px;width:{v}%;border-radius:4px;background:{t['accent']}"></div><div style="position:absolute;top:0;width:52px;height:40px;left:{v}%;margin-left:-26px;border-radius:10px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div>
</div>""".replace("+0 dB", "0 dB")
    if em_pe:
        linhas = '<div style="flex:1;display:flex;gap:6px;min-height:0">' + "".join(
            f"""<div style="flex:1 1 0;min-width:0;background:{t['panel']};border:{('1.5px solid ' + t['accent']) if tipo == 'geral' else ('1px solid ' + t['border'])};border-radius:12px;padding:8px 4px 10px;display:flex;flex-direction:column;align-items:center;gap:7px;box-sizing:border-box">
<div style="width:100%;height:4px;border-radius:2px;background:{t['accent'] if tipo == 'geral' else TIPO[tipo]}"></div>
<span style="font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">{"Eu" if nome == "Minha voz" else nome}</span>
<div style="position:relative;width:100%;flex:1"><div style="position:absolute;left:50%;margin-left:-4px;top:0;bottom:0;width:8px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;left:50%;margin-left:-4px;bottom:0;height:{v}%;width:8px;border-radius:4px;background:{t['accent']}"></div><div style="position:absolute;left:8%;right:8%;height:38px;bottom:calc({v}% - 19px);border-radius:8px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div>
<span style="font-size:13px;font-weight:700;font-variant-numeric:tabular-nums">{(v - 70) * 0.5:+.0f}</span>
</div>""".replace(">+0<", ">0<") for nome, tipo, v in itens + [("GERAL", "geral", 68)]) + "</div>"
    seletor = "".join(
        f'<button aria-pressed="{str(sel).lower()}" style="min-height:36px;padding:0 10px;border-radius:8px;border:1px solid {t["border"]};background:{t["accent"] if sel else t["panel2"]};color:{t["on"] if sel else t["text"]};font-size:12px;font-weight:700">{x}</button>'
        for x, sel in (("Deitados", not em_pe), ("Em pé", em_pe)))
    grupos = "".join(
        f'<button style="flex:1;min-height:52px;border-radius:12px;border:1px solid {t["border"] if i else t["accent"]};background:{t["accent"] if i == 0 else t["panel2"]};color:{t["on"] if i == 0 else t["text"]};font-size:13px;font-weight:700;padding:0">{g}</button>'
        for i, g in enumerate(["Voz", "Banda", "Bateria", "Cordas"]))
    corpo = f"""<div style="width:390px;height:844px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;flex-direction:column;overflow:hidden">
<header style="flex:0 0 64px;box-sizing:border-box;padding:0 16px;display:flex;align-items:center;gap:10px;border-bottom:1px solid {t['border']}">
<div style="flex:1;display:flex;flex-direction:column"><span style="font-size:11px;font-weight:600;color:{t['text2']};letter-spacing:.05em">MEU RETORNO</span><span style="font-size:18px;font-weight:700">Marcos · AUX 2</span></div>
<div role="group" aria-label="Tipo de fader" style="display:flex;gap:4px">{seletor}</div>
<span style="width:10px;height:10px;border-radius:50%;background:{t['ok']}" title="Mesa conectada"></span>
</header>
<main style="flex:1;display:flex;flex-direction:column;gap:10px;padding:14px 14px 10px;min-height:0">
<div style="display:flex;flex-direction:column;gap:6px"><span style="font-size:11px;font-weight:700;letter-spacing:.06em;color:{t['text2']}">GRUPOS RÁPIDOS (toque para mais, segure para menos)</span><div style="display:flex;gap:8px">{grupos}</div></div>
{linhas}
</main>
{'' if em_pe else f"""<div style="margin:0 14px 14px;background:{t['panel']};border:1px solid {t['accent']};border-radius:14px;padding:10px 14px;display:flex;align-items:center;gap:12px">
<span style="font-size:13px;font-weight:700;flex:0 0 60px">VOLUME GERAL</span>
<div style="position:relative;flex:1;height:40px"><div style="position:absolute;left:0;right:0;top:16px;height:8px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;top:0;width:52px;height:40px;left:68%;margin-left:-26px;border-radius:10px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div>
</div>"""}
</div>"""
    suf = "_empe" if em_pe else ""
    pagina(f"Novo_MeuRetorno{suf}_{chave}.dc.html", f"Novo · Meu retorno{' (faders em pé)' if em_pe else ''} · {t['nome']}", 390, 844, corpo)


def perfis(chave):
    t = TEMAS[chave]
    lista = [("Administrador", "Tudo", True, False), ("Técnico", "Tudo, menos usuários", False, False), ("Operador", "Culto inteiro, cenas, DCA", False, False),
             ("Voluntário", "Só volume e mute", False, True), ("Músico", "Só o próprio retorno", False, False)]
    itens = ""
    for nome, d, _, sel in lista:
        itens += f"""<div style="display:flex;align-items:center;gap:12px;min-height:64px;padding:8px 12px;border-radius:12px;border:1px solid {t['accent'] if sel else t['border']};background:{t['panel2'] if sel else t['panel']}">
<span style="flex:0 0 38px;height:38px;border-radius:50%;background:{t['panel2']};color:{t['accent']};font-weight:700;display:flex;align-items:center;justify-content:center">{nome[0]}</span>
<div style="flex:1;display:flex;flex-direction:column;gap:2px"><span style="font-size:15px;font-weight:700">{nome}</span><span style="font-size:12px;color:{t['text2']}">{d}</span></div></div>"""
    def sw(txt, on, nota=""):
        cor = t["ok"] if on else t["panel2"]
        pos = "right:3px" if on else "left:3px"
        st = "Pode" if on else "Não pode"
        return f"""<div style="display:flex;align-items:center;gap:12px;min-height:52px;padding:0 14px;border-radius:10px;border:1px solid {t['border']};background:{t['panel']}">
<div style="flex:1;display:flex;flex-direction:column"><span style="font-size:14px;font-weight:600">{txt}</span>{f'<span style="font-size:11px;color:{t["text2"]}">{nota}</span>' if nota else ''}</div>
<span style="font-size:12px;font-weight:700;color:{t['ok'] if on else t['text2']}">{st}</span>
<div role="switch" aria-checked="{str(on).lower()}" style="position:relative;width:46px;height:26px;border-radius:13px;background:{cor};border:1px solid {t['border']}"><div style="position:absolute;top:2px;{pos};width:20px;height:20px;border-radius:50%;background:{t['knob']}"></div></div></div>"""
    funcoes = [("Subir e descer volume", True, ""), ("Mutar e solo", True, ""), ("Mexer no ganho de entrada", False, "volume do microfone na entrada"),
               ("EQ e dinâmica do canal", False, "equalizador, compressor, gate"), ("Carregar cenas", False, ""),
               ("Ligar 48 V", False, "só o técnico"), ("Mídia e gravação", False, ""), ("Configurações da mesa", False, "rede, sistema, usuários")]
    sws = "".join(sw(*f) for f in funcoes)
    chips = "".join(
        f'<button aria-pressed="{str(i < 4).lower()}" style="min-height:40px;min-width:52px;border-radius:9px;border:1px solid {t["accent"] if i < 4 else t["border"]};background:{t["accent"] if i < 4 else t["panel2"]};color:{t["on"] if i < 4 else t["text"]};font-size:13px;font-weight:700;padding:0 8px">{CANAIS[i][0]}</button>'
        for i in range(12))
    corpo = f"""<div style="width:1440px;height:900px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;overflow:hidden">
{lateral(t, 'Mais')}
<div style="flex:1;display:flex;flex-direction:column;min-width:0">
{cabecalho(t, 'Perfis de acesso', 'Defina o que cada pessoa pode fazer. O que não for permitido nem aparece na tela dela.', f'<button style="min-height:44px;padding:0 16px;border-radius:10px;border:1px solid {t["border"]};background:{t["panel2"]};color:{t["text"]};font-size:14px;font-weight:600">Ver como este perfil</button><button style="min-height:44px;padding:0 18px;border-radius:10px;border:none;background:{t["accent"]};color:{t["on"]};font-size:14px;font-weight:700">Novo perfil</button>')}
<main style="flex:1;display:flex;gap:16px;padding:16px 20px;min-height:0">
<section style="flex:0 0 360px;display:flex;flex-direction:column;gap:8px">{itens}</section>
<section style="flex:1;background:{t['panel']};border:1px solid {t['border']};border-radius:16px;padding:18px 20px;display:flex;flex-direction:column;gap:14px;min-width:0">
<div style="display:flex;justify-content:space-between;align-items:center"><div style="display:flex;flex-direction:column"><span style="font-size:11px;font-weight:600;color:{t['text2']};letter-spacing:.05em">EDITANDO PERFIL</span><span style="font-size:22px;font-weight:700">Voluntário</span></div>
<span style="font-size:12px;color:{t['text2']}">Nível da tela: <b style="color:{t['text']}">Simples</b></span></div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">{sws}</div>
<div style="display:flex;flex-direction:column;gap:8px"><span style="font-size:11px;font-weight:700;letter-spacing:.06em;color:{t['text2']}">CANAIS QUE PODE AJUSTAR</span><div style="display:flex;gap:6px;flex-wrap:wrap">{chips}</div></div>
<div style="display:flex;gap:10px;margin-top:auto"><button style="min-height:48px;padding:0 24px;border-radius:12px;border:none;background:{t['accent']};color:{t['on']};font-size:15px;font-weight:700">Salvar</button><button style="min-height:48px;padding:0 22px;border-radius:12px;border:1px solid {t['border']};background:{t['panel2']};color:{t['text']};font-size:15px;font-weight:600">Cancelar</button></div>
</section>
</main>
</div>
</div>"""
    pagina(f"Novo_Perfis_{chave}.dc.html", f"Novo · Perfis · {t['nome']}", 1440, 900, corpo)


def conectados(chave):
    t = TEMAS[chave]
    disp = [("Notebook da mesa", "Administrador", "Você", "Mixer", True), ("Tablet do culto", "Operador", "Mexendo no Mixer", "CH 3 · Voz 3", True),
            ("Celular do Marcos", "Músico", "Retorno AUX 2", "Violão", True), ("Celular da Ana", "Músico", "Retorno AUX 3", "—", True),
            ("Celular do Pedro", "Voluntário", "Parado há 4 min", "Mixer", False)]
    linhas = ""
    for nome, perfil, acao, foco, ativo in disp:
        linhas += f"""<div style="display:flex;align-items:center;gap:12px;min-height:72px;padding:10px 14px;border-radius:14px;border:1px solid {t['border']};background:{t['panel']}">
<span style="width:12px;height:12px;border-radius:50%;background:{t['ok'] if ativo else t['text2']};flex:0 0 auto"></span>
<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px"><span style="font-size:15px;font-weight:700">{nome}</span><span style="font-size:12px;color:{t['text2']}">{acao} · {foco}</span></div>
<span style="font-size:11px;font-weight:700;border-radius:999px;padding:3px 10px;background:{t['panel2']};color:{t['accent']}">{perfil}</span></div>"""
    corpo = f"""<div style="width:390px;height:844px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;flex-direction:column;overflow:hidden">
<header style="flex:0 0 64px;box-sizing:border-box;padding:0 16px;display:flex;align-items:center;gap:10px;border-bottom:1px solid {t['border']}">
<div style="flex:1;display:flex;flex-direction:column"><span style="font-size:18px;font-weight:700">Aparelhos conectados</span><span style="font-size:12px;color:{t['text2']}">4 de 15 em uso agora</span></div>
</header>
<main style="flex:1;display:flex;flex-direction:column;gap:8px;padding:14px;min-height:0">{linhas}
<div style="display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:12px;border:1px solid {t['warn']};color:{t['text']};font-size:12px;line-height:1.45"><b style="color:{t['warn']}">Atenção</b><span>Quando duas pessoas mexem no mesmo controle, aparece o nome de quem mexeu por último. Mídia e gravação só funcionam em um aparelho por vez.</span></div>
</main>
<button style="margin:0 14px 14px;min-height:52px;border-radius:12px;border:1px solid {t['border']};background:{t['panel2']};color:{t['text']};font-size:15px;font-weight:700">Convidar músico (QR)</button>
</div>"""
    pagina(f"Novo_Conectados_{chave}.dc.html", f"Novo · Conectados · {t['nome']}", 390, 844, corpo)


if __name__ == "__main__":
    for c in TEMAS:
        mixer_notebook(c)
    mixer_celular("classico"); mixer_celular("palco")
    meu_retorno("classico"); meu_retorno("palco"); meu_retorno("classico", em_pe=True)
    perfis("classico")
    conectados("classico")
    print("ok", len([f for f in os.listdir(OUT) if f.startswith("Novo_")]))
