# Prompt para o Gemini / Antigravity

Abra a pasta `D:\Projeto\interface-mesa-digital` no Antigravity e cole o texto abaixo.

---

Você vai implementar o painel de controle web de uma mesa de som digital (Duonn AXIOS 24S) para uma igreja. Leia, nesta ordem, os arquivos da pasta do projeto:

1. `PLANO_DESENVOLVIMENTO.md` — arquitetura, etapas, regras de segurança e critérios de aceite.
2. `PROTOCOLO.md` — protocolo binário da mesa (WebSocket). É a fonte da verdade: **não invente IDs nem formatos**.
3. `BRIEFING_PROJETO_SOM_IGREJA.md` — contexto geral (só para entender o objetivo).
4. `design/LEIA-ME.md` e `COBERTURA_FUNCOES.md` — visual e funções (só referência por enquanto; a interface entra na Etapa 4).
5. `ferramentas/captura_ws_util.py` e `ferramentas/teste_envio.py` — código já validado contra a mesa real (CRC e envio). Reaproveite a lógica.

Tarefa: implementar **as Etapas 1, 2 e 3** do plano (`protocolo.py` com testes, `simulador.py` e `mesa.py`), dentro de uma nova pasta `painel/` seguindo a estrutura do plano. Quando terminar e os testes passarem, **pare** e me avise; não avance para a Etapa 4 sem eu pedir.

Regras:
- Python 3.11+, `pytest`, `websockets`. Interface e mensagens ao usuário em português do Brasil.
- Respeite a seção 4 (segurança) e a seção 5 (suposições marcadas com `# TODO-CONFIRMAR`) do plano.
- Não acesse a mesa real nem a internet; use somente o simulador.
- Não mude `PROTOCOLO.md`, `PLANO_DESENVOLVIMENTO.md`, `COBERTURA_FUNCOES.md` nem as pastas `software-original/`, `design/` e `ferramentas/`.
- Importante no protocolo: comando de escrita = tipo `0x03` (a mesa ecoa o mesmo quadro); quadros tipo `0x25` são o que a mesa envia quando algo muda; tipo `0x06` é pedido de leitura/batimento. Só um cliente por vez deve escrever na mesa. Se achar algo errado ou faltando no protocolo, **escreva a dúvida em `painel/DUVIDAS.md`** em vez de supor.
- Código simples e comentado, sem frameworks desnecessários.
- Ao final, liste os arquivos criados, como rodar os testes e o que ficou como suposição.

O resultado será revisado pelo Claude e testado na mesa real depois.
