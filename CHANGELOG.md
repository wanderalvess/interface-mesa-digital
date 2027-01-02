# Histórico de versões

## 1.25.0 - 2027-01-02

- feat(nomes): os nomes dados aos canais, AUX, DCA, grupos de mute e Master aparecem em todo lugar onde só saía o número, no formato "AUX 1 (Bateria)": envios do canal, da Detalhada e de DIGI e FX, medidores da Detalhada, Grupos, Meu retorno, Músicos no celular, gerador de sinal, Fone e solo, Roteamento, USB, usuários e perfis, proteção de canais, visões, cópia para vários canais, cenas, confirmações e avisos. Sem nome, continua só o número. Na Detalhada com 8 canais em tela comum e no DIGI e FX do celular pequeno deitado, o envio fica só com o número, por falta de espaço.
- feat(registro): o Registro de alterações também traz os nomes, diz o lado da saída ("Master L (Caixas) mutado") e chama os pares de retorno de "AUX 1 e AUX 2".
- fix(mcp): a consulta do retorno pelo assistente de IA respondia sempre sem canais; agora lê os envios de verdade e traz os nomes.
- fix(mute): a confirmação do grupo de mute repetia o canal sem nome ("CH 1 (CH 1)").
- fix(app): a tela Configurações do app volta a mostrar o número certo da versão (estava parada em 1.15.0).
- fix(topo): no computador de 1280 a 1600 px, o aviso de músico pedindo retorno não empurra mais o "Sair" para uma segunda linha.
- feat(saida): dá para dar nome à saída principal (Master) e, se quiser, a cada lado (L e R), em EQ Saída > Renomear (só administrador). O nome aparece no Mixer, no EQ da saída, no Início, nos cortes de microfonia e no gerador de sinal, em todos os aparelhos. Vazio volta a "Master".
- fix(backup): quem tinha dado nome a um DCA ou grupo de mute não conseguia restaurar os nomes: o painel recusava o arquivo. Agora os nomes de canais, AUX, grupos e Master vão e voltam.
- feat(mixer): dá para escolher quantos canais ver de cada vez: 4 ou 8 na Detalhada; 4, 8, 12 ou 24 na Geral do PC, no tablet deitado e no celular deitado (no lugar de "Todos" e "Grandes"); 4, 8 ou 12 no tablet em pé; 4 ou 6 no celular em pé. Cada visão guarda a sua escolha no aparelho, e o canal que estava à vista continua na tela. Com 4, os faders e os botões ficam maiores.
- feat(retornos): a mesma escolha em Retornos e em "Meu retorno": 4, 8, 12 ou 24 canais no PC, 4, 8 ou 12 no tablet e 4 ou 8 no celular. O músico guarda a dele no próprio aparelho, sem mudar a do operador. Com 4, no celular, os canais cabem na tela sem rolar de lado.
- fix(retornos): no celular pequeno, com o par de AUX linkado, o fader do volume geral subia por cima das abas dos canais; agora tem lugar garantido.
- fix(retornos): no celular, trocar de grupo abre no primeiro canal dele (o "17–24" abria no canal 21).
- fix(retornos): no notebook, com os 24 canais, os valores em dB não encostam mais uns nos outros.
- style(telas): revisão dos encaixes no PC, no tablet e no celular, em pé e deitado: Mixer, Retornos, Canal, EQ, DIGI e FX, Grupos, Cenas, Mídia, Medição, Início e Login. Textos cortados, peças sobrepostas e botões sozinhos na linha foram corrigidos.
- change(canal): no celular e no tablet em pé, o volume do canal fica deitado, com a largura da tela de curso, e sobra mais altura para as seções.
- change(mixer): "Detalhada" e "Geral" ficam no alto, junto das ações. Na Geral do PC, com os 24 canais, os nomes aparecem em até duas linhas e a aba DCA some, porque os 4 DCA já estão na tela.
- change(mixer): o voluntário, na visão Detalhada, tem os botões M e S grandes, no lugar do espaço vazio.
- change(grupos): nomes dos canais em até duas linhas ("Guitarra Limpa" em vez de "Guitarra Li…").
- fix(demo): os medidores da demonstração andam. Antes ficavam quase sempre em "Sem sinal".
- fix(solo): o Solo ligado é âmbar também em Canal e Retornos (estava verde, a cor de ligado e de sinal).
- fix(mixer): na visão Geral do PC não ficam mais duas abas acesas ao mesmo tempo.
- fix(medicao): os gráficos ficam nítidos em qualquer tela e as letras não encolhem no celular.
- fix(login): com o celular deitado, o teclado do PIN aparece inteiro.
- fix(tela-cheia): no notebook, Sistema e Ajuda voltam a aparecer no menu.
- fix(app): o app Android fala com a mesa sempre pelo Wi-Fi. O Wi-Fi da mesa não tem internet, e o Android mandava a conversa pelos dados móveis: a mesa não respondia.
- fix(app): "Procurar a mesa" acha a mesa em qualquer endereço da rede em que o celular está (Wi-Fi da própria mesa ou roteador), inclusive a AXIOS 24 E (172.14.51.1), e diz o modelo. Só bate na porta: não derruba quem está conectado.
- feat(app): em mesa de outro modelo que não a 24S o app só mostra, como o painel do PC. O administrador pode liberar, e só se o que a mesa respondeu couber no mapa do app. Na 24 E os números parecem ser os mesmos; falta testar na mesa real.
- fix(app): sem Wi-Fi no celular, a tela de conexão diz isso em vez de culpar a mesa.

## 1.24.0 - 2026-12-31

