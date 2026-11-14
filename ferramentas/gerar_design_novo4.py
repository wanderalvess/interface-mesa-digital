"""Quarto lote do design novo: Login, Ajuda, Avisos/estados e Canal no celular (Dinamica, Envios, Grupos).
Gera todas as telas nos 4 temas (classico, palco, claro, contraste) e registra em design/canvas.json.
Uso: python ferramentas/gerar_design_novo4.py
Nao altera os outros geradores nem o painel/.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import gerar_design_novo as base
from gerar_design_novo import TEMAS, pagina, aba, lateral
from gerar_design_novo2 import card, slider, botao, interruptor
from gerar_design_novo3 import barra_canais, SECOES

DESIGN = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "design"))
ARQUIVOS = []  # (nome, titulo, w, h, grupo)
MENOS = "−"


# ---------- utilidades ----------
def db(pos):
    """Posicao 0..100 -> texto em dB. Escala da mesa: dB=(valor-1200)/10, topo=1200 (0 dB)."""
    v = round(pos / 100 * 1200)
    if v <= 0:
        return MENOS + "∞ dB"
    d = (v - 1200) / 10
    if d == 0:
        return "0,0 dB"
    return f"{d:+.1f}".replace("-", MENOS).replace(".", ",") + " dB"


def reg(nome, titulo, w, h, grupo, corpo):
    pagina(nome, titulo, w, h, corpo)
    ARQUIVOS.append((nome, titulo, w, h, grupo))


def moldura_cel(t, inner, h=844):
    return (f'<div style="width:390px;height:{h}px;box-sizing:border-box;background:{t["bg"]};color:{t["text"]};'
            f'display:flex;flex-direction:column;overflow:hidden">{inner}</div>')


def icone(t, tipo, cor, tam=44):
    p = {
        "alerta": '<path d="M12 3 2 21h20z" fill="none" stroke="{c}" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v5M12 18v.5" stroke="{c}" stroke-width="2" stroke-linecap="round"/>',
        "info": '<circle cx="12" cy="12" r="9" fill="none" stroke="{c}" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="{c}" stroke-width="2" stroke-linecap="round"/>',
        "cadeado": '<rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="{c}" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="{c}" stroke-width="2"/>',
        "erro": '<circle cx="12" cy="12" r="9" fill="none" stroke="{c}" stroke-width="2"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="{c}" stroke-width="2" stroke-linecap="round"/>',
        "sinal": '<path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M9.5 17a4 4 0 0 1 5 0" fill="none" stroke="{c}" stroke-width="2" stroke-linecap="round"/><path d="M4 4l16 16" stroke="{c}" stroke-width="2" stroke-linecap="round"/>',
        "ler": '<circle cx="12" cy="12" r="9" fill="none" stroke="{c}" stroke-width="2" stroke-dasharray="14 6"/><circle cx="12" cy="12" r="3" fill="{c}"/>',
    }[tipo].format(c=cor)
    return f'<svg width="{tam}" height="{tam}" viewBox="0 0 24 24" aria-hidden="true">{p}</svg>'


def linha_slider(t, rot, pos, val, extra="", lw=58, vw=74):
    """Controle deslizante compacto em uma linha (alvo de 44 px)."""
    return f"""<div style="display:flex;align-items:center;gap:8px;min-height:44px"><span style="flex:0 0 {lw}px;font-size:13px;font-weight:600">{rot}</span>
