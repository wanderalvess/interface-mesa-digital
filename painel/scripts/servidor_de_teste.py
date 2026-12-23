"""Servidor do painel ISOLADO para desenvolver e testar o front, sem tocar na mesa real.

Sobe o simulador da mesa (porta 18088) e o painel (porta 8010) com config, cenas, nomes e
usuários gravados numa pasta temporária. Login por PIN: 123456.

Uso (na raiz do projeto):  painel/.venv/Scripts/python.exe painel/scripts/servidor_de_teste.py
Front em desenvolvimento:  cd painel/frontend && npm run dev:teste   (proxy para a porta 8010)
"""
import asyncio
import json
import sys
import tempfile
import threading
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ))

PORTA_SIM = 18088
PORTA_WEB = 8010


def main() -> None:
    import uvicorn

    from painel.servidor import api as api_mod
    from painel.servidor import cenas as cenas_mod
    from painel.servidor.simulador import SimuladorMesa

    tmp = Path(tempfile.mkdtemp(prefix="painel-teste-"))
    cfg = tmp / "config.json"
    cfg.write_text(
        json.dumps(
            {
                "mesa": {"ip": "127.0.0.1", "porta": PORTA_SIM},
                "servidor_web": {"host": "127.0.0.1", "porta": PORTA_WEB},
                "pin": "123456",
            }
        ),
        encoding="utf-8",
    )
    api_mod.ARQ_CONFIG = cfg
    api_mod.ARQ_CANAIS = tmp / "canais.json"
    api_mod.gerenciador_auth.arq_config = cfg
    api_mod.gerenciador_auth.arq_usuarios = tmp / "usuarios.json"  # nada é gravado no arquivo real
    # Começa só com o administrador de teste (PIN 123456), sem os usuários de verdade que foram lidos ao importar.
    api_mod.gerenciador_auth.usuarios = {}
    api_mod.gerenciador_auth.carregar_usuarios()
    for u in api_mod.gerenciador_auth.usuarios.values():
        u.pop("provisorio", None)
    api_mod.gerenciador_monitor.arquivo = tmp / "monitor_sessoes.json"
    api_mod.gerenciador_monitor.musicos.clear()
    cenas_mod.ARQ_ESTADO_CENA_ATIVA = tmp / "cena_ativa.txt"
    api_mod.gerenciador_cenas.arquivo_protecao = tmp / "cenas_protegidas.json"
    (tmp / "cenas").mkdir()
    api_mod.gerenciador_cenas.dir_cenas = tmp / "cenas"
    api_mod.gerenciador_cenas.cena_ativa = None
    api_mod.gerenciador_presets.arquivo = tmp / "presets.json"
    api_mod.gerenciador_macros.arquivo = tmp / "macros.json"
    api_mod.gerenciador_auditoria.arquivo = tmp / "auditoria.json"
    api_mod.gerenciador_auditoria.limpar()

    def rodar_simulador() -> None:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        sim = SimuladorMesa(host="127.0.0.1", porta=PORTA_SIM, timeout_batimento=None)
        loop.run_until_complete(sim.iniciar())
        loop.run_forever()

    threading.Thread(target=rodar_simulador, daemon=True).start()
    print(f"[teste] pasta temporária: {tmp}")
    print(f"[teste] simulador em 127.0.0.1:{PORTA_SIM} | painel em http://127.0.0.1:{PORTA_WEB} | PIN 123456")
    uvicorn.run(api_mod.app, host="127.0.0.1", port=PORTA_WEB, log_level="warning")


if __name__ == "__main__":
    main()
