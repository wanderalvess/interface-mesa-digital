# Plano de Contingência e Resiliência: Operação Sem o PC Ligado

Este documento detalha as estratégias, arquiteturas e passos de implementação para garantir o controle da mesa digital **Duonn AXIOS 24S** em situações onde o computador principal da cabine de som estiver **desligado, indisponível ou inoperante**.

---

## 🎯 1. Cenários de Uso

A operação sem o computador principal da cabine é crítica em quatro situações reais de igreja:
1. **Reuniões de Meio de Semana e Ensaios Avulsos**:
   - Culto de oração matutino, ensaio de louvor rápido ou reunião de jovens, onde ligar o notebook/PC da cabine é demorado ou desnecessário.
2. **Indisponibilidade do Computador Principal**:
   - Atualização inesperada do Windows, travamento do sistema operacional, cabo de energia desconectado ou falha de hardware.
3. **Ausência de Operador Técnico de Som**:
   - Apenas o dirigente, pastor ou um músico está presente no templo e precisa de ajuste rápido de volume (ex.: microfone do púlpito ou teclado).
4. **Queda de Energia Momentânea com Reinício Rápido da Mesa**:
   - A mesa de som liga instantaneamente após retorno de energia, enquanto computadores tradicionais levam minutos para inicializar.

---

## ⚠️ 2. Premissa Técnica Crítica da Mesa AXIOS 24S

> [!IMPORTANT]
> A mesa física Duonn AXIOS 24S aceita **apenas 1 cliente WebSocket simultâneo** em `ws://IP_MESA:8088/`. Se um segundo dispositivo abrir conexão direta contra ela, a conexão anterior é sumariamente derrubada.

Por essa razão, o sistema foi projetado com um **servidor centralizador** (que é o único cliente da mesa e distribui o sinal para múltiplos celulares). Toda solução de contingência sem o PC precisa respeitar ou mitigar essa limitação.

---

## 🏛️ 3. Estratégias e Planos de Solução

### 🔹 Plano A: Modo Direto no Celular (PWA / Conexão Direta de Emergência)
*Sem nenhum hardware adicional além do próprio celular conectado ao Wi-Fi da igreja.*

1. **Como Funciona:**
   - A interface web é equipada com **Service Worker** e **Web App Manifest (PWA)**, ficando instalada na memória do celular como um aplicativo offline.
   - Ao abrir no celular quando o PC estiver desligado, o aplicativo detecta timeout na API (`http://IP_PC:8000`) e exibe o botão:  
     **"Servidor do PC offline. Conectar Diretamente à Mesa (Modo Emergencial Monousuário)?"**
   - O JavaScript do navegador (`app.js`) assume a função de cliente direto:
     - Abre WebSocket nativo diretamente para `ws://192.168.1.1:8088/`.
     - Inicia o envio do batimento (*heartbeat*) a cada 1 segundo (`80 0b 06 00...`).
     - Calcula o CRC-16/MODBUS no próprio cliente e envia comandos diretos para a mesa.
2. **Vantagens:**
   - Custo zero.
   - Independência total de qualquer computador ou servidor externo.
3. **Limitação Conhecida:**
   - **Monousuário**: Apenas um celular por vez pode operar a mesa neste modo (devido ao limite da mesa). Um aviso em destaque vermelho fica visível na tela: *"Modo Emergencial Monousuário Ativo"*.

---

### Plano A: o que foi feito (2026-11-14) e por que NÃO é PWA

**Decisão:** o Chrome do Android **não registra service worker em `http://IP`** (contexto inseguro; só vale em HTTPS ou localhost). O painel é servido em `http://IP_DO_PC:8000`, então um PWA com cache offline não funcionaria justamente no dia em que o PC estiver desligado. Em vez disso, o Plano A virou **uma página HTML autônoma**: `painel/web/emergencia.html`.

- **Um único arquivo**, CSS e JS inline, sem CDN, sem `fetch`, sem PIN nem dados do painel. Funciona offline, aberta do armazenamento do celular (`file://`) ou pelo painel (`/emergencia.html`, que o servidor entrega sem login).
- **Fala direto com a mesa:** `ws://192.168.1.1:8088/` (endereço editável, lembrado no `localStorage`). Implementa em JS o protocolo: batimento de 1 s, CRC-16/MODBUS, leitura inicial em lotes (tipo 0x06), mudanças (0x25) e escrita (0x03) só de uma lista permitida embutida (copiada de `protocolo.py` e conferida por teste), valor validado na faixa, **20 mensagens/s por ID** com coalescência do último valor, reconexão com espera crescente (1, 2, 4, 8 e 10 s) e **nunca escreve ao conectar**. Só libera os controles depois de ler fader e mute dos 24 canais ("Lendo a mesa...").
- **O que tem (só o essencial, tudo em dB):** aviso fixo "só um aparelho por vez", estado da conexão, Mixer de 24 canais (4 por página; fader −∞ a +10 dB, mute com 0 = mutado, "Mutar tudo" e "Desfazer" com confirmação), Retornos (AUX 1 a 8: volume geral, mute e envio de cada canal, preservando o PRE) e Master L/R (com LINK = 16 os dois lados andam juntos).
- **O que não tem de propósito:** 48 V, EQ, cenas, preamp, nomes de canal e medidores. Na tela: "Use o painel do PC para o resto".
- **Como guardar no celular:** painel > Sistema > **Modo emergência no celular** > **Baixar página** (link com `download`); abrir o arquivo `modo-emergencia-mesa.html` em Downloads. "Adicionar à tela inicial" pode não funcionar offline, por isso a orientação é guardar o arquivo.
- **Limites:** só um aparelho por vez (a mesa derruba o outro); o celular precisa estar na rede da mesa (Wi-Fi do roteador da mesa ou cabo); testado só contra o simulador, **ainda não testado na mesa real** (ver item 6b do `ROTEIRO_ANTES_DO_CULTO.md`).