<div style="position:relative;flex:1;height:30px;min-width:0"><div style="position:absolute;left:0;right:0;top:11px;height:8px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;left:0;top:11px;height:8px;width:{pos}%;border-radius:4px;background:{t['accent']}"></div><div style="position:absolute;top:0;width:40px;height:30px;left:{pos}%;margin-left:-20px;border-radius:8px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div>
<span style="flex:0 0 {vw}px;text-align:right;font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap">{val}</span>{extra}</div>"""


def segmento(t, opcoes, ativo, minw=48, pad=10):
    itens = "".join(
        f'<button aria-pressed="{str(o == ativo).lower()}" style="min-height:44px;padding:0 {pad}px;min-width:{minw}px;border:0;border-left:{"0" if i == 0 else "1px solid " + t["border"]};'
        f'background:{t["accent"] if o == ativo else t["panel2"]};color:{t["on"] if o == ativo else t["text"]};font-size:12px;font-weight:700">{o}</button>'
        for i, o in enumerate(opcoes))
    return f'<div role="group" style="display:inline-flex;border:1px solid {t["border"]};border-radius:10px;overflow:hidden;flex:0 0 auto">{itens}</div>'


def chip_estado(t, txt, cor):
    return (f'<span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:{t["text"]};'
            f'border:1px solid {t["border"]};border-radius:999px;padding:4px 10px;background:{t["panel2"]}">'
            f'<span style="width:9px;height:9px;border-radius:50%;background:{cor}"></span>{txt}</span>')


def lum_hex(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4 for v in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


def texto_sobre(cor):
    """Branco ou preto, o que der mais contraste sobre a cor de fundo."""
    l = lum_hex(cor)
    return "#FFFFFF" if 1.05 / (l + .05) >= (l + .05) / .05 else "#000000"


def liga_legivel(t, html):
    """Texto 'Ligado' do interruptor em cor de texto normal (o verde sozinho nao tem contraste no painel2)."""
    return html.replace(f'color:{t["ok"]}">Ligado', f'color:{t["text"]}">Ligado')


def todos_temas(fn):
    for ch in TEMAS:
        fn(ch)


# ---------- a) LOGIN ----------
def marca(t):
    return (f'<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:22px;font-weight:700">Painel da mesa</span>'
            f'<span style="font-size:13px;color:{t["text2"]}">Duonn AXIOS 24S</span></div>')


def teclado(t, tam=60):
    teclas = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Apagar", "0", "Entrar"]
    h = ""
    for k in teclas:
        if k == "Entrar":
            e = f"background:{t['accent']};color:{t['on']};border:1px solid {t['accent']};font-size:15px"
        elif k == "Apagar":
            e = f"background:{t['panel']};color:{t['text']};border:1px solid {t['border']};font-size:14px"
        else:
            e = f"background:{t['panel2']};color:{t['text']};border:1px solid {t['border']};font-size:22px"
        h += f'<button style="height:{tam}px;border-radius:12px;font-weight:700;font-variant-numeric:tabular-nums;{e}">{k}</button>'
    return f'<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">{h}</div>'


def pontos_pin(t, n=3, total=6):
    p = "".join(
        f'<span style="width:16px;height:16px;border-radius:50%;box-sizing:border-box;border:2px solid {t["accent"]};background:{t["accent"] if i < n else "transparent"}"></span>'
        for i in range(total))
    return (f'<div style="display:flex;flex-direction:column;align-items:center;gap:8px"><div style="display:flex;gap:14px;height:24px;align-items:center" aria-label="{n} dígitos digitados">{p}</div>'
            f'<span style="font-size:12px;color:{t["text2"]}">PIN de 4 a 6 dígitos</span></div>')


def campo(t, rot, val, senha=False, dica=""):
    v = "•" * 8 if senha else val
    fundo = "#FFFFFF" if t["bg"] == "#F2F5F8" else t["track"]
    mostrar = f'<span style="font-size:12px;font-weight:700;color:{t["text"]}">Mostrar</span>' if senha else ""
    return (f'<div style="display:flex;flex-direction:column;gap:4px"><label style="font-size:13px;font-weight:600">{rot}</label>'
            f'<div style="min-height:50px;box-sizing:border-box;border:1px solid {t["border"]};border-radius:10px;background:{fundo};display:flex;align-items:center;padding:0 14px;font-size:16px">{v}'
            f'<span style="flex:1"></span>{mostrar}</div></div>')


def login_cel(chave, modo):
    t = TEMAS[chave]
    abas = (f'<div role="tablist" style="display:flex;gap:6px">'
            + aba(t, "PIN", modo == "pin").replace("padding:0 16px", "padding:0;flex:1")
            + aba(t, "Usuário e senha", modo == "senha").replace("padding:0 16px", "padding:0;flex:1") + "</div>")
    if modo == "pin":
        corpo = pontos_pin(t) + teclado(t, 58)
    else:
        corpo = (campo(t, "Usuário", "operador") + campo(t, "Senha", "", True)
                 + botao(t, "Entrar", True, w="100%").replace("min-height:44px", "min-height:52px;margin-top:4px"))
    inner = f"""<div style="flex:1;display:flex;flex-direction:column;gap:16px;padding:28px 18px 14px;min-height:0">
{marca(t)}{abas}<div style="display:flex;flex-direction:column;gap:{14 if modo == 'pin' else 12}px">{corpo}</div>
<div style="margin-top:auto;display:flex;flex-direction:column;gap:8px;align-items:center"><button style="min-height:44px;padding:0 14px;border-radius:10px;border:1px solid {t['border']};background:transparent;color:{t['text']};font-size:13px;font-weight:600">Entrar em modo demonstração (sem mexer na mesa)</button>
<span style="font-size:12px;color:{t['text2']};text-align:center">Esqueceu o PIN ou a senha? Peça ao administrador.</span></div></div>"""
    reg(f"Novo_Login_Celular_{modo}_{chave}.dc.html", f"Novo · Login celular · {'PIN' if modo == 'pin' else 'Usuário e senha'} · {t['nome']}",
        390, 844, f"login_cel_{modo}", moldura_cel(t, inner))


def login_notebook(chave):
    t = TEMAS[chave]
    esq = card(t, "ENTRAR COM PIN", pontos_pin(t, 3) + teclado(t, 56), "flex:1")
    dir_ = card(t, "ENTRAR COM USUÁRIO E SENHA", campo(t, "Usuário", "operador") + campo(t, "Senha", "", True)
                + botao(t, "Entrar", True, w="100%").replace("min-height:44px", "min-height:52px") +
                f'<span style="font-size:12px;color:{t["text2"]};line-height:1.5">Esqueceu o PIN ou a senha? Peça ao administrador.</span>', "flex:1")
    corpo = f"""<div style="width:1440px;height:900px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;align-items:center;justify-content:center;overflow:hidden">
