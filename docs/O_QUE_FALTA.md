# O que realmente falta

Atualizado em 2026-12-11 (a revisão completa de código, testes e documentos foi em 2026-11-27; em 2026-12-11 os itens que já estavam feitos foram riscados e entrou a seção "Feito em 2026-12-11"). **Esta é a lista única**: os outros documentos de planejamento são histórico ou roteiro. Quando algo daqui for feito, risque aqui.

Estado em uma frase (2026-12-11, versão 1.12.2): o painel novo é o padrão das instalações novas (`"front": "novo"`), tem **todas as telas** do antigo e mais várias, com 691 testes do front e 660 do Python (os que rodavam o front antigo saíram com ele) passando; o protocolo e as escritas de atraso, compressor e gate foram conferidos na mesa em 05 e 06/12, **mas o teste guiado do painel inteiro (A1) e vários recursos novos ainda não passaram pela mesa real**. O front antigo foi removido na 1.13.0.

## Feito em 2026-12-11 (sem a mesa)
- **Teto de +6 dB do voluntário no servidor.** Antes só o front segurava; agora o servidor limita o fader de canal a +6 dB para o perfil só de volume e mute, por REST e por WebSocket, inclusive pelo Mixer completo. Se alguém com mais permissão deixou o fader acima disso, o voluntário pode descer, mas não subir.
- **Macro com "Carregar cena".** Uma cena por macro, sempre o primeiro passo; exige a permissão de carregar cenas, respeita os canais protegidos, pede confirmação ao executar e entra no Desfazer. Cena que muda o 48 V de algum canal é recusada na macro (continua só pela lista de cenas, com a confirmação de sempre).
- **Registro de alterações.** No app: filtro por pessoa e por dia e exportar em CSV (compartilhar no celular, baixar no PC). No painel do PC: registro novo no servidor (Sistema > Quem usa o painel > Registro de alterações, só administrador; guarda as últimas 2000 linhas em `auditoria.json`, fora do git, do instalador e do backup).
- **Falha de permissão corrigida.** Pelo WebSocket, os comandos de DCA (incluir canal, esvaziar, ligar), grupos de mute (incluir canal, ativar, esvaziar), zerar o EQ do canal e salvar cena não conferiam o perfil: um usuário "só olhar" conseguia dá-los se montasse a mensagem à mão. Agora seguem as mesmas regras dos endpoints REST.
- **Cena em arquivo.** Exportar uma cena em `.json` e importar de arquivo, na tela Cenas. Importar só guarda: não mexe na mesa nem troca a cena em uso. É a alternativa sem servidor à "comunidade de presets" (G1).
- **Layout.** EQ do canal no celular deitado mostra frequência, ganho e largura sem rolar (em 844×390; em 740×360 rolam 20 px); tela de conexão do app centralizada no tablet em pé; texto "celular" virou "este aparelho"; editor de macro com os campos no padrão visual.
- **Temas.** Roteiro automático percorreu 14 telas × 6 temas × 4 tamanhos (390×844, 844×390, tablet em pé e 1366×768), no app e no painel do PC, medindo contraste de texto e rolagem lateral: nenhuma rolagem lateral, nenhum erro de script e um único contraste abaixo de 4,5:1 (selo "Mesa conectada" no tema Claro, 4,28:1), corrigido. Não mede texto sobre degradê nem substitui olhar no aparelho de verdade.
- **Tela de carregamento** segue o tema escolhido (era sempre âmbar, enquanto o app abre em grafite e azul).
- **iPhone e iPad (preparo, sem aparelho para testar):** ícone e modo aplicativo ao "Adicionar à Tela de Início" e campos com 16 px só no Safari do iOS, para a página não dar zoom ao tocar num campo.

### App sem o PC (2026-12-11, versão 1.14.0)
A igreja usa só tablet e celular, sem o servidor do PC. O que existia só com o PC e passou a existir no app, guardado no aparelho:
- **Cenas** (tela Cenas no app): salvar, carregar com os faders subindo em 3 s, renomear, excluir, exportar e importar. A cena do app **não mexe em 48 V, Hi-Z nem roteamento** (as mesmas exclusões das Configurações guardadas); o arquivo é o mesmo do painel do PC.
- **Canais protegidos** nas cenas.
- **Macros**, com os mesmos passos do PC (inclusive "Carregar cena") e Desfazer.
- **Backup do app** em um arquivo (Configurações > Mesa): cenas, macros, presets, nomes e cores, configurações guardadas, visões e aparência. Perfis e PINs não entram. Restaurar não manda nada para a mesa.
- **Aparência do mixer** (Normal, Analógico, Palco e tamanho) e **Catálogo visual**, em Configurações.
- **RTA ao fundo** no EQ da saída, pelo microfone do aparelho.
- **Procurar a mesa** na tela de conexão: tenta o endereço digitado, o do Wi-Fi da mesa e o do cabo. Não varre a rede.
- **Exportar arquivos no APK**: o Android não baixa arquivos de dentro do app, então nenhuma exportação funcionava no tablet (presets, macros, configurações guardadas, registro). Agora o app abre a tela de compartilhar do Android. **Não testado em aparelho**: o código nativo só é compilado na geração do APK.
- **Zerar ganhos do EQ da saída** no app chamava o servidor do PC e falhava; corrigido.

Continua só com o PC: vários aparelhos ao mesmo tempo, Músicos no celular / Meu retorno, seguir outro aparelho e a medição com sweep. A mesa aceita uma conexão só; sem um ponto central não há como.

A conferir no tablet: cena carregando na mesa real (canal 24 primeiro), exportar e importar pelo compartilhar do Android, RTA ao fundo e Procurar a mesa no Wi-Fi AXIOS24S.

Próximo passo combinado: **Firebase por último** (conta, igreja e sincronização do que está acima).

