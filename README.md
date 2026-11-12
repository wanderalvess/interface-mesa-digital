# Interface Web — Mesa de Som Digital Duonn AXIOS 24S

Interface web moderna, leve e responsiva para controle da mesa de som digital **Duonn AXIOS 24S**, projetada para a sonorização da igreja com operação intuitiva em smartphones, tablets e computadores.

---

## 🎯 Objetivo do Projeto

- Substituir a interface original por uma solução amigável para operadores voluntários e músicos da igreja.
- Controle unificado de **Mixer Principal (Main)**, **Retornos (AUX 1–8)**, **Equalizador/Processamento**, **Grupos**, **Cenas (Presets)** e **Ajuda/Solução de Problemas**.
- Arquitetura de servidor único com reconexão automática, limitador de taxa (rate limiter) e proteção de integridade via CRC-16.

---

## 📂 Estrutura do Repositório

- **[`painel/`](painel/)**: Servidor em Python (FastAPI + WebSockets) e aplicação Web SPA (HTML5/CSS3/JavaScript puro, sem dependência de internet).
- **[`ferramentas/`](ferramentas/)**: Scripts de engenharia reversa, mapeamento de comandos, calibração de faders/ganhos e decodificação dos medidores.
- **[`design/`](design/)**: Telas de design e especificações visuais.
- **[`software-original/`](software-original/)**: Softwares e firmwares originais da mesa para referência e testes.

### 📚 Documentação Técnica

- **[`PROTOCOLO.md`](PROTOCOLO.md)**: Especificação detalhada do protocolo binário WebSocket da mesa (quadros, CRC-16, IDs de parâmetros e calibrações).
- **[`PLANO_DESENVOLVIMENTO.md`](PLANO_DESENVOLVIMENTO.md)**: Planejamento, arquitetura e fases do projeto.
- **[`BRIEFING_PROJETO_SOM_IGREJA.md`](BRIEFING_PROJETO_SOM_IGREJA.md)**: Contexto e requisitos específicos do ambiente da igreja.
- **[`COBERTURA_FUNCOES.md`](COBERTURA_FUNCOES.md)**: Mapeamento de cobertura das funções da mesa.

---

## 🚀 Como Executar

### Pré-requisitos
- Python 3.11 ou superior

### Inicialização Rápida (Windows)
Basta executar o arquivo:
```cmd
INICIAR_PAINEL.bat
```

### Inicialização Manual
```bash
cd painel
python -m venv .venv
# Ativar venv:
# Windows: .venv\Scripts\activate
# Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn servidor.api:app --host 0.0.0.0 --port 8000
```

Acesse o painel no navegador:
```
http://localhost:8000
```

Para mais detalhes sobre o servidor e os testes, consulte **[`painel/README.md`](painel/README.md)**.
