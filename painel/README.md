# Painel de Controle Web — Mesa Duonn AXIOS 24S

Implementação completa do painel web de controle da mesa de som digital Duonn AXIOS 24S para sonorização da igreja.

---

> **Um front só.** O painel (Vite + TypeScript + Preact, código em `frontend/`, build em `web/novo/`) abre em `/novo/`; o endereço principal `/` leva até ele. O front antigo (HTML e JavaScript puro) foi removido na versão 1.13.0, e a chave `"front"` do `config.json` não é mais lida. O que ainda falta no projeto todo: [`../docs/O_QUE_FALTA.md`](../docs/O_QUE_FALTA.md).

## 1. Estrutura do Projeto

```
painel/
├── config.exemplo.json      # Modelo de configuração, SEM PIN (é a única versão que vai para o git)
├── config.json              # Da instalação (ignorado pelo git): IP da mesa, portas e o PIN. Criado na 1ª execução
├── canais.json              # Nomes dos 24 canais
├── usuarios.json            # Usuários e hashes de senha (ignorado pelo git)
├── presets.json             # Presets de canal salvos pela igreja (ignorado pelo git)
├── cenas/                   # Cenas do painel, em JSON (só as que o operador salvar)
├── requirements.txt         # Dependências do Python
├── pytest.ini
├── servidor/
│   ├── protocolo.py         # CRC-16, quadros, lista de IDs permitidos e faixas de cada parâmetro
│   ├── simulador.py         # Mesa simulada (WebSocket) para desenvolver sem a mesa real
│   ├── mesa.py              # Cliente da mesa: reconexão, batimento, limite de taxa, rampa de fader
│   ├── api.py               # FastAPI: REST + WebSocket em tempo real
│   ├── auth.py              # Usuários, perfis, sessões e permissões (RBAC), PIN
│   ├── cenas.py             # Cenas do painel com subida suave dos faders
│   ├── presets.py           # Presets de canal (EQ, gate, compressor) + presets_fabrica.py (13 nossos)
│   ├── monitor.py           # Monitor pessoal: o músico pede acesso ao próprio retorno
│   ├── descoberta.py        # Procurar a mesa na rede (só TCP e HTTP, nunca WebSocket)
│   ├── medicao.py           # RTA e sweep da sala por microfone
│   ├── mcp_servidor.py      # Servidor MCP para controle por IA, com travas rígidas
│   ├── autostart.py, versao.py
├── web/
│   ├── sw.js                # Só desinstala o service worker do front antigo (removido na 1.13.0)
│   ├── novo/                # BUILD do painel (em /novo/), gerado por frontend/ e versionado
│   ├── emergencia.html      # Página de emergência para operar sem o PC
│   └── ajuda/               # Ajuda offline (guia, passo a passo, problemas, rede)
├── frontend/                # Código-fonte do front novo (Vite + TypeScript + Preact + signals)
├── scripts/
│   ├── servidor_de_teste.py # Painel + mesa simulada isolados (porta 8010, PIN 123456), sem tocar na mesa real
│   ├── gerar_para_front.py  # Copia do servidor o contrato da API, os perfis e os IDs para o front
│   ├── atualizar_ajuda.py   # Acrescenta guias à ajuda e regenera o dados-fallback.js
│   └── capturar_telas.py, gerar_previews.py, capturar_media_novo_design.py
├── testes/                  # pytest (servidor, protocolo, perfis, presets, monitor, descoberta, ajuda, front servido…)
└── docs/                    # Plano e inventários da migração do front, roteiro do corte, galeria de telas
```

---

## 2. Como Executar os Testes Automatizados

Python (servidor, protocolo, perfis, presets, monitor, descoberta, ajuda, contrato com o front). Na raiz do projeto:

```powershell
painel\.venv\Scripts\python.exe -m pytest painel -q
```

Front novo (tipos, lint, testes das telas, build). Em `painel/frontend`:

```powershell
npm ci            # só na primeira vez
npm run typecheck
npm run lint
npm test
npm run build     # gera painel/web/novo/ (esse build deve ir no commit)
```

Nada disso fala com a mesa real nem com a internet: o `conftest.py` aponta tudo para uma pasta temporária e uma porta fechada. Se a API do servidor mudar, rode `npm run gerar` em `painel/frontend` (o teste `test_front_gerado_atualizado.py` avisa quando esquecer).

