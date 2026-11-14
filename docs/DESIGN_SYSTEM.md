# Sistema de design do painel (fonte única, celular, tablet e notebook)

Decisão: **um só visual**, usado em todos os aparelhos. O desenho publicado (artifact "Painel Mesa AXIOS 24S") e o painel real (`painel/web`) devem seguir este documento. Revisão feita em 2026-11-13 olhando o painel real em 390, 1024 e 1440 px (contra o simulador, sem tocar na mesa).

## 1. Papel de cada aparelho
| Aparelho | Largura | Uso principal | O que mostra |
|---|---|---|---|
| Celular | < 700 px | Retorno do músico, ajuste rápido, silenciar | 3 a 4 faixas por vez + master fixo; navegação no rodapé; tela do canal em **abas** |
| Tablet | 700–1150 px | Mixagem principal na mão do operador | 8 faixas + master + painel do canal selecionado; navegação no topo; tela do canal em **2 colunas** |
| Notebook | ≥ 1150 px | Ajuste fino, EQ, dinâmica, cenas | **24 faixas em 2 linhas** + master; menu lateral; tela do canal em **3 colunas sem rolagem** |

Regra: **nenhuma tela exige rolar mais que uma altura de tela**; o que não couber vira aba. Alvos de toque ≥ 44 px; a alça do fader também.

## 2. Semântica de cor (o ponto mais importante)
Cada cor significa **uma coisa**. Cor nunca é o único sinal: junto vai texto, ícone ou posição.

| Cor | Significa | Uso |
|---|---|---|
| **Âmbar** `#F5B83D` | Selecionado / ajustável | canal selecionado, aba ativa, alça dos controles, botão principal |
| **Verde** `#3FCF8E` | Sinal / ligado | medidor, "ligado", conexão OK |
| **Vermelho** `#C93C42` (texto `#FF9A9E`) | Mudo / perigo / estouro | M ativo, Silenciar tudo, aviso de estouro, restaurar fábrica |
| **Azul** `#7DB4FF` | Estéreo / curva | MAIN L/R, curva do EQ |
| Cinza | Neutro / desligado | cartões, controles inativos |

**O azul deixa de ser destaque.** O tema "Titânio" azul (atual padrão) usa azul para "selecionado" e para "nível" ao mesmo tempo, então a tela fica toda azul e os significados se misturam.
**Decisão do usuário: tema padrão = Titânio (azul).** O Obsidian (âmbar, `[data-tema="obsidian"]`) fica como opção em Sistema. Para evitar tela toda azul, o azul do destaque só marca "selecionado/ajustável"; nível é verde, mudo/perigo é vermelho, e a curva do EQ usa azul mais claro.

## 3. Tokens
Fundo `#0F1318` · cartão `#151B22` · cartão elevado `#1C242D` · borda `#222A33` · texto `#E8ECF1` · texto secundário `#98A2B0` (mínimo 4,5:1 sobre o cartão) · raio do cartão 14 · raio do botão 10 · espaçamento 4/8/12/16/24 · fonte do sistema (sem CDN), números **tabulares**. Alturas: botão 44, aba 44, linha de lista 56.
Tipografia: título de tela 20/700 · título de cartão 11/700 caixa-alta com espaçamento .06em, **uma linha** (nunca quebrar) · rótulo 13/600 · valor 13/700 tabular · apoio 12/400.

## 4. Componentes
- **Faixa de canal:** número, nome (duplo toque renomeia), pan resumido, fader com escala (+10, 0, −10, −20, −40, −∞) e leitura numérica, medidor ao lado, M e S, indicador de 48 V. Selecionada = borda âmbar.
- **Fader:** trilha neutra, alça clara de 44 px; o verde fica só no medidor. Valores de 1 a 499 aparecem como "< −70 dB"; só o 0 é "−∞".
- **Controle deslizante horizontal:** trilha 6 px, alça âmbar 40 × 26, rótulo à esquerda e valor à direita, **valor em texto principal**.
- **Chave liga/desliga:** 52 × 30, verde quando ligada, com o texto "Ligado/Desligado".
- **Cartão de seção:** título numa linha, conteúdo, no máximo 1 ação principal.
- **Cabeçalho:** chips de estado (Mesa conectada · Lendo a mesa · Cena) em **ordem fixa**, sem cortar texto em 390 px (nome da cena abrevia com reticências).
- **Modais de risco** (48 V, silenciar, ativar grupo de mute, restaurar): dizem o que vai acontecer, botão perigoso em vermelho, "Cancelar" sempre à mão.

