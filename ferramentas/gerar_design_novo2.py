"""Segundo lote do design novo: Canal, Cenas, Midia, Retornos, EQ saida, Grupos, Sistema, Tablet.
Uso: python ferramentas/gerar_design_novo2.py   (depois de gerar_design_novo.py)
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from gerar_design_novo import (TEMAS, TIPO, CANAIS, FADER, NIVEL, MUTADO, SOLO, pagina, faixa, faixa_master, aba,
                               lateral, cabecalho, btn_silenciar)

T = None


def moldura(t, ativo, titulo, sub, corpo, direita="", w=1440, h=900):
    return f"""<div style="width:{w}px;height:{h}px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;overflow:hidden">
{lateral(t, ativo)}
<div style="flex:1;display:flex;flex-direction:column;min-width:0">
{cabecalho(t, titulo, sub, direita)}
<main style="flex:1;display:flex;flex-direction:column;gap:14px;padding:16px 20px;min-height:0">{corpo}</main>
</div></div>"""


def card(t, titulo, inner, estilo=""):
    return f"""<section style="background:{t['panel']};border:1px solid {t['border']};border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;min-width:0;box-sizing:border-box;{estilo}">
<h2 style="margin:0;font-size:11px;font-weight:700;letter-spacing:.06em;color:{t['text2']}">{titulo}</h2>{inner}</section>"""


def slider(t, rot, val, pos, cor=None):
    cor = cor or t["accent"]
    return f"""<div style="display:flex;flex-direction:column;gap:3px"><div style="display:flex;justify-content:space-between"><span style="font-size:13px;font-weight:600;color:{t['text']}">{rot}</span><span style="font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;color:{t['text']}">{val}</span></div>
<div style="position:relative;height:30px"><div style="position:absolute;left:0;right:0;top:11px;height:8px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;left:0;top:11px;height:8px;width:{pos}%;border-radius:4px;background:{cor}"></div><div style="position:absolute;top:0;width:44px;height:30px;left:{pos}%;margin-left:-22px;border-radius:8px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div></div>"""


def botao(t, txt, on=False, perigo=False, w=None):
    if perigo:
        e = f"border:1.5px solid {t['mute']};background:transparent;color:{t['mute']}"
    elif on:
        e = f"border:1px solid {t['accent']};background:{t['accent']};color:{t['on']}"
    else:
        e = f"border:1px solid {t['border']};background:{t['panel2']};color:{t['text']}"
    return f'<button style="min-height:44px;padding:0 16px;border-radius:10px;{e};font-size:14px;font-weight:700;{("width:" + w) if w else ""}">{txt}</button>'


def interruptor(t, txt, on, nota=""):
    cor = t["ok"] if on else t["panel2"]
    pos = "right:3px" if on else "left:3px"
    return f"""<div style="display:flex;align-items:center;gap:12px;min-height:50px;padding:0 14px;border-radius:10px;border:1px solid {t['border']};background:{t['panel2']}"><div style="flex:1;display:flex;flex-direction:column"><span style="font-size:14px;font-weight:600">{txt}</span>{f'<span style="font-size:11px;color:{t["text2"]}">{nota}</span>' if nota else ''}</div><span style="font-size:12px;font-weight:700;color:{t['ok'] if on else t['text2']}">{'Ligado' if on else 'Desligado'}</span><div role="switch" aria-checked="{str(on).lower()}" style="position:relative;width:46px;height:26px;border-radius:13px;background:{cor};border:1px solid {t['border']}"><div style="position:absolute;top:2px;{pos};width:20px;height:20px;border-radius:50%;background:{t['knob']}"></div></div></div>"""


def grade_eq(t, pontos, h=300, curva=True):
    linhas = "".join(f'<div style="position:absolute;left:0;right:0;top:{y}%;height:1px;background:{t["border"]};opacity:.5"></div>' for y in (25, 50, 75))
    verts = "".join(f'<div style="position:absolute;top:0;bottom:0;left:{x}%;width:1px;background:{t["border"]};opacity:.5"></div>' for x in (10, 20, 30, 43, 53, 63, 73, 83, 93))
    rot = "".join(f'<span style="position:absolute;bottom:4px;left:{x}%;font-size:10px;color:{t["text2"]};transform:translateX(-50%)">{f}</span>' for x, f in ((10, "50"), (30, "200"), (53, "1k"), (73, "5k"), (93, "20k")))
    pts = "".join(f'<div style="position:absolute;left:{x}%;top:{y}%;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;background:{t["accent"] if n == 3 else t["panel2"]};border:2px solid {t["accent"]};color:{t["on"] if n == 3 else t["text"]};font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">{n}</div>' for n, x, y in pontos)
    return f"""<div style="position:relative;height:{h}px;border-radius:10px;background:{t['track']};overflow:hidden">{linhas}{verts}{rot}<div style="position:absolute;left:0;right:0;top:50%;height:3px;background:{t['accent']};opacity:.9"></div>{pts}</div>"""


