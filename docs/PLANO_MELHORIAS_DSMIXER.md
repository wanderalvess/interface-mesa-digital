# Plano de melhorias inspirado no DS Mixer

Origem: análise do app DS Mixer v2.6.7 em 2026-12-04, no modo Mesa Virtual (AXIOS 16), sem mesa conectada. **Referência de ideias, não de cópia**: não copiar textos, ícones, arte, músicas, presets nem a identidade visual deles. Cada tarefa abaixo é uma ideia reescrita com o nosso código e o nosso visual.

Convenções: front em `painel/frontend/src` (Vite + Preact + signals), servidor em `painel/servidor`, simulador em `painel/servidor/simulador.py`. Esforço: P (até 1 dia), M (2 a 3 dias), G (uma semana ou mais). "Mesa" = precisa de teste na igreja.

## Visão geral e ordem sugerida

| # | Tarefa | Esforço | Depende da mesa? | Onda |
|---|---|---|---|---|
| H1 | Canais protegidos nas cenas | M | só o teste final | 1 |
| H2 | Macros (um toque, vários comandos) | M | só o teste final | 1 |
| H3 | Backup completo em um arquivo, com escolha do que restaurar | M | não | 1 |
| H4 | Copiar processamento de um canal para outro | P | só o teste final | 1 |
| H5 | Demonstração com som e medidores vivos | M | não | 2 |
| H6 | Acabamento visual: gráficos, tipografia e temas | G | não | 2 |
| H7 | Modos de console e densidade dos controles | M | não | 2 |
| H8 | Visões personalizadas de faders | M | não | 2 |
| H9 | Nomes, cores e ícones de instrumento por canal | M | não | 2 |
| H10 | Operadores: "seguir operador" e QR Code | M | não | 3 |
| H11 | Controlador MIDI físico | G | não (precisa de um controlador) | 3 |
| H12 | Multitrack (gravação pela USB) | G | sim (driver ASIO, item A9) | 3 |
| H13 | Ganho, Auto Gain, delay e Ducker no canal | G | sim | 3 |

Onda 1 dá valor no culto com pouco risco. Onda 2 é a que o usuário mais elogiou (beleza, organização, legibilidade, temas, demo com som) e não depende da mesa. Onda 3 é maior ou depende de hardware.

Regra para todas: tipos, lint e testes do front (`npm test`) e `pytest` verdes antes de fechar; nada que escreva na mesa sem confirmação e sem teste no canal 24 (ver `docs/TESTE_PAINEL_NA_MESA.md`).

---

## Onda 1 — valor imediato no culto

### H1. Canais protegidos nas cenas
**Ideia:** um canal com cadeado não muda quando uma cena é carregada (microfone do pastor, do ministro de louvor, canal do DIGI).
**Como funciona hoje:** `servidor/cenas.py` carrega a cena inteira em rampa (~3 s) e já exige confirmação do 48 V.
**Plano:**
1. Servidor: guardar a lista de canais protegidos em arquivo próprio (`cenas_protegidas.json`, fora do instalador e do git, como `monitor_sessoes.json`). Valor vale para todos os aparelhos.
2. `carregar_cena(...)` recebe a lista e **pula** todos os parâmetros daqueles canais (fader, mute, pan, ganho, envios, EQ, gate, compressor, 48 V). A lista é lida no momento de carregar, nunca vem do cliente.
3. API: `GET/PUT /api/cenas/protecao` (só administrador). Resposta de carregar passa a dizer quais canais foram preservados.
4. Front, em `telas/Cenas.tsx`: seção "Canais protegidos" com grade de 1 a 24 (cadeado liga/desliga) e texto "não muda ao carregar cena". Na confirmação de carregar: "3 canais protegidos ficam como estão".
5. Cena gravada com canal protegido continua guardando o valor (só não aplica).
**Testes:** pytest: cena com canal protegido não gera escrita naquele canal; proteção persiste; cliente sem ser administrador recebe 403. Front: grade marca e desmarca, aviso na confirmação.
**Pronto quando:** carregar uma cena no simulador não altera o canal protegido e a tela mostra quais foram preservados. Na mesa: teste no canal 24 antes.