## 5. Defeitos encontrados no painel real (a corrigir)
1. **Tablet (1024 px):** a coluna do Master **sobrepõe** a faixa do CH8 e aparece rolagem horizontal.
2. **Celular (390 px):** o chip "Mesa conectada" é cortado e o botão "Cena: Nenhuma cena" fica colado ao "Silenciar tudo".
3. **Menu lateral (notebook):** o ponto de "Mesa conectada" aparece **vermelho** enquanto o cabeçalho mostra verde; "Rede estável" contradiz.
4. **Tela do canal (notebook):** títulos de cartão quebram em duas linhas ("EQUALIZADOR DO CANAL", "GATE (PORTA DE RUÍDO)"), o "1 : 1" do ratio quebra, o cartão **Grupos** é cortado embaixo, os valores são verdes em vez de texto principal e as alças estão grandes demais.
5. **Tela do canal (tablet):** a metade inferior fica vazia; deveria usar 2 colunas.
6. **Cor:** o padrão é o tema azul; o desenho e este documento definem o âmbar (seção 2).
7. Texto "Cena:Nenhuma cena" sem espaço.
8. **EQ da saída (notebook):** o gráfico ocupa só uma faixa pequena no meio, as abas das bandas (H, 1–7, L) viram uma **coluna vertical solta** e o editor da banda fica **abaixo da dobra**, exigindo rolagem. Deve ser: gráfico grande à esquerda e editor da banda ao lado (ou embaixo, visível), tudo sem rolar.
9. **Grupos/DCA:** o botão "DCA: Ligado" **sobrepõe** o texto "Grupo de Volume" no título; o fader do DCA é pequeno; os textos explicativos ("Controle mestre de volume", "Nível de referência 0 dB") ocupam metade da tela e deveriam ir para a Ajuda; a grade de 24 canais fica abaixo da dobra no notebook. Deve ser 2 colunas: fader e liga/desliga do DCA à esquerda, grade de canais à direita.
10. **Mídia (celular):** o título "Nenhum arquivo em reprodução" **sobrepõe** a miniatura do disco.
11. **Sistema:** continua mostrando **"Bloquear a tela da mesa"** e **"Restaurar ajustes de fábrica"**, que não funcionam de verdade (só ficam como avisos de risco) e ocupam o lugar de itens úteis; o item "Tema Visual" aparece cortado no fim da lista no notebook.
12. **Cenas:** vazia, com um botão tracejado no alto e 80% da tela em branco; deve mostrar o botão "Salvar posição atual" como cartão grande no centro e, quando houver cenas, uma grade de cartões (nome, canais ativos, data, Carregar).
13. **Retornos (notebook):** funciona (8 faixas de envio + master do AUX), mas os rótulos 100/75/50/25% somem sobre o fundo e a escala está em % enquanto o resto usa dB.

## 5b. Inventário de telas do painel hoje (o que o design precisa cobrir)
Login (PIN e usuário/senha) · Mixer · Canal (+ EQ do canal) · Retornos · EQ da saída · Grupos (DCA e mute) · Cenas · Mídia e gravação · Sistema (Conectar à mesa, Modo Demonstração, Usuários e permissões, Tema, Rede e Wi-Fi, 48 V, Ajuda) · modais de risco (silenciar, 48 V, ativar grupo de mute, carregar cena) · Ajuda offline. O desenho publicado cobre bem Mixer, Canal, Retornos, EQ da saída, Grupos, Cenas, Sistema, Conectar, Desconectado, 48 V, Medidores e Ajuda; **faltam no desenho**: Login, Mídia e gravação, Usuários e permissões, Modo Demonstração e a tela do canal no tablet com 2 colunas.

## 6. Pesquisa resumida
- Apps de mesa digital tratam **celular e tablet com layouts diferentes**: o celular mais vertical e com alvos maiores, o tablet mais denso; vários permitem layout personalizado ([Mixing Station](https://mixingstation.app/ms-docs/custom-layouts)); sugestão de uso: **tablet para mixar, celular para monitoração** ([Sounds Heavy](https://soundsheavy.pages.dev/live-sound/smartphone-mixer-control)).
- Usuários do Mackie DL1608 temiam **mudar o controle errado sem querer** ([ProSoundWeb](https://www.prosoundweb.com/inside-the-new-mackie-dl1608-digital-live-mixer-with-ipad-control/)) e a resposta ao toque deve ser imediata como a de um fader físico ([Mix](https://www.mixonline.com/?p=123402)): por isso as ações de risco pedem confirmação e os alvos são grandes.
- Em temas escuros a recomendação é pensar em **"tema de pouca luz"**: superfícies escuras, **destaques contidos e dessaturados**, contraste de 4,5:1 no texto e **nunca cor como único sinal** ([Material](https://m2.material.io/design/color/dark-theme), [Toptal](https://www.toptal.com/designers/ui/dark-mode-ui-design-tips), [DubBot](https://dubbot.com/dubblog/2023/dark-mode-a11y.html)).
- Não achei diretriz formal de tamanho de toque específica para mixers; usamos 44 px (padrão geral de acessibilidade) e testaremos na igreja.