def canal_notebook(chave):
    t = TEMAS[chave]
    chips = "".join(
        f'<button style="flex:1;min-width:0;min-height:40px;border-radius:8px;border:1px solid {t["accent"] if i == 0 else t["border"]};background:{t["accent"] if i == 0 else t["panel2"]};color:{t["on"] if i == 0 else t["text"]};font-size:12px;font-weight:700;padding:0">{i + 1}</button>' for i in range(24))
    col1 = card(t, "VOLUME E ENTRADA", f"""<div style="display:flex;gap:14px"><div style="flex:0 0 120px;display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:22px;font-weight:700">−4,0 dB</span><div style="position:relative;width:90px;height:300px"><div style="position:absolute;left:41px;top:0;width:8px;height:300px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;right:2px;top:0;width:7px;height:300px;border-radius:3px;background:{t['track']};overflow:hidden"><div style="position:absolute;left:0;right:0;bottom:0;height:55%;background:linear-gradient(to top,{t['ok']} 70%,{t['warn']} 70%)"></div></div><div style="position:absolute;left:4px;width:70px;height:44px;top:86px;border-radius:9px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div></div>
<div style="flex:1;display:flex;flex-direction:column;gap:8px;justify-content:center">{botao(t, 'Mutar')}{botao(t, 'Solo')}{botao(t, 'Fase: normal')}{botao(t, '48 V: desligado')}</div></div>
{slider(t, 'Ganho de entrada', '+24 dB', 40)}{slider(t, 'Pan', 'Centro', 50)}{slider(t, 'Atraso', '0,0 ms', 0)}""")
    col2 = card(t, "EQUALIZADOR", f"""<div style="display:flex;gap:6px">{''.join(aba(t, x, x == '3').replace('padding:0 16px', 'padding:0 12px') for x in ['1','2','3','4','5'])}<span style="flex:1"></span>{botao(t, 'EQ ligado', True)}</div>
{grade_eq(t, [(1, 12, 50), (2, 30, 50), (3, 53, 50), (4, 73, 50), (5, 90, 50)], 250)}
{slider(t, 'Frequência', '1000 Hz', 57)}{slider(t, 'Ganho', '0,0 dB', 50)}{slider(t, 'Q (largura)', '1,00', 10)}""")
    col3 = f"""<div style="display:flex;flex-direction:column;gap:12px;min-width:0">{card(t, 'GATE', slider(t, 'Limiar', '−60 dB', 10) + slider(t, 'Liberação', '200 ms', 40))}{card(t, 'COMPRESSOR', slider(t, 'Limiar', '−20 dB', 60) + slider(t, 'Razão', '1 : 4', 35) + slider(t, 'Ataque', '10 ms', 25))}{card(t, 'ENVIOS PARA OS RETORNOS (AUX)', ''.join(slider(t, f'AUX {n}', f'{(-20 + n * 3)} dB', 30 + n * 5) for n in (1, 2, 3)) + f'<span style="font-size:12px;color:{t["text2"]}">AUX 4 a 8 na aba Envios</span>')}</div>"""
    corpo = f"""<div role="tablist" aria-label="Trocar de canal" style="display:flex;gap:4px">{chips}</div>
<div style="flex:1;display:grid;grid-template-columns:330px minmax(0,1fr) 340px;gap:12px;min-height:0">{col1}{col2}{col3}</div>"""
    direita = f'{botao(t, "‹ Voltar ao mixer")}<span style="font-size:12px;color:{t["text2"]}">Canal 1 · Voz 1</span>'
    pagina(f"Novo_CanalNotebook_{chave}.dc.html", "Novo · Canal notebook", 1440, 900, moldura(t, "Mixer", "Voz 1", "Tudo do canal numa tela, sem gaveta e sem rolagem", corpo, direita))


