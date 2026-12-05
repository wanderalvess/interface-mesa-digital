# Roteiro total de teste na mesa (PC conectado à mesa)

Feito em 2026-12-05. Junta e ordena os roteiros antigos (`TESTE_PAINEL_NA_MESA.md`, `TESTE_PENDENCIAS_PROTOCOLO.md`, `TESTE_EFEITOS_ROTEAMENTO_RTA.md`, `ROTEIRO_ANTES_DO_CULTO.md`) e acrescenta o que foi criado depois (Modo Simples, canais protegidos, copiar EQ, visões, seguir aparelho, QR Code). Ordem: do que não mexe em nada para o que mexe, do mais seguro para o de risco.

**Quem faz o quê:** eu (Claude) opero o painel e leio a mesa pelo servidor; você confere o que só dá para ver ou ouvir (display da mesa, app original, som, celular). Cada passo diz de quem é.

## Regras que valem o tempo todo
1. Amplificadores **desligados** (ou potência no mínimo). Nada ligado no canal 24.
2. App original da mesa **fechado** em todos os aparelhos. A mesa aceita um escritor por vez e derruba a conexão se houver dois.
3. Só o canal 24 recebe escrita de teste. Cada ajuste é desfeito logo depois e anotado.
4. Mute é invertido (0 = mutado). Nunca supor o sentido de um 0/1: conferir no display da mesa.
5. 48 V só com o canal mutado, nada plugado e os amplificadores desligados.
6. Qualquer valor mudado sem querer volta ao anterior na hora, e eu aviso você.
7. Não clico por coordenada no painel ligado à mesa real: só seletores e a API.
8. Parar tudo se a mesa travar, o display da mesa piscar estranho ou a conexão cair duas vezes seguidas.

## Antes de começar (você, 5 min)
- [ ] PC ligado na rede da mesa (cabo ou Wi-Fi da mesa) e o endereço da mesa respondendo (padrão `172.14.45.1`).
- [ ] App original fechado no celular e no tablet.
- [ ] Amplificadores desligados. Canal 24 sem nada plugado.
- [ ] Painel do PC aberto pelo programa (ou `python painel/servidor/...` como no `COMO_LANCAR_E_ATUALIZAR.md`), **fora** do modo demonstração.
- [ ] Anotar a versão e o dia do teste no fim deste arquivo.

## Fase 0: só leitura (eu, ~10 min, não escreve nada)
- [ ] 0.1 O servidor acha a mesa (Sistema > Conectar à mesa > Procurar): título `AXIOS24S` na porta 80.
- [ ] 0.2 Estado inicial lido: nomes, faders, mutes de todos os canais batem com o display da mesa (você olha 5 canais à escolha, incluindo 1, 12, 24).
- [ ] 0.3 Selo de conexão fica "Conectado" e não pisca por 2 minutos.
- [ ] 0.4 Nenhuma escrita foi enviada ao conectar (conferir no log do servidor).
- [ ] 0.5 Medidores: sem sinal, ficam em "Sem sinal"; com música no canal (você), as barras mexem.
- [ ] 0.6 Reiniciar o servidor com a mesa ligada: reconecta sozinho sem escrever.

## Fase 1: escrita no canal 24 (eu escrevo, você confere no display, ~15 min)
Cada item: eu mudo, você confirma no display da mesa, eu devolvo.
- [ ] 1.1 Fader: −∞, −20, 0 dB, depois voltar. Conferir o número no display (fórmula `(v−1200)/10`).
- [ ] 1.2 Mute: mutar e abrir. Conferir que "Mutado" no painel = mutado na mesa.
- [ ] 1.3 Pan, fase, ganho (Hi-Z se existir).
- [ ] 1.4 EQ do canal: arrastar uma banda e devolver; HPF ligar/desligar.
- [ ] 1.5 Gate e compressor: ligar, mudar threshold, devolver.
- [ ] 1.6 Envios AUX 1–8 e FX do canal 24: um valor e devolver.
- [ ] 1.7 Rampa: mexer rápido no fader no painel e ver se a mesa acompanha sem travar (limite de taxa).
- [ ] 1.8 Dois lados: mexer na mesa e ver o painel atualizar.

## Fase 2: Master, AUX, DCA e grupos (~15 min)
- [ ] 2.1 Master L/R com LINK ligado: mexer L move R (fader e mute). Desligar LINK na mesa: ficam independentes.
- [ ] 2.2 Aba AUX 1–8 do mixer: fader e mute de cada retorno batem com a mesa (testar 2 retornos).
- [ ] 2.3 DCA 1–4: fader, ON/OFF e atribuição de canais (usar só o canal 24).
- [ ] 2.4 Grupos de mute 1–4: atribuir o canal 24, mutar o grupo, conferir, desfazer.
- [ ] 2.5 Escrita do LINK L&R pelo painel (item pendente do protocolo): só tentar se 2.1 passou; anotar o resultado.

## Fase 3: EQ da saída (sem áudio tocando, ~10 min)
- [ ] 3.1 Seletor L+R / L / R: mexer só L e conferir que R não muda.
- [ ] 3.2 Arrastar uma banda e devolver. HP e LP do EQ da saída.
- [ ] 3.3 Atraso da saída (`0x09F9`, o mais importante para as caixas do fundo): só leitura; comparar com o display.
- [ ] 3.4 RTA ao fundo do EQ (precisa do RTA ligado na Medição).

