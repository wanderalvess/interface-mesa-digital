# Mapa de áudio USB e entradas da mesa

Estado em 2026-12-06. Tudo que está aqui foi tirado do `PROTOCOLO.md`, dos mapas em `ferramentas/` e do `CHANGELOG.md`. Nada foi testado com a mesa conectada nesta data.

Legenda: **Confirmado** = medido na mesa real. **Candidato** = achado na varredura de IDs, ainda sem confirmar. **Pendente** = não mapeado.

## 1. Entradas de áudio (analógicas e digitais)

| Item | Estado | Fonte | Detalhe |
|---|---|---|---|
| Canal 1, botão INPUT / REC1 PLAY | Confirmado | PROTOCOLO.md linha 258; `ferramentas/mapa_ids.json` (`input_sel_ch1`) | ID `0x0B1F`. 1 = entrada analógica (INPUT); 0 = retorno USB (REC1 PLAY). |
| Canal 2, botão INPUT / REC2 PLAY | Confirmado | mesma fonte (`input_sel_ch2`) | ID `0x0B20`. Mesma regra do canal 1. |
| Canais 3 a 24 | Pendente | — | Só CH1 e CH2 têm esse botão. |
| Cadeia de entrada do CH1 (INPUT → REC1 IN → MIC/LINE 1 → GAIN) | Pendente | PROTOCOLO.md linhas 231 e 241 | A tela mostra a cadeia, mas os IDs não estão mapeados. |
| Hi-Z do canal 1 | Confirmado | PROTOCOLO.md linha 231 | ID `0x0040`. 1 = ligado. |
| Ganho de entrada (GAIN) | Pendente de confirmação | PROTOCOLO.md (cadeia do CH1) | Ainda não é certo qual ID controla o ganho do CH1. |

## 2. Roteamento de entrada e saída do SYSTEM

Tudo em **candidato**, achado na varredura `ferramentas/varreduras/base.json`. Os valores estão em "identidade" (1, 2, 3…), o que é compatível com o roteamento padrão, mas não confirma o que cada ID faz.

| Faixa de IDs | Quantidade | Provável função | Estado |
|---|---|---|---|
| `0x0B2F`..`0x0B48` | 26 | SYSTEM > INPUT (CH1..CH24 + DIGI L/R) | Candidato |
| `0x0B49`..`0x0B52` | 10 | SYSTEM > OUTPUT (AUX1..AUX8 + MAIN L/R) | Candidato |
| `0x0ADF`..`0x0AEE` | 16 | Placa de som USB, entradas | Candidato |
| `0x0AEF`..`0x0AFE` | 16 | Placa de som USB, saídas | Candidato |

**Cuidado:** mexer no mapeamento de INPUT ou OUTPUT muda o roteamento da mesa, e a única volta conhecida é o RESET, que escreve muita coisa (PROTOCOLO.md linha 283). Não escreva nesses IDs sem roteiro guiado.

Para confirmar, o roteiro é `ferramentas/confirmar_guiado.py --grupo roteamento`, que pede a palavra SIM antes de cada passo. Exige a mesa conectada.

## 3. Aba MEDIA (Player USB, gravador, Bluetooth, coaxial)

| Item | Estado | Fonte |
|---|---|---|
| Ações do Player USB (tocar, pausar, faixa anterior/próxima, loop, atualizar lista, subir pasta, página acima/abaixo) | Mapeadas, IDs a conferir | `ferramentas/mapear_media.py` e `ferramentas/mapa_media.json` |
| Gravador (abrir aba, iniciar e parar gravação) | Mapeadas, IDs a conferir | mesma fonte |
| Modo Bluetooth e modo Coaxial | Mapeados, IDs a conferir | mesma fonte |
| Fader da faixa **DIGI · Mídia** (Player USB, Bluetooth e Coaxial entram por ela) | Confirmado | CHANGELOG.md linha 176, "testado na mesa real" |
| Controles de mídia (player e gravador) | Não calibrados na mesa real | CHANGELOG.md linha 241 |

## 4. Medidores de nível