### H2. Macros
**Ideia:** um botão dispara uma lista de ações, com Desfazer (ex.: "Só pastor", "Silenciar tudo menos pastor", "Fim do culto").
**Plano:**
1. Modelo (`dominio/macros.ts` e espelho em Python): `{id, nome, cor, passos:[{tipo, alvo, valor}]}` com tipos fixos: `mute`, `fader`, `envio`, `carregar_cena`, `mute_group`, `48v` (este exige confirmação, nunca roda sem pedir).
2. Servidor: `servidor/macros.py` guarda em `macros.json` (fora do instalador). Executa os passos **pelo mesmo caminho dos comandos normais** (mesma validação de `protocolo.validar_parametro`, mesmas permissões do perfil). Antes de rodar, tira um instantâneo dos valores afetados para o Desfazer.
3. API: `GET/PUT /api/macros`, `POST /api/macros/{id}/executar`, `POST /api/macros/desfazer`. Só administrador cria; operador executa só o que o perfil permite.
4. Front: nova tela "Macros" (cartões grandes, toque único) e botão rápido no Mixer. Editor com modelos prontos (Talkback, Emergência, "momento atual da mesa") — **os modelos são nossos, escritos em português do uso da igreja**. Importar e exportar `.json`.
5. Fader em macro sobe em rampa (reaproveitar `definir_suave`), nunca salta.
**Testes:** pytest: macro executa só passos válidos, desfazer restaura, passo 48 V sem confirmação é recusado, perfil sem permissão é bloqueado. Front: editor, executar, desfazer.
**Pronto quando:** macro "Silenciar tudo menos pastor" roda no simulador e o Desfazer devolve o estado.

### H3. Backup completo em um arquivo
**Ideia:** um arquivo guarda tudo o que a pessoa configurou e, ao restaurar, ela marca o que quer (substituir ou somar).
**Hoje:** cenas, presets, perfis, usuários, canais.json, macros (H2) e proteção (H1) ficam em arquivos separados; Sistema exporta alguns.
**Plano:**
1. Servidor: `servidor/backup.py` monta um `.zip` com manifesto (`versao`, `data`, lista de itens) e um JSON por item: cenas, presets, nomes de canais e AUX, perfis do monitor pessoal (PIN já protegido por hash), operadores, macros, proteção de cenas, visões (H8), preferências.
2. **Fica de fora, como hoje:** PIN administrativo, `config.json`, sessões do monitor, última mesa. Mostrar essa lista na tela (como o DS Mixer faz "o que fica fora").
3. Restaurar: `POST /api/backup/previa` devolve, por item, "vazio / tem N" e o que mudaria; `POST /api/backup/restaurar` recebe os itens marcados e o modo (substituir ou somar). Validar tudo antes de gravar e gravar de forma atômica (arquivo temporário + renomear); se um item falhar, nenhum é aplicado.
4. Front, em Sistema: seção "Backup" com Exportar tudo, Escolher arquivo, lista de itens com marcação e selo "vazio / tem N".
5. Cópia na nuvem fica de fora (decisão G2 do `O_QUE_FALTA.md`).
**Testes:** ida e volta (exporta, apaga, restaura, compara); arquivo corrompido ou de versão futura é recusado com mensagem clara; restaurar parcial não toca nos outros itens.
**Pronto quando:** em máquina limpa, restaurar o arquivo devolve cenas, macros e perfis idênticos.

