"""Gera previews em GIF e Vídeo MP4 das interfaces da mesa digital AXIOS 24S.

Cria:
1. preview_desktop.gif: Demonstração das 5 telas principais do modo Desktop (1440x900).
2. preview_responsivo.gif: Comparação responsiva (Desktop, Tablet e Smartphone).
3. preview_mesa_digital.mp4: Vídeo completo Full HD (1920x1080) com transições suaves (crossfade),
   telas de abertura, terço inferior com explicações e encerramento.
"""

import os
import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import imageio
import imageio_ffmpeg

DIR_TELAS = Path(__file__).resolve().parent.parent / "docs" / "telas"
DIR_DOCS = Path(__file__).resolve().parent.parent / "docs"
DIR_ARTIFACT = Path(r"C:\Users\wande\.gemini\antigravity\brain\41f4c8fb-1763-4456-84c7-cc2f4bc8fdf0")

# Fontes do sistema Windows
FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_REGULAR = r"C:\Windows\Fonts\segoeui.ttf"
if not os.path.exists(FONT_BOLD):
    FONT_BOLD = r"C:\Windows\Fonts\arialbd.ttf"
if not os.path.exists(FONT_REGULAR):
    FONT_REGULAR = r"C:\Windows\Fonts\arial.ttf"

def get_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()

def criar_banner_hud(img, badge_text, titulo_text, sub_text, escala_fator=1.0):
    """Desenha um banner elegante no topo ou rodapé da imagem com informações da tela."""
    overlay = img.copy()
    draw = ImageDraw.Draw(overlay)
    
    w, h = img.size
    banner_h = int(64 * escala_fator)
    pad = int(12 * escala_fator)
    
    # Fundo do banner no rodapé
    y0 = h - banner_h
    draw.rectangle([0, y0, w, h], fill=(12, 16, 20))
    draw.line([0, y0, w, y0], fill=(34, 42, 51), width=max(1, int(2 * escala_fator)))
    
    # Badge (chip dourado)
    font_badge = get_font(FONT_BOLD, int(13 * escala_fator))
    font_titulo = get_font(FONT_BOLD, int(16 * escala_fator))
    font_sub = get_font(FONT_REGULAR, int(13 * escala_fator))
    
    # Desenhar badge
    bbox_b = font_badge.getbbox(badge_text)
    bw = (bbox_b[2] - bbox_b[0]) + int(16 * escala_fator)
    bh = int(26 * escala_fator)
    bx = pad + int(10 * escala_fator)
    by = y0 + (banner_h - bh) // 2
    
    draw.rounded_rectangle([bx, by, bx + bw, by + bh], radius=int(6 * escala_fator), fill=(245, 184, 61))
    draw.text((bx + int(8 * escala_fator), by + int(4 * escala_fator)), badge_text, fill=(15, 19, 24), font=font_badge)
    
    # Título
    tx = bx + bw + int(14 * escala_fator)
    ty = y0 + int(12 * escala_fator)
    draw.text((tx, ty), titulo_text, fill=(232, 236, 241), font=font_titulo)
    
    # Subtítulo
    sy = ty + int(22 * escala_fator)
    draw.text((tx, sy), sub_text, fill=(152, 162, 176), font=font_sub)
    
    return overlay

