# Plano de Implementação: Servidor MCP para Controle da Mesa por IA

> **Status:** Implementado em `painel/servidor/mcp_servidor.py` (14 testes em `painel/testes/test_mcp.py`). Este documento é o plano original; vale o código quando divergirem.  
> **Objetivo:** Expor os recursos e comandos da mesa de som digital (Duonn AXIOS 24S) através do protocolo **Model Context Protocol (MCP)**, permitindo que assistentes de IA (como Antigravity, Claude, etc.) monitorem, ajustem e operem o áudio em linguagem natural.

---

## 1. Visão Geral e Arquitetura

O ecossistema atual já possui o motor de conexão, protocolo binário e validações implementados em Python (`painel/servidor/`). O servidor MCP atuará como uma ponte declarativa entre modelos de linguagem e a API da mesa.

```mermaid
flowchart TD
    subgraph IA ["Cliente IA (Antigravity / Claude Desktop / Agentes)"]
        Chat["Prompt do Usuário\n'Muta o microfone 3' / 'Tem canal clipando?'"]
    end

    subgraph MCP ["Camada MCP (FastMCP)"]
        Server["Servidor MCP (mcp_mesa.py)\nstdio / SSE"]
        Tools["Tools (Ações)\n- ajustar_fader\n- mutar_canal\n- aplicar_eq\n- carregar_cena"]
        Resources["Resources (Telemetria)\n- mesa://medidores\n- mesa://status\n- mesa://canais"]
        Prompts["Prompts Guiados\n- diagnosticar_microfonia\n- passar_som"]
        Safety["Camada de Salvaguarda de Áudio\n- Fader Cap (máx 0 dB)\n- Trava 48V\n- Rampa suave"]
    end

    subgraph Backend ["Backend Existente (FastAPI / WebSockets)"]
        API["Servidor HTTP/WS (api.py)\nlocalhost:8000"]
        ClienteMesa["ClienteMesa (mesa.py)\nControle de Estado & Rate Limiter"]
    end

    subgraph Hardware ["Hardware / Simulação"]
        Mesa["Mesa Duonn AXIOS 24S\nou Simulador"]
    end

    Chat <-->|"MCP Protocol"| Server
    Server --> Tools & Resources & Prompts
    Tools --> Safety
    Safety -->|"HTTP / REST ou Direto"| API
    API --> ClienteMesa
    ClienteMesa <-->|"WebSocket Binário"| Mesa
```

---

## 2. Abordagem de Conexão Recomendada

Recomenda-se a conexão via **HTTP client (`httpx`) contra a API local do painel (`http://localhost:8000/api`)**:
* **Vantagem:** O painel web e a IA compartilham o mesmo estado simultaneamente sem abrir múltiplas conexões WebSocket com a mesa física.
* **Fallback:** Em modo autônomo (headless, sem navegador aberto), o script MCP pode instanciar diretamente `ClienteMesa` se o servidor da API não estiver ativo.

---

## 3. Catálogo de Ferramentas (MCP Tools)

### 3.1. Operações Básicas de Fader e Mute
* `mutar_canal(canal: int | str, mutar: bool)`
  * Permite canais 1 a 24, `"main"`, retornos `"aux1"` a `"aux8"`.
* `ajustar_fader(canal: int | str, db: float)`
  * Ajusta volume em dB (-∞ a +10 dB).
  * **Regra de Segurança:** Níveis acima de `0.0 dB` retornam aviso ou exigem flag explícita `confirmar_acima_de_zero=True`.
* `ajustar_fader_relativo(canal: int | str, delta_db: float)`
  * Incrementa/decrementa o fader (ex: `+2.0 dB` ou `-3.0 dB`).
* `silenciar_tudo()`
  * **Botão de Pânico / Emergência:** Executa mute geral imediato na saída Master e em todos os canais ativos.

### 3.2. Roteamento e Monitores (AUX / Retornos)
* `ajustar_envio_aux(aux: int, canal: int, db: float)`
  * Controla o volume de um canal no monitor/in-ear de um músico específico (AUX 1 a 8).
* `obter_mix_aux(aux: int)`
  * Retorna o resumo dos canais enviados para determinado retorno.

### 3.3. Equalização e Dinâmica (Áudio Avançado)
* `ajustar_hpf(canal: int, freq_hz: float, bypass: bool = False)`
  * Ajusta o filtro passa-alta (corte de graves) para limpeza de vozes.
* `ajustar_eq_banda(canal: int, banda: int, freq_hz: float, ganho_db: float, q: float)`
  * Ajusta bandas paramétricas (1 a 4).