### H4. Copiar processamento de um canal para outro
**Ideia:** botão "Copiar" na tela do canal: escolhe origem e destinos e o que copiar (EQ, gate, compressor, filtros; ganho opcional).
**Plano:** reaproveitar a aplicação parcial que o menu de presets já tem (E7: "tudo / só EQ / só gate e compressor") — a origem passa a ser outro canal em vez de um preset.
1. `dominio/presets.ts`: função que lê os parâmetros do canal origem e monta o mesmo formato de preset.
2. Front: botão "Copiar" em `telas/Canal.tsx` abre modal com origem, destinos (vários), o que copiar. Mostra "isto escreve N valores" e usa o Desfazer existente do preset.
3. Ganho e 48 V **nunca** entram por padrão (ganho muda volume; 48 V liga fantasma).
**Testes:** copiar EQ de 1 para 2 e 3 gera só os IDs de EQ de 2 e 3; Desfazer restaura. Respeita canais liberados ao perfil.
**Pronto quando:** copiar no simulador funciona; na mesa, testar primeiro no canal 24 (como o item A4).

---

## Onda 2 — beleza, legibilidade e demonstração (o que o usuário mais elogiou)

### H5. Demonstração com som e medidores vivos
**Ideia:** ao escolher Modo Demonstração, o painel toca uma música de treino e os medidores se mexem de verdade, por canal, para o voluntário aprender sem mesa.
**Hoje:** o simulador manda nível zero (item A5 do `O_QUE_FALTA.md`), então ninguém viu as barras mexendo.
**Plano:**
1. **Material:** não usar música deles. Gerar uma faixa curta **nossa**, sintetizada (bateria, baixo, violão, teclado, voz-guia em tom) ou usar faixas com licença livre (CC0), sempre registrando a origem em `docs/CREDITOS.md`. Preferência: síntese em código, sem arquivos pesados.
2. **Áudio no navegador:** Web Audio API em `estado/demo.ts`: uma fonte por instrumento ligada a um `GainNode` por canal (fader), mute, solo, pan e uma curva simples de EQ (`BiquadFilterNode`) para o ouvido perceber o efeito. Saída pelo alto-falante do aparelho, **volume inicial baixo**.
3. **Medidores:** um `AnalyserNode` por canal alimenta o mesmo sinal de medidor que `estado/medidores.ts` já consome (em modo demo no cliente, sem passar pelo servidor). Para o modo servidor, o simulador (`simulador.py`) ganha um gerador de nível por canal (envelope + ruído) usando `definir_nivel_canal`, para a demo funcionar também no PC.
4. Interruptor "Iniciar com música" (como o DS Mixer) e rótulo fixo "DEMO — a mesa não recebe alterações" no cabeçalho.
5. Cuidado de navegador: o áudio só começa após um toque do usuário (política de autoplay). O botão Tocar resolve.
**Testes:** unidade da cadeia de ganho (fader em −∞ silencia, solo isola); medidor demo nunca passa do teto; sem Web Audio (teste jsdom) cai para medidor simulado.
**Pronto quando:** abrir a demo, tocar, mexer o fader do canal da bateria e ouvir/ver só aquele canal mudar.

### H6. Acabamento visual: gráficos, tipografia e temas
**Ideia:** subir o nível do visual mantendo o nosso sistema de cores (`docs/DESIGN_SYSTEM.md`: cor = significado). Objetivos medidos: gráficos mais ricos, texto legível, temas com mais personalidade.
**Plano em quatro frentes (cada uma é um PR pequeno):**
1. **Gráficos (EQ, compressor, gate, medidores):**
   - EQ: preenchimento em degradê sob a curva, curva de cada banda em traço fino, ponto da banda com brilho ao selecionar, grade com marcas em Hz/dB legíveis, RTA sobreposto em opacidade baixa (já temos RTA na Medição; reutilizar em `CurvaEq.tsx` com interruptor "RTA").
   - Compressor: gráfico de transferência (entrada × saída) com joelho e linha de 1:1 (hoje só existe nos cartões numéricos); GR vira medidor quando F10 estiver mapeado.
   - Medidores: peak hold com marcador e cores por faixa (verde, amarelo, vermelho) **mais** posição/ícone (cor nunca é o único sinal). Já temos "marcador de pico" a configurar; adicionar seletor 1/2/5 s.
   - Tudo em SVG/Canvas leve, 60 fps no celular; testar com `prefers-reduced-motion` desligando animações.