---

## 3. Como Subir o Servidor Web e Interface

Para iniciar o servidor web do painel (FastAPI + uvicorn):

```bash
python -m uvicorn painel.servidor.api:app --host 0.0.0.0 --port 8000
```

Na primeira execução o `config.json` é criado a partir de `config.exemplo.json` (pelo `INICIAR_PAINEL.bat`). Como o modelo **não tem PIN**, o servidor gera um PIN de 6 dígitos aleatório, mostra no terminal em destaque (e no `ACESSO_INICIAL.txt`) e grava no arquivo **só o resumo dele** (`"pin_hash"`). **O PIN nunca vai para o git nem para o executável distribuído** (cada instalação tem o seu; o teste `test_config_seguro.py` garante). Para trocar o PIN: Sistema > Usuários. Se ninguém mais consegue entrar: apague a linha `"pin_hash"` (e a `"pin"`, se existir) do `config.json` e reinicie; o painel sorteia um PIN novo e mostra na janela.

As proteções do servidor (limite de tentativas, sessões, endereço e origem dos pedidos, tamanho, cabeçalhos) estão em `servidor/auth.py` e `servidor/seguranca.py`, com os testes em `testes/test_seguranca.py`.

Para desenvolver **sem tocar na mesa real**: `painel\.venv\Scripts\python.exe painel\scripts\servidor_de_teste.py` (painel e mesa simulada isolados na porta 8010, PIN 123456, tudo em pasta temporária). Com o servidor de teste no ar, `npm run dev:teste` (em `painel/frontend`) abre o front novo com recarga automática.

Abra em qualquer navegador da rede local: `http://localhost:8000/` (ou pelo IP do computador no celular/tablet conectado ao Wi-Fi do roteador).

---

## 4. Telas e Recursos Implementados (histórico: front antigo, removido na 1.13.0)

> Esta seção e a 7 descrevem o **front antigo**, que não existe mais; ficam como histórico. O painel atual tem as mesmas telas e mais algumas (Início, presets, monitor pessoal, procurar a mesa); a lista de funções cobertas, tela a tela, está em [`../docs/COBERTURA_FUNCOES.md`](../docs/COBERTURA_FUNCOES.md).

A interface foi projetada como um Single Page Application (SPA) responsivo, garantindo que a conexão WebSocket nunca caia ao alternar entre as telas:

1. **Autenticação por PIN de Acesso (Segurança de Rede):**
   - Teclado numérico grande na tela (`#tela-login-pin`) com alvos de toque >= 52px e suporte a teclado físico (0–9, Backspace, Esc, Enter).
   - Validação com tempo constante (`hmac.compare_digest`).
   - Rate limit: 5 erros consecutivos bloqueiam o IP por 60 segundos (HTTP 429).
   - Tokens de sessão de 12 horas (cookie `HttpOnly` e cabeçalho `Authorization: Bearer`).
   - Todos os endpoints REST e WebSocket `/ws` protegidos (exceto tela de login, `/api/info` e `/ajuda`).
   - Botão "Encerrar sessão" na aba Sistema para bloquear o painel imediatamente.

2. **Trava de Controles até Leitura Completa (`estado_lido`) e Notificações:**
   - Enquanto `estado_lido` for falso, os controles ficam desabilitados e surge o banner "Lendo a mesa... aguarde a sincronização de todos os parâmetros."
   - Se a mesa estiver desconectada, o overlay "Sem conexão com a mesa" (`design/Desconectado.dc.html`) bloqueia os ajustes, exibe contagem regressiva para reconexão e checklist ordenado.
   - O botão de emergência "Silenciar tudo" continua 100% operacional sempre que houver conexão.
   - Carregar e salvar cenas exigem mesa conectada e `estado_lido` completo.
   - Mensagens de erro do WebSocket e avisos operacionais são exibidos como banners flutuantes (toasts) no topo, sem qualquer uso de `alert()`.

