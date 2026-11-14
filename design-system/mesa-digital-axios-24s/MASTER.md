# Design System Master File — Titânio Studio / DAW Pro

> **LOGIC:** Global Source of Truth for the Duonn AXIOS 24S Digital Audio Console Web Interface.
> **Theme:** Titânio Studio / DAW Pro (Inspirado em consoles digitais de alta precisão Yamaha CL/QL e Allen & Heath Avantis)

---

**Projeto:** Mesa Digital AXIOS 24S  
**Direção Visual:** Titânio Studio / DAW Pro  
**Estilo:** Dark Console & Swiss Precision  
**Densidade Visual:** 8/10 (Painel Denso / Operação FOH / Igreja)  
**Variância de Design:** 6/10 (Moderno, Equilibrado, Foco em Ergonomia e Confiabilidade)  
**Acessibilidade:** WCAG 2.1 AA (Contraste de texto ≥ 4.5:1, controles ≥ 3:1, alvos de toque ≥ 44px)

---

## 1. Tokens de Cores Globais (Titânio Studio)

| Token CSS | Valor Hex | Função e Aplicação |
|-----------|-----------|--------------------|
| `--bg-principal` | `#0E131A` | Fundo geral da aplicação (ardósia titânio profundo antirreflexo) |
| `--bg-card` | `#161D26` | Superfície das faixas de canal, cartões e módulos |
| `--bg-card-hover` | `#1D2632` | Estado de foco e hover sobre módulos interativos |
| `--bg-header` | `#0A0E14` | Top bar e cabeçalhos fixos da mesa |
| `--bg-nav` | `#0A0E14` | Barra de navegação inferior e lateral |
| `--bg-modal` | `#141B24` | Diálogos, janelas de confirmação e modais flutuantes |
| `--borda-suave` | `#232D3B` | Divisores de canais e linhas de contorno estruturais |
| `--borda-foco` | `#38BDF8` | Contorno de seleção ativa do canal e foco de teclado |
| `--texto-principal` | `#F1F5F9` | Texto primário, leituras de dB, nomes de canais (contraste > 12:1) |
| `--texto-secundario` | `#94A3B8` | Subtítulos, unidades de medição, números auxiliares (contraste > 5.5:1) |
| `--texto-suave` | `#CBD5E1` | Legendas, escalas de fader, marcadores de ganho |
| `--cor-destaque` | `#38BDF8` | Ciano elétrico de console digital profissional (seleção, faders ativos, knobs) |
| `--cor-destaque-bg` | `#0C2538` | Fundo de crachás, abas ativas e botões iluminados ciano |
| `--cor-destaque-texto` | `#E0F2FE` | Texto sobre fundo ciano suave |
| `--cor-nivel` | `#10B981` | Medidores de sinal verde-esmeralda, LEDs de presença de áudio |
| `--cor-nivel-bg` | `#0B251B` | Fundo de medidores e slots de sinal seguro |
| `--cor-nivel-borda` | `#1E6548` | Borda de medidores e botões de canal ativo |
| `--cor-aviso` | `#F59E0B` | Sinal nominal, indicador Solo iluminado, warning no meter |
| `--cor-perigo` | `#EF4444` | Mute acionado, pico/clip nos medidores, 48V phantom ativo |
| `--cor-perigo-suave` | `#FCA5A5` | Textos de atenção e confirmações de risco |
| `--cor-perigo-borda` | `#B91C1C` | Contorno de botões Mute ativos e alertas de corte |
| `--cor-perigo-bg` | `#351518` | Fundo de botões Mute acionados e badges de perigo |
| `--trilha-fader` | `#1C2531` | Trilho mecânico usinado do fader de volume |
| `--thumb-fader` | `#E2E8F0` | Botão mecânico (cap) do fader com textura titânio escovado |
| `--cor-eq-curva` | `#38BDF8` | Traço vetorial da curva de equalização paramétrica |

---

## 2. Tipografia e Escala de Precisão

- **Família Primária:** `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", Helvetica, Arial, sans-serif` (100% nativa e offline, sem chamadas CDN que quebrem na igreja sem internet).
- **Valores Numéricos (dB, Frequências, Medidores):** `font-variant-numeric: tabular-nums;` para impedir que valores numéricos oscilem ou causem jitter na tela durante ajustes ao vivo.
- **Hierarquia:**
  - `Display / Top Status`: 14px / 600 semi-bold, uppercase track +0.5px
  - `Títulos de Módulo`: 16px / 700 bold
  - `Leituras de dB`: 13px / 700 bold, `tabular-nums`
  - `Rótulos de Fader / Escala`: 10px / 600, centralizado
  - `Corpo / Legendas`: 12px / 400 regular

---

## 3. Diretrizes de Interação e Hardware Digital (DAW / Console Pro)

1. **Botões Mute & Solo:**
   - **Mute Normal:** Fundo neutro discreto (`#1C2531`), borda suave.
   - **Mute Ativo:** Iluminado vermelho vivo (`#EF4444`), fundo `#351518`, texto branco, sombra interna de LED.
   - **Solo Normal:** Fundo neutro discreto (`#1C2531`).
   - **Solo Ativo:** Iluminado amarelo/âmbar vivo (`#F59E0B`), fundo `#33240D`, texto preto ou âmbar brilhante.
2. **Canal Selecionado:**
   - Borda do topo e contorno iluminados em ciano elétrico (`#38BDF8`) com brilho sutil de 2px, permitindo identificação imediata na mesa de 24 canais a 1 metro de distância.
3. **Faders:**
   - Cap ergonômico com traço central de indicação em ciano.
   - Trilho com marcadores numéricos táteis em dB (+10, +5, 0, -5, -10, -20, -30, -50, -∞).
4. **Medidores de Nível (Peak Meter):**
   - Resposta ultra-rápida, gradiente de 3 zonas acústicas:
     - 0 a -12 dBFS: Verde digital `#10B981`
     - -12 a -2 dBFS: Âmbar/Amarelo `#F59E0B`
     - -2 a 0 dBFS / Clip: Vermelho brilhante `#EF4444`

---

## 4. Regras Anti-Padrões
- ❌ Proibido uso de fontes externas ou CDNs (deve funcionar 100% desconectado da internet).
- ❌ Proibido transições lentas (>250ms) que deem sensação de atraso na mixagem ao vivo.
- ❌ Proibido sombras excessivas ou decorações que aumentem o consumo de GPU em tablets antigos.
- ❌ Proibido fundos totalmente brancos (#FFFFFF) que ofusquem a cabine de som durante cultos ou apresentações.
