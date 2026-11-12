"""Compara duas fotos da varredura e mostra o que mudou.

Uso:  python diff_varreduras.py FOTO_A FOTO_B [--tudo]
Ex.:  python diff_varreduras.py base fase_ligada

Por padrao ignora os IDs de medidores (0x0001..0x0030 e 0x0C6A..0x0C77), que mudam sozinhos.
Use --tudo para mostrar tambem esses.
"""
import json
import os
import sys

args = sys.argv[1:]
nomes = [a for a in args if not a.startswith("--")]
if len(nomes) != 2:
    print(__doc__)
    sys.exit(1)
PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "varreduras")


def carrega(nome):
    with open(os.path.join(PASTA, f"{nome}.json"), encoding="utf-8") as f:
        return json.load(f)["ids"]


def medidor(i):
    return 0x0001 <= i <= 0x0030 or 0x0C6A <= i <= 0x0C77


a, b = carrega(nomes[0]), carrega(nomes[1])
mudou = []
for k in sorted(set(a) | set(b)):
    i = int(k, 16)
    if "--tudo" not in args and medidor(i):
        continue
    va, vb = a.get(k), b.get(k)
    if va != vb:
        mudou.append((i, va, vb))
print(f"{nomes[0]} -> {nomes[1]}: {len(mudou)} IDs mudaram")
for i, va, vb in mudou:
    sa = "-" if va is None else f"{va} (0x{va:04x})"
    sb = "-" if vb is None else f"{vb} (0x{vb:04x})"
    print(f"  0x{i:04x}: {sa}  ->  {sb}")
