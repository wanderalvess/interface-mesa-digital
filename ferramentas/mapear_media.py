"""Mapeamento e monitoramento da aba MEDIA (Player USB, Gravador, Bluetooth, Coax).

Uso:
  python mapear_media.py                  # Modo guiado passo a passo
  python mapear_media.py --livre          # Modo espião contínuo (imprime tudo que mexer)
  python mapear_media.py [ip] [--livre]   # IP personalizado (padrão: 192.168.1.1)

Como funciona:
  1. Conecta ao WebSocket da mesa (porta 8088) e mantém batimento ativo (0x06).
  2. Filtra ruído de medidores (0x71) e heartbeats (0x06 periódicos).
  3. No modo livre: exibe em tempo real cada comando TX/RX, com decodificação de tipo, ID e valor.
  4. No modo guiado: pede uma ação por vez, escuta por alguns segundos e salva o resultado
     estruturado em ferramentas/mapa_media.json.
"""

import asyncio
import json
import os
import sys
import time
import websockets

args = list(sys.argv[1:])
IP = next((a for a in args if a[:1].isdigit() and "." in a), "192.168.1.1")
LIVRE = "--livre" in args
HB = bytes.fromhex("800706000000007f13")
ARQ_JSON = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mapa_media.json")
ARQ_LOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "captura_media.log")

PASSOS = [
    ("aba_media", "Abrir aba MEDIA / Player",
     "No app original ou tela da mesa, prepare-se para tocar na aba MEDIA.",
     "Toque na aba MEDIA."),
    ("usb_play", "Player USB -> Play (Tocar)",
     "Certifique-se de que a aba do Player USB está aberta (se tiver pendrive inserido).",
     "Toque no botão PLAY (reproduzir)."),
    ("usb_pause", "Player USB -> Pause (Pausar)",
     "Com a música tocando no Player USB.",
     "Toque no botão PAUSE (pausar)."),
    ("usb_prev", "Player USB -> Faixa Anterior",
     "Na tela do Player USB.",
     "Toque no botão de faixa anterior (|<<)."),
    ("usb_next", "Player USB -> Próxima Faixa",
     "Na tela do Player USB.",
     "Toque no botão de próxima faixa (>>|)."),
    ("usb_loop", "Player USB -> Modo Repetição (Loop / Repeat)",
     "Na tela do Player USB.",
     "Toque no botão de REPETIÇÃO (alternar entre repeat all / repeat one / off)."),
    ("usb_refresh", "Player USB -> Atualizar lista",
     "Na tela do Player USB.",
     "Toque no botão de ATUALIZAR / REFRESH."),
    ("usb_subir_pasta", "Player USB -> Subir pasta (Leave folder)",
     "Na lista de arquivos do pendrive.",
     "Toque no botão de subir pasta ou voltar nível."),
    ("usb_pageup", "Player USB -> Página Acima (Page Up)",
     "Na lista de arquivos.",
     "Toque em Page Up."),
    ("usb_pagedown", "Player USB -> Página Abaixo (Page Down)",
     "Na lista de arquivos.",
     "Toque em Page Down."),
    ("gravador_aba", "Gravador -> Abrir aba ou tela de gravação",
     "No app original, localize a opção de Gravação / Recorder.",
     "Abra a tela de gravação."),
    ("gravador_rec_start", "Gravador -> Iniciar Gravação",
     "Na tela do gravador.",
     "Toque no botão GRAVAR (iniciar gravação REC)."),
    ("gravador_rec_stop", "Gravador -> Parar Gravação",
     "Na tela do gravador.",
     "Toque no botão PARAR (stop gravação)."),
    ("modo_bluetooth", "Modo Bluetooth -> Selecionar entrada Bluetooth",
     "Na aba MEDIA, procure a seleção de Bluetooth.",
     "Selecione a fonte Bluetooth."),
    ("modo_coax", "Modo Coaxial -> Selecionar entrada Coaxial",
     "Na aba MEDIA, procure a seleção Coax / SPDIF.",
     "Selecione a fonte Coaxial.")
]


def crc(d: bytes) -> int:
    c = 0xFFFF
    for b in d:
        c ^= b
        for _ in range(8):
            c = (c >> 1) ^ 0xA001 if c & 1 else c >> 1
    return c


def decodificar_quadro(b: bytes) -> str:
    """Decodifica um quadro binário do protocolo AXIOS."""
    if len(b) < 5 or b[0] != 0x80:
        return f"Raw: {b.hex()}"
    tipo = b[2]
    tam = b[1]
    corpo = b[3:-2] if len(b) >= 5 else b[3:]
    
    if tipo == 0x25:  # Mudança / eco de parâmetro
        pares = []
        for i in range(0, len(corpo) - 3, 4):
            pid = int.from_bytes(corpo[i:i+2], "big")
            val = int.from_bytes(corpo[i+2:i+4], "big")
            pares.append(f"ID=0x{pid:04X} ({pid}) -> Valor={val} (0x{val:04X})")
        return f"[Tipo 0x25 PARÂMETRO] " + " | ".join(pares)
    elif tipo == 0x03:
        if len(corpo) >= 4:
            pid = int.from_bytes(corpo[0:2], "big")
            val = int.from_bytes(corpo[2:4], "big")
            return f"[Tipo 0x03 ESCRITA] ID=0x{pid:04X} ({pid}) -> Valor={val} (0x{val:04X})"
        return f"[Tipo 0x03 ESCRITA] dados={corpo.hex()}"
    elif tipo == 0x06:
        return f"[Tipo 0x06 CONSULTA/HB] dados={corpo.hex()}"
    elif tipo == 0x71:
        return f"[Tipo 0x71 METERS]"
    else:
        # Texto ou outro tipo desconhecido
        texto_ascii = ""
        try:
            texto_ascii = corpo.decode("latin1")
            texto_ascii = "".join(c if 32 <= ord(c) <= 126 else "." for c in texto_ascii)
        except Exception:
            pass
        return f"[Tipo 0x{tipo:02X} DESCONHECIDO] len={tam} hex={corpo.hex()} ascii='{texto_ascii}'"


