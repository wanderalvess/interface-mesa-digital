# Próxima sessão com a mesa montada — roteiro

Objetivo: fechar o que falta do protocolo e validar o painel em hardware real.
Segurança em tudo: **volume baixo (ou amplificadores desligados)**, desfazer cada ajuste, só um cliente por vez ligado à mesa.

## O que levar / preparar
- Mesa ligada, cabo de rede da mesa ao roteador, PC no mesmo roteador (cabo, se possível). Celular no Wi-Fi do roteador.
- Um microfone (ou instrumento) ligado ao canal 1 e algo para tocar sinal (celular com música, por exemplo).
- Pendrive (para testar o player da aba MEDIA, opcional).
- Fita métrica e celular para fotos da igreja (se for fazer lá).

## 1. Rede (10 min)
1. Na tela da mesa/app: anotar o **IP pela porta Ethernet** (e o do Wi-Fi: 172.14.45.1).
2. Testar no PC: `python ferramentas/captura_ws.py <IP> 20 --ka` (confirma que a porta 8088 responde pelo cabo).
3. Anotar o IP em `PROTOCOLO.md` e configurar IP fixo ou reserva no roteador para a mesa.

## 2. Mapeamento guiado (30–40 min)
```bash
python ferramentas/mapear_guiado.py <IP>
```
25 passos (AUX 2–8, FX, EQ do canal e da saída, grupos). Feche o app original no PC e use o do celular **só para fazer os movimentos** (a captura só escuta, funciona junto). Depois me mande `ferramentas/mapa_ids.json`.

## 3. Medidores de nível (15 min)
```bash
python ferramentas/medidores.py <IP> 60
```
Digitar rótulo + Enter antes de cada situação: `silencio`, `falando mic canal 1`, `musica canal 5`, `silencio`. Depois me mandar `medidores.log`.

## 4. Calibrar o fader em dB (10 min)
Com `captura_ws.py <IP> 120 --ka`, no app original mover o fader do canal 1 até as leituras **+10, 0, -5, -10, -20, -40 dB** e **-∞**, digitando o rótulo (ex.: `canal 1 em 0 dB`) antes de cada posição e esperando 3 s. Idem para o **ganho** (ex.: 0, 10, 30, 63 se mostrar dB). Isso dá a tabela valor → dB.

## 5. Confirmar o que ficou como suposição (10 min)
- Mute: apertar mute do canal 1 e conferir se o valor vira `1` (mudo) e `0` (volta).
- Solo: confirmar o significado dos dois IDs (`0057`/`0058` no canal 1).
- Fórmula `ID + 62*(n-1)` em um canal do meio (ex.: canal 12: fader esperado `0x4C + 62*11 = 0x2DE`): `python ferramentas/teste_envio.py 02de 500` e ver o fader do canal 12 mexer (usar canal sem uso).
- 2 clientes: com o servidor do painel conectado, abrir o app original e ver se um derruba o outro.

## 6. USB e áudio (15 min)
1. Instalar `software-original/Veio com mesa/AXIOS24S-UsbAudio.exe` (driver Meibaisi, tem ASIO).
2. Ligar a USB tipo B ao PC. No Windows: Configurações > Som > o dispositivo aparece? Quantos canais de entrada/saída? Anotar.
3. Testar gravação de um canal (Audacity/REW ou `sounddevice`) para a Fase 1 de medição.

## 7. Revisar o código do Antigravity
Quando o código de `painel/` estiver pronto: me avisar para revisar, rodar os testes e depois testar no hardware com o **canal 24**.

## 8. Pendências do briefing que a sessão resolve
- Sistema operacional do PC: Windows (os .exe indicam). Confirmar.
- Fotos e medidas da igreja; como as caixas passivas ligam às ativas; faixa dos microfones sem fio; modelo do microfone de medição.
- Se o EQ paramétrico de 7 bandas da saída existe de fato (visto nos prints) e funciona nas saídas AUX.

## Dúvida respondida: para que serve o Bluetooth?
Pelos textos do software da mesa, o Bluetooth é uma **entrada de áudio do player da aba MEDIA** (como USB, coaxial e óptico): serve para tocar música do celular pela mesa, não para controlar a mesa. O controle é pela rede (Wi-Fi/cabo) na porta 8088.