3. **Mixer (Tela Principal) com Medidores de Nível Reais (VU) e Calibração Física:**
   - 24 canais com faders verticais e conversão precisa em dB (0 dB = 1200; escala -70 dB a +10 dB calibrada em 17 pontos reais).
   - **Medidores de Nível Reais (sem simulação):** barra de nível ao lado de cada fader com visual do protótipo (`design/Medidores.dc.html` e `design/Main.dc.html`):
     - Gradiente tricolor: verde até 70%, amarelo até 90%, vermelho acima de 90%.
     - Traço branco de pico recente mantido por 2 segundos.
     - Indicador em quadradinho vermelho no topo que avisa quando o sinal atinge 100% ("estourou" / clip) mantido por 2 segundos.
     - Níveis 100% reais obtidos via consulta tipo 0x06 (IDs 0x0002..0x000E).
     - Com a mesa desconectada ou sem sinal/resposta, as barras ficam vazias (sem inventar valor).
   - Botões de Mute (`0` = mutado, `1` = aberto, confirmado na mesa física) e Solo (`0` ou `1200`).
   - Faixa fixa do Master L/R à direita com fader, mute master e botão "EQ" para acesso direto ao equalizador da saída principal.
   - Filtro de bancos: Canais 1–8, 9–16, 17–24, DCA e Todos (24).
   - Drawer lateral para ajuste fino: Ganho de entrada (0–63 dB calibrado), Panorâmico (L100..C..R100), Envio AUX 1, controle de 48 V e Renomear canal.
   - Botão superior de emergência "Silenciar tudo" com confirmação.

4. **Retornos (Envios AUX 1 a 8 com Dados Reais):**
   - Abas para alternar entre as 8 caixas de retorno (AUX 1 a AUX 8), todas homologadas e ativas no protocolo.
   - Fader geral de volume do retorno selecionado e botão "EQ do retorno" que leva à tela de equalização.
   - Envio individual de cada um dos 24 canais com sliders horizontais em tempo real (0 a 1200, exibido em porcentagem 0–100%).
   - Respeita a trava de `estado_lido`, autenticação por PIN e rate limit (throttling) de movimentação rápida.

5. **Equalizador da Saída Principal Master L/R (`design/EqSaida.dc.html`):**
   - Acessível a partir do botão "EQ" na faixa Master e do botão "EQ do retorno" nos Retornos.
   - **Saídas L & R interligadas:** espelhamento automático bidirecional em todas as alterações (MAIN L base `0x09F4`, MAIN R = MAIN L + `0x006D`).
   - **Parâmetros estritamente somente-leitura protegidos no backend e frontend:** Frequência (`val & 0x7FFF` Hz), Largura Q (`val / 100`), Corta-Graves HP (`0x0A06`), Corta-Agudos LP (`0x0A08`) e Atraso Delay (`0x09F9`). Tentativas de escrita são rejeitadas.
   - **Parâmetros graváveis:** Ganho das 7 bandas paramétricas limitado estritamente entre 380 e 620 (-12 dB a +12 dB, sendo 500 = 0 dB), Bypass geral (`0x0A03` para L e `0x0A70` para R: **0 = bypass LIGADO / EQ desligado, 1 = EQ ativo**) e botão "Zerar ganhos" (retorna as 7 bandas para 500 = 0 dB).
   - **Gráfico de curva de resposta dinâmico (SVG):** desenha curva precisa a partir dos valores reais das bandas e filtros HP/LP, com chips seletores (H, 1..7, L), pontos interativos e aviso permanente: "⚠️ Mexa com o volume baixo". Em modo bypass (0), a curva é substituída por uma linha reta cinza indicando EQ desativado.

6. **Chaves do Canal, Dinâmica e Atraso (Gate, Compressor, Fase e Atraso):**
   - **Gate de Ruído:** liga/desliga (`0x0042 + 62*(n-1)`) e Threshold (`0x0043 + 62*(n-1)`, escala 0..80 dB onde `valor = -threshold`, ex.: 80 = -80 dB, 40 = -40 dB, 0 = 0 dB).
   - **Compressor de Canal:**
     - Liga/desliga (`0x005D + 62*(n-1)`).
     - Threshold (`0x0061 + 62*(n-1)`): faixa -60,0 dB a 0,0 dB (magnitude em 0,1 dB com bit 15 para sinal negativo; 0 = 0,0 dB, `0x80C8` = -20,0 dB).
     - Ratio (`0x005E + 62*(n-1)`): `valor = N * 100` para proporção "1 : N" (100 = 1:1, 2024 = 1:20.24, 6000 = ∞). Valores entre 2025 e 5999 ou fora de faixa são rejeitados. O ID `0x0062` é ignorado.
     - Attack (`0x005F + 62*(n-1)`): 1,0 ms a 100,0 ms (valor 10..1000 em passos de 0,1 ms).
     - Release (`0x0060 + 62*(n-1)`): 10,0 ms a 2000,0 ms (valor 100..20000 em passos de 0,1 ms).
     - Make-up Gain (`0x0063 + 62*(n-1)`): -12,0 dB a +12,0 dB (valor 1080..1320, 1200 = 0 dB).
   - **Inversão de Fase:** normal "+" (`1`) ou invertida "−" (`0`) em `0x0049 + 62*(n-1)` — com polaridade confirmada no protocolo.
   - **Atraso (Delay) do Canal:** precisão de 0,1 ms (0 a 100,0 ms, faixa segura 0..1000) em `0x005C + 62*(n-1)`, com botões rápidos `-1 ms`, `-0,1 ms`, `+0,1 ms`, `+1 ms` e entrada manual.

