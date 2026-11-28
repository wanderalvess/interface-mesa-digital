# Plano — novo front do painel (Vite + TypeScript + Preact)

Decidido em 2026-11-26. O app ainda não está em uso, então a migração pode ser feita com calma, mas **a mesa real só é tocada depois de cada fase ser revisada**.

## Por quê
- `painel/web/app.js` tem 8.683 linhas, 362 variáveis globais, 626 `getElementById`, sem tipos e sem linter. Já deu bug de variável indefinida (`TOTAL_CANAIS`).
- A IA (Gemini) escreve a maior parte do código; o compilador precisa revisar junto com a gente.
- O build roda só no PC de desenvolvimento. O PC da igreja continua recebendo arquivos estáticos servidos pelo FastAPI, offline.

## Decisões fechadas
| Tema | Decisão |
|---|---|
| Stack | Vite + TypeScript (strict) + Preact + `@preact/signals` |
| Testes do front | Vitest (lógica pura) + testes Python existentes (API) |
| Código-fonte | `painel/frontend/` (novo) |
| Saída do build | `painel/web/novo/` durante a migração; no corte vira `painel/web/` |
| Convivência | `/` = front antigo, `/novo/` = front novo. Nenhuma mudança no servidor (ele já serve `painel/web` inteiro) |
| Arquivos do build | **Commitados no git** (para `INICIAR_PAINEL.bat` e o `.exe` funcionarem sem npm). `COMPILAR_EXECUTAVEL.bat` roda `npm run build` antes do PyInstaller |
| Fora do escopo | `emergencia.html` (página de socorro independente, fica como está), `web/ajuda/` (ajuda offline), protocolo, servidor |
| Medidores | Ficam **fora** do ciclo de render do Preact: escrevem direto no DOM/canvas em `requestAnimationFrame` |
| Design | Os 4 temas viram variáveis CSS; referência visual em `design/` e `design-system/` |
| Fluxo | Gemini programa a tarefa a partir de um prompt, Claude revisa; testes na mesa real sempre guiados |

## Estrutura alvo
```
painel/frontend/
  package.json  vite.config.ts  tsconfig.json  eslint.config.js
  src/
    main.tsx            entrada, roteador de telas
    api/                cliente REST, tipos gerados do OpenAPI, cliente WebSocket
    estado/             signals: mesa, canais, auth, tema
    dominio/            funções puras (dB, fader, EQ, permissões) + testes
    componentes/        Fader, Knob, BotaoMS, Medidor, Modal, Toast, ...
    telas/              login, mixer, canal, cenas, grupos, ...
    estilos/            tokens.css (temas), base.css
  public/               manifest, ícones, sw.js
```

---

## Fase 0 — Rede de segurança (sem reescrever nada) ✅ feita em 2026-11-26
Objetivo: parar de descobrir erros só na revisão.
- [x] **F0.1** Criar `painel/frontend/` com `package.json` e ESLint apontado para `../web/app.js` (regras `no-undef`, `no-unused-vars`, `no-redeclare`).
- [x] **F0.2** Rodar o linter no `app.js` atual e listar achados. Corrigir só o que for bug real; o resto vai para uma lista. *Resultado: 3 bugs reais corrigidos (ver `INVENTARIO_TELAS.md`); sobraram 46 avisos (variável não usada / uso antes da definição), sem erros. Teste novo `test_front_rotas.py` confere as rotas do front com o servidor.*
- [x] **F0.3** (`INVENTARIO_TESTES_FRONT.md`) Inventário dos testes Python que leem o front como texto (`test_front_db_e_visibilidade.py`, `test_visibilidade_voluntario.py`, `test_ajuda*.py`, partes de `test_api.py`/`test_auth.py`): para cada um, anotar o que ele garante, para portar à medida que as telas migram.
- [x] **F0.4** (`INVENTARIO_TELAS.md`) Inventário das 14 telas (`view-*` em `index.html`) com: elementos, chamadas de API, mensagens WebSocket usadas, permissão exigida. Vira `painel/docs/INVENTARIO_TELAS.md`.