2. **Tipografia:** hoje o sistema usa fonte do sistema e há fontes de 9,6 a 10,9 px nas faixas (aceito de propósito). Plano: fonte **embutida** (sem CDN, pasta `public/fonts`, licença livre como Barlow/Inter, com `font-display: swap`) com números tabulares; piso de 11 px nas faixas em telas ≥ 1366 px; ampliar o texto em modo "Ampla". Medir contraste com o script que já checou os 5 temas.
3. **Temas:** manter os 5 atuais e acrescentar 2 ou 3 (ex.: "Ciano", "Vinho", "Verde-musgo"), cada um com tokens completos, incluindo `--on-aviso`. Seletor de tema com **prévia ao vivo** (amostra de faixa, não só círculo de cor) e opção "seguir o sistema (claro/escuro)". Exportar/importar tema `.json` fica para depois.
4. **Organização:** revisar a hierarquia de cada tela (título, subtítulo, cartões em grade consistente de 4/8/12/16/24, estados vazios com texto de ajuda e ação) e criar uma página interna "Catálogo" (rota oculta) com todos os componentes nos 7 temas, para revisar visualmente de uma vez.
**Testes:** teste de contraste automático nos temas novos (mínimo 4,5:1 texto, 3:1 componentes); captura de tela comparável em 1920×1080, 1366×768, 390×844; sem rolagem nova nas telas que hoje não rolam.
**Pronto quando:** as 13 telas passam na revisão de layout (a mesma de 2026-12-04) nos 7 temas e o usuário aprova lado a lado com o DS Mixer.

### H7. Modos de console e densidade
**Ideia:** o voluntário escolhe como o mixer aparece: completo, "palco" (faders grandes) ou "analógico" (canal com poucos botões); e densidade compacta/toque/ampla.
**Hoje:** Mixer tem visão Detalhada e Geral; tela cheia (modo palco) existe; Sistema/Interface ainda não tem esses seletores.
**Plano:**
1. Nova seção "Interface" em Sistema com seletor de modo (Normal, Palco, Analógico) e densidade (Automática, Compacta, Toque, Ampla) salvos em `localStorage` por aparelho (como o tema).
2. Densidade = variável CSS (`--densidade`) multiplicando alturas de alvos e fontes de forma controlada; Toque garante alvos ≥ 44 px.
3. Analógico = nova combinação de componentes no Mixer (pan, fader, M/S, 3 botões) sem os mini gráficos.
4. "Manter tela acesa" (Wake Lock API) e "Modo desempenho" (sem brilho/animação, medidores mais lentos) como interruptores.
**Testes:** cada combinação monta sem erro; Toque mantém alvos ≥ 44 px (teste de tamanho por CSS); Wake Lock ausente não quebra.

### H8. Visões personalizadas de faders
**Ideia:** "+ Visão": cada pessoa monta uma seleção própria de faders (ex.: só bateria, só vozes) e alterna entre visões.
**Plano:** salvar `{nome, canais:[...], tipo:"entrada|aux|dca"}` em `localStorage` e no servidor (para valer em todos os aparelhos do mesmo usuário), editor com marcação de canais e arrastar para ordenar, botão "+ Visão" na barra do Mixer. Respeita canais liberados ao perfil. Incluída no backup (H3).
**Testes:** visão nunca mostra canal não liberado; ordem persiste.