### Recomendações para as decisões em aberto (2026-12-11)
- **Cor única do app:** adotar o grafite e azul do tema Forge como identidade (é o que o app mostra desde a 1.12.0). A tela de carregamento já segue o tema. Falta só o **ícone do launcher**, ainda âmbar sobre preto: trocar exige regerar os ícones (`painel/app-android/gerar_icone.py`) e gerar um APK novo. Não foi trocado porque muda a cara do app na tela do aparelho: confirme antes.
- **iOS / Safari:** não fazer app nativo (exige Mac, Xcode e conta Apple paga por ano). Usar o painel do PC no Safari, adicionado à Tela de Início. O preparo acima está feito; o resto depende de um iPhone na mão (tela cheia não existe no iPhone, só o modo aplicativo; conferir toque nos faders e reconexão do WebSocket ao desbloquear a tela).
- **Contingência B, C e D:** o app Android direto, que não existia quando o plano foi escrito, cobre os cenários do plano C (um aparelho reserva controlando a mesa sem PC) sem Termux. O plano B (mini PC no rack, sempre ligado) continua sendo o único que mantém **vários aparelhos ao mesmo tempo** sem o notebook: vale comprar só se isso fizer falta nos ensaios e cultos de meio de semana. O plano D (app original da mesa) não pede nada: é só deixar anotado o endereço. Ver `PLANO_CONTINGENCIA_SEM_PC.md`.
- **Comunidade e nuvem de presets (G1, G2):** não fazer. Exige servidor, contas e moderação para uma igreja só. A troca por arquivo cobre o caso real: presets e macros já exportavam; cenas passam a exportar hoje; o backup completo leva tudo de uma vez.

## A. Depende de você, na igreja, com a mesa
Na ordem em que eu faria. Em todos: amplificadores desligados, nada ligado no canal 24, app original fechado (a mesa aceita um controle por vez).

| # | O que | Quanto | Como |
|---|---|---|---|
| 1 | **Teste guiado do painel novo** (e a troca do front: `"front": "novo"` no `config.json`) | ~40 min | `painel/docs/ROTEIRO_CORTE.md` seção 3 e `docs/TESTE_PAINEL_NA_MESA.md` |
| 1b | ~~Painel novo como padrão~~ | feito | Feito em 2026-11-28 (versão 1.6.1): `config.exemplo.json` agora traz `"front": "novo"`. Quem já tem instalação mantém o `config.json` dela; para voltar ao antigo é só trocar a chave para `"antigo"` (vale na hora) |
| 2 | **Pendências do protocolo**: atraso da saída (o mais importante, para as caixas do fundo), compressor da saída, faixas do gate e do GEQ, medidores acima de −11 dB e lado esquerdo/direito do DIGI | ~35 min | `docs/TESTE_PENDENCIAS_PROTOCOLO.md` |
| 3 | **Parte 2**: efeitos (FX), TAP TEMPO, cenas gravadas na mesa, RTA da mesa e roteamento (INPUT/OUTPUT/USB) | ~40 min, pode ficar para outro dia | `docs/TESTE_EFEITOS_ROTEAMENTO_RTA.md` |
| 4 | **Presets e monitor pessoal com a mesa de verdade**. Um preset escreve 23 valores de uma vez: teste primeiro no canal 24, e confira o Desfazer | ~15 min | cartão Presets na tela do canal; Retornos > Monitor pessoal |
| 5 | **Medidores no celular**: o simulador manda nível zero, então ninguém viu as barras se mexendo | ~5 min | tela Mixer, com música no Bluetooth |
| 6 | **Procurar a mesa na rede**: confirmar que a página dela responde na porta 80 com o título `AXIOS24S` | ~2 min | Sistema > Conectar à mesa > Procurar |
| 7 | **Trocar o PIN** de qualquer instalação feita a partir de uma versão (zip) anterior a 2026-11-27: todas saíram com o **mesmo PIN fixo**, que entra como administrador | ~2 min | no `config.json` da pasta do programa, apague a linha `"pin"` e reinicie: o painel mostra um PIN novo na janela. Depois confira os usuários em Sistema |
| 8 | **Rede com dois roteadores** e teste de cobertura do Wi-Fi no fundo da igreja | ~30 min | `painel/web/ajuda/rede.html` |
| 9 | **USB / placa de som da mesa** (driver Meibaisi/ASIO) para a medição da sala | ~15 min | `docs/BRIEFING_PROJETO_SOM_IGREJA.md` fase 0 |

**Medido na mesa em 2026-12-05 (item A2, pelo Claude controlando o app original; a mesa voltou ao estado original em todos os casos):** atraso da saída `0x09F9` = 0,1 ms por passo, máximo 10,0 ms; compressor da saída `0x09FC` attack (0,1 ms), `0x09FD` release (0,1 ms), `0x09FE` threshold (0,1 dB, bit 15 = negativo), `0x09FF` gain (1200 = 0 dB); gate do canal (CH24) `0x05D5` threshold (já conhecido), `0x05D7` attack (ms inteiros), `0x05D8` decay (x2 = 2, x4 = 4), `0x05D9` hold (ms); GEQ da saída `0x0A27` faixa 380..620 (500 = 0 dB), já estava confirmada. **DIGI esquerdo/direito confirmado (2026-12-05, teste pelo Bluetooth):** esquerdo = byte baixo, direito = byte alto de `0x000E`. **Ainda faltam do item A2:** medidores acima de -11 dB (exigem comparar o número com a barra do app em níveis conhecidos) **Painel (feito em 2026-12-06, testado com a mesa real em 2026-12-06: ver "Teste das escritas do painel" abaixo):** EQ Saída ganhou o atraso da saída (−1, −0,1, +0,1, +1, Zerar) e limiar, ataque, liberação e ganho do compressor da saída editáveis (L e R juntos; a razão segue só leitura); Canal > Dinâmica ganhou ataque, espera e decaimento do gate. As faixas do gate (ataque 1 a 200 ms, espera 0 a 2000 ms, decaimento ×1 a ×10) e do compressor da saída são supostas dentro do que vimos: confirmar os extremos na mesa. O atraso do MAIN R (`0x0A66`) foi confirmado na mesa em 2026-12-06.