Aceite: `npm run lint` passa (ou só com pendências listadas); inventários escritos; 248 testes continuam passando.

## Fase 1 — Esqueleto ✅ feita em 2026-11-26
- [x] **F1.1** Vite + TS strict + Preact + signals, build para `../web/novo/`, `base: "/novo/"`.
- [x] **F1.2** Vitest configurado; um teste de exemplo.
- [x] **F1.3** Servidor de desenvolvimento com proxy para o FastAPI (porta 8000) e para o WebSocket (`/ws`).
- [x] **F1.4** `manifest.json` e service worker próprios do `/novo/` (cache versionado, escopo limitado a `/novo/`, sem interferir no antigo).
- [x] **F1.5** `COMPILAR_EXECUTAVEL.bat` e `MesaDigital.spec`: rodar `npm ci && npm run build` antes; confirmar que `painel/web/novo` entra no `.exe`.
- [x] **F1.6** `.gitignore`: ignorar `node_modules/`, **não** ignorar `painel/web/novo/`.
- [x] **F1.7** Teste Python simples: `GET /novo/` responde 200 com o build commitado.

Aceite: `npm run build` gera `/novo/`, abre no navegador com "olá", `.exe` de teste serve a página.

## Fase 2 — Núcleo (sem telas bonitas ainda) ✅ feita em 2026-11-27
- [x] **F2.1** Tipos da API gerados do OpenAPI do FastAPI (`openapi-typescript`), script `npm run tipos`.
- [x] **F2.2** Cliente REST tipado: envia o token/cookie, trata 401/403, devolve erros em português legível.
- [x] **F2.3** Cliente WebSocket: conecta em `/ws`, reconecta com espera crescente, expõe estado "conectado / reconectando / mesa fora".
- [x] **F2.4** `dominio/`: portar as funções puras do `app.js` (dB↔valor do fader, ganho, EQ, Q, frequências, atraso, ratio) **com os mesmos casos de teste do `front_harness.js`** e os pontos de calibração do `PROTOCOLO.md`. Regra: tudo em dB, nunca %.
- [x] **F2.5** `estado/`: signals de mesa (canais, mutes, DCA, grupos, AUX, cena atual), auth (usuário, perfil, permissões) e tema.
- [x] **F2.6** Permissões: `podeVer(tela)` e `podeEditar(acao)` equivalentes a `perfilPodeVer`/`perfilSomenteLeitura`, com testes.
- [x] **F2.7** Tokens de tema em CSS (4 temas) + troca de tema persistida.
- [x] **F2.8** Componentes base: Botão, Modal, Toast, Confirmação (48 V e ações perigosas), Campo com ícone e mostrar senha, Selo de status.
- [x] **F2.9** Roteador de telas (hash ou estado) que respeita permissões e esconde o que o perfil não vê.

Aceite: com o simulador (modo demonstração), a página mostra o estado ao vivo da mesa em texto simples e reconecta sozinha ao derrubar o servidor. **Conferido no navegador** (login por PIN, 1.611 parâmetros lidos do simulador, menu por perfil, redirecionamento de tela proibida, tema, confirmação perigosa, queda e volta do servidor).

Como ficou:
- `src/dominio/` (db, permissoes, conexao): funções puras, 38 testes, com os mesmos casos do Python.
- `src/api/` (rest, ws, token, tipos, `gerado/`): `npm run gerar` copia do servidor o contrato OpenAPI, os tipos TypeScript e os perfis padrão. O teste `test_front_gerado_atualizado.py` falha se ficarem velhos.
- `src/estado/` (mesa, sessao, tema, roteador, avisos, medidores, controlador): signals; **um signal por parâmetro da mesa**, então uma mudança só redesenha quem mostra aquele parâmetro.
- `src/componentes/`: Botao, Modal (Esc, foco preso), Confirmacao (`await confirmar({...})`, nunca `window.confirm`), CampoTexto (ícone, mostrar senha), SeloStatus, Avisos.
- `src/estilos/tokens.css`: os 5 temas (forge, clássico, palco, claro, contraste) com as variáveis do CSS antigo.
- `src/App.tsx`: casca provisória com diagnóstico. A tela de entrada atual é provisória e some na Fase 3.
- Servidor isolado para desenvolver sem tocar na mesa: `painel/scripts/servidor_de_teste.py` (simulador + painel na porta 8010, PIN 123456, tudo em pasta temporária) e `npm run dev:teste`.