def cenas_notebook(chave):
    t = TEMAS[chave]
    dados = [("Culto de domingo", "Salva domingo, 9h12", "7 canais abertos · AUX 1 a 4", True), ("Ensaio", "Salva quinta, 19h40", "5 canais abertos · AUX 1 e 2", False),
             ("Culto de jovens", "Salva sexta, 21h05", "6 canais abertos · AUX 1 a 3", False), ("Só voz e violão", "Salva sábado, 16h00", "3 canais abertos · AUX 1", False)]
    cards = ""
    for n, m, d, ativa in dados:
        cards += f"""<div style="border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:12px;min-height:200px;box-sizing:border-box;background:{t['panel']};border:{('2px solid ' + t['ok']) if ativa else ('1px solid ' + t['border'])}">
<div style="display:flex;justify-content:space-between;gap:8px"><div style="display:flex;flex-direction:column;gap:3px"><span style="font-size:18px;font-weight:700">{n}</span><span style="font-size:12px;color:{t['text2']}">{m}</span></div>{f'<span style="font-size:12px;font-weight:700;color:#04140C;background:{t["ok"]};border-radius:999px;padding:4px 12px;align-self:flex-start">Em uso</span>' if ativa else ''}</div>
<span style="font-size:12px;color:{t['text2']}">{d}</span>
<div style="display:flex;gap:8px;margin-top:auto">{botao(t, 'Salvar alterações' if ativa else 'Carregar', not ativa, w='100%').replace('min-height:44px', 'flex:1;min-height:44px')}{botao(t, 'Renomear')}{botao(t, 'Excluir', perigo=True)}</div></div>"""
    cards += f"""<button style="border-radius:14px;min-height:200px;border:1.5px dashed {t['border']};background:transparent;color:{t['text']};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-size:15px;font-weight:700">+ Salvar posição atual como nova cena<span style="font-size:12px;font-weight:400;color:{t['text2']}">Só depois da mesa ser lida por completo</span></button>"""
    corpo = f"""<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px">{cards}</div>
<p style="margin:0;font-size:13px;line-height:1.5;color:{t['text2']}">Ao carregar uma cena, os faders sobem aos poucos (cerca de 3 segundos) para evitar estouro e microfonia. O painel sempre pede confirmação antes de carregar.</p>"""
    pagina(f"Novo_CenasNotebook_{chave}.dc.html", "Novo · Cenas notebook", 1440, 900, moldura(t, "Cenas", "Cenas", "Uma cena guarda faders, mutes e envios de todo o culto.", corpo, btn_silenciar(t)))


def midia_notebook(chave):
    t = TEMAS[chave]
    abas = "".join(aba(t, x, i == 0).replace('min-height:44px', 'flex:1;min-height:48px') for i, x in enumerate(["Player USB", "Gravador", "Bluetooth", "Coaxial"]))
    arq = "".join(f'<div style="display:flex;align-items:center;gap:12px;min-height:52px;padding:0 14px;border-radius:10px;border:1px solid {t["border"]};background:{t["panel2"]};font-size:14px;font-weight:600"><span style="color:{t["accent"]}">{i}</span><span style="flex:1">{n}</span><span style="font-size:12px;color:{t["text2"]};font-weight:400">{d}</span></div>' for i, n, d in [("›", "Hinos", "pasta"), ("›", "Cantata", "pasta"), ("♪", "Abertura.mp3", "3:12"), ("♪", "Prelúdio.mp3", "2:48"), ("♪", "Ofertório.mp3", "4:05"), ("♪", "Encerramento.mp3", "3:30")])
    player = card(t, "REPRODUÇÃO · PORTA USB", f"""<span style="font-size:22px;font-weight:700">Nenhum arquivo em reprodução</span><span style="font-size:13px;color:{t['text2']}">Escolha uma música na lista. Saída: principal L e R.</span>
<div style="height:8px;border-radius:4px;background:{t['track']}"><div style="width:0%;height:100%;background:{t['accent']}"></div></div><div style="display:flex;justify-content:space-between;font-size:12px;color:{t['text2']}"><span>00:00</span><span>00:00</span></div>
<div style="display:flex;justify-content:center;gap:12px">{botao(t, 'Anterior')}<button style="width:72px;height:72px;border-radius:50%;border:none;background:{t['accent']};color:{t['on']};font-size:28px">▶</button>{botao(t, 'Próxima')}</div>
<div style="display:flex;gap:8px;align-items:center;font-size:12px;color:{t['text2']}"><span style="width:8px;height:8px;border-radius:50%;background:{t['warn']}"></span>Em uso por: Notebook da mesa. Outros aparelhos só veem.</div>""")
    gravador = card(t, "GRAVADOR ESTÉREO", f'<div style="display:flex;align-items:center;gap:14px"><span style="width:14px;height:14px;border-radius:50%;background:{t["mute"]}"></span><div style="flex:1;display:flex;flex-direction:column"><span style="font-size:15px;font-weight:700">Grava a saída principal no pendrive</span><span style="font-size:12px;color:{t["text2"]}">Parado · 00:00:00</span></div><button style="min-height:48px;padding:0 22px;border-radius:12px;border:none;background:{t["mute"]};color:#fff;font-size:14px;font-weight:700">Gravar</button></div>')
    lista = card(t, "ARQUIVOS DO PENDRIVE", arq + f'<span style="font-size:12px;color:{t["text2"]}">Sem pendrive: "Conecte um pendrive na porta USB da mesa."</span>', "flex:0 0 440px")
    corpo = f"""<div role="tablist" style="display:flex;gap:8px">{abas}</div><div style="flex:1;display:flex;gap:16px;min-height:0"><div style="flex:1;display:flex;flex-direction:column;gap:14px">{player}{gravador}</div>{lista}</div>"""
    pagina(f"Novo_MidiaNotebook_{chave}.dc.html", "Novo · Mídia notebook", 1440, 900, moldura(t, "Mídia", "Mídia e gravação", "Tocar músicas, gravar a saída principal e escolher a entrada digital.", corpo, btn_silenciar(t)))


