# Cobertura de funções: app original x novo painel

Baseado nos 5 prints do app original (abas CH1-8, canal, saída/EQ, DCA, Sistema).
"Protocolo" diz se já sabemos os IDs para controlar. "Desenho" é a tela do protótipo de design.

| Função do app original | Tela no novo painel | Protocolo |
|---|---|---|
| Faders dos canais 1–24 | 1 · Mixer | **Mapeado** (0..1300) |
| Mute / Solo por canal | 1 · Mixer, 2 · Canal | **Mapeado** (mute: 0 = mutado, 1 = aberto, confirmado; solo = par de IDs, 0/1200) |
| Pan por canal | 2 · Canal | **Mapeado** (0..200) |
| Ganho de entrada | 2 · Canal | **Mapeado** (0..63; relação com dB desconhecida) |
| Envio para AUX 1 (nível) | 5 · Retornos, 2 · Canal | **Mapeado só AUX1** (ID base + 1) |
| Envios AUX 2–8, FX 1–2, MAIN L/R por canal | 5 · Retornos | A mapear |
| Master L/R (fader, mute), LINK L&R | 1 · Mixer | **Mapeado** fader/mute; link a mapear |
| Cenas (salvar/carregar) | 3 · Cenas | Cenas do painel: sem protocolo (guardamos os valores). Cenas da própria mesa: a mapear |
| Silenciar tudo | 4 · Aviso | Feito pelo painel (envia mute a cada canal) |
| 48 V (phantom) por canal e grupo | 2 · Canal, Sistema | A mapear. **Pedir confirmação** (o app original também pede) |
| HI-Z, Fase, Delay de entrada | 2 · Canal | A mapear |
| EQ paramétrico do canal (PEQ), Gate, Compressor | 2 · Canal | A mapear (o bloco `0064..007d` visto na captura parece ser desta página) |
| EQ paramétrico de 7 bandas + corta-graves/agudos nas saídas, GEQ, atraso, bypass, reset | 6 · EQ da saída | A mapear |
| DCA 1–4 (atribuição e volume) | 7 · Grupos | A mapear |
| Grupos de mute 1–4 | 7 · Grupos, 2 · Canal | A mapear |
| Copiar / colar canal, ligar canais em par (CH1&2) | 2 · Canal | A mapear |
| Medidores de nível | (futuro) | Provável tipo `0x71`, não decodificado |
| Player USB (MEDIA), gravação, fones, entradas/saídas, rede, idioma, versão, bloqueio, reset | 8 · Sistema | A mapear / uso raro; texto `CHAVE=valor` no WASM |

## Descoberta importante dos prints
A tela de saída mostra **EQ paramétrico de 7 bandas, mais corta-graves e corta-agudos (Butterworth, 24 dB), além do gráfico (GEQ)**. O briefing dizia que a mesa teria só 9 bandas gráficas. Se isso se confirmar, a mesa **dá conta** do EQ para microfonia e para a sala, sem processador externo. Atualizar a seção 7 do briefing depois de testar.

## Como mapear o que falta
Mesma técnica já usada: abrir `software-original/AXIOS24S_espiao.html`, mexer **um controle por vez** e anotar. O espião mostra os comandos enviados; a captura `captura_ws.py` com rótulos mostra os IDs que a mesa devolve. Prioridade: AUX 2–8 e EQ da saída (úteis para o projeto), depois 48 V e grupos.