**Descoberta (vale para o front antigo também):** o servidor fecha o `/ws` com 1008 *antes* de aceitar a conexão; nesse caso o navegador só vê o código 1006. Logo, o tratamento de 1008 do `app.js` nunca roda, e uma sessão expirada fica reconectando para sempre. No front novo, ao cair a conexão ele pergunta `/api/auth/status` e, se a sessão acabou, volta para a tela de entrada.

## Fase 3 — Piloto: tela de login ✅ feita em 2026-11-27
- [x] **F3.1** Layout em duas colunas (PC/tablet) e só formulário (celular): marca e frase à esquerda, formulário à direita.
- [x] **F3.2** Selo de status real ("Mesa conectada · IP", "Procurando…", "Modo demonstração") a partir de `/api/estado`.
- [x] **F3.3** Usuário e senha com ícones; "Entrar com PIN" abre o teclado numérico (link, não aba); "Salvar senha" marcado por padrão; "Esqueci a senha" explica que o administrador redefine.
- [x] **F3.4** Fluxo completo: login, logout, expiração de sessão, "manter conectado (30 dias)". *A "troca do PIN" não existe como ação do próprio usuário no servidor (só o administrador redefine, na tela Sistema); por isso "Esqueci a senha" explica isso e a troca fica para a F4.1.*
- [x] **F3.5** Ilustração simples em SVG (linhas finas, sem brilho nem gradiente), nos 4 temas.
- [x] **F3.6** Testes: Vitest (lógica) + teste de API existente com os mesmos usuários.

Aceite: login funcionando em `/novo/` contra o simulador, no celular, tablet e PC. Revisão do Claude.

Como ficou: `src/telas/Login.tsx` (+ `Ilustracao.tsx`, `estilos/login.css`), com o estado em `src/estado/login.ts` e a regra do PIN em `src/dominio/pin.ts`.
- Duas colunas a partir de 760 px (marca, frase, três pontos e desenho de faders em linha fina); no celular só o formulário, com a marca compacta no topo.
- Selo de status real, vindo de `/api/info` e `/api/mesa/modo-demo` (públicos; sem expor o IP da mesa), atualizado a cada 5 s.
- Usuário e senha com ícones e botão de mostrar a senha; PIN é um link que troca para o teclado numérico (pontos, apagar, limpar, teclado do aparelho, colar); "Manter conectado (30 dias)" marcado por padrão; "Esqueci a senha" abre a orientação para pedir ao administrador.
- Erros: senha ou PIN errado dão mensagem genérica (não revelam se o usuário existe); bloqueio por tentativas (429) mostra a mensagem do servidor; PIN errado é apagado.
- Conferido no navegador: celular, tablet e notebook, 4 temas, PIN pelo teclado da tela, PIN errado, logout. Sem rolagem em 640 px de altura.
- Service worker agora revalida a página (`cache: no-cache`) e o cache subiu para `novo-v2`: o servidor não manda `Cache-Control`, e sem isso o navegador podia mostrar o `index.html` velho por minutos depois de uma atualização.

## Fase 4 — Telas simples ✅ feita em 2026-11-27
- [x] **F4.1** Sistema (autostart, info, usuários e perfis, novidades, conectados, redefinição de senha/PIN pelo admin).
- [x] **F4.2** Cenas.
- [x] **F4.3** Grupos (DCA e grupos de mute, com confirmação ao ativar).
- [x] **F4.4** Retornos (AUX) e Meu retorno.
- [x] **F4.5** DIGI/FX.
- [x] **F4.6** Mídia.