<div style="width:880px;display:flex;flex-direction:column;gap:20px">
<div style="display:flex;align-items:flex-end;justify-content:space-between">{marca(t).replace('font-size:22px', 'font-size:28px')}{chip_estado(t, 'Mesa conectada', t['ok'])}</div>
<div style="display:flex;gap:16px">{esq}{dir_}</div>
<div style="display:flex;align-items:center;justify-content:space-between"><span style="font-size:13px;color:{t['text2']}">Cada pessoa vê só o que o perfil dela permite.</span>{botao(t, 'Modo demonstração (sem mexer na mesa)')}</div></div></div>"""
    reg(f"Novo_Login_Notebook_{chave}.dc.html", f"Novo · Login notebook · {t['nome']}", 1440, 900, "login_nb", corpo)


# ---------- b) AJUDA ----------
ASSUNTOS = [("Primeiros passos", "O que cada tela faz"), ("Volume em dB: como ler os números", "Aberto agora"),
            ("Mudo e solo", "Silenciar sem errar"), ("Ler os medidores", "Verde, amarelo e vermelho"),
            ("Meu retorno (músico)", "Ouvir mais de você"), ("Cenas", "Salvar e carregar"),
            ("Rede e Wi-Fi", "Conectar o aparelho à mesa"), ("Problemas comuns", "Se algo não responde"),
            ("Glossário", "As palavras da mesa")]


def lista_assuntos(t, ativo=None, compacto=False):
    h = ""
    for i, (a, b) in enumerate(ASSUNTOS):
        sel = (ativo == i)
        h += (f'<a href="#" style="display:flex;align-items:center;gap:10px;min-height:{52 if compacto else 56}px;box-sizing:border-box;padding:0 14px;border-radius:10px;text-decoration:none;color:{t["on"] if sel else t["text"]};'
              f'background:{t["accent"] if sel else t["panel"]};border:1px solid {t["accent"] if sel else t["border"]}"><div style="flex:1;min-width:0;display:flex;flex-direction:column"><span style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{a}</span>'
              f'<span style="font-size:12px;color:{t["on"] if sel else t["text2"]}">{b}</span></div><span style="font-size:18px">›</span></a>')
    return h


def busca(t):
    return (f'<div style="min-height:48px;box-sizing:border-box;border:1px solid {t["border"]};border-radius:10px;background:{t["panel"]};display:flex;align-items:center;gap:10px;padding:0 14px;color:{t["text2"]};font-size:15px">'
            f'<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="{t["text2"]}" stroke-width="2"/><path d="M15 15l6 6" stroke="{t["text2"]}" stroke-width="2" stroke-linecap="round"/></svg>Buscar na ajuda</div>')


def artigo_conteudo(t, grande=False):
    fs = 16 if grande else 14
    p = f"margin:0;font-size:{fs}px;line-height:1.55;color:{t['text']}"
    passos = "".join(
        f'<div style="display:flex;gap:12px;align-items:flex-start"><span style="flex:0 0 28px;height:28px;border-radius:50%;background:{t["accent"]};color:{t["on"]};font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center">{i + 1}</span><span style="{p}">{s}</span></div>'
        for i, s in enumerate(["Toque no canal que você quer ajustar.", "Arraste a alça do fader para cima (mais alto) ou para baixo (mais baixo).",
                               "Olhe o número em dB que aparece junto ao fader."]))
    return f"""<div style="display:flex;flex-direction:column;gap:14px">
