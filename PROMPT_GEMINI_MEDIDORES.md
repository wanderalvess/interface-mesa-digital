# Prompt para o Gemini / Antigravity — Medidores de nível reais

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.
Faça ISTO DEPOIS do `PROMPT_GEMINI_PROXIMOS.md` (PIN e travas), para não misturar mudanças.

---

Você vai implementar os **medidores de nível reais** no painel (`painel/`). Leia antes: `painel/REVISOES.md`, `PROTOCOLO.md` (principalmente a seção "MEDIDORES DE NÍVEL — MAPA DECIFRADO") e `design/Medidores.dc.html` + `design/Main.dc.html` (visual).

## O que fazer
1. **Servidor** (`mesa.py`/`protocolo.py`): além do batimento, o cliente da mesa envia um pedido de leitura (tipo `0x06`) com os IDs `0x0002..0x000E` a cada **100 ms** e guarda a resposta. Função `nivel_canal(canal)` que devolve o byte (181 = sem sinal) conforme a regra do protocolo: `ID = 0x0002 + (canal-1)//2`; canal ímpar = byte baixo; canal par = byte alto (**ambos confirmados na mesa real**). DIGI = ID `0x000E`. Os medidores NÃO entram no estado "lido" nem nas cenas.
2. **Taxa e segurança:** pedido só de leitura, nunca escreve. Nada de pedidos de medidor se a mesa estiver desconectada. Se a mesa não responder, os medidores zeram (mostram "sem sinal"), sem inventar valor.
3. **API:** envie os níveis por WebSocket em mensagens separadas `{"tipo":"medidores","canais":{"1":0.42,...,"24":0.0},"digi":[0.3,0.3]}` a ~10 Hz, apenas quando houver navegador aberto na tela Mixer. Valor normalizado `(byte-181)/(240-181)` limitado a 0..1 (escala relativa até calibrarmos em dB). Use um único pedido à mesa mesmo com vários navegadores.
4. **Interface:** a barra de nível ao lado de cada fader (verde até 70%, amarelo até 90%, vermelho acima, traço branco de pico recente por 2 s, quadradinho vermelho de "estourou" quando chegar a 100%) conforme o design. **Sem nenhuma simulação ou `Math.random`.** Com a mesa desconectada ou sem dados, as barras ficam vazias.
5. **Testes:** o simulador (`simulador.py`) passa a responder aos pedidos de medidor com valores configuráveis (padrão: 0xB5B5 = sem sinal); teste que injeta nível no canal 3 e confere a barra normalizada, que o canal par usa o byte alto e o ímpar o byte baixo, que sem resposta zera, e que nunca há escrita.

## Regras
- Não remova o isolamento dos testes (`conftest.py`), não fale com a mesa real, sem CDN, não altere `PROTOCOLO.md`, `design/`, `ferramentas/`.
- Todos os testes atuais devem continuar passando. Atualize `painel/README.md`. O Claude vai revisar.
