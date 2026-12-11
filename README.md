# Interface Web — Mesa de Som Digital Duonn AXIOS 24S

Interface web moderna, leve e responsiva para controle da mesa de som digital **Duonn AXIOS 24S**, projetada para a sonorização da igreja com operação intuitiva em smartphones, tablets e computadores.

---

## 🎯 Objetivo do Projeto

- Substituir a interface original por uma solução amigável para operadores voluntários e músicos da igreja.
- Controle unificado de **Mixer Principal (Main)**, **Retornos (AUX 1–8)**, **Equalizador/Processamento**, **Grupos**, **Cenas (Presets)** e **Ajuda/Solução de Problemas**.
- Arquitetura de servidor único com reconexão automática, limitador de taxa (rate limiter) e proteção de integridade via CRC-16.

---

## 📂 Estrutura do Repositório

- **[`painel/`](painel/)**: Servidor em Python (FastAPI + WebSockets) e o painel web, que funciona sem internet. O front é feito em Vite + TypeScript + Preact (código em `painel/frontend`, servido em `/novo/`; o endereço `/` leva até ele). O front antigo, em HTML e JavaScript puro, foi removido na versão 1.13.0.
- **[`ferramentas/`](ferramentas/)**: Scripts de engenharia reversa, mapeamento de comandos, calibração de faders/ganhos e decodificação dos medidores.
- **[`design/`](design/)** e **[`design-system/`](design-system/)**: Telas de design e especificações visuais.
- **[`dados/`](dados/)**: Calibrações e logs brutos de captura (os `.log` não vão para o git).
- **[`software-original/`](software-original/)**: Softwares e firmwares originais da mesa para referência e testes.

### 📚 Documentação Técnica

- **[`docs/O_QUE_FALTA.md`](docs/O_QUE_FALTA.md)**: **a lista única do que realmente falta** (comece por aqui).
- **[`docs/COMO_LANCAR_E_ATUALIZAR.md`](docs/COMO_LANCAR_E_ATUALIZAR.md)**: como lançar uma versão e como atualizar o PC da igreja sem perder os dados.
- **[`docs/README.md`](docs/README.md)**: índice de toda a documentação, roteiros de teste e planos.
- **[`docs/COBERTURA_FUNCOES.md`](docs/COBERTURA_FUNCOES.md)**: o que o painel controla, só mostra ou ainda não faz, função por função.
- **[`PROTOCOLO.md`](PROTOCOLO.md)**: Especificação detalhada do protocolo binário WebSocket da mesa (quadros, CRC-16, IDs de parâmetros e calibrações).
- **[`ARQUITETURA_DESKTOP_E_SERVICO.md`](docs/ARQUITETURA_DESKTOP_E_SERVICO.md)**: Arquitetura do aplicativo desktop nativo, inicialização com o Windows (auto-start) e servidor Wi-Fi.
- **[`PLANO_CONTINGENCIA_SEM_PC.md`](docs/PLANO_CONTINGENCIA_SEM_PC.md)**: Plano de contingência e estratégias de operação sem o PC ligado (Modo Direto no Celular / Mini PC de Rack).
- **[`PLANO_DESENVOLVIMENTO.md`](docs/PLANO_DESENVOLVIMENTO.md)**: Planejamento, arquitetura e fases do projeto.
- **[`BRIEFING_PROJETO_SOM_IGREJA.md`](docs/BRIEFING_PROJETO_SOM_IGREJA.md)**: Contexto e requisitos específicos do ambiente da igreja.
- **[`COBERTURA_FUNCOES.md`](docs/COBERTURA_FUNCOES.md)**: Mapeamento de cobertura das funções da mesa.
- **[`PLANO_MCP_CONTROLE_IA.md`](docs/PLANO_MCP_CONTROLE_IA.md)**: Planejamento arquitetural para integração de IA e controle da mesa via Model Context Protocol (MCP).

---

## 🚀 Como Executar

### Pré-requisitos
- Python 3.11 ou superior (ou executável compilado)

### 1. Aplicativo Desktop (Recomendado)
Você pode abrir o aplicativo diretamente pelo atalho na **Área de Trabalho** (`Mesa Digital AXIOS 24S.lnk`) ou executar:
```cmd
INICIAR_PAINEL.bat
```
- **Janela Nativa**: Abre uma janela de aplicativo independente para o operador no computador (sem barras de navegador).
- **Acesso para Celulares/Tablets (Wi-Fi)**: O servidor sobe automaticamente em segundo plano ouvindo em toda a rede local (`0.0.0.0:8000`). Qualquer músico ou operador no celular/tablet pode acessar `http://<IP_DO_PC>:8000`.
- **Bandeja do Sistema (System Tray)**: Um ícone fica ativo ao lado do relógio do Windows com menu rápido para:
  - Abrir o painel principal
  - Copiar o link do celular com 1 clique
  - Ativar/Desativar **Iniciar com o Windows**
  - Sair

### 2. Iniciar Automaticamente com o Windows
Basta clicar com o botão direito no ícone da **Mesa Digital** na bandeja do sistema (ao lado do relógio) e marcar **"Iniciar com o Windows"**. Ao ligar o computador da igreja, o servidor já inicia em segundo plano automaticamente para os celulares funcionarem mesmo antes do operador abrir a janela.

### 3. Compilar em Executável Independente (.exe)
Para gerar o programa em arquivo `.exe` nativo (sem depender de terminal ou scripts):
```cmd
COMPILAR_EXECUTAVEL.bat
```
O executável será gerado em `dist/MesaDigital/MesaDigital.exe`.

O instalador/release (`.github/workflows/release.yml`) e o `COMPILAR_EXECUTAVEL.bat` copiam `painel/config.exemplo.json`, que **não tem PIN**: cada instalação gera o próprio PIN na primeira vez e o mostra na janela. O `painel/config.json` real (com o PIN) fica só na máquina e não vai para o git.

### 4. Testes
```powershell
painel\.venv\Scripts\python.exe -m pytest painel -q     # servidor e contrato com o front (Python)
cd painelrontend; npm ci; npm test                       # telas do front novo (Vitest); também: npm run lint, typecheck, build
```
Para mexer sem tocar na mesa real: `painel\.venv\Scripts\python.exe painel\scripts\servidor_de_teste.py` (painel e mesa simulada isolados na porta 8010, PIN 123456).

Para mais detalhes sobre o servidor e os testes, consulte **[`painel/README.md`](painel/README.md)**.
