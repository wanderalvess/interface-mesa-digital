# Roteiro de confirmações (fase, gate, compressor, atraso, EQ do canal, DCA, grupos de mute)

Ferramentas (só leitura, não alteram a mesa):
- `varredura.py ROTULO` tira uma "foto" de todos os IDs (leva ~5 s).
- `diff_varreduras.py FOTO_A FOTO_B` mostra exatamente quais IDs mudaram.

Use o canal **CH24** (sem nada ligado), com os amplificadores desligados ou o volume baixo.
O app original fica aberto **só no celular ou no PC do navegador** para você fazer as mudanças.

## Como funciona cada teste
1. Deixe tudo no estado normal e tire a foto base (uma vez):
   `python ferramentas/varredura.py base`
2. Faça **UMA** mudança no app (veja a lista).
3. `python ferramentas/varredura.py NOME`
4. `python ferramentas/diff_varreduras.py base NOME`
5. **Desfaça a mudança** no app (volta ao estado da foto base) e vá para a próxima.

Se a diferença mostrar muitos IDs de uma vez, foi porque você mexeu em mais de uma coisa ou trocou de tela: repita.

## Lista de mudanças (NOME da foto, o que fazer)
| NOME | O que fazer no app |
|---|---|
| `fase_on` | Página do CH24: ligar PHASE (o "+" vira outro símbolo). |
| `gate_on` | Quadro GATE do CH24: ligar o gate (botão ON). |
| `comp_on` | Quadro COMP do CH24: já mostra ON verde, então **desligue** e tire a foto (OFF). Depois religue. |
| `delay_10` | DELAY do CH24 em **10.0 ms**. |
| `delay_20` | DELAY do CH24 em **20.0 ms**. |
| `peq_b2_f1000` | Tela PEQ do CH24: banda 2 em **1000 Hz** (1k). |
| `peq_b3_g6` | PEQ do CH24: banda 3 com ganho **+6.0 dB**. |
| `peq_b4_q2` | PEQ do CH24: banda 4 com Q **2.00**. |
| `peq_hp` | PEQ do CH24: ligar o corta-graves (HP) em **100 Hz**, se existir. |
| `dca1_ch1` | Aba DCA1-4, DCA1: marcar **CH1**. |
| `dca1_ch9` | DCA1: marcar **CH9** (e desmarcar o CH1). |
| `dca2_ch24` | DCA2: marcar **CH24**. |
| `dca4_ch24` | DCA4: marcar **CH24**. |
| `mg1_ch1` | Página do CH1, MUTE GROUP: marcar **1**. |
| `mg2_ch24` | Página do CH24, MUTE GROUP: marcar **2**. |
| `dca1_fader` | Aba DCA1-4: mover o **fader do DCA1** para cerca de −20 dB. |

Depois de cada um, rode a foto + comparação e **desfaça**. Não precisa fazer todos de uma vez; os mais importantes são `fase_on`, `gate_on`, `comp_on`, `delay_10`/`delay_20`, e os de DCA e grupos.

## O que eu faço com o resultado
Envio os pares de comparação para mim (ou digite "pronto" que eu leio o terminal). Eu monto o mapa exato (ID, valores e unidades) no `PROTOCOLO.md` e libero os controles no painel.
