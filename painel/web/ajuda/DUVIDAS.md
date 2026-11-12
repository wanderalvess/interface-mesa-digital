# Dúvidas e Observações Técnicas — Seção de Ajuda

Este documento registra dúvidas, observações e pontos de atenção sobre os textos oficiais extraídos dos protótipos de design para a seção de Ajuda da mesa Duonn AXIOS 24S.

---

## 1. Versão do Firmware da Mesa
* **Texto no design:** *"Painel versão 0.1 · firmware da mesa 25.09.12"*
* **Observação:** Nos arquivos da pasta `software-original/`, foram encontradas duas versões do executável da mesa:
  * `software-original/Veio com mesa/AX24S.25.09.12.001.APP .exe` (versão 25.09.12)
  * `software-original/atualização AXIOS 24 S/AX24S.26.09.03.003.APP.exe` (versão 26.09.03)
* **Recomendação:** Quando a mesa for atualizada pelo responsável técnico para a versão mais recente, atualizar o rodapé em `inicio.json` e o objeto `INFO_PAINEL` em `info-exemplo.js`.

---

## 2. Destino dos Links do Menu Inicial
* **No protótipo original (`Ajuda.dc.html`):**
  * O Tópico 1 ("Primeiros passos") apontava para `Conectar.dc.html`.
  * O Tópico 6 ("Segurança") apontava para `Confirma48.dc.html`.
* **Adaptação realizada:** Como a seção de Ajuda é composta pelas 4 páginas centrais (`index.html`, `mesa.html`, `rede.html`, `problemas.html`):
  * O Tópico 1 aponta para `rede.html`, onde está o guia passo a passo de ligação e conexão da mesa.
  * O Tópico 6 aponta para `problemas.html#estalo-48v`, onde estão as orientações de segurança sobre 48 V e proteção de áudio.

---

## 3. Faixa de IP dos Roteadores no Exemplo
* **Texto em `rede.json` (Passo 4):** *"Exemplo: A em 192.168.0.1 e B em 192.168.0.2."*
* **Observação:** O IP padrão de fábrica no Wi-Fi interno da mesa AXIOS 24S é `172.14.45.1`, enquanto na etiqueta externa traseira consta `192.168.1.1`. Na rede final da igreja, os roteadores podem utilizar faixas como `192.168.0.x`, `192.168.1.x` ou `10.x.x.x`. O texto é claramente didático como exemplo, mas é importante garantir que o operador voluntário compreenda que a mesa deve estar na mesma sub-rede dos roteadores.

---

## 4. Cuidados com Alimentação Fantasma (48 V)
* **Texto em `mesa.json`:** *"Alimenta microfones condensadores. Ligue só quando precisar e com o canal mutado. Em microfone dinâmico não é necessário."*
* **Avaliação:** O texto está pedagogicamente impecável para voluntários leigos. Mutar o canal antes de acionar o 48 V previne o estalo de transiente DC nos amplificadores e retornos de palco.