def retornos_notebook(chave):
    t = TEMAS[chave]
    abas = "".join(aba(t, f"AUX {n}", n == 2).replace('padding:0 16px', 'padding:0 12px').replace('min-height:44px', 'flex:1;min-height:48px') for n in range(1, 9))
    linhas = ""
    for i in range(8):
        n, tipo = CANAIS[i]
        v = [55, 72, 0, 30, 45, 38, 50, 22][i]
        linhas += f"""<div style="display:flex;align-items:center;gap:14px;min-height:62px;padding:0 16px;border-radius:12px;border:1px solid {t['border']};background:{t['panel']}"><span style="width:6px;height:28px;border-radius:3px;background:{TIPO[tipo]}"></span><span style="flex:0 0 120px;font-size:15px;font-weight:700">{n}</span>
<div style="position:relative;flex:1;height:36px"><div style="position:absolute;left:0;right:0;top:14px;height:8px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;left:0;top:14px;height:8px;width:{v}%;border-radius:4px;background:{t['accent']}"></div><div style="position:absolute;top:0;width:50px;height:36px;left:{v}%;margin-left:-25px;border-radius:9px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div>
<span style="flex:0 0 70px;text-align:right;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums">{'−∞' if v == 0 else f'{(v - 70) * 0.5:+.0f} dB'.replace('-', '−')}</span></div>"""
    corpo = f"""<div role="tablist" style="display:flex;gap:6px">{abas}</div>
<div style="flex:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-content:start">{linhas}</div>
<div style="display:flex;gap:16px;align-items:center;padding:12px 16px;border-radius:12px;border:1px solid {t['accent']};background:{t['panel']}"><span style="font-size:14px;font-weight:700;flex:0 0 150px">AUX 2 · Master</span><div style="position:relative;flex:1;height:36px"><div style="position:absolute;left:0;right:0;top:14px;height:8px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;top:0;width:50px;height:36px;left:68%;margin-left:-25px;border-radius:9px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div><span style="font-size:14px;font-weight:700">−1 dB</span></div>"""
    pagina(f"Novo_RetornosNotebook_{chave}.dc.html", "Novo · Retornos notebook", 1440, 900, moldura(t, "Retornos", "Retornos (AUX 1 a 8)", "O mix de cada retorno: quanto de cada canal vai para o monitor.", corpo, btn_silenciar(t)))