* `aplicar_preset_voz(canal: int, tipo: "voz_masculina" | "voz_feminina" | "orador" | "violao_acustico")`
  * Aplica pré-configurações inteligentes testadas e seguras.
* `configurar_compressor(canal: int, threshold_db: float, ratio: float, attack_ms: float, release_ms: float)`
  * Ajuste de controle de dinâmica do canal.

### 3.4. Diagnóstico e Telemetria
* `obter_status_geral()`
  * Retorna conexão com a mesa, lista de canais abertos, volumes principais e estado da cena atual.
* `verificar_medidores()`
  * Lê os níveis em tempo real (RMS e Peak) dos 24 canais e do Main L/R.
  * Alerta se houver canais próximos do clipping (> -2 dBFS) ou se houver sinal em canais mutados.

### 3.5. Cenas e Presets
* `listar_cenas()`
  * Lista todas as cenas salvas (`painel/servidor/cenas.py`).
* `carregar_cena(nome: str)`
  * Carrega a cena desejada (ex: "Culto de Domingo - Manhã", "Ensaio", "Casamento").
* `salvar_cena(nome: str, descricao: str = "")`
  * Salva o snapshot atual da mesa.

---

## 4. Recursos (MCP Resources) e Prompts

### Recursos (`Resources`)
A IA pode ler continuamente para manter contexto:
* `mesa://status` — Estado de conexão, latência e versão do firmware.
* `mesa://canais` — Tabela com nomes, ganhos, faders, mutes e envios de cada canal.
* `mesa://medidores` — Leitura snapshot dos VU meters atuais.
* `mesa://cenas` — Lista de snapshots/cenas disponíveis.

### Prompts de Sistema Sugeridos
* `preparar_passagem_de_som` — Guia o operador passo a passo na checagem de ganho, HPF, faders e retornos.
* `diagnosticar_microfonia` — Analisa quais frequências podem estar em ressonância e sugere atenuações cirúrgicas no EQ do canal ou do Master.

---

## 5. Diretrizes de Segurança (Áudio ao Vivo)

Como o sistema lida com amplificadores de potência reais e caixas acústicas:
1. **Fader Ceiling (Teto de Segurança):** Bloqueio de comandos acidentais de fader acima de `0 dB` (Unity Gain) sem consentimento explícito.
2. **Proteção Phantom Power (48V):** A ferramenta `ativar_48v` deve obrigatoriamente exigir confirmação para evitar queimar instrumentos e microfones de fita.
3. **Rampa Suave Integrada:** Toda alteração de ganho ou fader utiliza o agrupamento e rampa suave já presentes no `ClienteMesa` (`mesa.py`), evitando estalos ou pops digitais.

---

## 6. Estrutura de Arquivos para Implementação Futura

```
painel/
  servidor/
    mcp_servidor.py      # Ponto de entrada do FastMCP
    mcp_tools/           # Módulos com as ferramentas separadas por domínio
      __init__.py
      canais.py          # Faders, mutes, ganhos
      auxiliares.py      # Mix de fones / retornos
      processamento.py   # EQ, Gate, Compressor
      cenas.py           # Presets e snapshots
      seguranca.py       # Validadores e limites de dB
```

### Exemplo de Configuração de Cliente MCP (para testar depois)
Adicionar no arquivo de configuração do cliente MCP (ex: `claude_desktop_config.json` ou configuração do Antigravity):

```json
{
  "mcpServers": {
    "mesa-digital": {
      "command": "python",
      "args": ["-m", "painel.servidor.mcp_servidor"],
      "cwd": "D:\\Projeto\\interface-mesa-digital"
    }
  }
}
```

---

## 7. Próximos Passos Quando For Executar o Servidor MCP

1. Instalar a biblioteca oficial: `pip install mcp httpx`
2. Criar `painel/servidor/mcp_servidor.py` implementando as primeiras ferramentas essenciais (`mutar_canal`, `ajustar_fader`, `verificar_medidores`).
3. Testar localmente contra o simulador (`python -m uvicorn painel.servidor.api:app`).
4. Conectar o servidor MCP a um cliente de IA externo (Antigravity, Claude Desktop) e validar os comandos por linguagem natural.

---

## 8. Copiloto & Chat de Linguagem Natural Integrado na Aplicação Web

Além do servidor MCP externo, o painel web da mesa contará com um **Copiloto de Áudio Integrado**, acessível diretamente na interface por voluntários e operadores da igreja via texto ou voz.

### 8.1. Arquitetura Híbrida do Chat (Online + Offline)

Para garantir segurança e funcionamento mesmo sem conexão com a internet (Wi-Fi local da mesa):