### H9. Nomes, cores e ícones de instrumento por canal
**Ideia:** cada canal tem cor e ícone de instrumento, reconhecíveis de longe.
**Hoje:** nomes e presets por instrumento existem (E7); cor por canal não.
**Plano:** conjunto próprio de ícones SVG (bateria, bumbo, caixa, tons, pratos, baixo, violão, guitarra, teclado, voz, coro, DI, playback). **Desenhar do zero** (ou usar uma biblioteca livre como Lucide, registrando a licença); não copiar os ícones deles. Cor automática por família (percussão, cordas, teclas, vozes), com troca manual. Guardar em `canais.json` (`icone`, `cor`), só do painel (a mesa não recebe, como o nome do AUX). Aparece na faixa do mixer, no seletor de canais e no Monitor Pessoal.
**Testes:** valor inválido volta ao padrão; cor tem contraste mínimo sobre o cartão nos 7 temas.

---

## Onda 3 — maiores ou dependentes de hardware

### H10. Operadores: "seguir operador" e QR Code
**Ideia:** um tablet "segue" um operador (mostra a tela que ele escolheu) e o QR Code abre o console no celular sem digitar IP.
**Hoje:** já temos usuários, perfis, PIN e Monitor Pessoal com link.
**Plano:** QR Code na tela Sistema e na Procurar a mesa (gerar no cliente com biblioteca leve, sem enviar o IP a serviço externo). "Seguir operador": o servidor mantém, por usuário, a "tela atual" (rota + canal selecionado) enviada pelo WebSocket já existente; outro aparelho com permissão de "espelho" só **lê** e navega junto, nunca escreve. Mantém a regra de um só aparelho escrevendo.
**Testes:** espelho não consegue enviar comando; perda de conexão do operador volta a tela local.

### H11. Controlador MIDI físico
**Plano:** Web MIDI API (funciona no Chrome/Edge no PC; **não** no iOS). Tela "Controlador MIDI" em Sistema com interruptor (desligado por padrão), lista de dispositivos, modo "aprender" (mexa um fader, depois toque no controle da tela) e mapeamento salvo por aparelho. Faders do controlador passam pelo mesmo caminho de comando do painel (com limite de taxa, como o front já faz). Perfis pré-prontos para controladores comuns só depois de testar um de verdade.
**Riscos:** mapeamento por canal com fader motorizado; conferir `docs/` de segurança antes de permitir 48 V por MIDI (**não permitir**).
**Testes:** simulação de mensagens MIDI (CC) em teste; fader fora de faixa é recortado.

### H12. Multitrack (gravação pela USB)
**Depende de:** item A9 (driver Meibaisi/ASIO e a mesa como placa de som no PC).
**Plano em fases:** (1) descobrir pelo Windows se a mesa aparece como dispositivo de áudio e quantos canais (o DS Mixer mostra o aviso "MIDI function está no USB, mas o Windows não mostra dispositivos de áudio" na nossa mesa, então **o driver é o primeiro passo**); (2) gravador local no PC da igreja (Python com `sounddevice` ou ASIO) gravando N faixas WAV por sessão em pasta própria; (3) tela com REC/stop, tempo, lista de gravações e nível por faixa; (4) reprodução "virtual soundcheck" só depois, pois muda o roteamento (trava `SIM` obrigatória, item F6).
**Riscos:** disco cheio (avisar espaço livre), travar o PC em culto (gravar em processo separado), direitos autorais de gravações.

### H13. Ganho, Auto Gain, delay e Ducker no canal
**Depende de:** mapear na mesa (seção C do `O_QUE_FALTA.md`; F1, F4, F5).
**Plano:** adicionar à faixa fixa do canal os controles que o protocolo já permite (ganho, Hi-Z, 48 V já existem) e, depois de mapeados, delay por canal, fase (Ø) e um assistente "Auto Gain" (medir o nível de entrada por alguns segundos e sugerir o ganho, **sem escrever sozinho**). Ducker e "Caminho" ficam como pesquisa: só viram tela se a mesa expuser os IDs.

---

## Como retomar
Este documento é o roteiro. A lista de acompanhamento (com `[ ]` para riscar) está na seção **H** de `docs/O_QUE_FALTA.md`. Ao concluir uma tarefa, risque lá e anote aqui o que mudou de decisão.
