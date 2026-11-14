# Plano de desenvolvimento — Painel de controle da mesa AXIOS 24S

Contexto geral: `BRIEFING_PROJETO_SOM_IGREJA.md`. Protocolo descoberto: `PROTOCOLO.md` (**é a fonte da verdade**).
Divisão de trabalho: **Gemini/Antigravity faz a parte grossa** (esqueleto, servidor, interface, testes). **Claude revisa e corrige** a cada entrega.

## 1. Arquitetura

```
Celular/tablet ──Wi-Fi igreja──> Servidor do painel (PC/mini PC, cabo) ──cabo──> Mesa (ws://IP:8088/)
        (HTTP + WebSocket)            Python, UM único cliente da mesa
```

Regras de projeto:
1. **O servidor é o único cliente da mesa.** Uma segunda página aberta derruba a conexão (observado). Os celulares só falam com o servidor.
2. O servidor mantém o **estado em memória** (valor de cada ID) e o envia a todos os celulares conectados. Se um celular mexe, todos veem.
3. Reconexão automática à mesa; batimento a cada 1 s; o painel mostra "mesa desconectada" quando cair.
4. IP da mesa configurável (`config.json`). Padrão `172.14.45.1`; na rede da igreja será outro.
5. Interface em **português do Brasil**, simples para operador leigo, usável em celular (toque, telas grandes).

## 2. Stack

- Servidor: Python 3.11+, `FastAPI` + `uvicorn`, `websockets` (cliente da mesa).
- Interface: HTML/CSS/JS puro (sem build, sem frameworks pesados), servida pelo próprio FastAPI. Funciona offline (sem CDN).
- Testes: `pytest`.
- Estrutura:
```
painel/
  config.json
  requirements.txt
  servidor/
    protocolo.py     # CRC, montar/ler quadros, mapa de IDs
    mesa.py          # cliente da mesa (conexão, batimento, reconexão, estado)
    api.py           # FastAPI: página, WebSocket dos celulares
    simulador.py     # MESA FALSA que fala o protocolo (para testar sem hardware)
  web/
    index.html, app.js, estilo.css
  testes/
    test_protocolo.py, test_mesa_simulada.py
```

## 3. Etapas (cada uma termina com algo que roda)

**Etapa 1 — `protocolo.py` + testes.** CRC-16/MODBUS, `quadro_set(id, valor)`, `quadro_leitura(ids)`, `ler_quadros(bytes)`, mapa de IDs por canal (`ID = base + 62*(n-1)`), master, solo. Testes com os exemplos reais do `PROTOCOLO.md`.

**Etapa 2 — `simulador.py`.** Servidor WebSocket na porta 8088 local que valida CRC, ecoa escritas (tipo 0x03), responde ao batimento (`80 0b 06 00…00 63f5`) e emite alterações (tipo 0x25). Serve para desenvolver tudo sem a mesa.

**Etapa 3 — `mesa.py`.** Conecta, batimento, reconexão com espera crescente, estado em memória, `definir(id, valor)` com **limitação de taxa** (máx. ~20 msgs/s por ID, agrupando valores intermediários de fader).

**Etapa 4 — `api.py` + interface v1.** 24 canais: fader, mute, solo, pan, ganho; master L/R; envio AUX 1. Nomes editáveis por canal (salvos em `canais.json`). Atualização em tempo real entre celulares.

**Etapa 5 — Cenas.** Salvar/carregar "cenas" do painel (todos os valores conhecidos) em arquivos JSON ("Culto domingo", "Ensaio"). Carregar uma cena exige confirmação e **sobe os faders gradualmente**.

**Etapa 6 — Instalação na igreja.** Script de inicialização no Windows, página "como conectar", teste de campo, rede com 2 APs.

Fora do escopo agora: EQ por canal, dinâmica, efeitos, medidores, módulo de análise acústica (Fase 1 do briefing).

## 4. Regras de segurança (obrigatórias)

- **Nunca escrever na mesa ao conectar.** Só ler e refletir o estado.
- Só aceitar IDs presentes na **lista permitida** montada em `protocolo.py`. Qualquer outro ID é recusado.
- Valores sempre limitados à faixa conhecida (fader 0–1300, pan 0–200, ganho 0–63, mute/solo 0/1).
- Fader: ao mover mais de ~25% de uma vez (ex.: carregar cena), subir em rampa, não de uma vez.
- O painel mostra o fader em **porcentagem**, não em dB, até calibrarmos (ver pendências).
- Botão visível "Silenciar tudo" (mute geral), com confirmação para desfazer.
- Sem acesso pela internet: o servidor escuta só na rede local.