## Fase 4: cenas e Silenciar tudo (~10 min)
- [ ] 4.1 Salvar uma cena de teste ("TESTE-CLAUDE") com o estado atual.
- [ ] 4.2 Mudar o canal 24, carregar a cena: volta ao salvo, com rampa de ~3 s, sem salto.
- [ ] 4.3 Canais protegidos (H1): proteger o canal 24 na cena, mudar o canal, carregar a cena, o canal 24 **não** muda.
- [ ] 4.4 Carregar cena que liga 48 V: o painel pede confirmação (nunca liga sozinho).
- [ ] 4.5 Silenciar tudo: **todos** os canais ficam mutados (não abertos), depois restaurar. Conferir 3 canais no display.
- [ ] 4.6 Apagar a cena "TESTE-CLAUDE" no fim.

## Fase 5: recursos novos do painel (~20 min)
- [ ] 5.1 Copiar EQ/gate/compressor (H4): copiar do canal 24 para o 23 (vazio), conferir no display, usar Desfazer, conferir de novo. Nunca copia 48 V.
- [ ] 5.2 Presets: aplicar um no canal 24 (escreve 23 valores de uma vez), conferir e Desfazer.
- [ ] 5.3 Monitor pessoal: abrir o retorno de um AUX, mexer e devolver.
- [ ] 5.4 Visões personalizadas (H8) e aparência (H7): só front, conferir que não escrevem na mesa (log do servidor sem escrita).
- [ ] 5.5 Cor e ícone por canal (H9): guardados no servidor, não na mesa.
- [ ] 5.6 Backup: exportar e conferir que o arquivo existe.

## Fase 6: perfis e Modo Simples (~15 min)
- [ ] 6.1 Criar usuário "Voluntário" (perfil basico) com PIN de teste; entrar pelo celular.
- [ ] 6.2 Ele abre direto no Modo Simples: só volume e mute dos canais permitidos.
- [ ] 6.3 O teto de +6 dB vale no painel; **tentar passar** pelo servidor (API) e anotar: hoje o servidor não confere (limite conhecido).
- [ ] 6.4 Canal protegido não aparece para ele.
- [ ] 6.5 Músico: só o próprio retorno. Leitura: não escreve.
- [ ] 6.6 Apagar os usuários de teste.

## Fase 7: dois aparelhos, QR Code e seguir (~15 min)
- [ ] 7.1 QR Code (Sistema ou passo a passo): **você** lê com o celular real e o painel abre.
- [ ] 7.2 Dois aparelhos escrevendo: mexer num fader no PC e no celular juntos; a mesa não pode derrubar (o servidor é o único escritor).
- [ ] 7.3 Seguir outro aparelho: celular segue o PC; confere que só olha e o servidor recusa escrita pelo WebSocket. Anotar que escrita por REST ainda não é bloqueada.
- [ ] 7.4 Perder o Wi-Fi do celular por 10 s e voltar: reconecta sozinho.
- [ ] 7.5 Desligar o cabo da mesa por 10 s: selo "mesa fora", controles desabilitados, volta sozinho.

## Fase 8: 48 V (só se as anteriores passaram, ~5 min)
Canal 24 mutado, nada plugado, amplificadores desligados.
- [ ] 8.1 Ligar 48 V pelo painel: a confirmação aparece; conferir o LED na mesa; desligar.
- [ ] 8.2 Macro de 48 V (se existir) só com confirmação.

## Fase 9: pendências do protocolo (opcional, ~35 min)
Seguir `TESTE_PENDENCIAS_PROTOCOLO.md`: atraso da saída, compressor da saída, faixas do gate e do GEQ, medidores acima de −11 dB, lado esquerdo/direito do DIGI.

## Fase 10: efeitos, TAP, cenas da mesa, RTA e roteamento (outro dia, ~40 min)
Seguir `TESTE_EFEITOS_ROTEAMENTO_RTA.md`. A parte 5 (roteamento) tem risco: só com a mesa sem áudio.

## Fase 11: app Android direto (sem o PC, ~15 min)
Fechar o painel do PC (a mesa aceita um escritor). No celular/tablet com o APK:
- [ ] 11.1 Conectar direto: Procurando → conectado. Selo certo.
- [ ] 11.2 Fader do canal 24, mute, reconexão com o Wi-Fi da mesa desligando e ligando.
- [ ] 11.3 Voltar ao painel do PC: reconecta sem pedir nada estranho.

## Ao terminar
- [ ] Tudo devolvido: canal 24, cenas de teste, usuários de teste, 48 V desligado.
- [ ] Mesa no estado em que estava (conferir display).
- [ ] Anotar abaixo o que falhou.

## Se algo der errado
Parar, devolver o valor anterior pelo painel ou direto na mesa, fechar o painel, anotar o passo, o que o display mostrou e a hora. Para voltar ao controle original: fechar o painel e abrir o app original da mesa.

## Registro do teste
| Data | Fase | Resultado | Observação |
|---|---|---|---|
| | | | |