<p style="{p}">O painel mostra todos os volumes em <b>dB</b> (decibéis). Você não precisa saber a conta: basta lembrar de três pontos.</p>
<div style="display:flex;flex-direction:column;gap:8px">
<div style="border:1px solid {t['border']};border-radius:10px;padding:10px 14px;background:{t['panel']};{p}"><b>0 dB</b> é o ponto de referência, perto do topo do fader.</div>
<div style="border:1px solid {t['border']};border-radius:10px;padding:10px 14px;background:{t['panel']};{p}">Números negativos, como <b>{MENOS}10 dB</b>, são mais baixos.</div>
<div style="border:1px solid {t['border']};border-radius:10px;padding:10px 14px;background:{t['panel']};{p}"><b>{MENOS}∞</b> quer dizer sem som.</div></div>
<p style="{p}">Nos envios para os retornos (AUX e FX), o topo também é 0 dB.</p>
<h3 style="margin:4px 0 0;font-size:{fs + 2}px">Como mudar o volume</h3>
<div style="display:flex;flex-direction:column;gap:10px">{passos}</div>
<div style="border-left:4px solid {t['warn']};padding:8px 12px;background:{t['panel']};border-radius:6px;{p}"><b>Dica:</b> mexa devagar. Se o som estiver estourando, abaixe primeiro e só depois procure a causa.</div>
<div style="border:1px solid {t['border']};border-radius:10px;padding:12px 14px;background:{t['panel']};display:flex;flex-direction:column;gap:4px"><span style="font-size:11px;font-weight:700;letter-spacing:.06em;color:{t['text2']}">DADOS DA SUA MESA</span>
<span style="font-size:13px">Modelo: Duonn AXIOS 24S</span><span style="font-size:13px">Versão do firmware: não informado</span><span style="font-size:13px">Endereço na rede: não informado</span></div>
<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font-size:13px;font-weight:600;flex:1">Isto ajudou?</span>{botao(t, 'Sim')}{botao(t, 'Não')}</div></div>"""


def ajuda_indice_cel(chave):
    t = TEMAS[chave]
    inner = f"""<header style="flex:0 0 60px;box-sizing:border-box;padding:0 12px;display:flex;align-items:center;gap:10px;border-bottom:1px solid {t['border']}"><span style="font-size:20px;font-weight:700;flex:1">Ajuda</span>{botao(t, 'Fechar').replace('padding:0 16px', 'padding:0 12px')}</header>
<main style="flex:1;display:flex;flex-direction:column;gap:8px;padding:12px;min-height:0;overflow:hidden">{busca(t)}<span style="font-size:12px;color:{t['text2']};padding:4px 2px">Escolha um assunto. A ajuda funciona sem internet.</span>{lista_assuntos(t, compacto=True).replace(f'background:{t["accent"]};border:1px solid {t["accent"]}', f'background:{t["panel"]};border:1px solid {t["border"]}')}</main>"""
    reg(f"Novo_Ajuda_Indice_Celular_{chave}.dc.html", f"Novo · Ajuda índice celular · {t['nome']}", 390, 844, "ajuda_idx", moldura_cel(t, inner))