7. **Equalizador Paramétrico de Entrada dos Canais (5 Bandas + Corta-Graves HP):**
   - Tela dedicada `view-eq-canal` com gráfico interativo SVG exibindo a curva de resposta em frequência.
   - 5 bandas paramétricas (`0x006A + 4*(b-1) + 62*(c-1)`):
     - **Frequência:** 20 Hz a 20.000 Hz (`0x006B + 4*(b-1)`), preservando o bit 15 (`0x8000`) indicando filtro desativado na mesa física.
     - **Ganho:** -12 dB a +12 dB (valor 380..620, sendo 500 = 0 dB) em `0x006C + 4*(b-1)`.
     - **Largura de Banda Q:** 0,10 a 10,00 (valor 10..1000, 100 = 1,00) em `0x006D + 4*(b-1)`.
     - **Tipo de Banda e Corta-Graves HP:** Tipo (`0x006A + 4*(b-1)`) e HP Freq (`0x0067 + 62*(c-1)`) protegidos como estritamente somente-leitura.
     - Botão "Zerar ganhos" do canal para retorno imediato a 0 dB em todas as 5 bandas.

8. **Grupos DCA (Volume Global) e Grupos de Mute:**
   - Tela dedicada `view-grupos` acessível pelo rodapé e pelo menu Sistema.
   - **4 Grupos DCA:**
     - Fader master de grupo (0..1300).
     - Liga/desliga do DCA (`0x0BCB + 9*(k-1)`: 0 = desligado/OFF, 1 = ligado/ON). A mesa física NÃO possui mute nem solo em DCA; o botão liga/desliga substitui o mute.
     - Associação de canais protegida por lock de concorrência com read-modify-write (`CH 1..16` em `0x0BCF + 9*(k-1)` e `CH 17..24` em `0x0BD0 + 9*(k-1)`).
   - **4 Grupos de Mute:**
     - Ativação do grupo (`0x0BF1 + 5*(k-1)`: 0 = inativo, 1 = ativo/mutado). A ativação exige diálogo de confirmação listando os canais que serão silenciados; a desativação é direta.
     - Associação de canais com read-modify-write (`CH 1..16` em `0x0BF2 + 5*(k-1)` e `CH 17..24` em `0x0BF3 + 5*(k-1)`).
   - Botões de seleção individual de canais e botão "Limpar este grupo".
   - Atribuição rápida de grupos DCA e Mute Group diretamente no drawer lateral de detalhes de cada canal.

9. **Alimentação Fantasma 48 V (Phantom Power) com Sequência de Segurança (`design/Confirma48.dc.html`):**
   - ID confirmado no protocolo: `0x0041 + 62*(n-1)`.
   - Diálogo de confirmação com checkbox obrigatório: *"Confirmo que o microfone conectado é condensador e necessita de 48 V"*.
   - **Sequência de acionamento obrigatória no servidor:** lê estado do mute -> muta canal (0) -> aguarda 1s -> aciona 48V (1) -> aguarda 3s de estabilização -> desmuta apenas se o canal estava aberto antes.
   - **Desligamento seguro:** muta o canal por 1s antes de desativar o 48V para prevenir estalos nas caixas de som.
   - Proteção contra queda de conexão: se desconectar durante a sequência, o canal permanece mutado com segurança.

