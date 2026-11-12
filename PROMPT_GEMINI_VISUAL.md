# Prompt para o Gemini / Antigravity — Acabamento visual e funções que faltam na tela

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.
Faça DEPOIS de terminar o `PROMPT_GEMINI_CONTROLES_2.md`.

---

O painel (`painel/`) passou no primeiro teste na mesa real (conecta, lê, escreve, mostra medidores), mas o usuário disse: **"bem limitado, faltando funções e design precário"**. Esta tarefa é só de **interface** (`painel/web/`). Leia antes: `design/LEIA-ME.md` e as telas `design/*.dc.html` (são a referência visual; o desenho publicado tem 18 telas), `COBERTURA_FUNCOES.md` e `painel/REVISOES.md`.

## O que foi visto no navegador (1440 x 900)
- O Mixer mostra só **8 canais** e deixa ~70% da tela vazia. O desenho do notebook mostra **24 canais em 2 linhas de 12**.
- Cada canal só tem fader e M/S. Faltam nome, pan/ganho/AUX/48 V visíveis, seleção do canal e acesso à **tela do canal** (`design/Canal.dc.html`).
- A tela do canal abre numa **gaveta estreita à direita** com rolagem longa, enquanto o resto da tela fica vazio: **inaceitável** (ver item 3).
- Aparência simples: faders sem escala em dB, sem hierarquia, espaçamento irregular, texto "Cena:Nenhuma cena" colado.
- O master mostrou `-106,3 dB` (valor real 137): valores **de 1 a 499** não foram medidos na mesa. Mostre **"< −70 dB"** para qualquer valor de 1 a 499 (e "−∞" só para 0) até calibrarmos.

## Entregas (uma por vez; testes e capturas de tela ao fim de cada uma)
1. **Layout responsivo de verdade**, 3 faixas (como em `PLANO_DESENVOLVIMENTO.md` seção 8):
   - **≥ 1150 px (notebook):** menu lateral (Mixer, Retornos, EQ das saídas, Grupos, Cenas, Sistema) + **todos os 24 canais em 2 linhas de 12** + master em coluna + barra inferior com o canal selecionado. Veja `design/Notebook.dc.html`.
   - **700–1150 px (tablet):** navegação no topo, 8 canais + master + painel lateral do canal selecionado. Veja `design/Tablet.dc.html`.
   - **< 700 px (celular):** navegação no rodapé, 8 canais por aba + master fixo. Veja `design/Main.dc.html`.
   Tudo em CSS (`grid`/`@media`), sem frameworks. Alvos de toque de pelo menos 44 px.
2. **Faixa de canal mais completa** (todas as faixas): nome (toque longo ou duplo toque renomeia), número, fader com **escala em dB** (+10, 0, −10, −20, −40, −∞) e leitura numérica acima, medidor ao lado, M e S, indicador de 48 V ligado, pequeno resumo do pan, canal selecionado destacado. Tocar no cabeçalho seleciona o canal.
3. **Tela do Canal em TELA CHEIA, SEM GAVETA E SEM ROLAGEM** (decisão do usuário: "abrir do lado, com a tela inteira disponível, vira um scroll infinito"). **Remova a gaveta lateral atual.** A tela do canal ocupa toda a área de trabalho e se organiza em **colunas**:
   - **Notebook (≥ 1150 px, 900 px de altura): tudo visível de uma vez, sem rolar.** Veja `design/CanalNotebook.dc.html` (3 colunas): **A** volume (fader grande com dB e medidor), Mutar/Solo, ganho, pan, atraso, fase e 48 V; **B** EQ do canal (curva grande, abas das 5 bandas, frequência/ganho/Q da banda) e abaixo, lado a lado, **gate** e **compressor** (liga/desliga, limiar, ratio, attack, release, ganho); **C** envios (AUX 1 a 8, MAIN L/R, FX 1/2) e grupos (DCA e mute). No alto, **faixa para trocar de canal 1 a 24** e botão "Mixer" para voltar.
   - **Tablet (700–1150 px):** 2 colunas, também sem rolagem se couber; se não couber, **abas** (Entrada | EQ | Dinâmica | Envios e grupos) em vez de rolar.
   - **Celular (< 700 px):** uma coluna com **abas** (as mesmas) e o volume sempre visível no alto. Nenhuma tela do canal deve exigir rolar mais do que uma altura de tela.
   Cada controle usa a API que já existe; **se algum ainda não tiver endpoint, ligue só o que existir e deixe o resto desabilitado com a explicação**. Compressor: ratio mostra "1 : N" ou "∞" (> 2024); atraso 0 a 10,0 ms.
4. **Acabamento visual** seguindo os tokens do desenho (`design/LEIA-ME.md`): fundo `#0F1318`, cartões `#151B22`, destaque `#F5B83D`, nível `#3FCF8E`, perigo `#C93C42`; fonte do sistema (sem CDN); ícones em SVG inline coerentes; estados de toque/foco visíveis; transições curtas e discretas (sem animações que distraiam); cabeçalho com **chips de estado** (Mesa conectada, Lendo a mesa, nome da cena); espaçamento por escala de 4/8 px; nada de texto cortado ou colado.
5. **Conferência visual**: gere capturas das telas Mixer, Canal, Retornos, EQ da saída e Grupos em **390, 1024 e 1440 px** de largura e salve em `painel/docs/telas/` (use o navegador do Antigravity). Liste no `painel/README.md` o que ainda difere do desenho.

## Regras
- **Não mude** o servidor, a lista permitida, os IDs, as faixas, o PIN nem o isolamento de `testes/conftest.py`. Só `painel/web/` (e testes de HTML/JS se couberem).
- **Nunca conecte à mesa real** e não teste clicando em controles de um painel ligado à mesa: use o simulador.
- Sem CDN, sem fontes externas; deve funcionar offline.
- Todos os testes atuais devem continuar passando. O Claude vai revisar (e vai conferir as capturas).