**Teste das escritas do painel (2026-12-06, mesa real, amplificadores desligados):** pelo painel real (versão 1.9.1) mudei o atraso da saída (+1 ms), ataque, liberação e limiar do compressor da saída (3 ms, 30 ms, −20 dB) e ataque, espera e decaimento do gate do CH24 (20 ms, 150 ms, ×4). Foto completa antes/depois: só mudaram os IDs esperados: `0x09F9`=10, `0x0A66`=10 (MAIN R acompanha), `0x09FC/0x09FD/0x09FE`=30/300/32968 e os mesmos em L e R (`0x0A69/0x0A6A/0x0A6B`), `0x05D7/0x05D8/0x05D9`=20/4/150. Restaurei os valores originais e a foto final ficou com zero diferenças. O ID `0x33` muda sozinho (ruído). **Limites (2026-12-06):** escrevi valores bem acima do esperado (atraso 200, ataque do gate 1000, espera 5000, ataque/liberação do compressor 30000/60000, ganho 3000): a mesa guarda tudo sem limitar. Os limites vêm só do app original; o painel deve impor as faixas e a mesa não protege. **Extremos medidos no app original (2026-12-06, arrastando o fader até os dois fins):** gate do CH24 ataque 3..200 ms, espera 0..2000 ms, decaimento x2..x32 (o valor guardado é o próprio multiplicador, x32 = 32; os degraus intermediários não foram medidos); compressor da saída ataque 3,0..1000,0 ms (30..10000), liberação 10..5000 ms (100..50000), ganho 0..+20 dB (1200..1400), limiar -80..0 dB; atraso da saída 0..10,0 ms. O painel já impõe essas faixas. Mesa restaurada, foto final com zero diferenças.

## B. Dá para fazer sem a mesa
- ~~Corte do front~~: feito em 2026-12-11 (versão 1.13.0), depois de o painel novo ser usado em culto. O front antigo foi apagado; `/` leva sempre ao painel (que continua em `/novo/`). Detalhes em `painel/docs/ROTEIRO_CORTE.md`.
- ~~Lançar uma versão~~: saem versões desde a 1.6 (a última é a 1.12.2, de 10/12). O que foi feito em 2026-12-11 ainda não saiu em versão.
- ~~Testes do front na release~~: feito em 2026-11-28 (o workflow e o `lancar_versao.py` rodam tipos, lint, testes e build do front).
- ~~Monitor pessoal que sobrevive ao reinício~~: feito em 2026-12-04. Músicos aprovados (e a sessão deles) ficam em `monitor_sessoes.json`; só pedidos pendentes (5 min) se perdem. O arquivo fica fora do instalador e do git.
- ~~Corta-graves (HPF) do canal~~: editável desde a 1.12.0 (20 a 400 Hz). Falta **confirmar a escrita na mesa**.
- **Faixas supostas** (marcadas `TODO-CONFIRMAR` em `painel/servidor/protocolo.py`): attack, release, threshold e ganho do compressor; Q do EQ; threshold do gate (0 a 80); GEQ (±12 dB); IDs de solo do Master; ordem L/R do DIGI. Os testes do item A2 fecham a maioria.
- **Medição da sala, fases 2 em diante** (briefing): resposta por caixa, detecção de microfonia, relatório em linguagem simples. Hoje há RTA, sweep e, desde 2026-12-04, a detecção de microfonia no RTA (aviso na tela, falta calibrar com microfone real) e o cálculo de alinhamento de atraso entre duas caixas (`/api/medicao/alinhamento`) e a tela "4. Alinhar duas caixas" em Medição; falta testar com microfone real.

- ~~Atualizador dentro do programa~~: feito em 2026-11-28 (faixa de aviso para o administrador, "Atualizar agora" com conferência do SHA-256 e botão em Sistema). Falta só testar a troca de verdade no PC da igreja: o primeiro teste real acontece quando sair uma versão depois da que traz o atualizador.

## C. Depende do resultado do mapeamento (item A3)
Só viram telas depois de mapeados na mesa: **efeitos e TAP TEMPO**, **cenas da própria mesa** (12), **RTA da própria mesa**, **roteamento** (INPUT, OUTPUT, USB, insert do GEQ), **PHONES** e **grupos de 48 V**. Quatro tabelas de roteamento candidatas já foram achadas sem mexer na mesa (`PROTOCOLO.md`).

## D. Decisões que são suas
- **Planos de contingência B, C e D** (`PLANO_CONTINGENCIA_SEM_PC.md`: mini PC no rack, servidor num tablet reserva, fallback de fábrica): só o plano A (página de emergência `emergencia.html`) foi feito. B e C pedem comprar equipamento.
- **Repositório público** (decidido em 2026-11-28): o material do fabricante (`software-original/`: instaladores, firmware, app web da mesa) saiu do git e fica só no PC (continua no histórico antigo). As 8 Releases antigas foram apagadas porque os zips levavam o PIN fixo antigo, que continua no histórico do git. Falta, se quiser: reescrever o histórico para tirar o PIN e os arquivos do fabricante (apaga e reenvia a história; é uma decisão sua).
- **Pasta `dist/`** (74 MB): é o executável compilado em 14/11, desatualizado. Pode apagar quando gerar outro com `COMPILAR_EXECUTAVEL.bat`.

## E. Tarefas vindas da análise do AX Control (2026-11-28)
Referência de recursos, vista no modo Demonstração (mesa AX 24). Não copiar textos, presets nem arte deles. Ordem sugerida: do menor para o maior, e o que depende da mesa por último. Marque `[x]` quando fizer.

**Já feito nesta análise:** curva do fader calibrada pelo AX (0 dB em ~81% do curso, `painel/frontend/src/dominio/fader.ts`); barra de rolagem do menu, abas de canal e faixas do mixer trocada por roda do mouse e arraste.

**Layout no estilo da mesa e do AX Control (2026-11-28):** todas as telas usam a largura inteira e, em 1366×768 e 1920×1080, nenhuma rola a página. Mixer com visão Detalhada (8 canais com ganho, 48 V, pan e todos os envios) e Geral (24 canais); Retornos com um AUX e os faders de todos os canais lado a lado; Grupos e DIGI e FX como faixas; Canal com faixa fixa e seções em abas. **Tela cheia (modo palco):** botão no cabeçalho esconde o cabeçalho, deixa só a barra de telas com a conexão e a cena, e pede a tela cheia ao navegador; o mixer ganha altura (faders de 201 para 269 px em 1158×805). Esc sai. Ainda rolam, só no celular: Início, EQ do canal e Mídia. Dinâmica do canal, GEQ do EQ Saída e Sistema rolam só dentro da própria área.