10. **Cenas (Presets):**
    - Armazenadas em formato JSON legível em `painel/cenas/`.
    - Cenas salvas guardam a posição real de faders, mutes, pans e envios lidos da mesa (sem cenas fictícias).
    - Ao carregar uma cena, o sistema sobe os faders em rampa linear suave (~3 segundos) via `definir_suave`, evitando estouros nas caixas e microfonias.
    - Carregamento e salvamento bloqueados com aviso amigável caso a mesa ainda não tenha sido lida por completo (`estado_lido`).

11. **Sistema e Conexão com a Mesa:**
    - Card com status da conexão, tipo de ligação (cabo de rede) e endereço IP da mesa.
    - **Tela "Conectar à mesa" (`design/Conectar.dc.html`):** campo de endereço IP, botão "Testar" (mede latência RTT em ms e confirma portas abertas) e botão "Usar esta mesa" (persiste no `config.json` e reconecta).
    - Menu com links para Ajuda, Rede e Wi-Fi, Grupos de volume/mute e opção de Encerrar Sessão.

12. **Ajuda e Diagnóstico Integrados:**
    - Servida offline em `/ajuda` a partir de arquivos estáticos locais.
    - Endpoint público `/api/info` fornece informações do painel sem dados sensíveis (versão, IP da mesa, latência de leitura, estado de conexão) para a caixa de diagnóstico de `problemas.html`.

---

## 5. Regras de Segurança Implementadas

Conforme exigido na Seção 4 do plano de desenvolvimento:
1. **Nunca escrever na mesa ao conectar:** Ao estabelecer conexão, o cliente apenas envia requisições de leitura (tipo `0x06`) para obter o estado inicial dos parâmetros.
2. **Lista Permitida (Whitelisting):** 1300 parâmetros homologados (24 canais x 46 controles de entrada + 74 controles Master L/R + 16 controles DCA + 12 controles de Grupos de Mute + medidores). Qualquer ID desconhecido é sumariamente rejeitado antes da transmissão.
3. **Parâmetros Somente-Leitura Protegidos:** Parâmetros com a flag `somente_leitura=True` (tipo de EQ, filtros HP de entrada, filtros HP e LP Master, delays Master) são estritamente rejeitados em qualquer tentativa de escrita no backend (retornando HTTP 400 e `ValueError`).
4. **Limitação de Valores:**
   - Fader de canal, Master e DCA: `0` a `1300` (dB calibrado: `(val - 1200) / 10`)
   - Mute de canal e Master: `0` (mutado) e `1` (aberto) — confirmado na mesa física
   - Pan: `0` a `200` (100 = centro)
   - Ganho de entrada: `0` a `63` (dB calibrado: `valor = dB`)
   - 48 V: `0` (desligado) e `1` (ligado), acionado exclusivamente via rotina segura de mute
   - Gate e Compressor: `0` (desligado) e `1` (ligado)
   - Gate Threshold: `0` a `80` (0 dB a -80 dB, `valor = -threshold`)
   - Compressor Attack: `10` a `1000` (1,0 ms a 100,0 ms)
   - Compressor Release: `100` a `20000` (10,0 ms a 2000,0 ms)
   - Compressor Threshold: `0` (0 dB) ou `0x8001` a `0x8258` (-0,1 dB a -60,0 dB)
   - Compressor Ganho de Saída: `1080` a `1320` (-12,0 dB a +12,0 dB; 1200 = 0 dB)
   - Compressor Ratio: `100` a `2024` (1:1 a 1:20.24) e `6000` (∞)
   - Fase: `0` (invertida "−") e `1` (normal "+")
   - Atraso de canal: `0` a `1000` (0,0 ms a 100,0 ms)
   - Envios AUX 1 a 8, MAIN L, MAIN R, FX 1 e FX 2: `0` a `1200` (0% a 100%)
   - Ganho de EQ Canal e EQ Master: estritamente `380` a `620` (-12.0 dB a +12.0 dB; 500 = 0.0 dB)
   - Frequência de EQ Canal: `20` a `20000` Hz (preserva bit 15 de filtro desligado)
   - Q de EQ Canal: `10` a `1000` (0.10 a 10.00)
   - DCA Liga/desliga: `0` (desligado) e `1` (ligado)
   - Ativação de Grupo de Mute: `0` (inativo) e `1` (ativo/mutado)
   - Máscaras de canal DCA e Mute Group: `0` a `65535` (CH 1..16) e `0` a `255` (CH 17..24)
   - Bypass de EQ Master: `0` (bypass ligado / EQ desligado) e `1` (EQ ativo)
   - Solo: estritamente `0` ou `1200` (rejeita qualquer valor intermediário)