Como ficou (telas em `src/telas/`, estilos em `estilos/telas.css`, registro em `telas/registro.tsx`):
- **IDs do protocolo** vêm do servidor: `npm run gerar` agora também grava `src/api/gerado/ids-protocolo.json` (a partir de `servidor/protocolo.py`; o teste `test_front_gerado_atualizado.py` falha se ficar velho) e `src/dominio/ids.ts` é a única porta de entrada (`idCanal`, `idAux`, `idDca`, `idMuteGroup`, `idDigi*`, `idFx*`). Escolhi arquivo gerado em vez de rota REST: é síncrono (a tela não espera rede para saber um ID) e vale offline. `regras.test.ts` proíbe `0x…` nas telas.
- **Escrita**: `estado/comandos.ts` (`definir`) mostra o valor na hora e manda no máximo 1 comando a cada 40 ms por parâmetro (sempre o último valor). `componentes/Fader.tsx` é o slider ligado a um parâmetro (dB, nunca %; bit PRE dos envios ignorado no nível; o servidor preserva o PRE).
- **Sistema**: status, ajuda/guias, novidades (CHANGELOG), endereço para celulares + início com o Windows (só admin muda), tema, modo emergência (links para `emergencia.html`), sair; só admin: conectar à mesa, modo demonstração, aparelhos conectados (atualiza a cada 5 s), perfis de acesso (editor das capacidades, restaurar padrão, **ver como este perfil** com faixa de aviso e volta) e usuários (criar, editar, excluir com confirmação, **redefinir senha/PIN**, PIN de 4 a 6 números). Ao trocar o perfil no editor de usuário carrega o padrão de fábrica do servidor (`perfis-padrao.json`), diferente do front antigo, que tinha uma tabela própria e já divergia do servidor.
- **Cenas**: lista, carregar (pergunta antes; 409 de 48 V abre o aviso de condensador com caixa de confirmação), salvar nova, salvar alterações (agora pede confirmação), renomear, excluir (confirmação). Respeita `cenas_carregar`/`cenas_salvar` e bloqueia com mesa fora ou ainda sem leitura.
- **Grupos**: aba DCA só com Master, aba de mute só com `mute_groups`; ativar grupo de mute pede confirmação listando os canais que serão mutados; limpar pede confirmação.
- **Retornos / Meu retorno**: abas só dos AUX liberados, bancos 1–8/9–16/17–24/todos, deitados/em pé (salvo no aparelho), volume geral do AUX (escala de fader 0–1300, +10 dB no topo; no antigo o Meu retorno usava a escala de envio e saturava em 0 dB), mute (0 = mutado) e solo do AUX, compressor do retorno (liga/desliga + valores só de leitura).
- **DIGI/FX**: fader e mute do DIGI (L e R juntos), retornos FX1/FX2 (fader, mute e envio para os 8 AUX).
- **Mídia**: modos player/gravador/bluetooth/coax (escreve `MEDIA_MODO`), transporte, navegação de pastas, gravador com cronômetro. O "tocando/gravando" é deduzido dos comandos executados (a mesa ainda não informa); isso está escrito na tela.
- **Roteador**: abrir a página com `#/cenas` deixava sempre o endereço em `#/mixer` (o valor inicial do signal apagava o pedido). Agora o pedido é guardado e abre depois do login (ou cai na tela inicial do perfil, corrigindo o endereço).
- **Pendências propositais** (resolvidas na Fase 5): GEQ do retorno, medidores DIGI L/R e CH 23/24 na Mídia, 48 V. Continuam fora: "Bloquear a tela da mesa" e "Restaurar ajustes de fábrica" do Sistema antigo não foram portados: já eram botões sem efeito (avisavam "ainda não disponível").
- Testes: 219 no Vitest (eram 109); equivalentes dos testes Python de visibilidade em `Grupos/Cenas/Sistema/Retornos/DigiFxMidia.test.tsx` e `regras.test.ts` (sem %, sem `confirm`, sem ID digitado).