- feat(gate): o gate do canal e do DIGI ganhou gráfico ao vivo no desenho da mesa: limiar "T" para arrastar, som que entra e que sai e aviso de aberto ou fechado. Ainda não conferido na mesa real.
- feat(eq): no EQ do canal, HP e LP se arrastam na curva, com o dedo ou o mouse; levados até a ponta, desligam. O corte aparece em linha lisa, sem degraus.
- style(canal): Resumo do canal com o EQ largo em cima e gate, compressor e atraso alinhados embaixo.
- fix(48v): mutar o canal logo antes de trocar o 48 V, ou usar "Silenciar tudo" durante a troca, não deixa mais o canal reabrir sozinho no fim.
- fix(painel): quando um celular perde o sinal, as telas dos outros aparelhos não ficam mais paradas (eram cerca de 40 segundos; agora, 1).
- fix(retornos): o volume do envio termina em 0 dB no topo do trilho.
- fix(mute): as telas mostram o canal calado por um grupo de mute ativo.

## 1.23.2 - 2026-12-30

- fix(iphone): com o painel aberto pelo ícone na Tela de Início, o topo não fica mais embaixo do relógio e, com o aparelho deitado, a barra de telas não fica mais atrás do notch.
- fix(iphone): ao desbloquear a tela ou voltar de outro aplicativo, o celular reconecta na hora, sem ficar com a tela parada nem esperar até 10 segundos.
- fix(iphone): arrastar um fader não rola a página junto, toques rápidos em − e + não dão zoom e as letras não aumentam sozinhas com o aparelho deitado.

## 1.23.1 - 2026-12-30

- fix(mixer): no painel do PC, em telas com menos de 1440 px de largura, o botão "Abrir canal" não fica mais escondido atrás dos grupos de mute (a barra do Mixer passa a ter duas linhas).
- style: as letras das telas seguem uma escala única e nenhuma fica menor que 11 px.
- chore: bibliotecas com falha conhecida atualizadas e versões fixadas.

## 1.23.0 - 2026-12-27

- feat(mixer): os 4 grupos de mute ficam na linha das abas do Mixer (ativar pede confirmação, desativar é direto). O DCA não tem mute na mesa: para calar vários canais de uma vez, use o grupo de mute.
- feat(grupos): DCA e grupos de mute podem ganhar nome (só administrador), em Grupos > Renomear. O nome aparece em Grupos e no Mixer e fica guardado no painel ou no aparelho, como os nomes dos canais.

## 1.22.0 - 2026-12-27

- feat(eq): botão "Presets" na tela do EQ do canal, ao lado de "EQ ativo": escolher, aplicar, desfazer e salvar presets sem sair do equalizador. Aparece para quem pode mexer no EQ e na dinâmica do canal.
- fix(retornos): o trilho dos envios para o retorno (AUX) agora termina na marca de 0 dB, que é o máximo da mesa. Antes continuava acima, como se desse para subir mais.

## 1.21.0 - 2026-12-27

- feat(app): Fone e solo acessível no app sem o PC, em Configurações > Mesa (modo de solo, limpar os solos e PRE/POST do fone). Falta conferir na mesa real.
- feat(sistema): USB de gravação no painel do PC, em Sistema > Mesa (só administrador): o que cada trilha REC1–16 grava no computador e em qual canal entra o que ele toca. Abre só para olhar, a troca é liberada digitando SIM e nada vai para a mesa antes de Aplicar. Falta gravar um teste com som.
- fix(fone): em Fone e solo, o modo de solo escolhido ("Um por vez" ou "Vários juntos") agora aparece em destaque; antes as duas opções ficavam iguais.

## 1.20.0 - 2026-12-23

- fix(app): o botão (ou gesto) Voltar do Android fecha a janela aberta, volta para a tela anterior e, na tela inicial, só sai no segundo toque. Antes fechava o app em qualquer tela.
- fix(eq-saida): com só o L ou só o R escolhido, os ganhos, o liga/desliga e o "Zerar ganhos" valem só para esse lado. Antes o outro lado era mudado junto, no app e no painel do PC. Com o LINK L&R ligado na mesa, os dois continuam andando juntos, e a tela avisa.
- fix(cenas): carregar uma cena com o EQ da saída diferente no L e no R devolve cada lado ao seu valor.
- fix(config): a tela Configurações > Acesso cabe no celular.
- fix(config): "Limpar registro" e "Remover perfil" perguntam antes.
- fix(canal): o Desfazer do preset continua lá ao trocar de canal ou de tela, até sair.
- change(grupos): o nome do canal aparece embaixo do número.
- change(app): aviso "Pad tocando" nas outras telas, com um toque para parar.
- change(telas): botões de atraso apagam no limite; envios com o 0 dB na mesma posição em todas as telas; razão do compressor sempre como "2,5:1"; caixas de marcar maiores; textos corrigidos sobre TAP TEMPO e uso de vários aparelhos.

## 1.19.2 - 2026-12-23

- fix(canal): na aba Presets, buscar deixava a lista em branco com o texto do preset anterior, e o Aplicar usava esse anterior. Agora a lista, o texto e o Aplicar são sempre do mesmo preset.
- change(canal): o botão Aplicar e o Desfazer ficam acima do resumo do preset, para aparecerem sem rolar no tablet.

## 1.19.1 - 2026-12-23

- change(canal): os presets saem da aba Dinâmica e ganham uma aba própria, "Presets", com um cartão para escolher e aplicar e outro para salvar e importar. A Dinâmica fica só com o gate e o compressor.

Revisão de segurança do painel (o programa do computador). Testado com os testes automáticos; não muda nada na conversa com a mesa.