**Sem depender da mesa (front)**
- [x] **E1. Marca de 0 dB no fader.** Traço de unidade atravessando a alça em 0 dB (e marcações finas ao lado com +10, 0, −10, −20, −40). Fica em `Fader.tsx` e `telas.css`. Critério: a marca coincide com a posição em que o texto mostra "0,0 dB".
- [x] **E2. Setas de canal anterior e seguinte** no topo da tela do canal e do EQ do canal (hoje só há as abas numeradas). Respeitar os canais liberados ao perfil.
- [x] **E3. Faixa do canal fixa na tela do canal.** Fader, ganho, pan e M/S ficam à esquerda enquanto o resto muda. Em celular vira barra compacta no topo.
- [x] **E4. Visão "Strip" do canal numa tela só** (feita: alternância Padrão / Strip, 4 colunas a partir de 1300 px, com a curva do EQ arrastável; falta o mesmo no celular e o gate/filtros no estilo cartão único) (entrada, gate, filtro, EQ, compressor, saída), com alternância Padrão / Strip. Só em tela larga; no celular continua em seções.
- [x] **E5. EQ do canal em tela cheia** (feita: a partir de 1000 px a curva fica à esquerda e a banda escolhida à direita; abas coloridas por banda. Não tem os botões de HPF/LPF nem bell/shelf, que são só leitura: F2 e F3)
- [ ] **E6. Medidor de redução de ganho (GR) do compressor.** Não existe leitura de GR no protocolo mapeado, então virou a tarefa F10 (mapear na mesa). Nada a fazer no front antes disso.
- [x] **E7. Menu de presets mais completo** (feita: busca por nome, categoria ou descrição sem acento; aplicar Tudo, só o EQ ou só gate e compressor, mantendo o resto do canal; salvar, importar, exportar e categorias por instrumento já existiam)
- [x] **E8. Tela "Envios por AUX"** (já existia: a tela Retornos mostra um AUX com todos os canais, bancos 1–8, 9–16, 17–24 e Todos, em faders deitados ou em pé. Ficam F4 e F5 para PRE/POST e atraso)
- [x] **E9. Nome do AUX editável** (feita: só o administrador, botão "Renomear AUX n" em Retornos; vale para todos os aparelhos e fica em canais.json como `aux1`…`aux8`; vazio volta ao padrão. É só do painel, a mesa não recebe o nome)

**Depende de testar na mesa (mapear antes, ver seção C e `docs/TESTE_EFEITOS_ROTEAMENTO_RTA.md`)**
- [~] **F1. Gate completo**: attack, hold e decay feitos e conferidos na mesa em 2026-12-06. Falta o range.
- [~] **F2. HPF e LPF do canal editáveis**: a frequência do HP é editável desde a 1.12.0 (escrita a confirmar na mesa). Faltam LPF, inclinação (12/24 dB) e tipo (Butterworth etc.).
- [ ] **F3. Tipo da banda do EQ (bell/shelf) editável.**
- [ ] **F4. PRE/POST do envio editável** (hoje o painel preserva o bit, mas não troca).
- [ ] **F5. Atraso por AUX** (o AX tem "DELAY" na tela do AUX). O atraso da saída principal (`0x09F9`) já é editável e foi conferido na mesa em 2026-12-06; o dos AUX não foi mapeado.
- [ ] **F6. Roteamento**: abas USB In, USB Out, Analog In, Analog Out e GEQ Insert, com lista de destino por canal e "restaurar padrão". Trava `SIM` obrigatória (muda o caminho do sinal).
- [ ] **F7. Cenas da própria mesa (12)**, ao lado das cenas do painel.
- [ ] **F8. TAP TEMPO e efeitos (FX 1–2)**: tipo e parâmetros.
- [ ] **F10. Leitura de redução de ganho (GR) do compressor** para o medidor em ponteiro (E6): achar na varredura o ID que muda com o sinal acima do threshold.
- [ ] **F9. Grupos de 48 V (PHANTOM 1–4)**: só depois de entender o efeito, porque liga 48 V.

**Decisões de produto (suas)**
- [ ] **G1. Comunidade de presets e cenas** (recomendação de 2026-12-11: não fazer; a troca por arquivo está pronta para presets, macros e cenas) (baixar, curtir, publicar). Exige um servidor na nuvem, contas e moderação. Alternativa barata: exportar e importar presets e cenas em arquivo `.json` para trocar por WhatsApp ou pen drive.
- [ ] **G2. Sincronizar cenas e presets na nuvem entre aparelhos.** Mesma exigência de servidor; dentro da igreja, o painel já guarda tudo no PC.

## H. Ideias vindas da análise do DS Mixer (2026-12-04)
Plano detalhado, passo a passo e testes de cada item em [PLANO_MELHORIAS_DSMIXER.md](PLANO_MELHORIAS_DSMIXER.md). Não copiar textos, ícones, arte nem músicas deles. Marque `[x]` quando fizer.

**Onda 1: valor imediato no culto**
- [x] **H1. Canais protegidos nas cenas** (feito 2026-12-05, simulador): cadeado por canal na tela Cenas (só o administrador muda), `cenas_protegidas.json`; carregar cena não escreve nada do canal nem pede 48 V dele; a confirmação lista os protegidos. Falta: testar na mesa (canal 24 primeiro) e incluir a proteção no backup (H3).
- [x] **H2. Macros** (feito 2026-12-05, testado no simulador): cartão na tela Cenas, executar/desfazer um nível, modelos, importar/exportar. Decisão: não existe passo de 48 V nem de ganho (mais seguro que pedir confirmação). Passo "Carregar cena" feito em 2026-12-11 (ver o topo).
- [x] **H3. Backup completo em um arquivo** (feito 2026-12-05): Sistema > O painel no computador. Leva cenas, presets, nomes, perfis e macros; nunca PIN, senhas nem usuários.
- [x] **H4. Copiar processamento entre canais** (feito 2026-12-05, simulador): Canal > Grupos e cópia > "Copiar para vários canais": escolhe EQ, gate, compressor (ganho/fase e pan/atraso desmarcados), vários destinos, mostra quantos valores escreve e tem Desfazer de um nível. 48 V e corta-graves nunca entram. Falta: testar na mesa.