5. **Limitação de Taxa (Throttling / Coalescing):** O método `definir(id, valor)` limita o envio a no máximo ~20 mensagens por segundo por ID (intervalo mínimo de 50 ms), agrupando valores intermediários rápidos de faders e garantindo que o valor final seja sempre enviado.
6. **Rampa Suave para Grandes Saltos de Fader:** Para variações superiores a 25% da escala (mais de 325 unidades) e em carregamento de cenas, o método `definir_suave` sobe o volume em rampa escalonada para prevenir estouros de áudio e microfonia.
7. **Mute Geral de Emergência:** Função `silenciar_tudo()` aciona imediatamente o mute em todos os 24 canais e no Master L/R.
8. **Medidores de Nível Estritamente de Leitura (Sem Escrita e Sem Simulação):** Os medidores utilizam pedidos periódicos de leitura (tipo `0x06` a 100 ms) exclusivamente enquanto a mesa estiver conectada. Nenhuma operação de escrita é gerada. Sem resposta ou desconectada, os medidores zeram automaticamente (sem inventar valor), não entrando no estado lido nem nas cenas.

---

## 6. Suposições e Status de Homologação

Consulte `painel/DUVIDAS.md` para o que o código ainda supõe e `../docs/O_QUE_FALTA.md` para o que falta confirmar na mesa. Já confirmado na mesa real:
- **Mute:** Confirmado na mesa física: `0` = mutado, `1` = aberto (não inverter).
- **Solo:** Confirmado aceitar apenas 0 e 1200.
- **Fader ↔ dB:** Confirmado em calibração física com 17 pontos reais (`dB = (valor - 1200) / 10`).
- **Ganho ↔ dB:** Confirmado em calibração física (`valor = dB`).
- **Alimentação 48 V:** Confirmado ID `0x0041 + 62*(n-1)` com rotina de segurança no servidor.
- **Gate, Compressor e Fase:** Confirmados no protocolo e na interface do canal (Fase: `1`=normal, `0`=invertida).
- **Threshold de Gate:** Confirmado ID `0x0043 + 62*(n-1)` (valor = -dB).
- **Parâmetros do Compressor:** Confirmados Attack `0x5F`, Release `0x60`, Threshold `0x61` (com bit 15 de sinal), Ganho `0x63` e Ratio `0x5E` (N*100, >2024 = 6000 = ∞). ID `0x62` ignorado.
- **Atraso de entrada:** Confirmado ID `0x005C + 62*(n-1)` em passos de 0,1 ms (faixa segura de 0 a 100,0 ms adotada).
- **Equalizador Paramétrico de Canal:** Confirmado com 5 bandas + HP, ganho 380..620, Q 10..1000 e preservação de bit 15 na frequência.
- **DCAs 1 a 4:** Confirmado fader (0..1300), liga/desliga (`0x0BCB + 9*(k-1)`) e atribuição de canais com máscaras CH 1..16 e CH 17..24. Confirmado que a mesa física não possui mute nem solo em DCA.
- **Grupos de Mute 1 a 4:** Confirmada atribuição de canais com máscaras CH 1..16 e CH 17..24, e ativação/disparo com diálogo de confirmação (`0x0BF1 + 5*(k-1)`).
- **AUX 1 a 8, MAIN L/R, FX 1/2:** Confirmados e mapeados para todos os 24 canais.
- **Equalizador Master:** Confirmado endereçamento MAIN L (`0x09F4`) e MAIN R (`0x0A61`), espelhamento estéreo L/R, proteção de parâmetros somente-leitura e semântica invertida de bypass (`0` = bypass ligado, `1` = EQ ativo).

---

## 7. Acabamento Visual, Layout Responsivo em 3 Faixas e Conferência das Telas (histórico: front antigo)

### 7.1 Arquitetura Responsiva em 3 Faixas

A interface web foi reestruturada de forma 100% responsiva (sem frameworks, CSS puro com `@media` e CSS Grid/Flexbox):