def gerar_gif_desktop():
    print("[1/3] Gerando preview_desktop.gif...")
    telas_desktop = [
        ("mixer_1440.png", "1 / 5 • MIXER", "Mixer Principal — 24 Canais Simultâneos", "Faders calibrados em dB, medidores VU reais com indicador de pico e botão Master L/R"),
        ("canal_1440.png", "2 / 5 • CANAL", "Detalhe Completo do Canal — 3 Colunas Sem Gaveta", "Volume & Pan, Equalizador Paramétrico de 5 Bandas, Gate, Compressor e Envios AUX"),
        ("eq_saida_1440.png", "3 / 5 • EQ SAÍDA", "Equalizador Master L/R — 7 Bandas Paramétricas", "Curva de resposta em tempo real, proteção contra estouro de volume e espelhamento L/R"),
        ("retornos_1440.png", "4 / 5 • RETORNOS", "Retornos de Palco — AUX 1 a AUX 8", "Envio independente dos 24 canais para cada caixa de retorno de fone/palco"),
        ("grupos_1440.png", "5 / 5 • GRUPOS", "Grupos DCA e Mute — Controle Rápido", "4 DCAs de volume coletivo e 4 Grupos de Mute com diálogo de confirmação seguro")
    ]
    
    frames = []
    # Redimensiona para 1280x800 para manter GIF leve e ultranítido
    target_w, target_h = 1280, 800
    
    for nome_arq, badge, tit, sub in telas_desktop:
        caminho = DIR_TELAS / nome_arq
        if not caminho.exists():
            print(f"Aviso: {nome_arq} não encontrado!")
            continue
        im = Image.open(caminho).convert("RGB")
        im_com_hud = criar_banner_hud(im, badge, tit, sub, escala_fator=1.0)
        im_redim = im_com_hud.resize((target_w, target_h), Image.Resampling.LANCZOS)
        frames.append(im_redim)
    
    if frames:
        caminho_gif = DIR_DOCS / "preview_desktop.gif"
        # 3.2 segundos por tela (3200ms)
        frames[0].save(
            caminho_gif,
            save_all=True,
            append_images=frames[1:],
            duration=3200,
            loop=0,
            optimize=True
        )
        print(f"-> Salvo: {caminho_gif} ({caminho_gif.stat().st_size // 1024} KB)")
        # Copia para o artifact
        shutil.copy2(caminho_gif, DIR_ARTIFACT / "preview_desktop.gif")