- fix(seguranca): pelo WebSocket, qualquer pessoa logada (até um músico convidado) conseguia ligar a demonstração, o que tirava o painel da mesa de verdade. Agora só o administrador.
- fix(seguranca): o PIN fixo das primeiras versões está no histórico público do repositório. Ele não entra mais por outro aparelho da rede (só no próprio computador, para poder trocar) e não pode mais ser escolhido. Dois scripts de captura que o traziam escrito passam a ler a variável de ambiente `PAINEL_PIN`. **Se o seu PIN ainda é esse, troque em Sistema > Usuários.**
- fix(seguranca): PINs deixam de ficar em texto no `usuarios.json` e no `config.json`: fica só o resumo (PBKDF2). Os arquivos antigos são convertidos sozinhos ao abrir o programa. Senhas passam a 600 mil voltas (as antigas são regravadas no próximo login). Voltar para uma versão anterior depois disso exige redefinir os PINs (as senhas continuam valendo).
- fix(seguranca): trocar o PIN do administrador não cancelava o PIN antigo (uma cópia ficava no `config.json` e continuava entrando).
- fix(seguranca): acertar um PIN zerava a contagem de erros, então quem tinha um PIN válido podia tentar adivinhar o do administrador sem parar. Agora os erros só saem da conta com o tempo (5 em 15 minutos bloqueiam), o bloqueio cresce a cada repetição (1 min, 5 min, 15 min, 1 h) e muitos erros vindos de vários aparelhos travam a entrada pela rede por 5 minutos (o computador do painel continua entrando). Cada tentativa errada aparece no Registro de alterações com o IP do aparelho.
- fix(seguranca): trocar a senha ou o PIN de um usuário, desativá-lo ou excluí-lo encerra na hora as sessões abertas dele (antes continuavam valendo por até 30 dias). Mudança de perfil ou de permissões passa a valer na sessão aberta.
- fix(seguranca): a documentação automática da API (`/docs`, `/redoc`, `/openapi.json`) ficava aberta para qualquer aparelho da rede, sem login. Foi desligada.
- fix(seguranca): o painel só atende quando é aberto por IP, por `localhost` ou por um nome de rede local, e recusa pedidos que mudam alguma coisa vindos de outra página. Fecha o caminho de um site da internet comandar o painel pelo navegador de alguém da rede (importante com a entrada sem PIN ligada). Para usar um domínio próprio, liste em `servidor_web.hosts_permitidos` no `config.json`.
- fix(seguranca): limite de tamanho para tudo que chega (1 MB por pedido, 20 MB no backup, 64 kB por mensagem do WebSocket, tamanho máximo em nomes, PIN e senha) e limite de mensagens por segundo por conexão.
- fix(seguranca): cabeçalhos de segurança em toda resposta (o painel não pode ser embutido em outra página, scripts só do próprio painel, respostas da API fora do cache).
- fix(seguranca): mensagens de erro não mostram mais o texto interno do erro; o detalhe fica só no log do computador do painel.
- fix(seguranca): permissões individuais de usuário são conferidas (um "admin" escondido nas permissões de outro perfil não vale); PIN precisa ter 4 a 6 números, não pode ser sequência nem repetido, e dois usuários não podem ter o mesmo; senha nova tem no mínimo 8 caracteres.
- fix(cenas): nome de cena com nome reservado do Windows (CON, NUL…), caracteres de controle ou tamanho exagerado não vira mais nome de arquivo.
- fix(testes): os testes automáticos gravavam no `painel/usuarios.json` e no `painel/cenas_protegidas.json` de verdade. Agora usam arquivos temporários.

## 1.19.0 - 2026-12-22

Testado na demonstração e no simulador; falta o teste na mesa real (`docs/ROTEIRO_TESTE_1_19_0.md`).

- feat(cenas): "Montar cena com ajuda". A pessoa diz o que vai ter no palco e recebe uma cena com canais, retornos, DCA e grupos de mute, com os 24 canais mudos. Não mexe em Master, 48 V, ganho nem roteamento, e a mesa só muda ao carregar.
- feat(canal): medidor de redução do gate e do compressor (botão Medir) e "Voltar ao neutro" em cada um, com desfazer.
- feat(canal): o voluntário vê EQ, gate e compressor sem mexer. No app, ajustes de canal fora do perfil passam a ser recusados antes de chegar à mesa.
- feat(retornos): botão Tirar/Repor em Retornos e Meu retorno: tira um canal só daquele retorno e devolve no mesmo nível.
- feat(medicao): corte sugerido contra microfonia no equalizador gráfico da saída ou de um AUX, com prévia, aplicar e desfazer.
- feat(grupos): solo do DCA, em Grupos e no mixer.
- feat(mixer): opção de travar o volume do canal mutado (desligada de fábrica).
- feat(teclado): atalhos no computador, com a lista na Ajuda (tecla ?). O mute pela tecla M vem desligado.
- fix(layout): nos Retornos do tablet, "CH 20" a "CH 24" não quebram mais em duas linhas.
- fix(avisos): as mensagens rápidas aparecem no topo e o toque passa por elas. Embaixo, cobriam o menu do celular e o botão Repor.
- feat(cenas): a cena em uso ganha "Carregar de novo", para desfazer o que mudou depois.
- change(telas): a tela "Volume e mute" fica escondida por enquanto; o voluntário abre no Mixer.
- feat(cenas): enquanto a cena carrega, um aviso pede para esperar; no app, os textos não prometem mais 3 segundos.
- fix(cenas): a cena em uso na demonstração não aparece mais como em uso na mesa real, e a cena criada lá diz "feita na demonstração".
- fix(canal): na aba Dinâmica do celular, a página não rola mais além da barra de baixo.

## 1.18.7 - 2026-12-22

- fix(layout): revisão de espaços e quebras em todas as telas, no tablet e no celular em pé e deitado. O menu do topo cabe inteiro no tablet (cortava "Ajuda"); o Resumo do canal deixa de ter um buraco no meio (2 ou 4 colunas); os botões do Detector não se sobrepõem mais; o POST/PRE dos envios fica na mesma linha do volume; no celular deitado o "Silenciar tudo" do mixer não é mais cortado; os grupos de mute passam a se chamar "Mute 1" a "Mute 4" no cartão; "Renomear" nos Retornos cabe numa linha; na janela do DIGI a aba EQ e o botão "+1" não caem sozinhos na linha de baixo; "10k" e "20k" não se sobrepõem na miniatura do EQ; no celular o botão de música da demonstração não é mais cortado e a tela do canal tem o título "Canal".
- fix(demo): na demonstração, o EQ paramétrico dos AUX começa em 0 dB e os efeitos FX1/FX2 mostram nome e valores (antes "tipo 0" e −12 dB).

## 1.18.6 - 2026-12-21

