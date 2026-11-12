# Prompt para o Gemini / Antigravity — Próximos passos do painel (segurança e acabamento)

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.

---

Você vai continuar o painel de controle web da mesa Duonn AXIOS 24S (pasta `painel/`). O Claude revisou o seu código e corrigiu erros graves; **leia antes, nesta ordem**:

1. `painel/REVISOES.md` — o que foi corrigido e o que falta. **Não desfaça nenhuma correção.**
2. `PROTOCOLO.md` — fonte da verdade do protocolo. Pontos confirmados na mesa real: **mute: `0` = mutado, `1` = aberto**; leitura = quadro tipo `0x06` com pares (ID, valor); escrita = tipo `0x03`; solo = `0` ou `1200`; fader: `500` = −70 dB, `0` = −∞ (calibração em dB ainda pendente: mostre **porcentagem**).
3. `PLANO_DESENVOLVIMENTO.md` (regras de segurança, seção 4) e `design/LEIA-ME.md` (telas de referência em `design/*.dc.html`).

## Tarefas (em ordem; faça uma por vez e rode os testes ao fim de cada uma)

1. **PIN de acesso.** Hoje qualquer aparelho na rede da igreja pode mexer na mesa. Implemente:
   - `config.json` ganha `"pin"` (6 dígitos). Se estiver vazio na primeira execução, o servidor gera um PIN aleatório, grava em `config.json` e imprime no terminal com destaque.
   - Tela de entrada do PIN (teclado numérico grande, botão "Entrar"). Após acertar, o servidor devolve um token de sessão (cookie `HttpOnly` ou cabeçalho) válido por 12 horas.
   - **Todos** os endpoints REST e o WebSocket `/ws` (exceto a página de login, os arquivos estáticos da tela de login e `/ajuda`) exigem o token. A seção de Ajuda continua pública.
   - Limite de tentativas: 5 erros bloqueiam o IP por 60 segundos. Comparação do PIN em tempo constante (`hmac.compare_digest`).
   - Testes: sem token = 401; PIN errado = 401; bloqueio após 5 erros; token válido funciona; WebSocket sem token é recusado.
2. **Trava de controles até a leitura da mesa.** Use o campo `estado_lido` (já enviado por `/api/estado` e no `estado_inicial` do WebSocket):
   - Enquanto `estado_lido` for falso, todos os faders e botões ficam desabilitados e aparece o aviso "Lendo a mesa..." (visual das telas do `design/`).
   - Se a mesa estiver desconectada, mostre a tela/banner **"Sem conexão com a mesa"** conforme `design/Desconectado.dc.html` (controles bloqueados, contagem da próxima tentativa, lista de verificação, botão "Tentar agora").
   - Mensagens `{"tipo":"erro","mensagem":...}` do WebSocket aparecem como aviso (toast) no topo, sem `alert()`.
   - **Carregar cena** e salvar cena exigem mesa conectada e `estado_lido`. **Silenciar tudo** continua funcionando sempre que houver conexão (botão de emergência).
3. **Confirmação do 48 V** conforme `design/Confirma48.dc.html`: troque os `alert()` por um modal com a caixa "Confirmo que o microfone é condensador" (o botão só habilita marcada). Sequência: mutar o canal (`valor 0`), ligar o 48 V, esperar 3 segundos e só então reabrir o canal **se ele estava aberto antes** (`valor 1`). **Atenção:** o ID do 48 V ainda NÃO está mapeado: deixe o botão visível mas desabilitado com a explicação "disponível depois do mapeamento", sem enviar nada à mesa.
4. **Solo só aceita 0 ou 1200** (hoje aceita 0..1200). Ajuste a validação em `protocolo.py` e os testes.
5. **Tela "Conectar à mesa"** conforme `design/Conectar.dc.html`, usando o endpoint `/api/mesa/conectar` que já existe: campo de endereço, botão Testar (conecta, lê um ID e mostra "Mesa encontrada" com o tempo de resposta) e botão "Usar esta mesa" (grava em `config.json`).
6. **Ajuda ligada ao painel:** servir `painel/web/ajuda/` em `/ajuda` (já deve existir; confira) e preencher `window.INFO_PAINEL` a partir de um endpoint público `/api/info` com: versão do painel, estado da conexão, IP da mesa e atraso da última leitura (sem dados sensíveis).

## Regras (importantes)
- **Nunca** conecte à mesa real. Use só o simulador e o `conftest.py` de isolamento (ele impede que os testes toquem a mesa e os arquivos reais). **Não remova esse isolamento.**
- Não crie cenas, nomes de canais ou valores de exemplo, nem medidores simulados. O painel só mostra o que foi lido da mesa.
- Sem CDN, sem fontes externas, sem frameworks de build. Funciona offline.
- Não altere `PROTOCOLO.md`, `design/`, `ferramentas/`, `software-original/`. Dúvidas sobre o protocolo vão em `painel/DUVIDAS.md`, sem supor.
- Rode os testes na raiz do projeto: `python -m pytest -c painel/pytest.ini painel/testes -q`. Hoje são 96 e todos devem continuar passando, mais os novos.
- Ao final, atualize `painel/README.md` e liste o que mudou. O Claude vai revisar.