**Onda 2: beleza, legibilidade e demonstração (o que o usuário mais elogiou)**
- [x] **H5. Demonstração com som e medidores vivos** (feito 2026-12-05): música sintetizada, fader/mute mudam o som; medidores seguem. O som audível não foi ouvido em teste, só os medidores.
- [ ] **H6. Acabamento visual** (feito em parte, 2026-12-05): gráfico do compressor, EQ com degradê e curvas por banda, medidor com zonas (verde/âmbar/vermelho) e risquinhos em −12 e 0 dB, temas Oceano e Ametista com teste de contraste AA, prévia ao vivo no seletor de tema. Também feitos: RTA ao fundo no EQ da saída (só lê o RTA ligado na Medição) e página "Catálogo visual" (Sistema > Ajuda). Fonte Inter embutida (licença OFL em src/estilos/fontes) e padrão visual com tokens de espaço, canto, letra e sombra (docs/DESIGN_SISTEMA.md); seletor de tema refeito (botão igual aos vizinhos da barra, lista com bolinha de contorno e tema atual destacado, não conferido no celular). Não feito: piso de tamanho de letra (várias telas de celular usam 0,55 a 0,68 rem de propósito para caber sem rolagem).
- [x] **H7. Modos de console e densidade** (feito 2026-12-05): Sistema > Aparência do mixer: Normal/Analógico/Palco e Automática/Compacta/Toque/Ampla, salvos por aparelho. "Manter tela acesa" já existe nas opções do app (outra frente). Falta: conferir no celular e o "Modo desempenho".
- [x] **H8. Visões personalizadas de faders** (feito 2026-12-05): "+ Visão" no Mixer, até 12 por aparelho, canais na ordem marcada, nunca mostra canal não liberado. Ficam só neste aparelho (não no servidor nem no backup) e só de canais (sem AUX/DCA); não tem arrastar para ordenar.
- [x] **H9. Nomes, cores e ícones de instrumento por canal** (feito 2026-12-05): 16 ícones próprios, cor automática por família ou escolhida; só o administrador muda (Canal > Renomear); `canais_visual.json`. Aparece na faixa do mixer e no cabeçalho do canal; falta no seletor de canais e no Monitor Pessoal.

**Onda 3: maiores ou dependentes de hardware**
- [x] **H10. Operadores: "seguir operador" e QR Code** (feito 2026-12-05, simulador com duas abas): QR Code do endereço em Sistema > Como conectar (gerado no aparelho, biblioteca `qrcode-generator`, nada vai para fora) e Sistema > Este aparelho > "Seguir outro aparelho": a tela acompanha o outro aparelho (telas pessoais como Sistema não), com chip "Só olhando · Parar". O servidor recusa qualquer escrita de quem segue pelo WebSocket; escritas por REST (cenas, macros…) não são bloqueadas no servidor, só ficam sem botão no mixer. Falta: QR na tela "Procurar a mesa", ler o QR com um celular de verdade e testar com 2 aparelhos reais.
- [ ] **H11. Controlador MIDI físico** (adiado por decisão do usuário em 2026-12-05: sem controlador físico para testar e o Modo Simples cobre os voluntários) (Web MIDI, desligado por padrão, nunca controla 48 V).
- [ ] **H12. Multitrack pela USB** (primeiro o driver da mesa, item A9).
- [ ] **H13. Ganho, Auto Gain, delay e Ducker no canal** (depois de mapear na mesa, F1, F4, F5).

**Firmware (pedido de 2026-12-05)** — plano em [PLANO_GERENCIAMENTO_FIRMWARE.md](PLANO_GERENCIAMENTO_FIRMWARE.md)
- [ ] **H14a. Fase 0 (sem escrever na mesa):** descobrir a versão atual do firmware, comparar o app 26.09.03 com o protocolo mapeado, observar como o DFUTool fala com a mesa e pedir à Duonn o procedimento de recuperação.
- [ ] **H14b. Fase 1: Sistema → Firmware** (biblioteca com SHA-256, catálogo, assistente passo a passo, teste pós-atualização, cartão do driver USB). Não grava nada na mesa.
- [ ] **H14c. Fase 2: atualizar pelo painel.** Bloqueada até a Fase 0 entender o DFU e existir forma de recuperação; nunca testar a primeira gravação na única mesa da igreja.
- [x] **Modo Simples para voluntários** (2026-12-05): tela "Volume e mute" com botões grandes (mutar/desmutar e −/+ de 2 dB, teto de +6 dB, piso de −70 dB). É a tela inicial do perfil Voluntário. O teto vale também no servidor desde 2026-12-11. Pendente: testar com a mesa e com 2 pessoas ao mesmo tempo (exige o servidor no PC/mini-PC).

---

## O que NÃO falta mais (para ninguém refazer)
Protocolo decifrado e calibrado (fader, ganho, mute, envios, EQ, DCA, grupos de mute, Hi-Z, LINK L&R, ON/OFF do DCA); primeiro teste real aprovado em 13/11; usuários e perfis; cenas; DCA e grupos; retornos; EQ do canal e da saída; GEQ; mídia; medição por microfone; modo emergência; modo demonstração; MCP para IA (`painel/servidor/mcp_servidor.py`, com travas); descoberta da mesa; presets; monitor pessoal; tela Início; ajuda offline; front novo completo.

## Teste guiado: Master L/R e AUX no mixer (novo)
- Conferir na mesa: com o LINK L&R ligado, mexer o fader L move o R (e o mute); desligando o LINK na mesa, os dois ficam independentes.
- Conferir a aba "AUX 1–8" do mixer: fader e mute de cada retorno batem com a mesa.
- O seletor L+R | L | R do EQ da saída já existe. Pendente: escrita do LINK pelo painel não confirmada na mesa.

## App independente do PC (em andamento, ver docs/PLANO_APP_INDEPENDENTE.md)
App Android (Capacitor, reaproveitando o front) falando direto com a mesa por WebSocket 8088, sem PC ligado. Passos: 1) portar `protocolo.py` para TypeScript e testar `ws://172.14.45.1:8088` direto do navegador; 2) adaptar o front ao protocolo local; 3) gerar o APK. A decidir: perfis sem servidor; só um controlador por vez.