- fix(geq): o GEQ do canal (insert de 15 bandas) deixou de ser uma pilha de 15 sliders horizontais e passou a usar o mesmo equalizador gráfico em pé do EQ da saída e dos AUX: faders verticais lado a lado com escala em dB, arrastar do ponto onde o dedo está, toque duplo volta a 0 dB, setas e Page Up/Down no teclado. A escrita na mesa é a mesma (dois ganhos por ID, a banda vizinha é preservada). O equalizador em pé passa a aparecer a partir de colunas de 38 px (antes 46), então cabe no celular deitado.

## 1.18.5 - 2026-12-21

- fix(layout): Retornos e Grupos com botões de 44 px no celular em pé (o POST/PRE também). Tela de conexão do app no celular deitado: texto à esquerda e formulário à direita, tudo visível sem rolar (antes o cartão ficava estreito e o botão Conectar ia para baixo da dobra).

## 1.18.4 - 2026-12-21

- fix(layout): botões e abas do app com 44 px de altura (o desenho pede 44; estavam em 38) no celular em pé e no tablet; o celular deitado continua compacto. O rótulo do "Mais" na barra do celular deixou de ser cortado ("Config." em vez de "Configura…"). Na Medição do app, o título do espectro não aparece mais como "2." sem existir o "1.".

## 1.18.3 - 2026-12-21

- feat(midia): tela de Mídia refeita. A fonte é escolhida em quatro blocos (Pendrive, Gravar, Bluetooth, Coaxial) com ícone e o que cada um faz. Ao lado do player e do Bluetooth fica o "Som da mídia": volume, mute e medidor L/R do canal DIGI, que antes só existiam na tela DIGI e FX. Tocar ficou grande, com anterior e próxima dos lados. O gravador ganhou passo a passo e deixou de mostrar o medidor do DIGI, que não é o som gravado. Nomes das abas simplificados.

## 1.18.2 - 2026-12-20

- fix(layout): revisão do celular deitado (760×343, 844×390, 915×412). Mixer: o número do canal não é mais cortado nem coberto pelo valor em dB; os DCA aparecem como D1 a D4. Canal: as abas Dinâmica, Envios e Resumo usam duas colunas, a curva do compressor ficou menor e o cabeçalho cabe numa linha. Grupos: "Editar" e "ON" não passam mais da borda. Retornos: o fader do AUX ganhou altura, ao lado dos botões. DIGI e FX: as faixas usam a altura toda. Mídia: o player e a lista de arquivos ficam lado a lado, sem rolar. Todas as telas: título menor, alinhado à esquerda, sem a margem de 8 rem que sobrou do botão flutuante.
- fix(midia): a tela avisa que os botões do player ainda não foram conferidos com música tocando na mesa.

## 1.18.1 - 2026-12-20

- feat(firmware): o painel e o app descobrem, ao conectar, se a mesa está no firmware 1.0.3 ou mais novo (ela pede a verificação de conexão) ou num anterior, e mostram isso em Sistema > Mesa e em Configurações > Mesa. Com firmware anterior ao 1.0.3 o painel e o app só mostram a mesa (o mapa de ajustes é o do 1.0.3) e avisam que é preciso atualizar; o administrador não pode liberar a escrita nesse caso.
- fix(sistema): o teste de conexão mostrava sempre "firmware 25.09.12", um texto fixo; agora mostra o firmware visto na conexão.
- feat(retornos): EQ gráfico do AUX em tela cheia, com botão próprio (com a miniatura da curva) em vez de escondido no modal do compressor. Fader novo em todos os GEQ (retorno e saída): o valor anda o quanto o dedo andou (um toque não faz a banda pular), coluna inteira como área de toque, alça larga, escala de ±12 dB, toque duplo volta a 0 dB e setas do teclado de 0,5 em 0,5 dB. No celular em pé, uma linha por banda.
- fix(app): a tela de conexão dizia "um controle por vez"; no firmware 1.0.3 a mesa aceita dois aparelhos juntos.
- feat(evolucao): cada melhoria diz onde funciona (no app sem o PC, só com o PC, ou nos dois), com filtro; no app a tela abre mostrando o que funciona nele. Lista "A seguir" atualizada.
- fix(firmware): o motor da Duonn só fala com a mesa depois que ela pede a verificação de conexão (antes gravava a trava do player ao conectar, mesmo numa mesa de firmware anterior).

## 1.18.0 - 2026-12-20

- feat(medicao): gerador de sinal da mesa (ruído branco, ruído rosa e senoide) na tela Medição, só para o administrador. Confirma antes de ligar, limita o volume a −20 dB e desliga sozinho ao sair da tela.
- feat(servidor): escrita do gerador (0x0AD1..0x0ADE) liberada; fica fora de cenas, fotos de configuração e macros.
- docs(mapa): gerador, tipos e faixas dos efeitos, 48 V, LINK L&R, SAVE/CALL de cena e contador de clientes mapeados na mesa real.

## 1.17.1 - 2026-12-19

- fix(retornos): no celular, com o par de AUX linkado, a janela "Ajustes do AUX" abria mais larga que a tela e cortava o X e os sliders.
- test: GEQ do insert, mute/solo do par, compressor do AUX 7, balance/PAN e atraso de 40 ms testados no celular com a mesa real.

## 1.17.0 - 2026-12-19

- feat(app): o app Android avisa quando sai uma versão nova e atualiza por dentro (baixa o APK da release e abre o instalador do Android).
- feat(mixer): no celular deitado, escolha Todos (24 canais e DCA de uma vez, sem rolagem) ou Grandes (8 canais); sem o botão + Visão.
- feat(retornos): mute e solo valem para o par de AUX linkado; compressor e detector do AUX editáveis; atraso do AUX até 40 ms (firmware 1.0.3).
- feat(mapa): compressor e detector do AUX, USB de gravação (REC IN com L/R) e filtros HP/LP mapeados no firmware 1.0.3.
- fix(testes): teste da rampa de cenas usa porta livre.
- feat(firmware): suporte ao firmware 1.0.3 da mesa no painel do PC (sidecar) e no app (motor dentro do APK): verificação de conexão nova da Duonn, keepalive e assinatura dos comandos. Dois aparelhos ao mesmo tempo testados.
- feat(eq): RTA da própria mesa no EQ do canal; banda 1 e 5 em sino ou prateleira; GEQ do insert (A e B) por canal.
- feat(dinamica): sidechain do gate e do compressor, detector e decaimento em ms, com as faixas do 1.0.3.
- feat(envios): PRE ou POST direto no botão do envio.
- feat(sistema): tela Fone e solo (fonte do fone e modo de solo), só no painel do PC.
- fix(solo): ligar ou desligar o solo não apaga mais a fonte do fone (bit 15 no 1.0.3); IDs da mídia corrigidos para o 1.0.3.