| Faixa | Dispositivo | Disposição do Mixer | Navegação Principal | Painel do Canal Selecionado |
| :--- | :--- | :--- | :--- | :--- |
| **≥ 1150 px** | Notebook / Desktop | **24 canais em 2 linhas de 12** + Master fixo à direita | Barra lateral fixa à esquerda (200px) com status e cena ativa | Barra inferior (`#footer-canal-notebook`) com resumo e botão para canal completo |
| **700–1150 px** | Tablet | 8 canais por banco + Master fixo | Barra de navegação superior (`#nav-tablet`) | Coluna lateral direita dedicada (`#aside-canal-tablet`, 260px) com ajustes rápidos |
| **< 700 px** | Celular / Mobile | 8 canais com scroll horizontal + Master fixo | Barra de navegação fixa no rodapé (`#nav-rodape`) | Toque no cabeçalho do canal abre a tela de canal em tela cheia |

### 7.2 Faixa de Canal Enriquecida (`.canal-strip`)

Cada faixa do mixer conta com todas as informações e controles da mesa física:
- **Nome editável:** duplo clique ou toque longo abre modal para renomear o canal (`#modal-renomear-canal`).
- **Número do canal:** identificação clara (CH 1..24).
- **Fader com escala em dB:** marcações de escala (+10, 0, −10, −20, −40, −∞) e leitura numérica em dB (`.canal-db-leitura`) e porcentagem (`.fader-valor`).
- **Medidor VU real alongside:** barra de nível tricolor (verde até 70%, amarelo até 90%, vermelho > 90%), traço branco de pico recente mantido por 2s e indicador quadrado de clip (estouro).
- **Botões Mute (M) e Solo (S):** alvos de toque confortáveis (≥ 44 px).
- **Indicador 48 V:** badge `#strip-48v-${c}` visível em amarelo ouro quando a alimentação fantasma estiver ativa.
- **Resumo de Pan:** indicação compacta (`#strip-pan-${c}`, ex.: "C", "L50", "R50").
- **Destaque de seleção:** contorno e realce em ouro (`#F5B83D`) na faixa do canal selecionado.

### 7.3 Tela do Canal em Tela Cheia (`view-canal`) sem Gaveta e sem Rolagem

O antigo `#drawer-canal` lateral foi completamente removido. A tela do canal agora ocupa toda a área de trabalho:
- **Notebook (≥ 1150 px, 900 px de altura):** visualização simultânea em 3 colunas sem rolagem vertical:
  - **Coluna A (Volume e Entrada):** fader grande de alta resolução com escala dB e medidor VU, botões Mutar e Solo grandes, ganho de entrada (0 a 63 dB), pan L100..C..R100, atraso de entrada (0 a 100,0 ms com botões rápidos −/+, passo de 0,1 ms e exibição em ms), chave de fase (normal/invertida) e chave de 48 V com diálogo de segurança.
  - **Coluna B (EQ, Gate e Compressor):** equalizador paramétrico de 5 bandas + filtro corta-graves HP com curva SVG interativa, seletores de banda, sliders de frequência, ganho e Q, botão "Zerar ganhos", gate de ruído (liga/desliga e limiar -80 a 0 dB) e compressor (liga/desliga, limiar -60 a 0 dB, ratio 1:N ou ∞, attack 1..100 ms, release 10..2000 ms e make-up gain -12..+12 dB).
  - **Coluna C (Envios e Grupos):** sliders dos 12 envios (AUX 1 a 8, MAIN L/R, FX 1/2) com porcentagem e leitura em dB, além de chips seletores para inclusão direta nos 4 grupos DCA e nos 4 grupos de Mute.
  - **Barra Superior:** botão "Mixer" para retorno imediato, título e nome do canal, chips seletores de troca rápida 1 a 24 e chip de status de conexão.
- **Tablet e Celular (< 1150 px):** organização em 4 sub-abas responsivas ("Entrada & Volume", "Equalizador", "Dinâmica", "Envios e Grupos"), garantindo visualização organizada sem exigir rolagem maior que uma tela.

### 7.4 Calibração de Fader Física (Valores 1 a 499)

Conforme instrução técnica após os testes na mesa real:
- Valor `0`: exibido estritamente como `"−∞"`.
- Valores `1 a 499`: exibidos como `"< −70 dB"` (faixa física não mapeada/calibrada na mesa).
- Valores `500 a 1300`: calculados pela fórmula calibrada `(valor - 1200) / 10 dB` (ex.: 1200 = `0,0 dB`, 1300 = `+10,0 dB`, 500 = `−70,0 dB`).