| Item | Estado | Fonte |
|---|---|---|
| Medidor de entrada (bloco A, IDs `0x02`..`0x0E`) | Confirmado como medidor de entrada | PROTOCOLO.md linhas 97 a 102 |
| Escala dos medidores (byte − 252 ≈ dB, de −30 a −11 dB) | Calibrado só nessa faixa | PROTOCOLO.md linhas 252 e 254 |
| Acima de −11 dB | Extrapolado, sem calibração | PROTOCOLO.md linha 254 |
| DIGI esquerdo e direito (`0x000E`) | Confirmado: byte baixo = esquerdo, byte alto = direito | PROTOCOLO.md linha 315 |

**Limite para o RTA:** os medidores dão só um nível por canal, não o espectro por frequência. Para o RTA, o áudio precisa chegar como amostras, pela USB.

## 5. Placa de som USB (o que importa para o RTA)

| Item | Estado | Observação |
|---|---|---|
| Mesa aparece como interface de áudio no PC | **Relatado pelo usuário**, não confirmado de novo | Em 2026-12-06 a mesa não aparecia no PC (USB e dispositivos de áudio), e o usuário está sem a mesa. |
| Faixas `0x0ADF`..`0x0AFE` | Candidato | Ver seção 2. |
| Roteiro guiado da placa de som USB (partes A a D) | Pronto, não executado | [ROTEIRO_TESTE_USB_PLACA_DE_SOM.md](ROTEIRO_TESTE_USB_PLACA_DE_SOM.md) |
| Celular reconhecer a mesa por OTG | Pendente | Parte D do roteiro acima. Não testado. |

## 5b. RTA da própria mesa (possível alternativa ao microfone)

| Item | Estado | Fonte |
|---|---|---|
| A mesa ter uma tela RTA (analisador de espectro) | **Hipótese**, só nas versões "S" do app | [TESTE_EFEITOS_ROTEAMENTO_RTA.md](TESTE_EFEITOS_ROTEAMENTO_RTA.md), parte 4 |
| Teste de captura da tela RTA (`captura_ws.py`, 60 s, com e sem música) | Preparado, **sem resultado registrado** | mesmo documento |

**Por que importa:** se a mesa mandar o espectro pelo protocolo, o celular faz o RTA sem microfone e sem cabo de áudio. Isso resolveria a entrada inteira. Ainda não sabemos se existe.

## 5c. Teste de roteamento e efeitos (parte 5 e parte 1 do mesmo documento)

Os IDs de roteamento da seção 2 são os mesmos que esse roteiro quer confirmar. Ele muda uma linha de INPUT (CH24) e uma de OUTPUT (AUX8) e desfaz na hora. Só deve ser feito com a mesa sem nada ligado nas entradas.

## 6. Pendências, na ordem em que eu faria

1. Com a mesa de volta: rodar a **parte A e a B** do [roteiro da placa de som](ROTEIRO_TESTE_USB_PLACA_DE_SOM.md), para saber se o PC reconhece a mesa e com quantos canais.
2. Com a mesa de volta: rodar a **parte 4** do [teste da mesa](TESTE_EFEITOS_ROTEAMENTO_RTA.md), para ver se a mesa tem RTA próprio. Se tiver, o RTA do celular pode vir da mesa, sem microfone.
3. Rodar a **parte 5** (roteamento) só com SIM explícito e a mesa sem nada ligado nas entradas.
4. Testar no celular com cabo OTG (parte D do roteiro).
5. Mapear a cadeia de entrada do CH1 (GAIN, MIC/LINE) e a faixa de medidores acima de −11 dB.

## Referências

- Protocolo: [PROTOCOLO.md](../PROTOCOLO.md)
- Roteiros guiados: [ROTEIRO_TESTE_USB_PLACA_DE_SOM.md](ROTEIRO_TESTE_USB_PLACA_DE_SOM.md), [TESTE_EFEITOS_ROTEAMENTO_RTA.md](TESTE_EFEITOS_ROTEAMENTO_RTA.md)
- Mapas de IDs: `ferramentas/mapa_ids.json`, `ferramentas/mapa_media.json`
- Scripts: `ferramentas/confirmar_guiado.py`, `ferramentas/mapear_media.py`