## 1.15.0 - 2026-12-16

- feat: tela de Roteamento de entradas e saídas (Sistema > Mesa, só administrador). Abre só para olhar; para trocar é preciso digitar SIM. Tem botão "Voltar ao padrão de fábrica". Nunca entra em cena nem em configuração guardada. Testada na mesa real.
- feat: botão "Limpar solo" e aviso quando a mesa está ocupada por outro aparelho.
- feat: a busca da mesa na rede aceita qualquer modelo AXIOS e anota qual é. Se a mesa responder com outro modelo que não a 24S, o painel só olha e o administrador pode liberar de propósito.
- feat: ferramentas ANTES_DE_ATUALIZAR e DEPOIS_DE_ATUALIZAR (só leitura): guardam uma foto da mesa e dizem depois se ainda é seguro escrever.
- docs: checklist do dia da atualização da mesa e análise da interface nova da Duonn (firmware AX24S DUONN-RD 1.0.2).
- docs: mapeamento na mesa de PHONES, efeitos, TAP TEMPO, DIGI, grupos de mute e filtros HP/LP; tipo e inclinação dos filtros e bypass do EQ no painel.

## 1.14.1 - 2026-12-11

- build: front novo atualizado
- fix(front): botões de 44 px nas telas de conteúdo e janelas no celular, janela mais alta no celular deitado e editor de macro arrumado

## 1.14.0 - 2026-12-11

- build: front novo atualizado
- feat(app): cenas, canais protegidos, macros e backup no app sem o PC; exportar arquivos funciona no APK
- fix(app): Zerar ganhos do EQ da saída funciona no app sem o PC (antes chamava o servidor)

## 1.13.0 - 2026-12-11

- feat: ícone único em grafite e azul (app Android, atalho do Windows, navegador e logotipo)
- feat!: front antigo removido; o endereço principal abre sempre o painel
- docs: O que falta atualizado (feito em 11/12, itens antigos riscados e recomendações para as decisões em aberto)
- build: front novo atualizado
- feat: cena em arquivo (exportar e importar), tela de carregamento na cor do tema e preparo para iPhone/iPad
- build: front novo atualizado
- feat(front): registro de alterações com filtro e exportação (app e painel do PC), macro com cena e restos de layout
- feat: teto de +6 dB do voluntário vale no servidor, macro carrega cena e registro de alterações no painel

## 1.12.2 - 2026-12-10

- feat(front): Ajuda dentro do painel (guias, passo a passo e glossário abrem embaixo, sem sair do app), Sistema e Retornos revisados, letras e toque ajustados
- fix(front): Retornos sem rolagem de lado e com faixas largas no celular, título do EQ do canal, área de toque das bandas do EQ e botão de importar macro

## 1.12.1 - 2026-12-10

- fix(front): botões desabilitados com cara de botão, seletor dos Pads no tamanho certo, rótulos dos envios do canal numa linha e salvar cena em destaque
- fix(front): Mutar do retorno, 48 V e demais botões de alternar ligados não perdem a cor com o toque; perigo ligado fica em vermelho aceso
- fix(front): botões ligados mantêm a cor no hover, Silenciar/Desmutar tudo num botão só, 0 dB dos envios no mesmo ponto dos outros faders

## 1.12.0 - 2026-12-09

- build: front novo atualizado
- feat: corta-graves (HP) do canal ajustável pelo painel (20 a 400 Hz); a escrita ainda precisa ser confirmada na mesa
- feat: uma tela de retorno por pessoa (operador vê Retornos, músico vê Meu retorno); Monitor pessoal vira Músicos no celular
- fix(front): Mixer sem a cena repetida, fileiras de 12 canais, alça do fader igual no tablet e DCA ligado em verde
- feat(front): EQ da saída em quatro seções com abas (Paramétrico, GEQ, Compressor, Atraso e filtros), sem rolagem
- feat(front): Início vira painel da mesa (saída, cena, alertas de solo e 48 V e os canais ao vivo)
- feat(front): visual novo (grafite e azul, cantos arredondados, botões com relevo e faders com alça clara)

## 1.11.0 - 2026-12-09

- fix(front): cartão do Canal e topo no tablet em pé
- feat(front): login, Início e navegação do celular redesenhados
- feat(front): Mixer do notebook com moldura compacta e abas na mesma linha
- refactor(front): mixer.css dividido por tela; allowBackup desligado no app

## 1.10.0 - 2026-12-07

- feat(front): Mixer e telas do tablet, Medição, Configurações e EQ da saída
- build: front novo atualizado
- feat(front): Master ao lado na Detalhada do tablet, abas DIGI e DCA separadas, ajustes da faixa compacta
- feat(front): aba MASTER e DIGI no Mixer, envios do DIGI, Detalhada no tablet, configurações guardadas

## 1.10.0 - 2026-12-06

- **Mixer**: aba DIGI própria e aba MASTER (L e R grandes) nas telas estreitas; em tela larga, e na visão Detalhada do tablet deitado, o Master fica ao lado. A visão Detalhada agora cabe no tablet deitado (a partir de 1000 px).
- **DIGI**: envios para os AUX 1 a 8 (tela DIGI e FX e faixa DIGI em cada AUX). Leitura confirmada no app original; a escrita ainda precisa ser testada na mesa.
- **Retornos**: o nome do canal renomeado aparece também em faixas estreitas.
- **EQ Saída**: o GEQ de 15 faixas cabe sempre na largura, sem rolagem lateral.
- **Mídia**: o Bluetooth mostra o nível (entra pelo DIGI).
- **DIGI e FX**: guia curto de como usar os efeitos.
- **Configurações guardadas** (Configurações > Mesa): guardar tudo o que está na mesa, repor, desfazer, exportar e importar em arquivo. Não inclui 48 V, Hi-Z nem roteamento.

