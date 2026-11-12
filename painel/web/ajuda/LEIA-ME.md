# Seção de Ajuda — Painel Mesa AXIOS 24S

Documentação estática, acessível e 100% offline voltada para voluntários e operadores de som da igreja.

---

## 1. Como Abrir

### No navegador diretamente (sem servidor):
Basta dar um duplo clique no arquivo [`painel/web/ajuda/index.html`](file:///d:/Projeto/interface-mesa-digital/painel/web/ajuda/index.html) ou abrir pelo caminho:
```
file:///D:/Projeto/interface-mesa-digital/painel/web/ajuda/index.html
```
Todos os links entre as páginas são relativos e funcionam perfeitamente no protocolo `file://`.

### Pelo servidor FastAPI (quando em execução):
Com o servidor do painel ativo (`python -m uvicorn painel.servidor.api:app`), acesse:
```
http://localhost:8000/ajuda/
```
(A pasta `painel/web/` é servida na raiz, portanto `ajuda/` é disponibilizada automaticamente como subpasta).

---

## 2. Como Editar os Textos

Todo o conteúdo oficial de texto é desacoplado do código HTML e fica centralizado na pasta [`painel/web/ajuda/conteudo/`](file:///d:/Projeto/interface-mesa-digital/painel/web/ajuda/conteudo/):

* [`inicio.json`](file:///d:/Projeto/interface-mesa-digital/painel/web/ajuda/conteudo/inicio.json): Título, cartão de chamada para iniciantes e lista de tópicos principais.
* [`mesa.json`](file:///d:/Projeto/interface-mesa-digital/painel/web/ajuda/conteudo/mesa.json): Explicação das conexões físicas (entradas, saídas, USB, rede), telas do painel e vocabulário técnico simples.
* [`rede.json`](file:///d:/Projeto/interface-mesa-digital/painel/web/ajuda/conteudo/rede.json): Passos de configuração dos roteadores (LAN-to-LAN), dicas contra reflexão de vidros e orientações do teste de cobertura.
* [`problemas.json`](file:///d:/Projeto/interface-mesa-digital/painel/web/ajuda/conteudo/problemas.json): Perguntas e soluções do acordeão de problemas comuns (microfonia, fader, 48 V, rede).

Para alterar qualquer instrução ou dica, basta editar o JSON correspondente. As páginas recarregam as alterações imediatamente.

*(Nota: caso o arquivo seja aberto em navegadores com restrições locais de CORS para `file://`, o arquivo `dados-fallback.js` na mesma pasta provê um espelho idêntico).*

---

## 3. Como Servir pelo FastAPI

O servidor `painel/servidor/api.py` já monta `painel/web/` na raiz:
```python
app.mount("/", StaticFiles(directory=str(DIR_WEB), html=True), name="web")
```
Com isso, `/ajuda` e `/ajuda/` já funcionam diretamente. Caso deseje um ponto de montagem explícito e isolado apenas para a ajuda, adicione em `api.py`:
```python
from fastapi.staticfiles import StaticFiles

DIR_AJUDA = DIR_WEB / "ajuda"
if DIR_AJUDA.exists():
    app.mount("/ajuda", StaticFiles(directory=str(DIR_AJUDA), html=True), name="ajuda")
```
