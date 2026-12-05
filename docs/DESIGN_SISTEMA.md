# Padrão visual do painel

Tudo fica em `painel/frontend/src/estilos/tokens.css`. Cor muda por tema; o resto é igual em todos.

| Grupo | Variáveis | Uso |
|---|---|---|
| Espaços (escala de 4 px) | `--esp-1` a `--esp-6` | margens, folgas, gaps. Evite números soltos |
| Cantos | `--raio-sm`, `--raio-md`, `--raio-lg`, `--raio-pill` | botões e campos: sm; cartões: md; menus e janelas: lg |
| Letras | `--txt-xs` a `--txt-xl` | texto corrido: md. Abaixo de xs só nas telas de mixer apertadas |
| Elevação | `--sombra-1`, `--sombra-2` | menus e janelas |
| Movimento | `--mov-rapido` | hover e foco |
| Foco | `--anel-foco` | contorno do teclado, igual em todos os temas |
| Camadas | `--z-menu`, `--z-modal` | nada de z-index solto |
| Cores | `--bg-*`, `--texto-*`, `--cor-*`, `--on-*` | por tema; contraste mínimo conferido em `estado/temaContraste.test.ts` |

Para criar um tema novo: copie um bloco `[data-tema="..."]` do `tokens.css`, troque as cores, acrescente em `TEMAS` (`estado/tema.ts`, com `fundo`, `card`, `texto` e `destaque` para a miniatura) e rode `npm test`: o teste de contraste cobre o tema novo sozinho.

Para ver tudo junto: Sistema > Ajuda > Catálogo visual.

Código antigo ainda usa valores soltos (`0.5rem`, `6px`); migre aos poucos ao mexer em cada tela.