## 1.9.5 - 2026-12-06

- build: front novo atualizado
- fix(front): glossário da Ajuda legível; notas da 1.9.5

## 1.9.5 - 2026-12-06

- **Ajuda**: as explicações do glossário agora aparecem em texto normal, sem passar da tela.

## 1.9.4 - 2026-12-06

- build: front novo atualizado
- docs: notas da 1.9.4 e build do front
- feat: Configurações em abas, teclado no editor de Visão, presets no app direto
- feat(medicao): RTA no aparelho (tablet) com microfone próprio
- feat(medicao): cálculo do RTA no aparelho e mapa do áudio USB da mesa

## 1.9.4 - 2026-12-06

- **Configurações em abas** (Mesa, Acesso, Registro, Sobre), com a explicação de como outros aparelhos conectam.
- **Teclado** não cobre mais os campos do editor de Visão.
- **Medição**: RTA no próprio aparelho (tablet), com o microfone dele.
- **Ajuda**: glossário com busca.
- **Presets de canal** no app direto.

## 1.9.3 - 2026-12-06

- docs: changelog e Evolucao da 1.9.3
- docs: changelog e secao Evolucao com as versoes 1.9.1 e 1.9.2
- feat(front): tela Ajuda com glossário e busca dos termos do painel

## 1.9.3 - 2026-12-06

Só texto: o histórico de versões e a seção Evolução do app agora descrevem a 1.9.1 e a 1.9.2 em linguagem simples. Nada mudou no funcionamento.

## 1.9.2 - 2026-12-06

Conferimos na mesa real as escritas da 1.9.0 e medimos até onde cada controle vai no app original; o painel agora usa essas faixas.

### Novo no painel e no app
- **Escritas conferidas na mesa**: atraso da saída, compressor da saída e gate do canal 24 foram mudados pelo painel e a mesa guardou exatamente o esperado (foto completa antes e depois). O atraso do MAIN R acompanha o do MAIN L, como supúnhamos. A mesa voltou ao estado original.
- **Faixas corrigidas**: gate com ataque de 3 a 200 ms, espera de 0 a 2000 ms e decaimento de ×2 a ×32; compressor da saída com ataque de 3 a 1000 ms, liberação de 10 a 5000 ms, ganho de 0 a +20 dB e limiar de −80 a 0 dB. Antes o painel parava cedo demais (ex.: ganho só até +12 dB) ou deixava passar valores que o app original não aceita.
- **GEQ da saída no celular em pé**: as 15 bandas agora cabem na tela, sem rolar para o lado (antes só 7 apareciam).

### Bastidores
- O número de versão do app Android (versionName) agora acompanha o do painel automaticamente a cada lançamento.
- A mesa não limita nenhum valor escrito: quem impõe as faixas é só o painel e o app original.

### Limites conhecidos
- Falta calibrar os medidores acima de −11 dB.
- Os degraus intermediários do decaimento do gate (entre ×2 e ×32) não foram medidos.
- O APK continua assinado com uma chave nova a cada versão: para atualizar é preciso desinstalar o app antes (isso apaga os dados locais dele).

## 1.9.1 - 2026-12-06

### Novo no painel e no app
- **Tela Início renovada**: mostra o estado da saída principal (Master) logo no topo — aberto, mutado ou com um lado só mutado — com o botão Mutar/Desmutar saída para quem tem permissão. A ajuda ficou recolhida no fim da tela.
- **Primeiro acesso e login**: ajustes no fluxo de primeiro acesso e na autenticação, feitos junto com os testes de PIN opcional.
- **Mixer**: ajustes de estilo na tela do mixer.

## 1.9.0 - 2026-12-06

Medimos com a mesa de verdade o atraso e o compressor da saída principal, o gate do canal e os medidores do DIGI, e o painel passou a usar o que descobrimos. A mesa voltou ao estado original depois de cada medição.

### Novo no painel e no app
- **Atraso da saída principal** na tela EQ Saída: de 0 a 10,0 ms, em botões −1, −0,1, +0,1, +1 e Zerar, valendo para L e R juntos ou para um lado só. Serve para alinhar as caixas de apoio do fundo.
- **Compressor da saída**: limiar, ataque, liberação e ganho agora se ajustam na tela EQ Saída (a razão continua só de leitura).
- **Gate do canal completo**: ataque, espera (hold) e decaimento (decay) na tela do canal, em Dinâmica, além do limiar que já existia.
- **Seção Evolução** (Sistema > Ajuda, e Configurações no app): o que ficou disponível em cada versão, o que falta conferir na mesa e o que vem a seguir.

### Descobertas do protocolo (medidas na mesa)
- Atraso da saída: unidade de 0,1 ms, máximo de 10,0 ms.
- Compressor da saída: ataque, liberação, limiar e ganho (os IDs que o painel já supunha estavam certos).
- Gate: ataque, decay e hold do canal. O limiar já era conhecido.
- DIGI: o lado esquerdo é o byte baixo do medidor e o direito é o byte alto.
- A faixa do GEQ da saída (±12 dB) foi reconfirmada.

### Limites conhecidos
- Os novos controles foram conferidos no simulador e a leitura na mesa real; a escrita pelo painel foi conferida na 1.9.2.
- As faixas do gate (ataque 1 a 200 ms, espera 0 a 2000 ms, decaimento ×1 a ×10) e do compressor da saída são supostas dentro do que vimos; os extremos reais ainda não foram medidos.
- O atraso do MAIN R é deduzido do MAIN L (mesmo deslocamento dos demais IDs da saída).
- Falta calibrar os medidores acima de −11 dB.

### Bastidores
- A mesa só aceita um controle por vez: dois clientes ao mesmo tempo, ou conexões muito seguidas, podem travar a porta de controle até reiniciar a mesa.