## Fase 5 — Telas complexas ✅ feita em 2026-11-27
- [x] **F5.1** Medidores: componente que desenha por `requestAnimationFrame` direto no canvas/DOM, alimentado por um buffer fora dos signals. Validar 24 canais + AUX + FX a 20 Hz sem travar um celular fraco.
- [x] **F5.2** Mixer (faders, M/S, ganho, pan, abas CH 1-16 / 17-24 / AUX / DIGI·FX / DCA, master, 48 V).
- [x] **F5.3** Canal (detalhe) e EQ do canal (curva com pontos arrastáveis, tipo bell/shelf, HPF).
- [x] **F5.4** EQ da saída (EQ + GEQ).
- [x] **F5.5** Medição (RTA e sweep).

Como ficou (todas as telas do painel agora existem em `/novo/`; `telas/registro.tsx` não tem mais "tela não migrada"):
- **IDs**: `ids-protocolo.json` ganhou o canal completo (solo, gate, compressor, HP, EQ por banda), Hi-Z e origem (CH 1 e 2), EQ e GEQ da saída, GEQ de cada AUX e o compressor da saída. Tudo gerado de `protocolo.py`.
- **Medidores (F5.1)**: `estado/medidores.ts` guarda a última mensagem fora dos signals; cada `<Medidor>` se registra e um único laço de `requestAnimationFrame` escreve `transform: scaleY/scaleX` direto no DOM (sem layout, sem redesenhar o Preact). Pico segura 2 s, "estourou" acende 2 s no topo, texto em dB (escala −30 a +14 do app original), barras zeram quando a mesa cai ou a sessão acaba. Teste de carga: 25 medidores × 40 mensagens, pior quadro bem abaixo do orçamento. O front agora pede medidores também nas telas Canal e Mídia (antes só no Mixer).
  - **Pendente de conferir no aparelho real**: o simulador manda nível 0 (os bytes da animação do modo demonstração ficam abaixo de 181 = "sem sinal"), então o desenho foi validado só por teste. Conferir num celular fraco com a mesa real (F6.5).
- **Mixer (F5.2)**: 24 faixas no PC, bancos de 8 (tablet) e 4 (celular) só com os canais liberados, aba DCA (quem tem Master), DIGI no último banco, Master L+R com mute e atalho para o EQ, M (0 = mutado) e S (1200 = solo), selo 48V e pan na faixa, resumo do canal escolhido, "Silenciar tudo" com confirmação de perigo e "Desmutar tudo" depois. Leitura vê tudo travado; voluntário não vê Master, DCA nem silenciar.
- **Canal (F5.3)**: volume + medidor, mute/solo, ganho (0–63), pan, atraso em passos de 0,1/1 ms (máx. 10 ms), fase, **48 V pela rota segura** `/api/canal/48v` (ligar pede confirmação de condensador; nunca escreve o ID direto), Hi-Z e origem nos CH 1 e 2, gate e compressor (limiar em dB, ratio até ∞ = 6000), envios (AUX liberados; MAIN/FX com "ajustes do canal"), DCA/mute do canal, copiar/colar (só o que a mesa informou e só o que o perfil pode; 48 V e HP nunca), renomear (só admin, como o servidor exige). Cada parte aparece conforme a permissão.
- **EQ do canal (F5.3)**: curva SVG com **pontos arrastáveis** (horizontal = frequência, vertical = ganho), bit 15 da frequência preservado, frequência em escala log, HP só leitura, zerar ganhos com confirmação. O "tipo bell/shelf" não foi feito: o tipo é somente leitura no protocolo (`CH#_EQ_TIPO_B#`) e o app antigo também não mostrava.
- **EQ da saída (F5.4)**: 7 bandas (só o ganho é gravável; frequência/Q/HP/LP/atraso são de leitura no protocolo), bypass L+R, zerar pela rota do servidor com confirmação de perigo, curva arrastável só na vertical, GEQ de 15 bandas (L+R) e compressor da saída. O mesmo `<Geq>` entrou no "Compressor do retorno" de cada AUX (pendência da F4).
- **Medição (F5.5)**: dispositivos, RTA a cada 250 ms em canvas (para ao sair da tela), sweep real só com a confirmação de volume, modo simulado, resultado com diagnóstico, resposta, RT60 por faixa e decaimento.
- **Mídia**: medidores DIGI L/R (gravador) e CH 23/24 (coaxial), pendência da F4.
- Testes: 274 no Vitest. Novos: `dominio/fase5.test.ts`, `estado/medidores.test.ts`, `telas/MixerCanal.test.tsx`, `telas/EqMedicao.test.tsx`.

