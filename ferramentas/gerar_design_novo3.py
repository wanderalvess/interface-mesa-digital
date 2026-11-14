"""Terceiro lote: Canal no celular (abas Entrada e EQ) e Canal no tablet (2 colunas).
Uso: python ferramentas/gerar_design_novo3.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from gerar_design_novo import TEMAS, pagina, aba
from gerar_design_novo2 import card, slider, botao, interruptor, grade_eq

SECOES = ["Entrada", "EQ", "Dinâmica", "Envios", "Grupos"]


def barra_canais(t, n_vis=8, flex=True):
    return "".join(
        f'<button style="flex:1;min-width:0;min-height:44px;border-radius:8px;border:1px solid {t["accent"] if i == 0 else t["border"]};background:{t["accent"] if i == 0 else t["panel2"]};color:{t["on"] if i == 0 else t["text"]};font-size:12px;font-weight:700;padding:0">{i + 1}</button>'
        for i in range(n_vis))


def volume_bloco(t, alt=220):
    return f"""<div style="display:flex;gap:14px;align-items:center"><div style="flex:0 0 90px;display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:18px;font-weight:700">−4,0 dB</span>
<div style="position:relative;width:80px;height:{alt}px"><div style="position:absolute;left:36px;top:0;width:8px;height:100%;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;right:2px;top:0;width:7px;height:100%;border-radius:3px;background:{t['track']};overflow:hidden"><div style="position:absolute;left:0;right:0;bottom:0;height:55%;background:linear-gradient(to top,{t['ok']} 70%,{t['warn']} 70%)"></div></div><div style="position:absolute;left:2px;width:62px;height:40px;top:{alt * 0.32:.0f}px;border-radius:9px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div></div>
<div style="flex:1;display:flex;flex-direction:column;gap:8px">{botao(t, 'Mutar')}{botao(t, 'Solo')}</div></div>"""


def canal_celular(chave, secao):
    t = TEMAS[chave]
    abas = "".join(aba(t, x, x == secao).replace("padding:0 16px", "padding:0 4px;flex:1;font-size:12px") for x in SECOES)
    if secao == "Entrada":
        corpo = card(t, "VOLUME", volume_bloco(t, 150)) + card(t, "ENTRADA", slider(t, "Ganho de entrada", "+24 dB", 40) + slider(t, "Pan", "Centro", 50) + slider(t, "Atraso", "0,0 ms", 0) + f'<div style="display:flex;gap:8px">{botao(t, "Fase: normal", w="50%")}{botao(t, "48 V: desligado", w="50%")}</div>')
    else:
        corpo = card(t, "EQUALIZADOR", f'<div style="display:flex;gap:6px">{"".join(aba(t, x, x == "3").replace("padding:0 16px", "padding:0 12px").replace("min-height:44px", "flex:1;min-height:44px") for x in "12345")}</div>' + grade_eq(t, [(1, 12, 50), (2, 30, 50), (3, 53, 50), (4, 73, 50), (5, 90, 50)], 190)
                      + slider(t, "Frequência", "1000 Hz", 57) + slider(t, "Ganho", "0,0 dB", 50) + slider(t, "Q (largura)", "1,00", 10) + interruptor(t, "EQ ligado", True))
    chips = barra_canais(t, 8)
    html = f"""<div style="width:390px;height:844px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;flex-direction:column;overflow:hidden">
<header style="flex:0 0 60px;box-sizing:border-box;padding:0 12px;display:flex;align-items:center;gap:10px;border-bottom:1px solid {t['border']}">{botao(t, '‹ Mixer').replace('padding:0 16px', 'padding:0 12px')}<div style="flex:1;display:flex;flex-direction:column"><span style="font-size:11px;font-weight:600;color:{t['text2']};letter-spacing:.05em">CANAL 1</span><span style="font-size:17px;font-weight:700">Voz 1</span></div><span style="width:10px;height:10px;border-radius:50%;background:{t['ok']}" title="Mesa conectada"></span></header>
<div style="display:flex;gap:4px;padding:8px 10px 0" aria-label="Trocar de canal">{chips}</div>
<div role="tablist" aria-label="Seção do canal" style="display:flex;gap:4px;padding:8px 10px 0">{abas}</div>
<main style="flex:1;display:flex;flex-direction:column;gap:10px;padding:10px;min-height:0;overflow:hidden">{corpo}</main>
<div style="padding:0 10px 10px;font-size:11px;color:{t['text2']}">Deslize na faixa dos números para trocar de canal. Nada fica escondido em gestos.</div>
</div>"""
    pagina(f"Novo_CanalCelular_{secao}_{chave}.dc.html", f"Novo · Canal celular · {secao}", 390, 844, html)


def canal_tablet(chave):
    t = TEMAS[chave]
    chips = barra_canais(t, 24)
    esq = f"""<section style="flex:0 0 340px;display:flex;flex-direction:column;gap:10px;min-width:0">{card(t, 'VOLUME', volume_bloco(t, 190))}{card(t, 'ENTRADA', slider(t, 'Ganho de entrada', '+24 dB', 40) + slider(t, 'Pan', 'Centro', 50) + slider(t, 'Atraso', '0,0 ms', 0) + f'<div style="display:flex;gap:8px">{botao(t, "Fase: normal")}{botao(t, "48 V: desligado")}</div>', 'flex:1')}</section>"""
    abas = "".join(aba(t, x, x == "EQ").replace("padding:0 16px", "padding:0 8px").replace("min-height:44px", "flex:1;min-height:44px") for x in ["EQ", "Dinâmica", "Envios", "Grupos"])
    dir_ = f"""<section style="flex:1;display:flex;flex-direction:column;gap:10px;min-width:0"><div role="tablist" style="display:flex;gap:6px">{abas}</div>{card(t, 'EQUALIZADOR DO CANAL', f'<div style="display:flex;gap:6px;align-items:center">{"".join(aba(t, x, x == "3").replace("padding:0 16px", "padding:0 12px") for x in "12345")}<span style="flex:1"></span>{botao(t, "EQ ligado", True)}</div>' + grade_eq(t, [(1, 12, 50), (2, 30, 50), (3, 53, 50), (4, 73, 50), (5, 90, 50)], 240) + '<div style="display:flex;gap:14px">' + "".join(f'<div style="flex:1">{s}</div>' for s in (slider(t, "Frequência", "1000 Hz", 57), slider(t, "Ganho", "0,0 dB", 50), slider(t, "Q", "1,00", 10))) + '</div>', 'flex:1')}</section>"""
    html = f"""<div style="width:1024px;height:768px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;flex-direction:column;overflow:hidden">
<header style="flex:0 0 64px;box-sizing:border-box;padding:0 14px;display:flex;align-items:center;gap:12px;border-bottom:1px solid {t['border']}">{botao(t, '‹ Mixer')}<div style="display:flex;flex-direction:column;flex:0 0 120px"><span style="font-size:11px;font-weight:600;color:{t['text2']};letter-spacing:.05em">CANAL 1</span><span style="font-size:18px;font-weight:700">Voz 1</span></div><div style="display:flex;gap:3px;flex:1;min-width:0">{chips}</div><span style="width:10px;height:10px;border-radius:50%;background:{t['ok']}"></span></header>
<main style="flex:1;display:flex;gap:12px;padding:12px 14px 14px;min-height:0">{esq}{dir_}</main></div>"""
    pagina(f"Novo_CanalTablet_{chave}.dc.html", "Novo · Canal tablet", 1024, 768, html)


if __name__ == "__main__":
    canal_celular("classico", "Entrada")
    canal_celular("classico", "EQ")
    canal_tablet("classico")
    print("ok")