## 1.8.0 - 2026-12-05

Primeira versão com o app Android (APK) na Release. Conferida em tablet e celular no modo demonstração; **ainda não foi testada na mesa de verdade** (os códigos dos botões de Mídia não foram calibrados na mesa).

### App Android (modo direto, sem o PC do painel)
- **Primeiro APK**: o app fala direto com a mesa (porta 8088), com demonstração em mesa simulada, nomes de canais e retornos guardados no aparelho, 48 V, DCA, grupos de mute e EQ do canal. Ícone próprio, tela de carregamento animada, barra de status na cor do tema.
- **Telas**: Mixer, Retornos, DIGI e FX, EQ Saída, Grupos, Canal, **Mídia** (player USB, gravador, Bluetooth, coaxial, com os comandos da mesa montados no próprio app), **Pads** (12 tons sintetizados no aparelho, volume e troca suave) e **Configurações**.
- **Contas no aparelho**: perfis (Administrador, Operador, Voluntário no Modo Simples, Só olhar). PIN opcional, **obrigatório só para o administrador**. A sessão fica lembrada até tocar em Sair (ou 12 h, ou ao abrir o app, à escolha). O PIN fica guardado só como resumo e protege contra mexida casual, não contra acesso técnico ao aparelho.
- **Configurações** (só administrador): endereço da mesa com reconexão, tema, manter a tela acesa, sessão, perfis e PIN, **registro de alterações** (quem mexeu em quê e quando; guarda os últimos 500, só no aparelho) e a versão do app.
- **Celular e tablet**: layouts em pé e deitado revisados no Xiaomi (celular e tablet): faders, M/S, Master, EQ em duas colunas, seletor de tema, tela de conexão com espera animada e dica de Wi-Fi.

### Painel (PC e navegador)
- **Modo Simples** para voluntários (mutar e volume em botões grandes, teto de +6 dB, só na tela).
- **Mixer**: visões personalizadas (+ Visão), aparência (Normal, Analógico, Palco) e densidade, cor e ícone de instrumento por canal, copiar EQ, gate e compressor entre canais (com Desfazer).
- **Cenas**: canais protegidos com cadeado (só o administrador altera).
- **Medição**: alinhamento de duas caixas, tempo de chegada no sweep, aviso de possível microfonia; RTA ao fundo no EQ da saída.
- **Visual**: fonte Inter embutida, tokens de espaço e cantos, 6 temas (Alto contraste removido), seletor de tema com miniaturas, medidor com zonas, catálogo visual.
- **Rede**: QR Code do endereço do painel e "seguir outro aparelho" (só olhando).
- Demo com som, backup completo, macros, gráfico do compressor.
- Barra do navegador na cor do tema e tela de carregamento também no painel.

### Bastidores
- GitHub Actions passa a gerar o APK de teste e anexá-lo na Release (job `android`).
- Roteiros guiados novos: placa de som USB (gravar no PC e mandar áudio à mesa) e teste total na mesa (11 fases).
- 580 testes automáticos passando no front (tipos, telas e protocolo).

### Limites conhecidos
- Nada disto foi testado na mesa de verdade (teste noturno é da igreja); os comandos de mídia ainda não foram calibrados com a mesa.
- Sem versão para iPhone: no iPhone, usar o painel do PC no Safari (ainda sem teste).
- Itens que dependem do servidor do PC (cenas, medição, QR Code, seguir aparelho) não existem no app direto.

## 1.7.0 - 2026-11-29

- feat: instalador Windows, primeiro acesso com PIN, onboarding e modos de abertura

## 1.6.2 - 2026-11-29

- feat(front): sistema por categorias, aviso Como reconectar e menu de telas compacto na tela cheia

## 1.6.1 - 2026-11-28

- feat: painel novo passa a ser o padrao nas instalacoes novas

## 1.6.0 - 2026-11-28

- feat: atualizacao pelo proprio painel e modo tela cheia

## 1.5.0 - 2026-11-28

- feat(front): telas no padrao da mesa e do AX Control, sem rolagem e na largura toda

## 1.4.0 - 2026-11-28

- chore: tira o material do fabricante (software-original) do git e ajusta as pendencias
- feat(release): ATUALIZAR.bat (troca so o programa) e PIN inicial visivel no .exe
- feat(front): fader com curva de mesa, tela do canal mais completa, nome do AUX
- chore: revisao geral, PIN fora do git e do executavel, docs atualizados
- feat(painel): tela Inicio, Ajuda dos recursos novos e roteiro de mapeamento
- feat(painel): descoberta automatica da mesa na rede
- feat(painel): monitor pessoal (musico pede acesso ao proprio retorno)
- feat(painel): presets por canal (EQ, gate e compressor) com desfazer
- feat(ferramentas): roteiro guiado das pendencias do protocolo na mesa
- feat(painel): novo front (Vite + Preact + TypeScript) com todas as telas, em /novo/
- fix(painel): celula vazia cinza na grade da tela Sistema (PC)
- fix(painel): lista da tela Sistema nao encolhe em janela baixa; tema ativo sem faixa colorida
- style(painel): tirar cara de IA do resto do painel (gradientes, brilhos, blur, cantos redondos demais)
- fix(painel): resumo de permissões sem colchetes nem lista vazia
- fix(painel): estilo dos botões de ação horizontais dos modais de usuário
- style(painel): limpar interior dos modais (passos, campo de IP, avatares e papéis de usuário)
- style(painel): modais mais sóbrios, sem borda de destaque, blur nem ícone em tile
- feat(medicao): Fase 1 do briefing - RTA, sweep e RT60 em nova aba (admin)
- fix(mcp): remover confirmar_48v de carregar_cena e orientar carregar no painel se exigir 48V
- fix(mcp): remover overrides e proibir terminantemente fader > 0dB e acionamento de 48V pela IA
- fix(mcp): reestruturar para API HTTP pura, eliminar modo direto e adicionar Human-in-the-Loop em 48V e teto 0dB
- fix(pwa): pre-carregamento resiliente com allSettled, deteccao de contexto seguro/HTTPS e suporte a SSL no servidor
- fix(retorno): restaurar observer do banner demo, usar obterIdCanal/idAuxMaster e escapar HTML do nome do canal
- fix(mcp): corrigir chamada de salvar e carregar cenas no GerenciadorCenas e adicionar testes unitarios
- fix(retorno): corrigir acesso ao estado e comando websocket de envio na tela meu retorno
- feat(mcp): implementar servidor FastMCP para controle seguro da mesa por IA
- feat(retorno): implementar modo Meu Retorno dedicado para musicos no celular
- feat(pwa): adicionar suporte a PWA com manifest, service worker e instalacao standalone