async def batimento(ws):
    while True:
        try:
            await ws.send(HB)
            await asyncio.sleep(1.0)
        except asyncio.CancelledError:
            break
        except Exception:
            break


async def modo_livre(ws, log_f):
    print("=" * 70)
    print(" MODO LIVRE (SNIFFER EM TEMPO REAL) - MESA CONECTADA")
    print(f" Endereço: {IP}:8088")
    print(" Mexa em qualquer botão ou função na tela da mesa ou no app original.")
    print(" Pressione Ctrl+C para encerrar a qualquer momento.")
    print("=" * 70)
    t0 = time.time()
    while True:
        try:
            msg = await ws.recv()
            if not isinstance(msg, bytes):
                msg = msg.encode()
            # Ignora ruído periódico da mesa
            if len(msg) > 2 and msg[2] in (0x71, 0x06):
                continue
            if msg == bytes.fromhex("8007250c750001f205"):
                continue
            delta = time.time() - t0
            dec = decodificar_quadro(msg)
            linha = f"[{delta:7.2f}s] {msg.hex()}  -->  {dec}"
            print(linha)
            log_f.write(linha + "\n")
            log_f.flush()
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"Erro na recepção: {e}")
            break


async def modo_guiado(ws, log_f):
    print("=" * 70)
    print(" MAPEAMENTO GUIADO - ABA MEDIA")
    print(f" Endereço da mesa: {IP}:8088")
    print(" Para cada passo:")
    print(" 1. Leia as instruções e prepare o app/mesa.")
    print(" 2. Pressione ENTER para iniciar a captura.")
    print(" 3. Realize a ação indicada assim que aparecer '>>> AGORA!'.")
    print("=" * 70)
    
    resultados = {}
    if os.path.exists(ARQ_JSON):
        try:
            with open(ARQ_JSON, "r", encoding="utf-8") as f:
                resultados = json.load(f)
        except Exception:
            pass
            
    for idx, (chave, titulo, preparo, acao) in enumerate(PASSOS, 1):
        print(f"\n[{idx}/{len(PASSOS)}] {titulo}")
        print(f"  Preparo: {preparo}")
        print(f"  Ação   : {acao}")
        
        loop = asyncio.get_running_loop()
        resp = await loop.run_in_executor(None, input, "  Pressione [ENTER] quando estiver pronto (ou 'p' para pular, 's' para salvar e sair): ")
        if resp.strip().lower() == "s":
            break
        if resp.strip().lower() == "p":
            print("  -> Passo pulado.")
            continue
            
        print("  >>> AGORA! Faça a ação... (escutando por 6 segundos)")
        capturados = []
        t_fim = time.time() + 6.0
        
        while time.time() < t_fim:
            restante = t_fim - time.time()
            if restante <= 0:
                break
            try:
                msg = await asyncio.wait_for(ws.recv(), timeout=min(0.5, restante))
                if not isinstance(msg, bytes):
                    msg = msg.encode()
                if len(msg) > 2 and msg[2] in (0x71, 0x06):
                    continue
                if msg == bytes.fromhex("8007250c750001f205"):
                    continue
                capturados.append(msg)
                print(f"    Capturado: {msg.hex()} ({decodificar_quadro(msg)})")
            except asyncio.TimeoutError:
                continue
                
        if not capturados:
            print("  Nenhum quadro detectado para esta ação.")
            resultados[chave] = {
                "titulo": titulo,
                "status": "sem_resposta",
                "timestamp": time.time()
            }
        else:
            print(f"  -> Total de quadros capturados: {len(capturados)}")
            resultados[chave] = {
                "titulo": titulo,
                "status": "capturado",
                "quadros_hex": [c.hex() for c in capturados],
                "decodificados": [decodificar_quadro(c) for c in capturados],
                "timestamp": time.time()
            }
            
        # Salva incrementalmente
        with open(ARQ_JSON, "w", encoding="utf-8") as f:
            json.dump(resultados, f, indent=2, ensure_ascii=False)
            
    print("\n" + "=" * 70)
    print(f"Mapeamento concluído! Resultados salvos em: {ARQ_JSON}")
    print("=" * 70)


async def main():
    print(f"Tentando conectar a ws://{IP}:8088/ ...")
    with open(ARQ_LOG, "a", encoding="utf-8") as log_f:
        log_f.write(f"\n--- Sessão iniciada em {time.strftime('%Y-%m-%d %H:%M:%S')} ---\n")
        try:
            async with websockets.connect(f"ws://{IP}:8088/", max_size=None, ping_interval=None) as ws:
                print("Conexão estabelecida com sucesso!")
                hb_task = asyncio.create_task(batimento(ws))
                try:
                    if LIVRE:
                        await modo_livre(ws, log_f)
                    else:
                        await modo_guiado(ws, log_f)
                finally:
                    hb_task.cancel()
        except Exception as e:
            print(f"Erro de conexão com a mesa: {e}")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nPrograma encerrado pelo operador.")
