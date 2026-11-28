# Como testar o painel na mesa real (primeiro teste)

Objetivo: confirmar que o painel lê e escreve certo na mesa, com **o canal 24** (sem nada ligado) e **sem som nas caixas**.
Tempo: ~40 minutos. Faça na ordem. Ao fim de cada fase, anote "OK" ou o que deu errado.

## Antes de começar (segurança)
- **Amplificadores DESLIGADOS** (ou o volume no mínimo). Nada ligado no canal 24.
- Mesa ligada, com o **cabo de rede** no PC (endereço `192.168.1.1`, IP fixo configurado antes).
- **Feche tudo que fala com a mesa**: o app original (celular e navegador), `captura_ws.py`, `mapear_guiado.py`, `confirmar_guiado.py`, etc. A mesa não aguenta dois controles escrevendo ao mesmo tempo.
- Pare outro programa na porta 8000, se houver.

> O **front novo** é o padrão (versão 1.6.1 em diante). Se o seu `config.json` for antigo e abrir o painel antigo, ponha `"front": "novo"` nele (ou abra `http://localhost:8000/novo/`). Veja `painel/docs/ROTEIRO_CORTE.md`.

## Iniciar o painel
1. Dê **duplo clique em `INICIAR_PAINEL.bat`** (na pasta do projeto). Na primeira vez ele cria o ambiente Python e instala as dependências (uns 2 minutos, precisa de internet só nessa vez).
2. A janela mostra um **PIN de 6 dígitos novo**: anote. (Fica guardado em `painel/config.json`.)
3. Se o Windows perguntar sobre o firewall, permita **só em redes privadas**.
4. Abra **http://localhost:8000** no navegador, digite o PIN.

## Fase 1: leitura (não mexe em nada)
- [ ] Aparece "Mesa conectada" e some o aviso "Lendo a mesa...".
- [ ] Os faders do CH24 estão em **−∞** e os demais mostram valores plausíveis (nada em 0 dB só porque sim).
- [ ] O ganho do CH24 mostra `0 dB`, o pan está no centro.
- [ ] Tela Mixer: as barras de nível ficam vazias (nada ligado) e **não saltam sozinhas**.
Se não conectar: confira o cabo, o IP em `painel/config.json` (`192.168.1.1`) e se algum app ainda está aberto.

## Fase 2: escrever com segurança (CH24)
Faça **uma coisa por vez**. Depois de cada uma, **confira no app original** (veja "Como conferir" abaixo).
- [ ] Fader do CH24 em **−40 dB**. A tela do painel mostra `−40,0 dB`.
- [ ] Botão **M** do CH24: muta. (Na mesa, mutado = valor 0.) Desmute.
- [ ] **Pan** do CH24 todo à direita e volte ao centro.
- [ ] **Ganho** do CH24 em **10 dB** e volte a 0.
- [ ] **Retornos**: envio do CH24 para o AUX 1 em 50% e volte a 0.

### Como conferir no app original
1. No terminal do painel, aperte **Ctrl+C** (para o painel).
2. No celular ou navegador, abra `http://192.168.1.1` e olhe o CH24: o fader, o M, o pan, o ganho e os envios devem estar **como você deixou no painel**.
3. Desfaça no app, feche o app e rode o painel de novo (`INICIAR_PAINEL.bat`).
(Alternativa só de leitura, sem fechar o painel: `python ferramentas/teste_leitura.py 192.168.1.1 05de` mostra o valor do fader do CH24. Se o painel cair com isso, é o limite de 1 cliente.)

## Fase 3: EQ da saída (sem áudio tocando)
- [ ] Abra **EQ da saída**. As 7 bandas mostram frequência, ganho e Q iguais aos do app.
- [ ] Banda 1: ganho **+3,0 dB**. Confira no app (MAIN LEFT **e** RIGHT devem mostrar +3,0).
- [ ] **Zerar ganhos**: volta tudo a 0,0 dB.
- [ ] Bypass: o botão aceso deve ser o app com BYPASS aceso.

## Fase 4: medidores
- [ ] Toque música no **Bluetooth** (canal DIGI) ou ligue um violão num canal livre: a barra do canal mostra o nível, o traço branco de pico aparece e some em 2 s.
- [ ] Parou o som: a barra volta a zero.

## Fase 5: 48 V (canal sem nada ligado, amplificadores desligados)
- [ ] Ligar 48 V no CH24: exige marcar a caixa "microfone condensador". O painel **muta o canal, liga e só então reabre** (se estava aberto).
- [ ] No app: o botão 48v do CH24 fica aceso. Desligue pelo painel (sem confirmação).

## Fase 6: Silenciar tudo
- [ ] Antes, mute o **CH1** manualmente (ele tem que ficar mutado depois).
- [ ] **Silenciar tudo** (pede confirmação): todos os canais mutados.
- [ ] **Desfazer**: voltam abertos **só os que estavam abertos**; o CH1 continua mutado. (Confira no app.)

## Fase 7: cenas
- [ ] Salvar a cena "Teste" (só aceita com a mesa lida).
- [ ] Mova o fader do CH24 para −20 dB, **carregue a cena "Teste"**: o fader volta ao valor anterior **subindo em ~3 s**, não de uma vez.
- [ ] Apague a cena "Teste".

## Fase 8: celular e dois navegadores
- [ ] No PC: `ipconfig` e anote o IP do PC no Wi-Fi (ex.: `192.168.0.115`).
- [ ] No celular (no mesmo Wi-Fi): `http://IP_DO_PC:8000`, digite o PIN. Mova o fader do CH24: **o navegador do PC acompanha** em menos de 1 segundo.
- [ ] PIN errado 5 vezes: bloqueia o aparelho por 60 s.

## Ao terminar
- Volte tudo ao que era (CH24 fader −∞, ganho 0, pan centro, 48 V desligado, sem envios, EQ zerado).
- Feche o painel (Ctrl+C).
- Me conte o resultado de cada fase (OK ou o que aconteceu). Se algo parecer perigoso ou estranho, **pare o painel** e confira tudo no app original antes de continuar.

## Se algo der errado
| Sintoma | O que fazer |
|---|---|
| "Mesa desconectada" | Cabo, app original ainda aberto, IP; reinicie o painel |
| Controle não obedece | Anote qual e o que a mesa mostrou; pare o painel; me mande o terminal |
| Valor diferente do app | Anote os dois números (painel x app) e qual controle |
| Estalo ou som nas caixas | Impossível com amplificadores desligados: **ligue só depois de me dizer que tudo passou** |
