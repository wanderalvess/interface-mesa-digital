# Prompt para o Gemini / Antigravity — Complemento: compressor, bypass do EQ e correções

Faça DEPOIS do `PROMPT_GEMINI_CONTROLES.md`. Cole o texto abaixo no Antigravity (pasta `D:\Projeto\interface-mesa-digital`).

---

Complemento ao pedido anterior. Leia no `PROTOCOLO.md` a seção "SEGUNDA RODADA DE CONFIRMAÇÕES (2026-11-12)".

1. **CORRIJA o bypass do EQ da saída** (`0x0A03` / `0x0A70`): **0 = bypass LIGADO, 1 = EQ ativo** (confirmado lendo o botão na mesa). O código atual supõe o contrário (comentário "0 = ativo, 1 = bypass"). Ajuste o servidor, a tela, os rótulos ("EQ ativo" / "EQ desligado (bypass)") e os testes, e tire o `TODO-CONFIRMAR`.
2. **Compressor do canal** (IDs do canal 1 + `62*(n-1)`): attack `0x5F` (0,1 ms; 10..1000), release `0x60` (0,1 ms; 100..20000), **threshold `0x61`** (magnitude em 0,1 dB com bit 15 = sinal negativo: -20,0 dB = `0x80C8`; escreva com o sinal e limite -60..0 dB), ganho de saída `0x63` (0,1 dB, 1200 = 0 dB; limite -12..+12 dB). **Ratio: ID `0x5E` (NÃO `0x62`), CONFIRMADO: valor = N×100 para "1:N" (100 = 1:1, 2024 = 1:20.24); valores acima de 2024 aparecem como "Infinity" (máximo 6000). Mostre "1 : N" (N = valor/100, até 2 casas) ou "∞" quando valor > 2024. ESCRITA permitida: 100..2024 e 6000 (Infinity); recuse 2025..5999.** O ID `0x62` não está identificado: ignore. Chave liga/desliga já existe (`0x5D`, 1 = ligado). Mostre os valores na tela do canal e permita ajustar attack, release, threshold e ganho; o ratio também é editável (regra acima). Marque as faixas de escrita com `# TODO-CONFIRMAR` (a mesa pode ter limites diferentes).
3. **Threshold do gate: ID `0x43` (+ off), unidade 1 dB, valor = -threshold (80 = -80 dB, 40 = -40 dB), escrita 0..80** com `# TODO-CONFIRMAR` na faixa. Os outros parâmetros do gate (hold, attack, release) NÃO estão identificados.
4. **DCA e grupos de mute — IDs novos** (o código atual já tem as máscaras e o fader do DCA nos IDs absolutos certos: não mude): **liga/desliga do DCA** = `0x0BCB + 9*(k-1)` (0/1; provável 1 = ligado) e **ativar o grupo de mute** = `0x0BF1 + 5*(k-1)` (0/1; **1 = grupo ativo e os canais do grupo ficam mutados**). Inclua na lista permitida e leia na conexão. Ativar o grupo de mute exige confirmação ("Isto vai mutar os canais do grupo") e mostra quais canais estão no grupo; desativar não pede. **A mesa NÃO tem mute nem solo de DCA** (confirmado): não crie esses botões. O botão OFF/ON do DCA é o liga/desliga.
5. Testes: o novo sentido do bypass; a conversão do threshold com bit de sinal (ida e volta); limites do attack/release/ganho; ratio fora de 100..2024 e diferente de 6000 recusado; conversão do ratio nos pontos reais (100, 110, 200, 330, 1201, 1602, 2024, 6000).

Regras: as mesmas do pedido anterior (não tocar na mesa real, manter `conftest.py`, não alterar `PROTOCOLO.md`/`design/`/`ferramentas/`, todos os testes passando, o Claude revisa).
