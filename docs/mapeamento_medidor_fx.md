# Medidor dos retornos FX1 / FX2 (mapeado em 2026-12-14)

## Resultado
| Retorno | ID do medidor | Bytes |
|---|---|---|
| **FX1** | **0x0029** | baixo e alto iguais nos testes (provavelmente L e R do retorno) |
| **FX2** | **0x002A** | idem |

Mesma escala dos demais medidores: 181 = sem sinal, dB ≈ byte − 252, leitura em picos (usar o MÁXIMO por ID).
Os IDs 0x0F..0x28 são os blocos "espelho" dos canais; 0x29/0x2A ficam logo depois, antes dos AUX (0x2B..0x2E).

## Prova do teste (música no DIGI, medidor do DIGI 0x0E = 241..243, mesa sem caixas ligadas)
Envios usados (layout do DIGI igual ao dos canais, ainda não confirmado no app): DIGI L/R → FX1 = 0x0629/0x0667, → FX2 = 0x062A/0x0668. Valores originais: todos 0. Faders dos retornos FX (0x0B53/0x0B80) originais 0. Máximo por ID em janelas de 3 s:

| Condição | 0x29 (FX1) | 0x2A (FX2) |
|---|---|---|
| todos os envios em 0 | 181 | 181 |
| só envios FX1 = 1200 (0 dB) | **255** | 181 |
| FX1 volta a 0 | 181 | 181 |
| só envios FX2 = 1200 | 181 | **254/255** |
| FX2 volta a 0 | 181 | 252 (cauda do efeito, decai) |
| FX1 = 600 (≈ −60 dB) | **199** (≈ −53 dB) | 181 |
| FX1 volta a 0 | 181 | 181 |

Primeiro teste (envios FX1+FX2 juntos): 0x29 e 0x2A foram de 181 para 255; nenhum outro ID de 0x01..0x40 reagiu de forma consistente (0x33 e 0x40 oscilam sozinhos, não são medidores de áudio).
O medidor reage mesmo com o fader do retorno FX em 0, então é **pré-fader do retorno** (mede a saída do efeito, não o que vai ao mix). Subir o fader do retorno (1000) não mudou 0x29/0x2A.

## Cuidados / confiança
- Confiança: **alta** para a atribuição (FX1 = 0x29, FX2 = 0x2A: efeito isolado, reproduzido, e a escala acompanha o envio de forma coerente).
- Ainda não confirmado: se o byte baixo/alto é L/R (nos testes sempre iguais) e se o 255 é saturação do efeito (envio 0 dB gera nível maior que o do DIGI, reverb/delay somam ganho).
- Tudo restaurado e conferido por leitura (envios do DIGI e faders FX voltaram a 0). Nenhum código do painel foi alterado.