## Revisão de layout em vários tamanhos (2026-12-04)
Percorridas as 13 telas em 1920×1080, 1366×768, 768×1024, 390×844 e 360×640, no servidor de teste. Corrigido: EQ da saída desmontado em telas largas (o seletor L+R/L/R desalinhou a grade), curva e leituras do EQ da saída cortadas em 360 px (cartões cresciam além da tela), caixa de nome da caixa sem estilo na Medição, campos de áudio com larguras diferentes, quadros de RT60 colados, caixa de marcar encolhendo em tela estreita, envios de FX com área de toque de 14 px no celular, e a tela da Medição agora rola até o resultado. **Ficou como está (de propósito):** fontes de 9,6 a 10,9 px nas faixas do mixer e dos retornos (é o preço de mostrar tudo sem rolar), faixa de 31 bandas do GEQ rolando na horizontal e EQ do canal rolando no celular. **Segunda rodada (mesmo dia):** contraste medido nos 5 temas (7 telas): Solo e ON do DCA acionados eram ilegíveis em 4 temas (novo token `--on-aviso`), Silenciar/Mute no tema Palco (3,8:1), números dos medidores no Clássico e seta de canal; celular deitado (844×390): a faixa do canal passava por cima das abas, agora fica ao lado. Continua faltando só aparelho de verdade (toque). Dica para celular deitado: usar o botão Tela cheia, que esconde o cabeçalho e libera altura.

## App Android: pendências para depois (2026-12-05)
Tudo o que ficou aberto na conversa do app no celular (Xiaomi, modo demonstração). Feito e commitado: telas deitadas (Mixer, Retornos, DIGI e FX, EQ Saída, Grupos), botões de 44 px, barra superior única no celular deitado, tela de conexão com a identidade do painel, aviso de "um controle por vez" mais calmo, tela de carregamento animada, barra de status na cor do tema.

**Telas ainda sem revisão no celular**
- [x] Canal em 390x844 e 844x390, todas as abas: o seletor "Entrada analógica | Retorno USB" sobrepunha o texto (corrigido, quebra de linha) e a faixa do fader em pé ficou menor (150 px). Visto no navegador emulado, não em aparelho real (2026-12-05).
- [x] Mixer: AUX 1–8, DCA, Grupos (DCA e mute) e EQ da saída vistos em 390 px, sem rolagem lateral. A fileira de bancos rola (AUX e DCA ficam além da borda): agora esmaece à direita para avisar. Não testei arrastar um ponto do EQ da saída. Nomes dos 8 AUX ficam cortados ("A…") na faixa estreita.
- [x] Início e topo no modo direto não mostram mais "Cena: nenhuma".
- [x] Tela de conexão (modo direto) vista em 390 px: parada e "Procurando a mesa…". A espera agora tem um ponto pulsando (antes parecia um campo de texto) e, a partir da 2ª tentativa, mostra o número e a dica de conferir o Wi-Fi da mesa. Não vi o aviso de tentativa: o navegador não consegue tentar a mesa de verdade, só o APK (2026-12-05).

**Decisões e ajustes pedidos**
- [ ] **Fader Master** do mixer deitado e em pé: "ficou ruim", repensar o desenho (não mexer antes de conversar).
- [ ] **Cor única do app**: o ícone do launcher é âmbar sobre preto (Forge); o logotipo dentro do app segue o tema escolhido. Decidir se o app abre sempre na mesma identidade.
- [ ] **iOS**: decidir o caminho (ver conversa: Capacitor iOS exige Mac, Xcode e conta Apple; sem isso, usar o painel do PC no Safari).
- [~] Aplicar no desktop o que servir do celular: botões de 44 px e espaço de 6 px feitos em 2026-12-05 (mixer.css, a partir de 900 px, sem conferir no navegador). Também levados ao painel em 2026-12-05: barra do navegador na cor do tema, ilustração animada no login e tela de carregamento de 700 ms. Falta conferir no navegador e levar a nota de aviso.

**Código**
- [x] Dividir `mixer.css` por tela (feito em 2026-12-08): 12 arquivos em `painel/frontend/src/estilos/` (medidor, mixer, retornos, grupos, digifx, canal, eq, medicao, sistema, simples, configuracoes, estabilidade) e um `aparelhos.css` com os ajustes de celular, tablet, densidade e modos do mixer. As regras de celular **não** foram espalhadas pelas telas nem juntadas numa condição só: regras de mesma força vencem pela ordem, então mexer na ordem muda a tela (uma regra de `.fader-valor` dos Retornos já mudou no teste e foi corrigida com o `estabilidade.css`). Conferido que nada mudou: 98 a 103 estados (todas as telas, abas e tela cheia) em 1920×1080, 1366×768, 1180×820, 1100×480, 768×1024, 844×390 e 390×844, comparando o estilo calculado de cada elemento com o CSS antigo: zero diferenças. Ao acrescentar CSS novo, ponha na tela dele e, se for ajuste de aparelho, no fim de `aparelhos.css`.
- [~] Plataforma (revisão do skill Capacitor): `allowBackup="false"` feito em 2026-12-08. `network_security_config` **não dá para fazer**: ele só aceita nomes de host, não faixas de IP, e o endereço da mesa é digitado pelo usuário (ver `PLANO_APP_INDEPENDENTE.md`). Faltam conferir no aparelho o teclado cobrindo o campo do IP e as margens de segurança no CSS.
- [x] Atualizar `docs/PLANO_APP_INDEPENDENTE.md` com esta fase (feito em 2026-12-08).
- [ ] `painel/docs/demo-painel.mp4` (5,8 MB) entrou no commit 6211a1f por engano (arrastado por um `git add -A`), e o repositório é público: decidir se fica ou sai antes do próximo push.

**Só você pode fazer**
- [ ] Teste do app direto na mesa de verdade, à noite, amplificadores desligados (leitura, fader do canal 24, reconexão).