def ajuda_artigo_cel(chave):
    t = TEMAS[chave]
    inner = f"""<header style="flex:0 0 60px;box-sizing:border-box;padding:0 12px;display:flex;align-items:center;gap:10px;border-bottom:1px solid {t['border']}">{botao(t, '‹ Ajuda').replace('padding:0 16px', 'padding:0 12px')}<span style="font-size:13px;font-weight:600;color:{t['text2']};flex:1;text-align:right">Assunto 2 de 9</span></header>
<main style="flex:1;display:flex;flex-direction:column;gap:12px;padding:14px 14px 10px;min-height:0;overflow:hidden"><h1 style="margin:0;font-size:22px;line-height:1.25">Volume em dB: como ler os números</h1>{artigo_conteudo(t)}</main>"""
    reg(f"Novo_Ajuda_Artigo_Celular_{chave}.dc.html", f"Novo · Ajuda artigo celular · {t['nome']}", 390, 1060, "ajuda_art", moldura_cel(t, inner, 1060))


def ajuda_notebook(chave):
    t = TEMAS[chave]
    esq = f'<div style="flex:0 0 380px;display:flex;flex-direction:column;gap:8px;overflow:hidden">{busca(t)}{lista_assuntos(t, 1)}</div>'
    dir_ = f"""<article style="flex:1;max-width:760px;display:flex;flex-direction:column;gap:14px;min-width:0"><h1 style="margin:0;font-size:26px">Volume em dB: como ler os números</h1>{artigo_conteudo(t, True)}</article>"""
    corpo = f"""<div style="width:1440px;height:900px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;overflow:hidden">{lateral(t, 'Mais')}
<div style="flex:1;display:flex;flex-direction:column;min-width:0"><header style="flex:0 0 64px;box-sizing:border-box;padding:0 20px;display:flex;align-items:center;border-bottom:1px solid {t['border']}"><div style="display:flex;flex-direction:column;flex:1"><h1 style="margin:0;font-size:20px">Ajuda</h1><span style="font-size:12px;color:{t['text2']}">Funciona sem internet</span></div></header>
<main style="flex:1;display:flex;gap:32px;padding:18px 24px;min-height:0;overflow:hidden">{esq}{dir_}</main></div></div>"""
    reg(f"Novo_Ajuda_Notebook_{chave}.dc.html", f"Novo · Ajuda notebook · {t['nome']}", 1440, 900, "ajuda_nb", corpo)


# ---------- c) AVISOS / ESTADOS ----------
def aviso_base(t, faixa_txt, faixa_cor, icone_html, titulo, texto, extras, botoes, fundo=True):
    # fundo: mixer esmaecido para mostrar que o aviso esta sobre a tela de uso
    fader = "".join(
        f'<div style="flex:1;height:120px;border-radius:10px;background:{t["panel"]};border:1px solid {t["border"]};position:relative"><div style="position:absolute;left:50%;margin-left:-4px;top:12px;bottom:12px;width:8px;border-radius:4px;background:{t["track"]}"></div><div style="position:absolute;left:20%;right:20%;top:{30 + i * 7}px;height:26px;border-radius:7px;background:{t["knob"]}"></div></div>'
        for i in range(4))
    bloq = (f'<div style="opacity:.45;display:flex;flex-direction:column;gap:6px"><div style="display:flex;gap:6px">{fader}</div>'
            f'<span style="font-size:12px;color:{t["text2"]};text-align:center">Controles bloqueados enquanto isto não for resolvido</span></div>') if fundo else ""
    return f"""<div style="flex:0 0 44px;box-sizing:border-box;padding:0 14px;display:flex;align-items:center;gap:10px;background:{faixa_cor};color:{texto_sobre(faixa_cor)};font-size:14px;font-weight:700">{faixa_txt}</div>
<main style="flex:1;display:flex;flex-direction:column;gap:14px;padding:18px 16px;min-height:0;overflow:hidden">
<section style="background:{t['panel']};border:1px solid {t['border']};border-radius:14px;padding:20px 16px;display:flex;flex-direction:column;align-items:flex-start;gap:12px">
{icone_html}<h1 style="margin:0;font-size:22px;line-height:1.25">{titulo}</h1><p style="margin:0;font-size:15px;line-height:1.5;color:{t['text']}">{texto}</p>{extras}
<div style="display:flex;flex-direction:column;gap:8px;width:100%">{botoes}</div></section>{bloq}</main>"""


