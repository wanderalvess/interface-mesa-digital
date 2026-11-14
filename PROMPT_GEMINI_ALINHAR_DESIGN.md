# Prompt para o Gemini / Antigravity — Alinhar o design (celular, tablet, notebook)

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.

---

Leia `DESIGN_SYSTEM.md` (fonte única do visual) e as telas `design/CanalNotebook.dc.html`, `design/Notebook.dc.html`, `design/Tablet.dc.html`, `design/Main.dc.html`. Esta tarefa é **só de interface** (`painel/web/`): alinhar o painel ao documento e corrigir os defeitos da seção 5. Não mexa em servidor, IDs, faixas, usuários/permissões nem no isolamento de `testes/conftest.py`.

## Tarefas (uma por vez; conferir em 390, 1024 e 1440 px e salvar capturas em `painel/docs/telas/`)
1. **Tema padrão = Titânio (azul)**, decisão do usuário. Mantenha o Obsidian (âmbar, `[data-tema="obsidian"]`) como opção em Sistema. Em ambos os temas aplique a **semântica de cor** da seção 2: cor de destaque do tema = selecionado/ajustável, verde = sinal/ligado, vermelho = mudo/perigo. No Titânio a curva do EQ usa um azul mais claro que o destaque, para não se confundir com "selecionado". A trilha do fader é neutra; o verde fica só no medidor. Os desenhos em `design/` usam âmbar: troque só a cor de destaque pelo azul do Titânio, o resto vale igual.
2. **Tablet 700–1150 px:** o Master não pode sobrepor nenhuma faixa nem criar rolagem horizontal (8 faixas + master + painel do canal devem caber; se faltar largura, reduza as faixas).
3. **Celular < 700 px:** o cabeçalho cabe sem cortar texto: chips "Mesa conectada" e "Cena" em linha, nome da cena com reticências, "Silenciar tudo" sempre visível. 3 a 4 faixas por vez.
4. **Menu lateral:** o indicador de conexão usa a **mesma fonte de estado** do cabeçalho (verde conectada, vermelho só se desconectada). Remova o texto fixo "Rede estável" (mostre o atraso real de `/api/info` ou nada).
5. **Tela do canal:** títulos de cartão em **uma linha** (caixa-alta 11 px, sem quebrar); ratio "1 : N" sem quebrar; **nenhum cartão cortado** em 1440 × 900 (Grupos inclusive, tudo visível sem rolar); valores em texto principal (não verde); alças 40 × 26 e trilha de 6 px; no **tablet**, 2 colunas em vez de abas se couber.
6. Cabeçalho: "Cena: Nenhuma" com espaço.
7. Alvos ≥ 44 px, contraste ≥ 4,5:1, foco visível e **cor nunca como único sinal** (mute mostra "M" aceso e vermelho; ligado mostra o texto "Ligado").

## Tarefas 8 a 13 (defeitos 8–13 da seção 5 do `DESIGN_SYSTEM.md`)
Referências visuais novas em `design/`: `EqSaidaNotebook`, `GruposNotebook`, `CenasNotebook`, `MidiaNotebook`, `UsuariosNotebook`, `CanalTablet`, `Login`.
8. **EQ da saída:** layout de `EqSaidaNotebook.dc.html` (gráfico grande à esquerda, pontos H, 1–7, L; abas de banda abaixo; coluna direita com editor da banda, "EQ ativo", "Zerar ganhos", HP/LP). Nada cortado ou sobreposto em 1440 × 900 e 390 px.
9. **Grupos/DCA:** sem sobreposição; DCA 1–4 em chips, fader grande e botão ligar/desligar à esquerda, grade de 24 canais em **2 colunas de 12** (ou 6×4) à direita (`GruposNotebook.dc.html`). Mova o texto explicativo para a **Ajuda** e deixe só uma linha curta na tela.
10. **Mídia no celular:** o título não pode cobrir a imagem do disco; empilhe disco e título. Notebook conforme `MidiaNotebook.dc.html` (abas de fonte, player, gravador, lista do pendrive).
11. **Sistema:** remova "Bloquear tela" e "Restaurar ajustes de fábrica" (não existem de verdade; não mostre controle que não faz nada). "Tema Visual" sem corte, com opções Titânio (padrão) e Obsidian.
12. **Cenas:** grade de cartões de 3 colunas (`CenasNotebook.dc.html`), cartão ativo com "Em uso", cartão tracejado "Salvar posição atual como nova cena", estado vazio claro sem cenas de exemplo, carregar com confirmação.
13. **Retornos:** mostrar o valor do jeito que a mesa usa (o mesmo critério do mixer; não misturar % com dB na mesma tela) e rótulos "AUX 1" etc. legíveis, alvos ≥ 44 px.

Também alinhe **Login** (`Login.dc.html`), **Usuários** (`UsuariosNotebook.dc.html`) e o **Canal no tablet** em 2 colunas (`CanalTablet.dc.html`) a essas referências.

## Regras
- Nunca conecte à mesa real; teste só com o simulador.
- Sem CDN. Todos os testes atuais devem continuar passando. O Claude vai revisar com as capturas.