## 5. Pendências que o código deve tratar como SUPOSIÇÃO

Marcar no código com `# TODO-CONFIRMAR` e listar no README:
- Mute: `1` = mutado (visto ao terminar apertado, falta confirmar).
- Solo: par de IDs com valores 0/1200 (significado dos dois IDs não confirmado).
- Relação fader ↔ dB (1300 = topo; 0 dB desconhecido).
- Como pedir o **estado completo** ao conectar: o navegador envia tipo `0x06` com lista de IDs (`80 LEN 06 ID1 ID2 … CRC`), e a mesa responde com os valores. A resposta exata a uma leitura ainda não foi capturada → o simulador deve imitar isso como hipótese, e a versão real será ajustada após teste.
- Canais 3 a 23 seguem a fórmula do passo de 62 (confirmada nos canais 1, 2 e 24).
- AUX 2–8 e IDs de EQ: **não mapeados**, não implementar.

## 6. Critérios de aceite por etapa

- Etapa 1: `pytest` passa; `quadro_set(0x05de, 0x034b).hex() == "80070305de034b4eff"` e `quadro_set(0x05dc,1).hex() == "80070305dc000189df"`.
- Etapa 2/3: com o simulador, mover o fader 24 no código gera eco e atualiza o estado; derrubar o simulador e subir de novo reconecta sozinho.
- Etapa 4: abrir o painel em dois navegadores; mexer num atualiza o outro em menos de 300 ms.
- Qualquer etapa: sem dependência de internet para rodar.

## 7. Processo de revisão (Claude)

A cada etapa entregue, o Claude: roda os testes, lê o código atrás de violações da seção 4, compara com `PROTOCOLO.md`, e depois valida **na mesa real** com o usuário (canal 24 como canal de teste). Cada correção fica registrada em `REVISOES.md`.

## 8. Telas e aparelhos (celular, tablet e notebook)

Protótipo de design (artifact "Painel Mesa AXIOS 24S", 10 artboards). Uma só interface web, que se adapta à largura:

| Largura | Aparelho | Layout |
|---|---|---|
| até 700 px | Celular | 1 coluna; 8 canais por aba (1–8, 9–16, 17–24, DCA); master fixo à direita; navegação no rodapé |
| 700–1150 px | Tablet (horizontal) | 8 canais + master + painel lateral do canal selecionado; navegação no topo |
| acima de 1150 px | Notebook | menu lateral; 24 canais em 2 linhas de 12 + master; barra inferior com o canal selecionado |

Regras: alvos de toque de pelo menos 44 px em todos os tamanhos; tema escuro; o mesmo HTML/JS e a mesma API; o layout muda só por CSS (`@media`/grid). Telas de detalhe (Canal, Retornos, EQ da saída, Grupos, Sistema) usam a largura disponível, sem versão separada, e no notebook/tablet abrem em painel ao lado quando couber.

## 9. Aplicativo Desktop e Serviço de Rede (`MesaDigital.py`)

Para a operação na igreja sem depender de terminal aberto:
1. **Aplicação Desktop Nativa**: Janela Edge WebView2 (`pywebview`) para o operador no notebook/PC da cabine.
2. **Servidor Híbrido**: Thread background com FastAPI/Uvicorn (`0.0.0.0:8000`) para celulares e tablets dos músicos.
3. **Bandeja do Sistema (System Tray)**: Ícone persistente com menu de contexto (`pystray`), cópia de IP da rede e opção de **Iniciar com o Windows** (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
4. **Proteção Contra Fechamento**: O botão "X" da janela apenas oculta a interface na bandeja para não desconectar os músicos durante o culto.
5. Detalhes completos em [`ARQUITETURA_DESKTOP_E_SERVICO.md`](ARQUITETURA_DESKTOP_E_SERVICO.md).

## 10. Plano de Contingência Sem PC Ligado

Para reuniões de oração, ensaios fora de horário ou falhas do computador da cabine:
1. **Modo Direto no Celular (PWA Offline)**: O aplicativo abre no celular e conecta diretamente em `ws://IP_MESA:8088/` em modo monousuário, calculando CRC-16 no próprio JavaScript.
2. **Microdispositivo Always-on no Rack**: Opção de Mini PC / Raspberry Pi ligado na chave geral da mesa que sobe o servidor automaticamente ao energizar o som.
3. **Fallback Original**: Acesso à interface de fábrica da mesa como último recurso.
4. Detalhes completos em [`PLANO_CONTINGENCIA_SEM_PC.md`](PLANO_CONTINGENCIA_SEM_PC.md).