def aviso_desconectado(chave):
    t = TEMAS[chave]
    cor = t["mute"]
    extras = (f'<div style="width:100%;display:flex;flex-direction:column;gap:6px"><span style="font-size:13px;font-weight:600">Tentando de novo em 8 s</span>'
              f'<div style="height:8px;border-radius:4px;background:{t["track"]};overflow:hidden"><div style="width:35%;height:100%;background:{t["accent"]}"></div></div></div>')
    bt = botao(t, "Tentar agora", True, w="100%") + botao(t, "Ver endereço da mesa", w="100%")
    h = aviso_base(t, "Mesa desconectada", cor, icone(t, "sinal", cor),
                   "O painel perdeu a conexão com a mesa",
                   "Nada que você mexer agora chega ao som. Confira se a mesa está ligada e se este aparelho está na rede Wi-Fi da mesa.", extras, bt)
    reg(f"Novo_Aviso_Desconectado_{chave}.dc.html", f"Novo · Aviso desconectado · {t['nome']}", 390, 844, "aviso_desc", moldura_cel(t, h))


def aviso_lendo(chave):
    t = TEMAS[chave]
    etapas = [("Conexão com a mesa", "Pronto", t["ok"]), ("Canais 1 a 24", "Lendo", t["accent"]), ("Retornos e efeitos", "Aguardando", t["text2"]), ("Cenas e grupos", "Aguardando", t["text2"])]
    lista = "".join(
        f'<div style="display:flex;align-items:center;gap:10px;min-height:40px;border-top:1px solid {t["border"]}"><span style="width:10px;height:10px;border-radius:50%;background:{c};flex:0 0 10px"></span><span style="flex:1;font-size:14px">{n}</span><span style="font-size:13px;font-weight:700;color:{t["text"]}">{s}</span></div>'
        for n, s, c in etapas)
    extras = (f'<div style="width:100%;display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between"><span style="font-size:13px;font-weight:600">Lendo a mesa</span><span style="font-size:13px;font-weight:700;font-variant-numeric:tabular-nums">62%</span></div>'
              f'<div style="height:10px;border-radius:5px;background:{t["track"]};overflow:hidden"><div style="width:62%;height:100%;background:{t["accent"]}"></div></div></div>'
              f'<div style="width:100%">{lista}</div>')
    bt = ""
    h = aviso_base(t, "Lendo a mesa", t["accent"] if chave != "contraste" else "#555555", icone(t, "ler", t["accent"]),
                   "Aguarde: o painel está lendo a mesa",
                   "Os controles são liberados quando a leitura terminar. Isso evita mexer num valor que o painel ainda não conhece.", extras, bt)
    reg(f"Novo_Aviso_Lendo_{chave}.dc.html", f"Novo · Aviso lendo a mesa · {t['nome']}", 390, 844, "aviso_lendo", moldura_cel(t, h))


def aviso_sem_permissao(chave):
    t = TEMAS[chave]
    cor = t["warn"]
    bt = botao(t, "Voltar ao mixer", True, w="100%") + botao(t, "Como pedir acesso", w="100%")
    extras = (f'<div style="width:100%;border:1px solid {t["border"]};border-radius:10px;padding:10px 12px;background:{t["panel2"]};display:flex;flex-direction:column;gap:2px">'
              f'<span style="font-size:11px;font-weight:700;letter-spacing:.06em;color:{t["text2"]}">SEU PERFIL</span><span style="font-size:14px;font-weight:600">Voluntário</span></div>')
    h = aviso_base(t, "Sem permissão", cor, icone(t, "cadeado", cor),
                   "Esta função não é do seu perfil",
                   "Você chegou a uma tela que o seu perfil não usa. Nada foi alterado na mesa. Se precisar dela, peça ao administrador.", extras, bt, fundo=False)
    reg(f"Novo_Aviso_SemPermissao_{chave}.dc.html", f"Novo · Aviso sem permissão · {t['nome']}", 390, 844, "aviso_perm", moldura_cel(t, h))