def eq_saida_notebook(chave):
    t = TEMAS[chave]
    abas = "".join(aba(t, x, x == "3").replace('padding:0 16px', 'padding:0 10px').replace('min-height:44px', 'flex:1;min-height:44px') for x in ["HP", "1", "2", "3", "4", "5", "6", "7", "LP"])
    graf = card(t, "EQ DO MASTER L/R", grade_eq(t, [(1, 10, 50), (2, 20, 50), (3, 35, 50), (4, 50, 50), (5, 63, 50), (6, 76, 50), (7, 88, 50)], 440) + f'<div style="display:flex;gap:6px">{abas}</div>', "flex:1")
    dir_ = f"""<div style="flex:0 0 380px;display:flex;flex-direction:column;gap:12px">{card(t, 'BANDA 3', slider(t, 'Frequência', '1000 Hz', 57) + slider(t, 'Ganho', '0,0 dB', 50) + slider(t, 'Q (largura)', '1,00', 10) + f'<div style="display:flex;gap:8px">{botao(t, "Tipo: sino", True)}{botao(t, "Prateleira")}</div>')}{card(t, 'GERAL', interruptor(t, 'EQ ativo', True) + botao(t, 'Zerar todos os ganhos', w='100%') + f'<span style="font-size:12px;color:{t["text2"]}">Filtros HP e LP nas pontas do gráfico.</span>')}</div>"""
    corpo = f'<div style="flex:1;display:flex;gap:14px;min-height:0">{graf}{dir_}</div>'
    pagina(f"Novo_EqSaidaNotebook_{chave}.dc.html", "Novo · EQ da saída", 1440, 900, moldura(t, "Mais", "EQ das saídas", "Equalizador de 7 bandas mais filtros HP e LP. Escolha a saída:", corpo, botao(t, 'Master L/R', True) + botao(t, 'AUX 1') + botao(t, 'AUX 2')))


def grupos_notebook(chave):
    t = TEMAS[chave]
    abas = "".join(aba(t, x, i == 0).replace('min-height:44px', 'flex:1;min-height:48px') for i, x in enumerate(["DCA", "Grupos de mute"]))
    dcas = "".join(botao(t, f"DCA {n}", n == 1) for n in range(1, 5))
    chs = "".join(
        f'<button aria-pressed="{str(i < 4).lower()}" style="min-height:48px;border-radius:10px;border:1px solid {t["accent"] if i < 4 else t["border"]};background:{t["accent"] if i < 4 else t["panel2"]};color:{t["on"] if i < 4 else t["text"]};font-size:13px;font-weight:700;padding:0 6px">{i + 1} · {CANAIS[i % 12][0]}</button>' for i in range(24))
    esq = card(t, "DCA 1 · VOZES", f"""<div style="display:flex;gap:16px;align-items:center"><div style="position:relative;width:90px;height:340px"><div style="position:absolute;left:41px;top:0;width:8px;height:340px;border-radius:4px;background:{t['track']}"></div><div style="position:absolute;left:4px;width:70px;height:44px;top:100px;border-radius:9px;background:{t['knob']};border:1px solid {t['bg']};box-sizing:border-box"></div></div><div style="display:flex;flex-direction:column;gap:10px;flex:1"><span style="font-size:26px;font-weight:700">−6,0 dB</span>{botao(t, 'Mutar grupo')}{botao(t, 'Solo do grupo')}</div></div>""", "flex:0 0 380px")
    dir_ = card(t, "CANAIS NESTE GRUPO (toque para incluir ou tirar)", f'<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px">{chs}</div><div style="display:flex;gap:8px">{botao(t, "Selecionar todos")}{botao(t, "Limpar")}</div>', "flex:1")
    corpo = f'<div role="tablist" style="display:flex;gap:8px">{abas}</div><div style="display:flex;gap:8px">{dcas}</div><div style="flex:1;display:flex;gap:14px;min-height:0">{esq}{dir_}</div>'
    pagina(f"Novo_GruposNotebook_{chave}.dc.html", "Novo · Grupos", 1440, 900, moldura(t, "Mais", "Grupos", "Um DCA move vários canais juntos com um fader só.", corpo, btn_silenciar(t)))