**Pedidos novos (2026-12-05, depois do fechamento da seção acima)**
- [ ] **Painel do PC no Safari (iPhone e iPad):** abrir o painel pelo Safari e arrumar o que quebrar (layout, tela cheia, WebSocket, instalação na tela de início, toque nos faders). Não há aparelho Apple para testar aqui; precisa de um iPhone da igreja.
- [~] **Revisar todos os temas** (Forge, Clássico, Palco, Oceano, Ametista, Claro): contraste de texto e rolagem lateral medidos por roteiro automático em todas as telas e a tela de carregamento acertada em 2026-12-11 (ver o topo). Falta olhar no aparelho: medidores, a barra de status do celular e texto sobre degradê.
- [x] **Corrigido e conferido no celular Xiaomi (2026-12-05): no celular deitado o seletor de tema não abria.** (agora abre para cima e rola dentro da lista; altura ajustada para não cortar o primeiro tema). Causa: o menu abria para baixo, fora da tela; agora abre para cima. Antes: No deitado ele fica dentro do menu de telas; a suspeita é que o menu fecha ao tocar fora dele (a lista de temas abre fora do menu), mas não foi investigado.
- [x] **Refazer a tela Início** (já refeita no código: estado da mesa, aviso de pendências, Master com mutar/desmutar e atalhos por perfil; "Cena" não aparece no modo direto. Falta só cena e macros, quando fizer sentido) (hoje estranha, e no modo direto mostra "Cena: nenhuma"): desenhar uma tela útil para quem opera, por exemplo estado da mesa (conectada, IP), atalhos para o que mais se usa (silenciar tudo, retornos, mixer) e cena ou macros quando houver.
- [x] **Tela de Configurações no app (mobile)** (feita, ver "Contas e Configurações no app"): hoje não existe. O que há: IP da mesa só na tela de conexão (para trocar é preciso Sair), tema e som da demonstração dentro do menu de telas no deitado, e no em pé na barra do topo. Reunir numa tela só: endereço da mesa, tema, nomes dos canais e retornos (guardados no aparelho), manter tela acesa, versão do app e como sair.
- [x] **Celular Xiaomi conferido depois da atualização (2026-12-05):** tela de conexão e Mixer em pé; Mixer, EQ Saída (cabeçalho limpo, seletor L/R compacto, duas colunas) e aba EQ do Canal (nó HP no alto do gráfico) deitados; seletor de tema deitado. Sem defeitos novos.
- [ ] **EQ no celular (restos, 2026-12-05):** em pé, EQ Saída e EQ do canal já estão utilizáveis (gráfico mais baixo, 7 bandas numa linha, compressor sem cortar). Feitos em 2026-12-05 e ainda a conferir no aparelho: o seletor L+R / L / R do EQ da saída não encolhe mais (738b4c5) e os nós HP e LP foram para o alto do gráfico, sem cobrir a banda 1 (9ecad65). Resolvidos depois: o GEQ cabe na largura (06/12), o EQ Saída deitado mostra o editor da banda sem rolar (1.12.0) e o EQ do canal deitado mostra os três ajustes da banda (11/12). Tudo visto no navegador em 844×390; falta o aparelho.

**Áudio do aparelho para a mesa e gravação (2026-12-05)**
- [ ] **Roteiro guiado da placa de som USB** (`docs/ROTEIRO_TESTE_USB_PLACA_DE_SOM.md`, cerca de 15 min, só você): o PC enxerga a mesa pela USB tipo B? Dá para gravar o Master no PC? Dá para mandar música do PC pelo canal "Retorno USB" e fazê-la sair nos Masters e nos AUX? Tablet ou celular por cabo OTG? É o que decide o que o app pode oferecer.
- [~] **Pads no app (2026-12-05, feito, a ouvir):** aba Pads com os 12 tons, pad sintetizado no próprio aparelho (acorde aberto, filtro que respira, reverb), volume, entrada/saída suave de 2, 4 ou 8 s e troca de tom em cruzamento sem corte; continua tocando se trocar de aba. Tela vista no tablet, o som ainda não foi ouvido por ninguém. A conferir: se o som sai pela mesa (cabo P2 num canal, Bluetooth), se continua com a tela bloqueada ou o app em segundo plano, se o volume padrão de 50% é adequado, e se o timbre agrada. Próximos passos possíveis: importar arquivos de áudio próprios (loops), tom maior/menor, lista com favoritos. Pedido original: tela com pads/loops, tocados no próprio aparelho e enviados à mesa por Bluetooth (DIGI, vai aos Masters), cabo P2 para um canal (tem fader e AUX) ou USB (Retorno USB). O app não manda áudio pela rede da mesa (só comandos e níveis). Falta decidir o caminho depois do roteiro acima; o DIGI não tem envios para AUX no painel.

**Contas e Configurações no app (2026-12-05, feito, a testar em uso)**
- [x] **Perfis no aparelho** (escolha do usuário em 2026-12-05): administrador, operador, voluntário (Modo Simples) e só olhar. **PIN opcional** para todos, **obrigatório só para o administrador** (quem já usava o app cria o PIN na primeira vez que entra; não dá para tirar o PIN do administrador). **Sessão lembrada por padrão**: o app só pede perfil e PIN de novo depois de tocar em **Sair**, ou, se a pessoa preferir (Configurações → Sessão), depois de 12 horas ou sempre que abrir o app. O painel do PC já tinha "Manter conectado (30 dias)" marcado por padrão no login. Tela "Quem está usando?" antes de conectar quando há mais de um perfil ou algum PIN; 5 PINs errados bloqueiam por 30 s. Quem já usa o app continua entrando sem mudança até criar perfis.
- [x] **Tela Configurações** (só administrador, só no app): endereço da mesa com reconexão, tema, manter a tela acesa (API de travar tela do navegador; não mexe em configuração do aparelho), perfis e PIN (criar, trocar, tirar, remover), versão do app e Sair.
- [x] Testado no tablet (2026-12-05): criei o perfil Maria (Voluntário, PIN) nas Configurações, saí, escolhi a Maria no "Quem está usando?", digitei o PIN e entrei: abriu direto em Volume e mute e o menu dela só mostra Início, Volume e mute e Mixer (sem Configurações, Mídia nem Pads). Obs.: o voluntário ainda abre o Mixer completo (faders sem o teto de +6 dB do Modo Simples): decidir se o menu do voluntário deve esconder o Mixer.
- [x] **Auditoria de alterações (2026-12-05, a conferir em uso):** Configurações → Registro de alterações lista "quem mexeu em quê e quando" (volume, mute, solo, 48 V, envios, grupos, cenas de mute/DCA, renomear canal, mídia, silenciar tudo, entrar e sair do app, criar/remover perfil, trocar PIN e política de sessão). Mexidas seguidas no mesmo parâmetro viram uma linha só; guarda os últimos 500 neste aparelho, nada vai para fora; o PIN nunca entra no registro; ações da demonstração aparecem marcadas. Exportar, filtrar por pessoa e por dia e o registro no painel do PC feitos em 2026-12-11.
- [ ] A conferir em uso: manter a tela acesa no WebView do Android (pode não ser suportado em todos os aparelhos; a tela avisa); criar um perfil voluntário e entrar com ele; reconectar pelo endereço novo com a mesa real.
- [ ] Limite conhecido: o PIN é guardado só como resumo no aparelho. Protege de mexida casual, não de quem tem acesso técnico. Não há "esqueci o PIN": hoje a saída é limpar os dados do app.
- [ ] Ainda sem Configurações: nomes de canais e retornos em lista única (hoje se renomeia na tela do canal ou do retorno), e exportar/importar perfis para outro aparelho.

