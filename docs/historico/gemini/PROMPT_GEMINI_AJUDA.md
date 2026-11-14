# Prompt para o Gemini / Antigravity — Seção de Ajuda

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.
Pode rodar em paralelo com o outro trabalho (Etapas 1 a 3), pois mexe só em `painel/web/ajuda/`.

---

Você vai implementar a **seção de Ajuda** do painel de controle web de uma mesa de som (Duonn AXIOS 24S) para uma igreja. É conteúdo estático, sem ligação com a mesa. O público é leigo: operadores voluntários.

Leia antes:
1. `design/LEIA-ME.md` — visual, cores e as telas de design.
2. As telas `design/Ajuda.dc.html`, `design/AjudaMesa.dc.html`, `design/AjudaRede.dc.html` e `design/AjudaProblemas.dc.html`. Cada uma é HTML com marcação `{{...}}` e um bloco `<script type="text/x-dc">` cujos arrays (`topics`, `conn`, `screens`, `words`, `steps`, `tips`, `faq`) **são o conteúdo oficial do texto**. Use esse texto como está (português do Brasil) e **não invente fatos técnicos**.
3. `PLANO_DESENVOLVIMENTO.md` (seção 1 e 2, arquitetura e stack) e `PROTOCOLO.md` só para contexto.

Tarefa:
- Extraia o conteúdo dos arrays para arquivos de dados em `painel/web/ajuda/conteudo/` (um JSON por página: `inicio.json`, `mesa.json`, `rede.json`, `problemas.json`). Esses JSON passam a ser a fonte do texto.
- Implemente em `painel/web/ajuda/` as 4 páginas em **HTML, CSS e JS puros** (sem frameworks, sem build, **sem CDN, sem fontes externas**: tem de funcionar sem internet), lendo os JSON. Fonte: `Inter` se estiver no sistema, senão `system-ui`.
- Siga o visual do design (tema escuro, cores, cartões, botões de no mínimo 44 px, layout responsivo: celular, tablet e notebook). O que for diagrama (a ligação mesa, roteador A, roteador B e computador na página de Rede) refaça com HTML/CSS.
- Busca na página inicial: filtra os assuntos e as perguntas pelo texto digitado, no navegador, sem servidor.
- Na página de Problemas, as perguntas abrem e fecham (acordeão acessível: `button` com `aria-expanded`). O botão "Copiar informações" copia um texto com versão do painel, modelo da mesa, firmware e estado da conexão; os valores vêm de `window.INFO_PAINEL` (um objeto que o servidor vai preencher depois; por enquanto crie um objeto de exemplo em `painel/web/ajuda/info-exemplo.js`).
- Acessibilidade: títulos em ordem, `label` para o campo de busca, contraste de texto de pelo menos 4,5:1, foco visível, navegação por teclado.
- Um arquivo `painel/web/ajuda/index.html` que abre a página inicial; links entre as páginas relativos (funciona abrindo o arquivo direto no navegador, sem servidor).
- Um `painel/web/ajuda/LEIA-ME.md` curto: como abrir, como editar o texto (nos JSON) e como incluir a Ajuda no servidor FastAPI depois (`StaticFiles` em `/ajuda`).

Regras:
- Não altere `design/`, `PROTOCOLO.md`, `PLANO_DESENVOLVIMENTO.md`, `COBERTURA_FUNCOES.md`, `ferramentas/`, `software-original/` nem arquivos de `painel/servidor/`.
- Dúvidas ou texto que pareça tecnicamente errado: escreva em `painel/web/ajuda/DUVIDAS.md`, sem corrigir por conta própria.
- Ao final, liste os arquivos criados e como abrir.

O resultado será revisado pelo Claude.