### 7.5 Galeria de Telas Capturadas (`painel/docs/telas/`)

As 15 capturas foram geradas automaticamente pelo script `painel/scripts/capturar_telas.py` utilizando o Google Chrome headless via Chrome DevTools Protocol (CDP), com o simulador da mesa e a API web ativos:

| Tela | Notebook (1440 px) | Tablet (1024 px) | Celular (390 px) |
| :--- | :--- | :--- | :--- |
| **Mixer** | [mixer_1440.png](docs/telas/mixer_1440.png) | [mixer_1024.png](docs/telas/mixer_1024.png) | [mixer_390.png](docs/telas/mixer_390.png) |
| **Canal** | [canal_1440.png](docs/telas/canal_1440.png) | [canal_1024.png](docs/telas/canal_1024.png) | [canal_390.png](docs/telas/canal_390.png) |
| **Retornos** | [retornos_1440.png](docs/telas/retornos_1440.png) | [retornos_1024.png](docs/telas/retornos_1024.png) | [retornos_390.png](docs/telas/retornos_390.png) |
| **EQ da Saída** | [eq_saida_1440.png](docs/telas/eq_saida_1440.png) | [eq_saida_1024.png](docs/telas/eq_saida_1024.png) | [eq_saida_390.png](docs/telas/eq_saida_390.png) |
| **Grupos** | [grupos_1440.png](docs/telas/grupos_1440.png) | [grupos_1024.png](docs/telas/grupos_1024.png) | [grupos_390.png](docs/telas/grupos_390.png) |

### 7.6 O que difere do desenho do protótipo (`design/*.dc.html`)

1. **Sequência de Segurança do 48 V:**
   - *No protótipo:* switch liga/desliga direto.
   - *Na aplicação web:* diálogo obrigatório de confirmação com checkbox e execução temporizada no servidor (muta o canal por 1s, aciona 48V, aguarda 3s de estabilização elétrica e desmuta somente se estava aberto antes), evitando estalos nos alto-falantes e danos a microfones dinâmicos.
2. **Faixa de Atraso de Entrada (Delay):**
   - *No protótipo:* indicado até 10,0 ms no mockup.
   - *Na aplicação web:* suporta toda a faixa do protocolo físico homologado (0,0 ms a 100,0 ms com passos de 0,1 ms e botões rápidos −1 ms, −0,1 ms, +0,1 ms, +1 ms).
3. **Valores Válidos do Ratio do Compressor:**
   - *No protótipo:* slider genérico contínuo.
   - *Na aplicação web:* segue estritamente os valores aceitos pela mesa física: proporção 1:1 a 1:20.24 (valores 100 a 2024) e infinito `∞` (valor 6000). Valores intermediários inválidos (2025 a 5999) são rejeitados pelo protocolo.
4. **Proteção Somente-Leitura do Equalizador Master:**
   - *No protótipo:* inputs visuais para frequência e Q das bandas de saída.
   - *Na aplicação web:* as frequências e fatores Q das saídas Master são protegidos como estritamente somente-leitura pelo protocolo da mesa física; apenas os ganhos das 7 bandas (-12 a +12 dB) e o bypass geral são ajustáveis. Além disso, as saídas MAIN L e MAIN R possuem espelhamento automático bidirecional.
5. **Mute e Solo em Canais DCA:**
   - *No protótipo:* botões M e S na faixa do DCA.
   - *Na aplicação web:* confirmado na mesa física que canais DCA não possuem mute ou solo; o botão "Liga/Desliga" substitui o mute silenciando ou ativando a atuação do grupo.
6. **Medidores de Nível Reais sem Simulação:**
   - *No protótipo:* valores estáticos ilustrativos.
   - *Na aplicação web:* níveis de VU reais lidos a cada 100 ms via consulta 0x06. Se a mesa estiver desconectada ou sem sinal, os medidores ficam zerados sem inventar dados.
7. **Calibração de Fader 1 a 499:**
   - *No protótipo:* calculava decibéis matematicamente em toda a extensão do slider.
   - *Na aplicação web:* valores entre 1 e 499 mostram `"< −70 dB"` e zero mostra `"−∞"`, eliminando artefatos como `-106,3 dB` antes da calibração fina da mesa física.