---

### Situação dos planos B, C e D (2026-12-11)

Depois deste plano nasceu o **app Android direto** (`docs/APP_ANDROID.md`): o mesmo painel, instalado no aparelho, falando com a mesa sem PC. Ele muda a conta:

- **Plano C (servidor num tablet reserva com Termux): não vale mais a pena.** O objetivo era ter um aparelho reserva que controla a mesa sem o PC; o app direto faz isso sem Termux, com perfis, PIN e registro de alterações. Continua valendo o limite da mesa: um aparelho por vez.
- **Plano B (mini PC no rack): é o único que mantém vários aparelhos ao mesmo tempo sem o notebook** (operador, músicos no retorno, voluntário). Comprar só se isso fizer falta. O servidor já roda em Linux; faltaria o serviço `systemd` e o teste de ligar sozinho com a régua.
- **Plano D (interface de fábrica): nada a desenvolver.** Deixar anotado na cabine o endereço da mesa e que o app original derruba o painel (um controle por vez).

Nenhum dos três foi implementado; a decisão de compra é sua.

---

### 🔹 Plano B: Mini PC / Microdispositivo no Rack (Sempre Ligado / "Always-On")
*A solução definitiva e profissional para eliminar de vez a dependência do notebook do operador.*

1. **Como Funciona:**
   - Um microcomputador dedicado de baixo custo (ex.: Mini PC Intel N100, Raspberry Pi 4/5 ou TV Box com Armbian/Linux) é instalado fisicamente no mesmo rack ou régua de tomada da mesa de som.
   - Configurado na BIOS para **"Auto Power-On"** (liga sozinho assim que a régua de energia da mesa de som é acionada).
   - Roda o nosso servidor Python em Linux via serviço `systemd` que sobe em menos de 10 segundos.
2. **Vantagens:**
   - **Multiusuário Completo**: O operador no notebook, músicos no palco e auxiliares continuam acessando simultaneamente.
   - Ninguém precisa se preocupar em "ligar o PC": ligou a chave geral do som, o sistema de controle já está no ar.
   - Baixíssimo consumo elétrico (5 a 15W).

---

### 🔹 Plano C: Servidor Embarcado em Tablet/Celular Reserva (Android / Termux)
*Aproveitamento de hardware existente com bateria de contingência.*

1. **Como Funciona:**
   - Um tablet ou smartphone Android antigo (que pode ficar fixo na cabine ou conectado ao roteador) executa o servidor Python via **Termux** + **Termux:Boot**.
2. **Vantagens:**
   - Custo zero (aproveita aparelho usado).
   - Imunidade a picos de luz momentâneos graças à bateria integrada do dispositivo.

---

### 🔹 Plano D: Fallback de Fábrica da Mesa AXIOS 24S
*Último nível de contingência sem necessidade de software do projeto.*

1. **Como Funciona:**
   - A própria mesa de som possui sua interface de controle original hospedada em seu firmware ou controles físicos no console.
   - Qualquer pessoa conectada ao Wi-Fi da mesa pode acessar a interface padrão da fábrica no navegador (`http://192.168.1.1/` ou `http://192.168.1.1:8088/`).

---

## 🛠️ 4. Roteiro Técnico para o Modo Direto (Plano A) — SUBSTITUÍDO por `painel/web/emergencia.html` (ver acima; sem PWA, sem service worker)

Para que o celular consiga operar diretamente a mesa sem o PC, o desenvolvimento do Modo Direto no frontend segue os seguintes passos:

```mermaid
flowchart TD
    Inicio[Abrir App no Celular] --> VerificaServidor{Servidor do PC<br/>respondeu em :8000?}
    VerificaServidor -- Sim --> ModoNormal[Modo Normal Multiusuário<br/>Conectado ao Servidor Central]
    VerificaServidor -- Não --> Pergunta[Exibir Diálogo:<br/>PC Offline. Conectar Direto à Mesa?]
    Pergunta -- Sim --> ModoDireto[Modo Direto Monousuário<br/>Conecta em ws://IP_MESA:8088]
    ModoDireto --> Heartbeat[Timer de Batimento 1s no JS]
    ModoDireto --> Alerta[Aviso: Monousuário Ativo]
```

### Tarefas de Implementação:
1. **Manifesto PWA e Service Worker**:
   - Criar `painel/web/manifest.json` com ícones, nome do app e cores do tema.
   - Registrar Service Worker para guardar em cache `index.html`, `estilo.css` e `app.js`, permitindo abrir o app no celular sem requisições HTTP externas.
2. **Motor de Protocolo no Frontend (`app.js`)**:
   - Portar o cálculo de CRC-16/MODBUS e a montagem de quadros binários para JavaScript nativo (usando `Uint8Array` / `DataView`).
   - Implementar o loop de batimento a cada 1 segundo no próprio navegador.
3. **Alternador de Modo de Conexão**:
   - Detecção automática de queda da API do servidor do PC com opção de alternar para conexão direta ao IP da mesa (`config.json` ou `192.168.1.1:8088`).
