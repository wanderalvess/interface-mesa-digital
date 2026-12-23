# Roteiro de 15 minutos antes do culto (teste do painel)

Faça com os **amplificadores desligados** (ou o volume dos amplificadores no mínimo) até o item 7.
Anote "OK" ou o que aconteceu. Se algo estranho aparecer, **pare o painel** e use o app original.

## Antes de tudo (2 min)
- [ ] Mesa ligada. Cabo de rede do PC na mesa (`192.168.1.1`).
- [ ] **Feche o app original** (celular, navegador e programa do PC). A mesa não aguenta dois controles escrevendo juntos.
- [ ] Duplo clique em `INICIAR_PAINEL.bat`. Anote o **PIN** que aparece (cada instalação tem o seu; o `painel/config.json` guarda só o resumo dele. Para trocar: Sistema > Usuários. Se ninguém consegue entrar, apague a linha `"pin_hash"` do arquivo e reinicie: o painel sorteia um PIN novo).
- [ ] Abra `http://localhost:8000` no PC e entre com o PIN.

## 1. Conexão (1 min)
- [ ] Aparece **"Mesa conectada"** e some o aviso "Lendo a mesa...".
- [ ] Os faders mostram valores em **dB** (nunca em %). Nenhum canal está em +10 dB sem motivo.

## 2. Celular e tablet (3 min)
- [ ] No PC, rode `ipconfig` e anote o IP do Wi-Fi (ex.: `192.168.0.115`).
- [ ] No celular, no mesmo Wi-Fi: `http://IP_DO_PC:8000` e o PIN.
- [ ] Mexa **um fader de um canal sem uso** no celular: o PC acompanha em menos de 1 segundo.
- [ ] Se tiver tablet, repita. Abra celular e tablet juntos e mexa em um de cada vez.
- [ ] Se algum aparelho não abrir: Wi-Fi diferente, firewall do Windows (permita só rede privada) ou IP errado.

## 3. Medidores com música (2 min)
- [ ] Toque música pelo **Bluetooth** (canal DIGI). Aba **Mídia**: o medidor do Gravador acompanha.
- [ ] Pare a música: o medidor volta a "Sem sinal".
- [ ] Lembrete: os medidores são confiáveis até cerca de **−11 dB**. Acima disso, confira no app original.

## 4. Mixer básico, num canal sem uso (3 min)
- [ ] Fader em **−40 dB** e volta a −∞. Mute e desmute.
- [ ] Um **retorno** (aba Retornos): suba o envio do canal para o AUX e volte a 0. Mute do AUX e volta.
- [ ] **Silenciar tudo** (pede confirmação), depois **Desfazer**: só voltam abertos os que estavam abertos.

## 5. Cenas (1 min)
- [ ] Salve a cena "Teste", mexa num fader, carregue "Teste" (o fader volta devagar, uns 3 s), apague "Teste".

## 6. Perfis (2 min)
- [ ] Como administrador, crie um usuário **Voluntário** de teste. Entre com ele no celular.
- [ ] Ele deve ver **só volume e mute**: sem EQ, ganho, 48 V, cenas, grupos nem usuários.
- [ ] Apague o usuário de teste (ou deixe para depois do culto).

## 6b. Modo emergência no celular (3 min, com os amplificadores ainda desligados)
- [ ] Com o PC ligado, no celular: painel > **Sistema > Modo emergência no celular > Baixar página**. Confirme que o arquivo `modo-emergencia-mesa.html` está em Downloads.
- [ ] **Feche o painel no PC e o app original** (a mesa aceita um controle só). No celular, conectado na rede da mesa, abra o arquivo baixado (não o endereço do PC).
- [ ] Aparece o aviso amarelo fixo e **"Lendo a mesa..."**, depois **"Pronta"**. Antes de "Pronta" não há controle e a mesa não recebe nada.
- [ ] Em um canal sem uso: fader em −40 dB e volta a −∞; mute e desmute (**MUTADO = vermelho**). Confira na mesa que o valor é o mesmo.
- [ ] Aba **Retornos**: escolha um AUX, mexa o envio de um canal sem uso (se o envio era PRE, continua PRE) e o volume geral e o mute do AUX. Volte tudo.
- [ ] **Mutar tudo**, depois **Desfazer** (os dois pedem confirmação).
- [ ] Desligue o Wi-Fi do celular por 5 s e religue: aparece "Conexão caída..." e volta sozinha a "Pronta", sem mexer em nada na mesa.
- [ ] Feche a página e volte ao painel do PC.

## 7. Só depois de tudo OK
- [ ] Ligue os amplificadores com o volume baixo e suba devagar. **Nunca ligue 48 V** em canal com microfone dinâmico, fita ou instrumento sem ter certeza.
- [ ] Deixe o **app original pronto** (`http://192.168.1.1` no celular ou o programa do PC) para o caso de o painel falhar. Para trocar de um para o outro: feche um antes de abrir o outro.

## Ao terminar
- [ ] Volte o que mexeu (faders, mutes, retornos). Feche o painel (Ctrl+C na janela preta).

## Se algo der errado
| Sintoma | O que fazer |
|---|---|
| "Mesa desconectada" | Cabo de rede, app original ainda aberto, reinicie o painel |
| Controle não obedece | Anote qual e o valor que a mesa mostra; feche o painel e confira no app original |
| Celular não abre o painel | Mesmo Wi-Fi do PC? IP certo? Firewall do Windows? |
| Valor diferente do app original | Anote os dois números e qual controle |
| Estalo ou som estranho | Desligue o amplificador, depois investigue |
