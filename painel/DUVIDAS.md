# Suposições que o código ainda faz

Atualizado em 2026-11-27. Este arquivo tinha o registro das dúvidas do começo do projeto (mute, solo, fader em dB, estado completo ao conectar, canais 3 a 23…). **Tudo isso foi confirmado na mesa real** e está no `../PROTOCOLO.md`, que é a fonte da verdade. O texto antigo continua no histórico do git.

Agora ele lista só o que o código **ainda supõe**, com o marcador `# TODO-CONFIRMAR` em `servidor/protocolo.py`. Como confirmar: `../docs/TESTE_PENDENCIAS_PROTOCOLO.md`. Visão geral do que falta: `../docs/O_QUE_FALTA.md`.

| Suposição | Onde | O que o painel faz hoje |
|---|---|---|
| Faixa do threshold do gate: 0 a 80 (valor = −dB) | `GATE_THRESHOLD_MIN/MAX` | Só escreve dentro dessa faixa. Confirmar se a mesa aceita abaixo de −80 dB |
| Faixas do compressor do canal: attack 1 a 100 ms, release 10 a 2000 ms, threshold −60 a 0 dB, ganho ±12 dB | `COMP_*` | Conservadoras. Os valores pontuais já foram confirmados (ex.: 30 ms = 299; −20 dB = `0x80C8`; +6 dB = 1260); falta o limite real da mesa |
| Faixa do Q do EQ do canal: 0,10 a 10,00 | `EQ_CANAL_Q_MIN/MAX` | Conservadora |
| Faixa do GEQ: ±12 dB (380 a 620; centro 500) | `GEQ_GANHO_MIN/MAX` | Conservadora. O centro 500 está confirmado; o limite não |
| Ordem esquerda/direita do DIGI nos medidores | `extrair_bytes_digi` | Supõe byte alto = esquerdo. Nas capturas os dois lados eram iguais |
| IDs de solo do Master | `IDS_MASTER_SOLO` | Mapeados por captura; semântica de cada um do par não confirmada |
| Medidores acima de cerca de −11 dB | `medidores`, `PROTOCOLO.md` | dB ≈ byte − 252 confirmado só até aproximadamente −11 dB |
| Compressor da saída (MAIN): threshold, attack, release e ganho | `ID_COMP_SAIDA_*` | IDs deduzidos do bloco do canal e **só leitura**. O ON e o ratio estão confirmados |
| Atraso da saída (`0x09F9`) | `ID_MASTER_EQ_*_DELAY` | Só leitura; unidade e máximo não confirmados |

Perguntas de outra natureza (fotos e medidas da igreja, microfone de medição, ligação das caixas passivas, faixa dos microfones sem fio) estão em `../docs/BRIEFING_PROJETO_SOM_IGREJA.md`, seção 9.