def sistema_notebook(chave):
    t = TEMAS[chave]
    def amostra(k, sel):
        c = TEMAS[k]
        return f"""<button aria-pressed="{str(sel).lower()}" style="flex:1;min-height:92px;border-radius:12px;border:{('2px solid ' + t['accent']) if sel else ('1px solid ' + t['border'])};background:{c['bg']};color:{c['text']};padding:10px;display:flex;flex-direction:column;gap:8px;align-items:flex-start"><span style="display:flex;gap:4px"><i style="width:22px;height:22px;border-radius:6px;background:{c['panel']};border:1px solid {c['border']}"></i><i style="width:22px;height:22px;border-radius:6px;background:{c['accent']}"></i><i style="width:22px;height:22px;border-radius:6px;background:{c['ok']}"></i><i style="width:22px;height:22px;border-radius:6px;background:{c['mute']}"></i></span><span style="font-size:14px;font-weight:700">{c['nome']}{' · padrão' if k == 'classico' else ''}</span></button>"""
    temas = card(t, "APARÊNCIA", f'<div style="display:flex;gap:10px">{"".join(amostra(k, k == chave) for k in TEMAS)}</div><span style="font-size:12px;color:{t["text2"]}">O tema muda só as cores. Os controles ficam no mesmo lugar.</span>')
    rede = card(t, "CONEXÃO COM A MESA", f"""<div style="display:flex;align-items:center;gap:10px"><span style="width:12px;height:12px;border-radius:50%;background:{t['ok']}"></span><span style="font-size:15px;font-weight:700">Mesa conectada · 192.168.1.1</span></div><span style="font-size:12px;color:{t['text2']}">Resposta em 12 ms · 4 de 15 aparelhos em uso</span><div style="display:flex;gap:8px">{botao(t, 'Procurar mesa')}{botao(t, 'Testar')}{botao(t, 'Trocar endereço')}</div>""")
    acesso = card(t, "ACESSO", f"""{interruptor(t, 'Permitir músicos por QR code', True, 'cada um vê só o seu retorno')}{interruptor(t, 'Modo Demonstração', False, 'treino sem a mesa')}<div style="display:flex;gap:8px">{botao(t, 'Perfis de acesso')}{botao(t, 'Aparelhos conectados')}{botao(t, 'Usuários')}</div>""")
    info = card(t, "SOBRE E AJUDA", f"""<div style="display:flex;justify-content:space-between;font-size:14px"><span>Firmware da mesa</span><b>26.09.03</b></div><div style="display:flex;justify-content:space-between;font-size:14px"><span>Painel</span><b>versão de desenvolvimento</b></div><div style="display:flex;gap:8px">{botao(t, 'Abrir Ajuda')}{botao(t, 'Copiar informações para suporte')}</div>""")
    corpo = f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-content:start">{temas.replace("<section", "<section data-x", 1)}{rede}{acesso}{info}</div>'
    corpo = corpo.replace("data-x", 'style="grid-column:1 / -1"', 1) if False else corpo
    pagina(f"Novo_SistemaNotebook_{chave}.dc.html", "Novo · Sistema", 1440, 900, moldura(t, "Mais", "Sistema", "Aparência, conexão, acesso e ajuda. Sem botões que não funcionam.", corpo))


def mixer_tablet(chave):
    t = TEMAS[chave]
    faixas = "".join(faixa(t, i, 0, 330, grande=True) for i in range(8))
    abas = "".join(aba(t, x, i == 0) for i, x in enumerate(["CH 1–8", "CH 9–16", "CH 17–24", "Efeitos", "Retornos", "DCA"]))
    corpo = f"""<div style="width:1024px;height:768px;box-sizing:border-box;background:{t['bg']};color:{t['text']};display:flex;flex-direction:column;overflow:hidden">
<header style="flex:0 0 60px;box-sizing:border-box;padding:0 16px;display:flex;align-items:center;gap:12px;border-bottom:1px solid {t['border']}"><span style="width:10px;height:10px;border-radius:50%;background:{t['ok']}"></span><div style="flex:1;display:flex;flex-direction:column"><span style="font-size:16px;font-weight:700">Mixer</span><span style="font-size:11px;color:{t['text2']}">Culto de domingo · 3 aparelhos</span></div>{btn_silenciar(t)}</header>
<div role="tablist" style="display:flex;gap:6px;padding:10px 16px 0">{abas}</div>
<main style="flex:1;display:flex;gap:6px;padding:10px 16px;min-height:0">{faixas}<div style="flex:0 0 100px;display:flex">{faixa_master(t, 330)}</div></main>
<nav style="flex:0 0 60px;display:flex;border-top:1px solid {t['border']};background:{t['nav']}">{"".join(f'<a href="#" style="flex:1;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;text-decoration:none;color:{t["accent"] if x == "Mixer" else t["text2"]}">{x}</a>' for x in ["Mixer", "Retornos", "Cenas", "Mídia", "Mais"])}</nav>
</div>"""
    pagina(f"Novo_MixerTablet_{chave}.dc.html", "Novo · Mixer tablet", 1024, 768, corpo)


if __name__ == "__main__":
    for fn in (canal_notebook, cenas_notebook, midia_notebook, retornos_notebook, eq_saida_notebook, grupos_notebook, sistema_notebook, mixer_tablet):
        fn("classico")
    sistema_notebook("palco")
    print("ok")