def aviso_erro_comando(chave):
    t = TEMAS[chave]
    cor = t["mute"]
    extras = (f'<div style="width:100%;border:1px solid {t["border"]};border-radius:10px;padding:10px 12px;background:{t["panel2"]};display:flex;flex-direction:column;gap:3px">'
              f'<span style="font-size:11px;font-weight:700;letter-spacing:.06em;color:{t["text2"]}">O QUE ACONTECEU</span>'
              f'<span style="font-size:14px">Canal 1 (Voz 1) · Mute</span><span style="font-size:13px;color:{t["text2"]}">A mesa não confirmou. O botão voltou ao que estava antes: <b style="color:{t["text"]}">som ligado</b>.</span>'
              f'<span style="font-size:12px;color:{t["text2"]}">Código do erro: não informado</span></div>')
    bt = botao(t, "Tentar de novo", True, w="100%") + botao(t, "Fechar", w="100%") + botao(t, "Copiar detalhes para o técnico", w="100%")
    h = aviso_base(t, "Comando não confirmado", cor, icone(t, "erro", cor),
                   "A mesa não aceitou o comando",
                   "O som continua como estava. Veja se o canal está certo e tente de novo; se repetir, chame quem cuida da mesa.", extras, bt, fundo=False)
    reg(f"Novo_Aviso_ErroComando_{chave}.dc.html", f"Novo · Aviso erro de comando · {t['nome']}", 390, 844, "aviso_erro", moldura_cel(t, h))


# ---------- d) CANAL NO CELULAR: Dinamica, Envios, Grupos ----------
def canal_cel(chave, secao, corpo):
    t = TEMAS[chave]
    abas = "".join(aba(t, x, x == secao).replace("padding:0 16px", "padding:0 4px;flex:1;font-size:12px") for x in SECOES)
    inner = f"""<header style="flex:0 0 60px;box-sizing:border-box;padding:0 12px;display:flex;align-items:center;gap:10px;border-bottom:1px solid {t['border']}">{botao(t, '‹ Mixer').replace('padding:0 16px', 'padding:0 12px')}<div style="flex:1;display:flex;flex-direction:column"><span style="font-size:11px;font-weight:600;color:{t['text2']};letter-spacing:.05em">CANAL 1</span><span style="font-size:17px;font-weight:700">Voz 1</span></div><span style="width:10px;height:10px;border-radius:50%;background:{t['ok']}" title="Mesa conectada"></span></header>
<div style="display:flex;gap:4px;padding:8px 10px 0" aria-label="Trocar de canal">{barra_canais(t, 8)}</div>
<div role="tablist" aria-label="Seção do canal" style="display:flex;gap:4px;padding:8px 10px 0">{abas}</div>
<main style="flex:1;display:flex;flex-direction:column;gap:10px;padding:10px;min-height:0;overflow:hidden">{corpo}</main>"""
    reg(f"Novo_CanalCelular_{secao_arq(secao)}_{chave}.dc.html", f"Novo · Canal celular · {secao} · {t['nome']}", 390, 844, f"canal_{secao_arq(secao)}", moldura_cel(t, inner))


def secao_arq(s):
    return s.replace("â", "a").replace("ç", "c").replace("ã", "a")


def medidor_gr(t, rot, pos):
    return (f'<div style="display:flex;align-items:center;gap:8px"><span style="flex:0 0 58px;font-size:12px;color:{t["text2"]}">{rot}</span>'
            f'<div style="flex:1;height:8px;border-radius:4px;background:{t["track"]};overflow:hidden"><div style="width:{pos}%;height:100%;background:{t["warn"]}"></div></div>'
            f'<span style="flex:0 0 74px;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;color:{t["text2"]}">{MENOS}4,0 dB</span></div>')


def canal_dinamica(chave):
    t = TEMAS[chave]
    gate = card(t, "GATE (PORTA DE RUÍDO)", liga_legivel(t, interruptor(t, "Gate", False)).replace("min-height:50px", "min-height:44px")
                + linha_slider(t, "Limiar", 22, f"{MENOS}60 dB") + linha_slider(t, "Ataque", 10, "2 ms") + linha_slider(t, "Liberação", 40, "200 ms"), "gap:4px")
    comp = card(t, "COMPRESSOR", liga_legivel(t, interruptor(t, "Compressor", True)).replace("min-height:50px", "min-height:44px")
                + linha_slider(t, "Limiar", 60, f"{MENOS}20 dB") + linha_slider(t, "Razão", 35, "4 : 1") + linha_slider(t, "Ataque", 25, "10 ms")
                + linha_slider(t, "Liberação", 45, "120 ms") + linha_slider(t, "Ganho", 25, "+3,0 dB") + medidor_gr(t, "Redução", 20), "gap:4px")
    canal_cel(chave, "Dinâmica", gate + comp)