## 1.3.0 - 2026-11-15

- test: ignora mensagens de medidores nos testes de WebSocket
- feat: tela de abertura animada na janela nativa
- fix: espera o servidor subir antes de abrir a janela e registra erros
- fix: abre no navegador quando a janela nativa (pywebview/pythonnet) falha

## 1.2.0 - 2026-11-15

- fix(ui): tornar Studio Forge o tema padrao e adicionar ao seletor de temas
- feat(ui): estender acabamento Studio Forge a todas as telas, modais e subsecoes
- feat(ui): implementar redesign industrial Studio Forge na aplicacao

## 1.1.5 - 2026-11-14

- Tela de canal do DIGI (botao DIGI na barra e clique no Mixer): volume, mute, pan, atraso e fase; barra com os 24 canais; IDs do DIGI confirmados no app original

## 1.1.4 - 2026-11-14

### Equalizador da saída

- **"Zerar ganhos" pede confirmação**: antes zerava as 7 bandas com um toque só. Agora aparece "Zerar ganhos do EQ?" com aviso para abaixar o volume.
- **Bypass e ganho valem para L e R**: o painel agora manda o comando para os dois lados da saída principal, com o LINK L&R ligado ou não.
- **Textos mais claros**: chips HP e LP (iguais aos do EQ do canal), título único, aviso "mexa com o volume baixo" junto ao controle de ganho e atraso mostrado como "Sem atraso" ou "Com atraso".
- **Correção**: o botão de bypass podia mostrar "EQ desligado" antes de ler a mesa; agora começa como "EQ ativo".

## 1.1.3 - 2026-11-14

### Mixer

- **Fader da mídia no Mixer**: depois do CH24 aparece a faixa **DIGI · Mídia**, por onde entra o som do Player USB, do Bluetooth e do Coaxial. Tem fader, mute e medidor; o lado L e o R se movem juntos, como na mesa. Testado na mesa real. Aparece só para quem pode mexer no Master.
- **Escala dos faders mais completa**: agora tem as marcas −50, −60 e −70 dB. Abaixo de −70 o fader continua vazio até o −∞ porque a mesa ainda não foi medida nesse trecho.

### Equalizador do canal

- **Gráfico do EQ redesenhado**: grade de dB e de frequência, curva mais nítida e bolinhas numeradas das bandas, sem distorcer quando a tela muda de tamanho. Toque numa bolinha para escolher a banda.

## 1.1.2 - 2026-11-14

### Correções no Modo Demonstração

- **A mesa virtual agora sempre liga**, mesmo que outro programa do computador esteja usando a porta dela. Antes, o painel ficava "desconectado" e os faders ficavam todos em −∞.
- **Avisos não se repetem mais**: o mesmo aviso não empilha e aparecem no máximo 3 de uma vez. Antes, dezenas de avisos cobriam o mixer.
- **O banner amarelo não cobre mais o topo do painel** (título, cena atual e botão Silenciar tudo), no computador e no celular. No celular, o banner ficou mais curto.

### Outros

- As notas de cada versão publicada no GitHub agora trazem a apresentação do painel, as funcionalidades e a autoria.

## 1.1.1 - 2026-11-14

### Correções

- O programa (MesaDigital.exe) agora mostra as notas da versão em "Sobre e novidades". Na 1.1.0 aparecia "Sem notas de versão."

## 1.1.0 - 2026-11-14

Melhorias na entrada do painel.

### Novidades

- **Tela de abertura** com o nome do painel, a versão e o que está acontecendo ("Conferindo seu acesso..."). Antes, aparecia por um instante o painel vazio antes do login.
- **Ajuda direto no login**: dá para abrir a ajuda antes de entrar.
- **Sobre e novidades no login**: mostra a versão instalada, se a mesa está conectada e o histórico de versões.
- Notas da versão escritas em linguagem de quem opera.

## 1.0.0 - 2026-11-14

Primeira versão estável do painel da mesa Duonn AXIOS 24S.

### Para quem opera

- **Mixer completo pelo celular, tablet ou PC**: volume em dB, mute, nome do canal, 48 V com confirmação, EQ, gate e compressor de cada canal.
- **Retornos (AUX)**: envios por canal, master de cada AUX, GEQ e compressor do retorno.
- **Saída principal**: GEQ de 15 bandas, EQ e compressor da saída.
- **DCA e grupos de mute**, com confirmação antes de ativar um grupo.
- **Cenas**: salvar, renomear e carregar, com aviso quando a cena liga o 48 V.
- **Medidores** calibrados em dB.
- **4 temas visuais** (Clássico, Palco, Claro e Alto contraste) pensados para a igreja escura ou com sol.
- **Modo emergência**: página única para silenciar e controlar o básico direto pelo celular.

### Acesso e segurança

- Entrada por usuário e senha ou por PIN rápido.
- Perfis de acesso editáveis pelo administrador (por exemplo, Voluntário só mexe em volume e mute; modo Leitura só olha).
- A senha inicial do admin é sorteada no primeiro início e aparece na janela do painel.

### Ajuda

- Ajuda offline com guia de referência, problemas comuns e rede da mesa.
- Modo Demonstração com mesa virtual, para treinar sem mexer no som.

### Cuidados conhecidos

- Só um programa pode falar com a mesa por vez: feche o app original antes de abrir o painel.
- Controles de mídia (player/gravador) ainda não foram calibrados na mesa real.