## Fase 6 — Corte
A troca não move arquivos: o servidor já escolhe o front pela chave `"front"` do `config.json` (ver `ROTEIRO_CORTE.md`). Por isso F6.2–F6.4 viram "depois de 2 ou 3 cultos sem problema" e a F6.5 é o próximo passo, feito na igreja com a mesa real.
- [x] **F6.1** Paridade: checklist tela a tela (ficou em `ROTEIRO_CORTE.md`, seção 2), tudo marcado em 2026-11-27, com o simulador e testes. Diferenças conscientes listadas lá.
- [ ] **F6.2** Mover o build para `painel/web/`, mover o antigo para `painel/web/_legado/` (só por uma rodada), ajustar o service worker.
- [ ] **F6.3** Adaptar ou substituir os testes Python que liam o `app.js`.
- [ ] **F6.4** Remover o código antigo, atualizar README, CHANGELOG e a ajuda offline.
- [ ] **F6.5** Teste guiado na mesa real (roteiro `TESTE_PAINEL_NA_MESA.md`, canal 24 sem nada ligado, amplificadores desligados).

## Fase 7 — Depois da migração (backlog vindo do AX Control)
1. ✅ **Presets por canal** (2026-11-27). Servidor: `painel/servidor/presets.py` (modelo em Hz/dB/ms, conversão para a mesa, arquivo `painel/presets.json`, fora do git) e `presets_fabrica.py` (13 presets nossos: neutro, vozes, pregação, coral, violão, guitarra, baixo, teclado, bumbo, caixa, tons, overhead). Rotas: `GET/POST /api/presets`, `DELETE /api/presets/{id}`, `GET/POST /api/canal/{n}/ajustes` (o POST devolve o "anterior" para Desfazer). Front: cartão "Presets" na tela do canal (`telas/PresetsCanal.tsx`): escolher, resumo em palavras, aplicar com confirmação, Desfazer, salvar o canal como preset, exportar e importar arquivo. Regras: só EQ (frequência, ganho, Q das 5 bandas), gate e compressor; nunca ganho, fader, pan, mute, 48 V nem envios; precisa de permissão de equalizador **e** dinâmica no canal (a mesma regra no servidor); o corta-graves é só sugestão em texto porque o protocolo ainda não deixa escrevê-lo; sem leitura do canal não há Desfazer. Testes: `test_presets.py` (24), `dominio/presets.test.ts` (9), `telas/PresetsCanal.test.tsx` (9). Conferido no navegador com o simulador (aplicar Bumbo e desfazer).
2. ✅ **Monitor Pessoal** (2026-11-27). Servidor: `painel/servidor/monitor.py` (código de 4 dígitos, pedidos com segredo, aprovar/recusar, encerrar; tudo em memória) e `GerenciadorAutenticacao.criar_sessao_convidado` (sessão do músico com permissões EXATAS: só o AUX aprovado, mesmo que o perfil "músico" tenha sido aberto pelo administrador). Rotas públicas `POST /api/monitor/pedir` e `GET /api/monitor/pedido/{id}?segredo=`; do operador (permissão Master) `GET /api/monitor`, trocar código, aprovar, recusar, encerrar (fecha o WebSocket do músico na hora). Avisos pelo WebSocket (`monitor_atualizado` e `monitor_pendentes` no estado inicial). Limites: 5 códigos errados por minuto por aparelho, 5 pedidos por minuto, 10 pendentes, pedido vale 5 min, acesso vale 12 h. Front: "Sou músico" na tela de entrada (nome + código, espera e entra sozinho no Meu retorno), cartão "Monitor pessoal" na tela Retornos e faixa "N músicos pedindo acesso" em qualquer tela. Testes: `test_monitor.py` (15), `telas/MonitorPessoal.test.tsx` (12) e controlador. Conferido no navegador com dois "aparelhos" (operador e celular).
3. ✅ **Descoberta automática da mesa** (2026-11-27; a tela Início ficou de fora). Servidor: `painel/servidor/descoberta.py` e `POST /api/mesa/procurar` (só administrador, uma busca por vez, até 20 s). Monta a lista com os endereços conhecidos (cabo 192.168.1.1, Wi-Fi da mesa 172.14.45.1, o endereço configurado) e a faixa /24 de cada placa de rede **privada** do PC (VPN e faixas públicas nunca são varridas; máximo 1.024 endereços). Testa só a porta 8088 por TCP e confirma que é a mesa pedindo a página dela por HTTP na porta 80 (título `AXIOS24S`). **Nunca abre WebSocket** (a mesa aceita um controle por vez) e não toca na mesa que o painel já usa. Não troca nada sozinho: a pessoa escolhe. Front: botão "Procurar a mesa na rede" em Sistema > Conectar à mesa (confirmada: "Usar esta mesa" com um toque; não confirmada: "Escolher", que só preenche o campo). Testes: `test_descoberta.py` (19, com servidores locais de verdade), `dominio/descoberta.test.ts`, `telas/ProcurarMesa.test.tsx`. Conferido na rede real deste PC (761 endereços em 2,6 s). **Falta confirmar com a mesa real** que a página da mesa responde na porta 80 com `<title>AXIOS24S</title>` (o arquivo salvo `software-original/AXIOS24S.html` tem esse título e veio de `http://172.14.45.1/`); se não responder, ela aparece como "não deu para confirmar" e dá para escolher do mesmo jeito.
4. **Tela Início** ✅ (2026-11-27): primeira do menu, de todos os perfis, com a mesa e a cena, avisos (sem conexão, mesa fora, pedidos de músicos), atalhos só do que o perfil pode e links da Ajuda. Não muda a tela em que cada perfil entra.
5. **Ajuda offline** ✅ (2026-11-27): guias dos recursos novos (`painel/scripts/atualizar_ajuda.py`).
6. Routing (USB, analógico, insert do GEQ), efeitos e TAP TEMPO, cenas da própria mesa, RTA da mesa: **bloqueados por mapeamento do protocolo na mesa real**. Roteiro pronto em `docs/TESTE_EFEITOS_ROTEAMENTO_RTA.md` (o roteamento tem 4 tabelas candidatas já achadas, ver `PROTOCOLO.md`, e atrás de uma trava `SIM`).
Cada item exige mapear protocolo antes (ver `PROTOCOLO.md`).

---

## Como cada tarefa roda
1. Claude escreve o prompt da tarefa (contexto, arquivos, critérios de aceite, o que **não** tocar).
2. Gemini implementa.
3. Claude revisa o diff: tipos, permissões, mute invertido (0 = mutado), uma conexão escrevendo por vez, nada de %, nada inventado.
4. `npm run lint`, `npm run test`, `npm run build` e os testes Python passam.
5. Teste manual só com o simulador; mesa real só no corte, de forma guiada.
6. Commit pequeno por tarefa.

## Riscos
- **Migração longa:** mitigada por conviver com o front antigo e migrar tela a tela.
- **Medidores pesados no celular:** F5.1 vem antes do mixer, com meta de desempenho medida.
- **Testes presos ao texto do `app.js`:** inventariados na F0.3.
- **Build commitado fica velho:** `COMPILAR_EXECUTAVEL.bat` sempre rebuilda; adicionar teste que compara a versão do build com a do código.

## Como rodar (front novo)
Em `painel/frontend/`: `npm ci` (uma vez), `npm run dev` (proxy para o servidor na porta 8000), `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` (gera `painel/web/novo/`, que **deve ir no commit**), `npm run preview` (serve o build em 4173).
Linter do front antigo: `npm run lint:legado`.