def canal_envios(chave):
    t = TEMAS[chave]
    aux_pos = [92, 80, 0, 66, 55, 0, 70, 48]
    aux = "".join(linha_slider(t, f"AUX {i + 1}", p, db(p)) for i, p in enumerate(aux_pos))
    fx_def = [(70, "POS"), (40, "PRE")]
    fx = "".join(
        linha_slider(t, f"FX {i + 1}", p, db(p), segmento(t, ["PRE", "POS"], m, 42, 4), lw=36, vw=68)
        for i, (p, m) in enumerate(fx_def))
    c1 = card(t, "ENVIOS PARA OS RETORNOS (AUX)", aux, "gap:4px")
    c2 = card(t, "ENVIOS DE EFEITO (FX) · PRE = ANTES DO FADER", fx, "gap:4px")
    canal_cel(chave, "Envios", c1 + c2)


def canal_grupos(chave):
    t = TEMAS[chave]
    dca = "".join(liga_legivel(t, interruptor(t, f"DCA {i}", i in (1, 3), "Volume em conjunto")).replace("min-height:50px", "min-height:48px") for i in range(1, 5))
    mg = "".join(liga_legivel(t, interruptor(t, f"Grupo de mute {i}", i == 2, "Silencia junto")).replace("min-height:50px", "min-height:48px") for i in range(1, 5))
    nota = f'<span style="font-size:12px;color:{t["text2"]}">Aqui você só escolhe se este canal faz parte do grupo. Ligar ou desligar o grupo é na tela Grupos.</span>'
    canal_cel(chave, "Grupos", card(t, "ESTE CANAL FAZ PARTE DOS DCA", dca) + card(t, "ESTE CANAL FAZ PARTE DOS GRUPOS DE MUTE", mg + nota))


# ---------- canvas ----------
def atualizar_canvas():
    caminho = os.path.join(DESIGN, "canvas.json")
    with open(caminho, encoding="utf-8") as f:
        cv = json.load(f)
    # linhas (x0, y por grupo): celular em x=5500 (4 temas, passo 480); notebook em x=7600 (passo 1520)
    ordem_cel = ["login_cel_pin", "login_cel_senha", "aviso_desc", "aviso_lendo", "aviso_perm", "aviso_erro",
                 "ajuda_idx", "ajuda_art", "canal_Dinamica", "canal_Envios", "canal_Grupos"]
    ordem_nb = ["login_nb", "ajuda_nb"]
    ordem_temas = list(TEMAS)
    novos = []
    y_cel = {}
    y = 0
    for g in ordem_cel:
        alt = max(a[3] for a in ARQUIVOS if a[4] == g)
        y_cel[g] = y
        y += alt + 120
    for nome, titulo, w, h, g in ARQUIVOS:
        ch = next(c for c in ordem_temas if nome.endswith(f"_{c}.dc.html"))
        i = ordem_temas.index(ch)
        if g in y_cel:
            x, yy = 5500 + i * 480, y_cel[g]
        else:
            x, yy = 7600 + (i % 2) * 1520, ordem_nb.index(g) * 2040 + (i // 2) * 1020
        cv["boards"][nome] = {"x": x, "y": yy, "w": w, "h": h, "title": titulo.replace("Novo · ", ""), "page": "novo"}
        novos.append(nome)
    cv["order"] = novos[::-1] + [o for o in cv["order"] if o not in novos]
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(cv, f, ensure_ascii=False)


if __name__ == "__main__":
    for ch in TEMAS:
        login_cel(ch, "pin")
        login_cel(ch, "senha")
        login_notebook(ch)
        ajuda_indice_cel(ch)
        ajuda_artigo_cel(ch)
        ajuda_notebook(ch)
        aviso_desconectado(ch)
        aviso_lendo(ch)
        aviso_sem_permissao(ch)
        aviso_erro_comando(ch)
        canal_dinamica(ch)
        canal_envios(ch)
        canal_grupos(ch)
    atualizar_canvas()
    print(f"ok: {len(ARQUIVOS)} telas")
