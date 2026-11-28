# Cobertura de funções: app original x painel

Atualizado em 2026-11-27, conferido contra as telas do front novo (`/novo/`) e o `PROTOCOLO.md`.

**Controla** = o painel muda na mesa. **Só mostra** = o painel lê e exibe, mas a mesa só aceita a mudança no app original. **Falta** = ainda não há ID mapeado ou ainda não foi feito. Níveis sempre em dB.

## Mixer e canal
| Função da mesa | Painel | Observação |
|---|---|---|
| Fader dos 24 canais, mute, solo | **Controla** | dB = (valor − 1200) / 10. Mute: 0 = mutado, 1 = aberto |
| Pan, ganho de entrada (0 a 63 dB), fase, atraso (0 a 10 ms) | **Controla** | Pan e atraso só para quem tem "ajustes do canal" |
| 48 V (phantom) | **Controla** | Pede confirmação de condensador; sequência segura (muta, liga, espera) feita pelo servidor |
| Hi-Z (CH1 e CH2), origem do CH1/CH2 (analógica ou USB) | **Controla** | |
| Envios do canal para AUX 1–8, FX 1–2 e MAIN L/R (nível) | **Controla** | PRE/POS é preservado, mas não dá para trocar |
| Gate (liga, threshold) | **Controla** | Attack, hold e release do gate: **Falta** (mapear) |
| Compressor do canal (liga, ratio, attack, release, threshold, ganho) | **Controla** | Faixas de attack/release/threshold/ganho ainda são suposições conservadoras |
| EQ paramétrico de 5 bandas (frequência, ganho, Q) | **Controla** | Curva arrastável |
| Tipo da banda (bell/shelf) e corta-graves (HPF) do canal | **Só mostra** | Somente leitura no protocolo |
| Copiar/colar ajustes entre canais | **Controla** | Feito pelo painel (não usa o COPY da mesa) |
| LINK de canais em par | **Só mostra** | |
| Presets de EQ, gate e compressor | **Controla** (extra) | Só do painel; 13 de fábrica nossos; não existe no app original |

## Retornos, saídas e grupos
| Função da mesa | Painel | Observação |
|---|---|---|
| AUX 1–8: volume geral, mute, solo | **Controla** | |
| AUX: compressor | **Controla** só liga/desliga | Ratio, attack, release, threshold, ganho: só mostra |
| GEQ de 15 bandas (AUX e MAIN) | **Controla** | Faixa ±12 dB é suposição (centro = 500) |
| Master L/R: fader, mute | **Controla** | L e R andam juntos |
| LINK L&R | **Só mostra** | `0x0BF0` = 16 ligado |
| EQ da saída: 7 bandas, ganho | **Controla** | Frequência, Q, tipo, HP, LP: só mostra |
| EQ da saída: bypass, "zerar ganhos" | **Controla** | 1 = EQ ativo, 0 = bypass |
| Atraso da saída | **Só mostra** | Unidade e máximo ainda não confirmados |
| Compressor da saída | **Controla** só liga/desliga | Ratio é lido; demais IDs deduzidos |
| DCA 1–4: liga, fader, atribuição | **Controla** | 1 = ON, 0 = OFF; DCA não tem mute nem solo |
| Grupos de mute 1–4: ativar, atribuição | **Controla** | Ativar pede confirmação (muta de verdade) |
| PHANTOM GROUP (grupos de 48 V) | **Falta** | Não mapeado de propósito (liga 48 V) |
| Silenciar tudo / desmutar tudo | **Controla** | Desmutar volta só o que estava aberto |

## Mídia, medidores e sistema
| Função da mesa | Painel | Observação |
|---|---|---|
| DIGI (estéreo), retornos FX 1–2 (fader, mute, envios) | **Controla** | |
| Player USB, gravador, Bluetooth, coaxial (tela MEDIA) | **Controla** | Códigos dos botões ainda sem calibração com a mesa |
| Medidores dos canais e do DIGI | **Controla**: lê | Calibrado só até cerca de −11 dB; ordem L/R do DIGI é suposição |
| Cenas | **Controla** | Cenas do painel (arquivos). Cenas gravadas na própria mesa: **Falta** (roteiro de mapeamento pronto) |
| Rede, idioma, versão, bloqueio (LOCK), RESET | Só no app original | Rede e RESET de propósito não mexidos |
| PHONES (PRE/POST dos fones) | **Falta** | Quais IDs são PRE e POST não foi confirmado |
| SYSTEM > INPUT / OUTPUT / placa USB (roteamento) | **Falta** | Quatro tabelas candidatas achadas (`PROTOCOLO.md`); confirmar mexe no caminho do sinal |
| Efeitos (FX 1–2: tipo e parâmetros), TAP TEMPO | **Falta** | Roteiro de mapeamento pronto |
| RTA (analisador de espectro da própria mesa) | **Falta** | Roteiro de captura pronto. O painel tem um RTA próprio por microfone no PC (tela Medição) |
| SIGNAL (gerador de sinal), RECORD, COPY/PASTE da mesa | Não mexidos | Nem previstos |

## Só do painel (não existem no app original)
Usuários e perfis de acesso, monitor pessoal (o músico pede acesso ao próprio retorno), procurar a mesa na rede, medição da sala (RTA e sweep por microfone), modo emergência sem PC, modo demonstração, tela Início, presets, ajuda offline, temas.

## Como mapear o que falta
Os roteiros guiados estão em `docs/TESTE_PENDENCIAS_PROTOCOLO.md` e `docs/TESTE_EFEITOS_ROTEAMENTO_RTA.md`. A lista consolidada do que falta está em [`O_QUE_FALTA.md`](O_QUE_FALTA.md).
