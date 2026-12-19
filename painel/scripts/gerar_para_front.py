"""Gera, a partir do servidor, os arquivos que o front novo (painel/frontend) consome.

- openapi.json      : contrato da API (vira schema.d.ts com `npm run tipos`)
- perfis-padrao.json: permissões padrão de cada perfil (fonte da verdade: servidor/auth.py)
- ids-protocolo.json: IDs dos parâmetros da mesa usados pelas telas (fonte da verdade: servidor/protocolo.py)
- presets-fabrica.json: presets de fábrica e a conta em valores da mesa (fonte da verdade: servidor/presets_fabrica.py)

Uso (na raiz do projeto):  painel/.venv/Scripts/python.exe painel/scripts/gerar_para_front.py
Com --verificar, só confere se os arquivos estão em dia (usado pelo teste).
"""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ))

DESTINO = RAIZ / "painel" / "frontend" / "src" / "api" / "gerado"


def _json(dados) -> str:
    return json.dumps(dados, ensure_ascii=False, indent=2, sort_keys=True) + "\n"


def ids_protocolo() -> dict:
    """IDs que as telas usam, tirados do protocolo (listas indexadas por canal-1, aux-1, dca-1...)."""
    from painel.servidor import protocolo as P

    por_nome = {info.nome: pid for pid, info in P.PARAMETROS_PERMITIDOS.items()}

    def nome(padrao: str, n: int) -> int:
        return por_nome[padrao.format(n)]

    canais = range(1, P.TOTAL_CANAIS + 1)
    # Processamento do DIGI (gate, compressor, EQ, HP/LP): tipo -> [ID do L, ID do R]; as telas gravam os dois juntos.
    digi_proc: dict[str, list[int]] = {}
    for pid in sorted(P.PARAMETROS_PERMITIDOS):
        info = P.PARAMETROS_PERMITIDOS[pid]
        if info.canal == "digi" and info.tipo not in ("mute", "fader", "envio_main") and not info.tipo.startswith("envio_aux"):
            digi_proc.setdefault(info.tipo, []).append(pid)
    tipos_canal = (
        "fader", "mute", "pan", "ganho", "fase", "48v", "main_l", "main_r", "fx1", "fx2", "atraso", "solo",
        "gate", "gate_threshold", "gate_attack", "gate_decay", "gate_hold", "compressor", "comp_ratio", "comp_attack", "comp_release", "comp_threshold",
        "comp_ganho", "hp_freq", "lp_freq", "hp_modo", "lp_modo", "eq_bypass",
        "comp_detector", "gate_sidechain", "comp_sidechain", "solo2",
    )
    canal = {t: [P.obter_id(c, t) for c in canais] for t in tipos_canal}
    for k in range(1, P.NUM_AUX + 1):
        canal[f"aux{k}"] = [P.obter_id(c, f"aux{k}") for c in canais]
    for b in range(1, P.NUM_BANDAS_EQ_CANAL + 1):
        for campo in ("tipo", "freq", "ganho", "q"):
            canal[f"eq_{campo}_{b}"] = [P.obter_id_eq_canal(c, campo, b) for c in canais]
    geq_aux = []
    for k in range(1, P.NUM_AUX + 1):
        geq_aux.append(sorted(pid for pid, info in P.PARAMETROS_PERMITIDOS.items() if info.nome == f"AUX{k}_GEQ_GANHO"))
    bandas_master = range(1, P.NUM_BANDAS_EQ_MASTER + 1)
    bandas_geq = range(1, P.NUM_BANDAS_GEQ + 1)
    aux = range(1, P.NUM_AUX + 1)
    dcas = range(1, P.NUM_DCAS + 1)
    grupos = range(1, P.NUM_MUTE_GROUPS + 1)
    # PHONES (fonte do fone, firmware 1.0.3): para cada fonte, os IDs de solo que levam o bit 15 (1 = PRE, 0 = POST).
    phones = {
        "canais": [[canal["solo"][c], canal["solo2"][c]] for c in range(P.TOTAL_CANAIS)],
        "aux": [[nome("AUX{}_SOLO_A", k), nome("AUX{}_SOLO_B", k)] for k in range(1, P.NUM_AUX + 1)],
        "digi": [[P.IDS_SOLO_DIGI[0], P.IDS_SOLO_DIGI[3]]],
        "fx": [[P.IDS_SOLO_FX[0], P.IDS_SOLO_FX[1]], [P.IDS_SOLO_FX[2], P.IDS_SOLO_FX[3]]],
        "main": [[P.IDS_MASTER_SOLO[0]], [P.IDS_MASTER_SOLO[3]]],
    }
    return {
        "phones": phones,
        "geq_insert": {"canal": list(P.IDS_GEQ_INSERT_CANAL), "bancos": [list(b) for b in P.IDS_GEQ_INSERT_BANCOS]},
        "solo_global": {"modo": P.ID_MODO_SOLO, "limpar": P.ID_LIMPAR_SOLO},
        "canal": canal,
        # Roteamento: entrada[n-1] = ID do canal LÓGICO n (valor = físico); saida[n-1] = ID da saída FÍSICA n (valor = lógico).
        "roteamento": {
            "entrada": [P.BASE_ROTEAMENTO_ENTRADA + i for i in range(P.NUM_ROTEAMENTO_ENTRADAS)],
            "saida": [P.BASE_ROTEAMENTO_SAIDA + i for i in range(P.NUM_ROTEAMENTO_SAIDAS)],
            # USB (SYSTEM > RECORD): rec_in[n-1] = fonte gravada na trilha REC n; rec_out[n-1] = canal que recebe o retorno REC n.
            "rec_in": [P.BASE_REC_IN + i for i in range(P.NUM_REC)],
            "rec_out": [P.BASE_REC_OUT + i for i in range(P.NUM_REC)],
        },
        # Gerador de sinal (SIGNAL): destino[0..7] = AUX1..8, destino[8] = LEFT, destino[9] = RIGHT.
        "gerador": {
            "liga": P.ID_GERADOR_LIGA, "modo": P.ID_GERADOR_MODO, "freq": P.ID_GERADOR_FREQ, "volume": P.ID_GERADOR_VOLUME,
            "destino": [P.ID_GERADOR_DESTINO + i for i in range(10)],
            "freq_min": P.GERADOR_FREQ_MIN, "freq_max": P.GERADOR_FREQ_MAX, "volume_max": P.GERADOR_VOLUME_MAX,
        },
        "aux": {
            "master_fader": [nome("AUX{}_MASTER_FADER", k) for k in aux],
            "mute": [nome("AUX{}_MUTE", k) for k in aux],
            "solo": [nome("AUX{}_SOLO_A", k) for k in aux],
            "solo_b": [nome("AUX{}_SOLO_B", k) for k in aux],
            # Firmware 1.0.3: balance do envio de cada fonte (CH1..24, DIGI L e R) para cada par de AUX, e PAN do par.
            "balance": [[P.BASE_BALANCE_ENVIO_PAR + f * P.NUM_PARES_AUX + p for f in range(P.NUM_FONTES_BALANCE)] for p in range(P.NUM_PARES_AUX)],
            "pan_par": [P.BASE_PAN_PAR_AUX + p for p in range(P.NUM_PARES_AUX)],
            "fase": [nome("AUX{}_FASE", k) for k in aux],
            "modo_saida": [nome("AUX{}_MODO_SAIDA", k) for k in aux],
            "delay": [nome("AUX{}_DELAY", k) for k in aux],
            "comp_on": [nome("AUX{}_COMP_ON", k) for k in aux],
            "comp_ratio": [nome("AUX{}_COMP_RATIO", k) for k in aux],
            "comp_attack": [nome("AUX{}_COMP_ATTACK", k) for k in aux],
            "comp_release": [nome("AUX{}_COMP_RELEASE", k) for k in aux],
            "comp_threshold": [nome("AUX{}_COMP_THRESHOLD", k) for k in aux],
            "comp_ganho": [nome("AUX{}_COMP_GAIN", k) for k in aux],
            "geq_on": [nome("AUX{}_GEQ_ON", k) for k in aux],
            "geq": geq_aux,
            "hp": [nome("AUX{}_HP_FREQ", k) for k in aux],
            "lp": [nome("AUX{}_LP_FREQ", k) for k in aux],
            "hp_modo": [nome("AUX{}_HP_MODO", k) for k in aux],
            "lp_modo": [nome("AUX{}_LP_MODO", k) for k in aux],
            "peq_freq": [[nome(f"AUX{{}}_PEQ_FREQ_{b}", k) for b in bandas_master] for k in aux],
            "peq_ganho": [[nome(f"AUX{{}}_PEQ_GANHO_{b}", k) for b in bandas_master] for k in aux],
            "peq_q": [[nome(f"AUX{{}}_PEQ_Q_{b}", k) for b in bandas_master] for k in aux],
        },
        "hiz": {str(c): por_nome[f"CH{c}_HIZ"] for c in P.CANAIS_COM_HIZ},
        "origem": {str(c): pid for c, pid in P.ID_ORIGEM_CANAL.items()},
        "eq_master": {
            lado: {
                "bypass": P.obter_id_eq_master("bypass", lado=lado),
                "delay": P.obter_id_eq_master("delay", lado=lado),
                "hp": P.obter_id_eq_master("hp", lado=lado),
                "lp": P.obter_id_eq_master("lp", lado=lado),
                "hp_modo": P.obter_id_eq_master("hp_modo", lado=lado),
                "lp_modo": P.obter_id_eq_master("lp_modo", lado=lado),
                "freq": [P.obter_id_eq_master("freq", b, lado) for b in bandas_master],
                "ganho": [P.obter_id_eq_master("ganho", b, lado) for b in bandas_master],
                "q": [P.obter_id_eq_master("q", b, lado) for b in bandas_master],
            }
            for lado in ("l", "r")
        },
        "geq_master": {
            "on": [por_nome["GEQ_L_ON"], por_nome["GEQ_R_ON"]],
            "l": [por_nome[f"GEQ_L_B{b}"] for b in bandas_geq],
            "r": [por_nome[f"GEQ_R_B{b}"] for b in bandas_geq],
        },
        "comp_saida": {
            campo: [por_nome[f"MAINL_COMP_{campo.upper()}"], por_nome[f"MAINR_COMP_{campo.upper()}"]]
            for campo in ("on", "ratio", "attack", "release", "threshold", "gain")
        },
        "dca": {
            "liga": [P.obter_id_dca(k, "liga") for k in dcas],
            "fader": [P.obter_id_dca(k, "fader") for k in dcas],
            "mask_baixa": [P.obter_id_dca(k, "mask_low") for k in dcas],
            "mask_alta": [P.obter_id_dca(k, "mask_high") for k in dcas],
        },
        "mute_group": {
            "ativar": [P.obter_id_mute_group(k, "ativar") for k in grupos],
            "mask_baixa": [P.obter_id_mute_group(k, "mask_low") for k in grupos],
            "mask_alta": [P.obter_id_mute_group(k, "mask_high") for k in grupos],
            "mask_aux": [P.obter_id_mute_group(k, "mask_aux") for k in grupos],
        },
        "master": {
            "fader_l": P.ID_MASTER_FADER_L,
            "fader_r": P.ID_MASTER_FADER_R,
            "mute_l": P.ID_MASTER_MUTE_L,
            "mute_r": P.ID_MASTER_MUTE_R,
        },
        "digi": {
            "fader": [por_nome["DIGI_L_FADER"], por_nome["DIGI_R_FADER"]],
            "mute": [por_nome["DIGI_L_MUTE"], por_nome["DIGI_R_MUTE"]],
            "aux": [[por_nome[f"DIGI_{l}_AUX{k}"] for k in aux] for l in ("L", "R")],
            "main": [por_nome["DIGI_L_MAIN"], por_nome["DIGI_R_MAIN"]],
            "proc": digi_proc,
        },
        "media": {"modo": por_nome["MEDIA_MODO"]},
        "fx": {
            "fader": [nome("FX{}_FADER", n) for n in (1, 2)],
            "mute": [nome("FX{}_MUTE", n) for n in (1, 2)],
            "aux": [[por_nome[f"FX{n}_AUX{k}"] for k in aux] for n in (1, 2)],
            "tipo": [nome("FX{}_FX_TIPO", n) for n in (1, 2)],
            "p1": [nome("FX{}_FX_P1", n) for n in (1, 2)],
            "p2": [nome("FX{}_FX_P2", n) for n in (1, 2)],
            "peq_bypass": [nome("FX{}_PEQFX_BYPASS", n) for n in (1, 2)],
            "peq_hp": [nome("FX{}_PEQFX_HP", n) for n in (1, 2)],
            "peq_lp": [nome("FX{}_PEQFX_LP", n) for n in (1, 2)],
            "hp_modo": [nome("FX{}_HP_MODO", n) for n in (1, 2)],
            "lp_modo": [nome("FX{}_LP_MODO", n) for n in (1, 2)],
            "peq_freq": [[por_nome[f"FX{n}_PEQFX_FREQ_{b}"] for b in range(1, 5)] for n in (1, 2)],
            "peq_ganho": [[por_nome[f"FX{n}_PEQFX_GANHO_{b}"] for b in range(1, 5)] for n in (1, 2)],
            "peq_q": [[por_nome[f"FX{n}_PEQFX_Q_{b}"] for b in range(1, 5)] for n in (1, 2)],
        },
    }