def gerar_gif_responsivo():
    print("[2/3] Gerando preview_responsivo.gif...")
    target_w, target_h = 1280, 800
    canvas_bg = (15, 19, 24)
    
    slides_info = [
        # (tipo, arqs, badge, tit, sub)
        ("desk", "mixer_1440.png", "DESKTOP • 1440px", "Mixer no Computador / Notebook", "24 canais em 2 linhas de 12 para visão ampla sem rolagem"),
        ("tablet", "mixer_1024.png", "TABLET • 1024px", "Mixer no Tablet Horizontal", "Navegação por abas superiores (1-8, 9-16, 17-24) e ajustes laterais do canal selecionado"),
        ("mobile", "mixer_390.png", "SMARTPHONE • 390px", "Mixer no Celular", "Barra de navegação inferior tátil, bancos de 8 faders largos e master fixo"),
        ("duo", ("mixer_1024.png", "mixer_390.png"), "MULTI-DISPOSITIVO", "Tablet & Smartphone Lado a Lado", "Interface 100% responsiva construída em CSS puro sem dependência externa"),
        ("desk_canal", "canal_1440.png", "DESKTOP • 1440px", "Tela do Canal no Notebook", "3 colunas com tudo visível simultaneamente: Volume, EQ, Dinâmica e Envios"),
        ("tablet_canal", "canal_1024.png", "TABLET • 1024px", "Tela do Canal no Tablet", "Layout em 2 colunas adaptado para toque ágil com dedos"),
        ("mobile_canal", "canal_390.png", "SMARTPHONE • 390px", "Tela do Canal no Celular", "Abas táteis de rápida alternância entre Entrada, Equalizador e Dinâmica")
    ]
    
    frames = []
    
    for item in slides_info:
        modo = item[0]
        badge = item[2]
        tit = item[3]
        sub = item[4]
        
        frame = Image.new("RGB", (target_w, target_h), canvas_bg)
        
        if modo == "desk" or modo == "desk_canal":
            arq = item[1]
            im = Image.open(DIR_TELAS / arq).convert("RGB")
            # escala para caber na área útil (deixando espaço pro banner de 64px)
            area_h = target_h - 64
            scale = min(target_w / im.width, area_h / im.height)
            nw, nh = int(im.width * scale), int(im.height * scale)
            im_s = im.resize((nw, nh), Image.Resampling.LANCZOS)
            x_pos = (target_w - nw) // 2
            y_pos = (area_h - nh) // 2
            frame.paste(im_s, (x_pos, y_pos))
            
        elif modo == "tablet" or modo == "tablet_canal":
            arq = item[1]
            im = Image.open(DIR_TELAS / arq).convert("RGB")
            area_h = target_h - 64
            scale = min((target_w - 60) / im.width, area_h / im.height)
            nw, nh = int(im.width * scale), int(im.height * scale)
            im_s = im.resize((nw, nh), Image.Resampling.LANCZOS)
            x_pos = (target_w - nw) // 2
            y_pos = (area_h - nh) // 2
            frame.paste(im_s, (x_pos, y_pos))
            
        elif modo == "mobile" or modo == "mobile_canal":
            arq = item[1]
            im = Image.open(DIR_TELAS / arq).convert("RGB")
            area_h = target_h - 64 - 20
            scale = area_h / im.height
            nw, nh = int(im.width * scale), int(im.height * scale)
            im_s = im.resize((nw, nh), Image.Resampling.LANCZOS)
            x_pos = (target_w - nw) // 2
            y_pos = 10
            # Adiciona moldura sutil de celular
            draw = ImageDraw.Draw(frame)
            draw.rounded_rectangle([x_pos - 8, y_pos - 8, x_pos + nw + 8, y_pos + nh + 8], radius=24, outline=(50, 60, 75), width=4)
            frame.paste(im_s, (x_pos, y_pos))
            
        elif modo == "duo":
            arq_tab, arq_mob = item[1]
            im_tab = Image.open(DIR_TELAS / arq_tab).convert("RGB")
            im_mob = Image.open(DIR_TELAS / arq_mob).convert("RGB")
            
            area_h = target_h - 64 - 30
            # Redimensiona proporcionalmente ambos
            s_tab = area_h / im_tab.height * 0.95
            nw_t, nh_t = int(im_tab.width * s_tab), int(im_tab.height * s_tab)
            im_t_s = im_tab.resize((nw_t, nh_t), Image.Resampling.LANCZOS)
            
            s_mob = area_h / im_mob.height * 0.95
            nw_m, nh_m = int(im_mob.width * s_mob), int(im_mob.height * s_mob)
            im_m_s = im_mob.resize((nw_m, nh_m), Image.Resampling.LANCZOS)
            
            espaco = 30
            largura_total = nw_t + espaco + nw_m
            x_inicio = (target_w - largura_total) // 2
            
            # Tablet
            frame.paste(im_t_s, (x_inicio, (area_h - nh_t) // 2 + 10))
            
            # Mobile
            mx = x_inicio + nw_t + espaco
            my = (area_h - nh_m) // 2 + 10
            draw = ImageDraw.Draw(frame)
            draw.rounded_rectangle([mx - 6, my - 6, mx + nw_m + 6, my + nh_m + 6], radius=20, outline=(50, 60, 75), width=3)
            frame.paste(im_m_s, (mx, my))
            
        frame_com_hud = criar_banner_hud(frame, badge, tit, sub, escala_fator=1.0)
        frames.append(frame_com_hud)
        
    if frames:
        caminho_gif = DIR_DOCS / "preview_responsivo.gif"
        frames[0].save(
            caminho_gif,
            save_all=True,
            append_images=frames[1:],
            duration=3000,
            loop=0,
            optimize=True
        )
        print(f"-> Salvo: {caminho_gif} ({caminho_gif.stat().st_size // 1024} KB)")
        shutil.copy2(caminho_gif, DIR_ARTIFACT / "preview_responsivo.gif")

def criar_slide_intro(w=1920, h=1080):
    """Cria slide de abertura moderno estilo broadcast / apresentação."""
    im = Image.new("RGB", (w, h), (15, 19, 24))
    draw = ImageDraw.Draw(im)
    
    # Grade suave no fundo
    for x in range(0, w, 60):
        draw.line([x, 0, x, h], fill=(21, 27, 34), width=1)
    for y in range(0, h, 60):
        draw.line([0, y, w, y], fill=(21, 27, 34), width=1)
        
    # Card central
    cw, ch = 1100, 520
    cx = (w - cw) // 2
    cy = (h - ch) // 2
    draw.rounded_rectangle([cx, cy, cx + cw, cy + ch], radius=24, fill=(21, 27, 34), outline=(34, 42, 51), width=2)
    
    # Linha dourada superior no card
    draw.rounded_rectangle([cx, cy, cx + cw, cy + 8], radius=4, fill=(245, 184, 61))
    
    font_topo = get_font(FONT_BOLD, 22)
    font_tit = get_font(FONT_BOLD, 54)
    font_sub = get_font(FONT_REGULAR, 26)
    font_tag = get_font(FONT_BOLD, 16)
    
    # Tag superior
    draw.text((cx + 60, cy + 50), "SISTEMA DE ÁUDIO • IGREJA", fill=(245, 184, 61), font=font_topo)
    
    # Título Principal
    draw.text((cx + 60, cy + 100), "Painel Digital AXIOS 24S", fill=(232, 236, 241), font=font_tit)
    
    # Subtítulo
    draw.text((cx + 60, cy + 185), "Preview Geral do Projeto: Interface Web SPA em Tempo Real", fill=(197, 205, 216), font=font_sub)
    draw.text((cx + 60, cy + 230), "Controle de 24 canais, equalizador paramétrico, dinâmica e retornos", fill=(152, 162, 176), font=get_font(FONT_REGULAR, 20))
    
    # Tags / Pílulas no rodapé do card
    tags = ["24 Canais Físicos", "EQ Paramétrico 5 Bandas", "Gate & Compressor", "8 Envios AUX", "4 DCAs & Mute", "100% Offline"]
    tx = cx + 60
    ty = cy + 320
    for tag in tags:
        bbox = font_tag.getbbox(tag)
        tw = (bbox[2] - bbox[0]) + 28
        th = 40
        draw.rounded_rectangle([tx, ty, tx + tw, ty + th], radius=10, fill=(30, 39, 49), outline=(43, 53, 64), width=1)
        draw.text((tx + 14, ty + 10), tag, fill=(232, 236, 241), font=font_tag)
        tx += tw + 14
        
    # Rodapé institucional
    draw.text((cx + 60, cy + 420), "• Desenvolvido com comunicação WebSocket direta e protocolo binário CRC-16", fill=(63, 207, 142), font=get_font(FONT_REGULAR, 17))
    draw.text((cx + 60, cy + 450), "• Compatível com computadores, notebooks, tablets e smartphones", fill=(152, 162, 176), font=get_font(FONT_REGULAR, 17))
    
    return im

def criar_slide_outro(w=1920, h=1080):
    """Cria slide de encerramento."""
    im = Image.new("RGB", (w, h), (15, 19, 24))
    draw = ImageDraw.Draw(im)
    
    cw, ch = 960, 440
    cx = (w - cw) // 2
    cy = (h - ch) // 2
    draw.rounded_rectangle([cx, cy, cx + cw, cy + ch], radius=24, fill=(21, 27, 34), outline=(34, 42, 51), width=2)
    draw.rounded_rectangle([cx, cy, cx + cw, cy + 8], radius=4, fill=(63, 207, 142))
    
    font_tit = get_font(FONT_BOLD, 46)
    font_sub = get_font(FONT_REGULAR, 24)
    font_dest = get_font(FONT_BOLD, 20)
    
    draw.text((cx + 60, cy + 60), "Status Atual do Projeto", fill=(232, 236, 241), font=font_tit)
    draw.text((cx + 60, cy + 130), "Todas as 18 telas desenhadas e interfaces principais implementadas.", fill=(197, 205, 216), font=font_sub)
    draw.text((cx + 60, cy + 175), "Conexão testada e aprovada com simulador e mesa física.", fill=(152, 162, 176), font=font_sub)
    
    draw.text((cx + 60, cy + 260), "✓ Interface responsiva pronta (Notebook, Tablet, Celular)", fill=(63, 207, 142), font=font_dest)
    draw.text((cx + 60, cy + 300), "✓ Medidores VU de alta precisão com retenção de pico", fill=(63, 207, 142), font=font_dest)
    draw.text((cx + 60, cy + 340), "✓ Rampa suave anti-estouro em cenas e travamento de segurança", fill=(63, 207, 142), font=font_dest)
    
    return im

def criar_frame_video(screenshot_path, badge, tit, sub, detalhe_bullets, w=1920, h=1080):
    """Monta um frame Full HD com a captura da tela e um lower-third profissional."""
    canvas = Image.new("RGB", (w, h), (15, 19, 24))
    draw = ImageDraw.Draw(canvas)
    
    # Carrega imagem da tela
    im = Image.open(screenshot_path).convert("RGB")
    
    # Área útil superior para a imagem (1920 x 890)
    area_w = 1920
    area_h = 890
    scale = min(area_w / im.width, area_h / im.height)
    nw, nh = int(im.width * scale), int(im.height * scale)
    im_s = im.resize((nw, nh), Image.Resampling.LANCZOS)
    
    ix = (area_w - nw) // 2
    iy = (area_h - nh) // 2
    canvas.paste(im_s, (ix, iy))
    
    # Borda sutil separadora
    draw.line([0, area_h, w, area_h], fill=(34, 42, 51), width=2)
    
    # Barra inferior (Lower Third) de 190 px (de 890 até 1080)
    draw.rectangle([0, area_h, w, h], fill=(12, 16, 20))
    
    # Badge
    font_badge = get_font(FONT_BOLD, 17)
    font_tit = get_font(FONT_BOLD, 26)
    font_sub = get_font(FONT_REGULAR, 18)
    font_bullet = get_font(FONT_REGULAR, 16)
    
    bbox_b = font_badge.getbbox(badge)
    bw = (bbox_b[2] - bbox_b[0]) + 24
    bh = 36
    bx = 40
    by = area_h + 20
    draw.rounded_rectangle([bx, by, bx + bw, by + bh], radius=8, fill=(245, 184, 61))
    draw.text((bx + 12, by + 7), badge, fill=(15, 19, 24), font=font_badge)
    
    # Título
    tx = bx + bw + 20
    ty = by + 2
    draw.text((tx, ty), tit, fill=(232, 236, 241), font=font_tit)
    
    # Subtítulo
    draw.text((bx, by + 46), sub, fill=(197, 205, 216), font=font_sub)
    
    # Bullets informativos à direita
    rx = 1100
    ry = area_h + 20
    for bullet in detalhe_bullets:
        draw.text((rx, ry), f"• {bullet}", fill=(152, 162, 176), font=font_bullet)
        ry += 24
        
    return canvas

def gerar_video_mp4():
    print("[3/3] Gerando preview_mesa_digital.mp4 em 1920x1080 (30 fps)...")
    caminho_mp4 = DIR_DOCS / "preview_mesa_digital.mp4"
    
    # Montagem das cenas
    cenas = []
    
    # Abertura
    cenas.append({
        "tipo": "custom",
        "frame": criar_slide_intro(),
        "duracao_seg": 3.5
    })
    
    # Cenas de conteúdo
    conteudos = [
        (
            "mixer_1440.png",
            "MÓDULO 1",
            "Mixer Principal (Desktop 1440px)",
            "Visualização completa de todos os 24 canais físicos em 2 linhas de 12",
            ["Faders verticais graduados em dB (+10 dB a -∞)", "Medidores de nível (VU) com indicador de pico e corte", "Master L/R estéreo com botão de emergência 'Silenciar tudo'"]
        ),
        (
            "canal_1440.png",
            "MÓDULO 2",
            "Faixa Detalhada do Canal (Sem Gaveta)",
            "Layout espaçado em 3 colunas dedicadas sem necessidade de rolagem",
            ["Coluna A: Fader grande, Ganho de entrada (0-63 dB), Pan, Fase e 48 V", "Coluna B: EQ Paramétrico 5 bandas, Gate de ruído e Compressor de canal", "Coluna C: Matriz de envios AUX 1 a 8, Master e DCA / Grupos de Mute"]
        ),
        (
            "eq_saida_1440.png",
            "MÓDULO 3",
            "Equalizador Master L/R das Saídas",
            "Curva paramétrica de 7 bandas com espelhamento estéreo bidirecional",
            ["Gráfico interativo dinâmico em SVG em tempo real", "Proteção de volume com aviso permanente 'Mexa com volume baixo'", "Bypass instantâneo e botão de zeramento rápido de ganhos"]
        ),
        (
            "retornos_1440.png",
            "MÓDULO 4",
            "Retornos de Palco (AUX 1 a 8)",
            "Mixagem personalizada para cada caixa e fone de retorno",
            ["Abas de alternância rápida entre os 8 auxiliares homologados", "Sliders horizontais em porcentagem para cada um dos 24 canais", "Volume master individual por via de retorno de monitoramento"]
        ),
        (
            "grupos_1440.png",
            "MÓDULO 5",
            "Grupos DCA e Grupos de Mute",
            "Agrupamento de instrumentos e vozes para operação simplificada",
            ["4 Grupos DCA com fader de controle de volume coletivo", "4 Grupos de Mute com confirmação contra silenciamento acidental", "Associação rápida de canais com sincronização em tempo real"]
        ),
        (
            "mixer_1024.png",
            "MÓDULO 6",
            "Modo Tablet (1024x768)",
            "Otimizado para controle sem fio próximo ao altar ou bancada",
            ["Bancos táteis 1-8, 9-16, 17-24 com faders largos para os dedos", "Painel lateral rápido do canal selecionado com ganho e pan", "Acesso direto à ajuda offline e conexão da mesa"]
        ),
        (
            "mixer_390.png",
            "MÓDULO 7",
            "Modo Smartphone (390x844)",
            "Controle de bolso para músicos e operadores móveis",
            ["Navegação por barra inferior com ícones de fácil alcance", "Faders verticais amplos e proteção contra toques indesejados", "Funcionamento 100% autônomo e offline pelo navegador"]
        )
    ]
    
    for arq, badge, tit, sub, bullets in conteudos:
        p = DIR_TELAS / arq
        if p.exists():
            cenas.append({
                "tipo": "custom",
                "frame": criar_frame_video(p, badge, tit, sub, bullets),
                "duracao_seg": 4.0
            })
            
    # Encerramento
    cenas.append({
        "tipo": "custom",
        "frame": criar_slide_outro(),
        "duracao_seg": 3.5
    })
    
    # Renderização de vídeo via imageio-ffmpeg
    fps = 30
    crossfade_frames = 15  # 0.5s de transição suave
    
    writer = imageio.get_writer(
        str(caminho_mp4),
        fps=fps,
        codec="libx264",
        pixelformat="yuv420p",
        quality=8,  # Alta qualidade
        ffmpeg_params=["-preset", "fast"]
    )
    
    total_cenas = len(cenas)
    for i, c in enumerate(cenas):
        frame_atual = c["frame"]
        n_estatico = int(c["duracao_seg"] * fps)
        
        # Se houver próxima cena, reserva os últimos frames para crossfade
        if i < total_cenas - 1:
            frame_proximo = cenas[i + 1]["frame"]
            n_puro = n_estatico - crossfade_frames
            arr_atual = np.array(frame_atual)
            for _ in range(max(1, n_puro)):
                writer.append_data(arr_atual)
            for k in range(crossfade_frames):
                alpha = k / float(crossfade_frames)
                blended = Image.blend(frame_atual, frame_proximo, alpha)
                writer.append_data(np.array(blended))
        else:
            arr_atual = np.array(frame_atual)
            for _ in range(n_estatico):
                writer.append_data(arr_atual)
                
    writer.close()
    print(f"-> Vídeo MP4 gerado: {caminho_mp4} ({caminho_mp4.stat().st_size // 1024} KB)")
    shutil.copy2(caminho_mp4, DIR_ARTIFACT / "preview_mesa_digital.mp4")

if __name__ == "__main__":
    gerar_gif_desktop()
    gerar_gif_responsivo()
    gerar_video_mp4()
    print("\nTodos os previews foram gerados e salvos com sucesso!")