```mermaid
flowchart TD
    Entrada["Entrada do Usuário\n(Texto digitado ou Voz via Web Speech API)"] --> Classificador{"Classificador Local\n(Client-side / Regex)"}

    subgraph Offline ["1. Motor Local Instantâneo (Offline - 0ms)"]
        Classificador -->|"Comando Direto Identificado\n(Ex: 'muta 4', 'baixa 3db no violao')"| ParserLocal["Parser de Intenção Local"]
        ParserLocal --> ExecDireta["Aplica direto na API local (/api/canais/...)"]
        ExecDireta --> Toast["Feedback visual rápido (Toast / Notificação)"]
    end

    subgraph Online ["2. Assistente IA / Copiloto Acústico (Online / LLM)"]
        Classificador -->|"Dúvida, Diagnóstico ou Ajuste Complexo\n(Ex: 'voz fanhosa', 'apitando no retorno')"| EndpointChat["Endpoint /api/chat (FastAPI)"]
        EndpointChat --> LLM["LLM (Gemini / Claude / Ollama Local)"]
        LLM --> ActionCard["Retorna Resposta com 'Action Card' no Chat:\n- Explicação do problema\n- Botão de confirmação [ Aplicar ] [ Cancelar ]"]
        ActionCard -->|"Usuário confirma"| ExecDireta
    end
```

### 8.2. Componente de Interface (UI/UX)
* **Botão Flutuante (FAB):** Ícone discreto no canto inferior direito da tela (ex: ícone de onda sonora ou microfone com faíscas ✨).
* **Gaveta Lateral (Drawer Responsivo):** Ao tocar no botão, abre uma gaveta lateral sem ocultar completamente os faders ou medidores principais, permitindo acompanhar o visual da mesa enquanto conversa.
* **Microfone Embutido (Hands-Free):** Botão "Pressione para Falar" usando a API nativa do navegador (`webkitSpeechRecognition`), permitindo comandos rápidos enquanto segura cabos ou instrumentos.
* **Cards de Ação Interativos (Action Cards):**
  A IA nunca altera parâmetros críticos (como EQ radical, 48V ou faders altos) sem mostrar um card de pré-visualização:
  ```
  +------------------------------------------------------+
  | 🤖 Assistente de Áudio                               |
  | A voz no Canal 2 (Cantora) parece estar com excesso  |
  | de agudos agressivos (sibilância em ~6 kHz).         |
  |                                                      |
  | Sugestão de ajuste:                                  |
  | * Banda 4 (EQ): 6.2 kHz | Ganho: -3.5 dB | Q: 1.8    |
  |                                                      |
  | [ ✅ Aplicar Ajuste ]        [ ❌ Ignorar ]          |
  +------------------------------------------------------+
  ```

### 8.3. Casos de Uso Reais no Contexto da Igreja
1. **Passagem de Som Guiada:**
   * Usuário: *"Vou passar a bateria, o que eu faço primeiro?"*
   * IA: Ativa fader em 0dB, verifica ganho do bumbo, sugere gate moderado para cortar esteira e orienta o voluntário passo a passo.
2. **Resolução de Microfonia:**
   * Usuário: *"Está apitando no palco!"*
   * IA: Checa medidores dos retornos (AUX 1–4), identifica os microfones abertos naquele AUX e oferece atenuar a frequência de ressonância ou baixar 3 dB no retorno correspondente.
3. **Busca Rápida de Roteamento:**
   * Usuário: *"Por que o violão não está saindo no fone do pastor?"*
   * IA: Analisa o canal do violão e o AUX correspondente e avisa: *"O violão está mutado no envio do AUX 3"*.
4. **Equalização Descritiva (Linguagem Humana):**
   * Usuário: *"A voz do pregador está muito abafada e com som de caixa de papelão."*
   * IA: *"Entendido. Vou aplicar um corte em 400 Hz (onde acumula som de caixa) e um filtro passa-alta em 100 Hz para limpar o ar condicionado. Deseja aplicar?"*

### 8.4. Implementação Técnica do Chat
* **Frontend (`painel/web/`):**
  * `chat.js`: Gerencia o histórico de mensagens, Web Speech API e renderização dos Action Cards.
  * `chat.css`: Estilização dark mode coerente com a mesa, com transições suaves e layout responsivo para smartphones.
* **Backend (`painel/servidor/`):**
  * `chat_api.py`: Rota `POST /api/chat` ou WebSocket `/ws/chat`.
  * Integração com provedores de IA via chave configurável em `.env` (ex: `GEMINI_API_KEY`) ou suporte a servidor LLM local (Ollama) para operar 100% sem internet externa.