def parametros_protocolo() -> dict:
    """Lista permitida de parâmetros (id -> [tipo, mínimo, máximo, somente_leitura, é_freq_eq_canal]).

    É o que o app direto (sem PC) usa para validar escritas, igual ao servidor.
    """
    from painel.servidor import protocolo as P

    return {
        str(pid): [i.tipo, i.min_val, i.max_val, 1 if i.somente_leitura else 0, 1 if pid in P.IDS_EQ_CANAL_FREQ else 0]
        for pid, i in sorted(P.PARAMETROS_PERMITIDOS.items())
    }


def vetores_protocolo() -> dict:
    """Quadros e validações calculados pelo Python: o TypeScript precisa dar exatamente os mesmos bytes."""
    from painel.servidor import protocolo as P

    quadros = []
    for pid, valor in [(P.obter_id(1, "fader"), 1200), (P.obter_id(24, "mute"), 0), (P.obter_id(5, "pan"), 100), (P.ID_MASTER_FADER_L, 1300)]:
        quadros.append({"tipo": "set", "id": pid, "valor": valor, "hex": P.quadro_set(pid, valor).hex()})
    ids_leitura = [P.obter_id(1, "fader"), P.obter_id(1, "ganho"), P.obter_id(1, "mute")]
    quadros.append({"tipo": "leitura", "ids": ids_leitura, "hex": P.quadro_leitura(ids_leitura).hex()})
    quadros.append({"tipo": "batimento", "hex": P.quadro_batimento().hex()})
    pares = [(P.obter_id(1, "fader"), 1200), (P.obter_id(1, "mute"), 1), (P.obter_id(2, "ganho"), 345)]
    quadros.append({"tipo": "mudanca", "pares": pares, "hex": P.quadro_mudanca(pares).hex()})
    quadros.append({"tipo": "resposta_leitura", "pares": pares, "hex": P.quadro_resposta_leitura(pares).hex()})

    validacoes = []
    vistos = set()
    for pid, info in sorted(P.PARAMETROS_PERMITIDOS.items()):
        chave = (info.tipo, info.min_val, info.max_val, info.somente_leitura, pid in P.IDS_EQ_CANAL_FREQ)
        if chave in vistos:
            continue
        vistos.add(chave)
        for valor in sorted({info.min_val, info.max_val, info.min_val - 1, info.max_val + 1, (info.min_val + info.max_val) // 2, 0, 1200, 2025, 6000, 0x8001, 0x8258, 0x8259}):
            if not 0 <= valor <= 0xFFFF:
                continue
            try:
                P.validar_parametro(pid, valor)
                ok = True
            except ValueError:
                ok = False
            validacoes.append([pid, valor, 1 if ok else 0])
    # Um ID que não existe nunca pode ser escrito.
    validacoes.append([0x7FFF, 0, 0])
    return {"quadros": quadros, "validacoes": validacoes}


def presets_fabrica() -> dict:
    """Presets de fábrica (fonte da verdade: servidor/presets_fabrica.py) para o app direto, que não tem servidor.

    `canal24` traz os pares (id, valor) que o servidor escreveria no canal 24: o teste do front confere que a
    conversão em TypeScript dá exatamente os mesmos números.
    """
    from painel.servidor.presets import para_parametros
    from painel.servidor.presets_fabrica import PRESETS_FABRICA

    return {
        "presets": [p.model_dump() for p in PRESETS_FABRICA],
        "canal24": {p.id: [[pid, valor] for pid, valor in para_parametros(24, p.ajustes)] for p in PRESETS_FABRICA},
    }


def conteudos() -> dict:
    from painel.servidor.api import app
    from painel.servidor.auth import PERMISSOES_PADRAO

    return {
        "openapi.json": _json(app.openapi()),
        "perfis-padrao.json": _json(PERMISSOES_PADRAO),
        "ids-protocolo.json": _json(ids_protocolo()),
        "parametros-protocolo.json": _json(parametros_protocolo()),
        "vetores-protocolo.json": _json(vetores_protocolo()),
        "presets-fabrica.json": _json(presets_fabrica()),
    }


def main() -> int:
    verificar = "--verificar" in sys.argv
    desatualizados = []
    for nome, texto in conteudos().items():
        caminho = DESTINO / nome
        atual = caminho.read_text(encoding="utf-8") if caminho.exists() else None
        if atual != texto:
            desatualizados.append(nome)
            if not verificar:
                DESTINO.mkdir(parents=True, exist_ok=True)
                caminho.write_text(texto, encoding="utf-8", newline="\n")
    if verificar:
        if desatualizados:
            print("Desatualizados:", ", ".join(desatualizados), "- rode: npm run gerar (em painel/frontend)")
            return 1
        print("Em dia.")
        return 0
    print("Gerados:", ", ".join(desatualizados) if desatualizados else "nada mudou")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