**Conferir no APK (pedido em 2026-12-05, quando a outra sessão terminar)**
- [x] Conferido no tablet (APK 1.8.0-dev1, demonstração, 2026-12-05). **Funcionam no app:** "+ Visão" (cria e mostra a aba, guarda no aparelho); copiar EQ/gate/compressor para vários canais, com Desfazer ("Copiado do CH 1 para 1 canal"); o Modo Simples (menu "Volume e mute").
- [x] Cor e ícone de instrumento por canal agora são guardados no aparelho no app direto (APK 1.8.0-dev2, conferido no tablet); também dá para salvar só o ícone, sem digitar nome.
- [~] **Não existem no app direto:** QR Code do painel e "seguir outro aparelho" (dependem do servidor do PC). Cenas, canais protegidos e macros passaram a existir no app em 2026-12-11; presets de canal já existiam (guardados no aparelho).
- [x] Defeitos do mixer corrigidos e conferidos no tablet (2026-12-05): visão com um canal não estica mais (largura máxima de 200 px por canal), leituras L e R do Master separadas, botão invisível "topo-cena" não existe mais no app direto. Não conferidos: aparência Normal/Analógico/Palco e densidade, catálogo visual e RTA ao fundo no EQ Saída, e o celular.

**Tablet Xiaomi, 1600×2560 (2026-12-05)**
Conferido no aparelho em modo demonstração. Em pé (cerca de 711 px de largura): Mixer, Retornos, EQ Saída, Canal (Entrada, EQ e Dinâmica). Deitado (cerca de 1138 px): Mixer, DIGI e FX, EQ Saída e Grupos.
- [x] Leitura em dB cortada e Master sobreposto no Mixer: regra do celular deitado estendida a telas com menos de 1280 px.
- [x] Visão "Detalhada" do Mixer quebrava no tablet: agora só a partir de 1280 px (vale também para o painel no navegador).
- [x] Canal em pé: o cartão do fader era espremido por cima das abas (a regra "correções de altura" apagava a linha fixa em telas estreitas); d350608.
- [x] Mixer em pé: 8 canais e Master cabem, M e S dividem a faixa, M do Master no tamanho normal.
- [~] A tela de conexão em pé no tablet agora fica no meio da tela, com o desenho maior (2026-12-11, visto em 711×1138 no navegador). A conferir no aparelho: isso e o seletor L+R / L / R do EQ da saída.
- [x] Vistas em pé no tablet, sem defeito: Envios, Grupos e cópia (Canal) e DIGI e FX (2026-12-05).
- [x] Vistas deitado no tablet, sem defeito (2026-12-05): Retornos, Canal (Entrada), Mídia, Pads (grade ajustada para 6 por linha), Início. O cartão Pads do Início precisa da descrição (mudança em inicio.ts ainda não commitada).
- [x] Tablet deitado conferido (2026-12-05, APK 1.8.0-dev2): EQ Saída, Grupos (DCA), Canal com as abas EQ, Dinâmica, Envios e Grupos e cópia, sem defeito. O botão "RTA ao fundo" do EQ Saída foi escondido no app direto (o RTA vem do áudio do PC e não existe no app). Aparência do mixer (Normal/Analógico/Palco) e Catálogo visual ficam em Sistema, que não existe no app direto. "Volume e mute" conferido no tablet deitado, sem defeito. Celular em pé conferido (2026-12-05): Início, Volume e mute, Mídia, Pads e Configurações; corrigido o cabeçalho de Configurações (menu de nome comprido cobria "Tocar música" e empurrava o Sair para fora) e o rótulo "Nunca pedir" da sessão. Grupos (DCA e mute) com o tablet em pé e Início, Volume e mute, Mídia, Pads e Configurações com o celular deitado também conferidos (2026-12-05), sem defeito. Detalhe: no celular deitado o botão do menu encosta no título da tela (Configurações), sem cobrir nada.
- [x] **Tela Mídia no app (2026-12-05):** o modo direto agora monta o quadro 0xF2 (play, próxima, anterior, repetir, navegar, gravar), com intervalo mínimo de 300 ms e conferido byte a byte com o Python. Vista no tablet em pé, em demonstração. **Falta testar na mesa real** (os códigos dos botões ainda não foram calibrados com a mesa, ver COBERTURA_FUNCOES.md) e ver deitado e no celular.
- [ ] Master: as duas leituras (L e R) ficam coladas, mas legíveis; entra na conversa do desenho do Master.
- [x] Texto da tela de conexão diz "celular" também no tablet (2026-12-11: agora diz "este aparelho").

## Pedidos de 2026-12-06 (feitos sem a mesa, a testar na mesa)
- [x] Nome do canal visível nos Retornos (vertical em faixa estreita); aba DIGI no Mixer; aba MASTER em Retornos (envio de cada canal e do DIGI para o Master); GEQ sempre cabe na largura (sem rolagem lateral); Bluetooth com medidor em Mídia; guia de uso dos efeitos em DIGI e FX; **Configurações guardadas** (Configurações > Mesa): guardar, repor, desfazer, exportar e importar tudo o que o app leu da mesa (sem 48 V, Hi-Z, roteamento).
- [ ] **Testar na mesa (amplificadores desligados):** envios do DIGI para AUX1–8 e MAIN (IDs `0x061D..0x0625`, lidos mas nunca escritos), aba MASTER, Repor configuração.
- [ ] **Precisam da mesa:** medidor de sinal dos AUX e do Master (só há medidores de entrada mapeados), HP do EQ editável (F2), versão de 32 canais (outro protocolo). O "Master passando da tela" não reproduzi em 1024×768, 844×390 e 390×844: preciso saber em qual aparelho/tela acontece.
