# Arquitetura do Aplicativo Desktop e Servidor de Rede

Documentação técnica do aplicativo nativo para Windows e servidor local da **Mesa Digital Duonn AXIOS 24S**.

---

## 🎯 1. Contexto e Objetivos

Inicialmente, o sistema contava apenas com um script de lote (`INICIAR_PAINEL.bat`), que abria uma janela de console (CMD) e exigia abrir manualmente o navegador em `http://localhost:8000`.

Para uso definitivo na cabine de som da igreja, foi implementada uma solução de **software nativo integrado**, atendendo aos seguintes requisitos:
1. **Aplicativo Real no PC**: Janela de software dedicada com ícone próprio, tela cheia/maximizar e sem barra de endereços de navegador para o operador de som.
2. **Servidor Ativo para Dispositivos Móveis**: O mesmo executável escuta em `0.0.0.0:8000`, permitindo que celulares e tablets (músicos regulando retorno de palco via AUX) acessem pela rede Wi-Fi.
3. **Inicialização com o Sistema (Windows Startup)**: Capacidade de iniciar junto com o Windows em segundo plano, para que os celulares funcionem mesmo antes do operador abrir a janela.
4. **Proteção Contra Fechamento Acidental**: Durante o culto, se o operador fechar a janela no "X", o servidor não é derrubado; ele apenas se oculta na bandeja do sistema (System Tray).

---

## 🏗️ 2. Arquitetura Multithread da Aplicação

O ponto de entrada principal do aplicativo é [`MesaDigital.py`](file:///d:/Projeto/interface-mesa-digital/MesaDigital.py), estruturado em três camadas concorrentes:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        MesaDigital (Processo Único)                    │
├─────────────────────────┬──────────────────────┬───────────────────────┤
│  Thread Principal (GUI) │  Thread 1 (Bandeja)  │  Thread 2 (Servidor)  │
│                         │                      │                       │
│  pywebview (WebView2)   │  pystray             │  FastAPI + Uvicorn    │
│  • Janela nativa Windows│  • Ícone do relógio  │  • Escuta 0.0.0.0:8000│
│  • Aceleração de vídeo  │  • Menu de contexto  │  • WebSocket da Mesa  │
│  • Intercepta closing   │  • Notificações push │  • WebSockets Mobile  │
└─────────────────────────┴──────────────────────┴───────────────────────┘
```

### Detalhes das Camadas:
1. **Thread Principal (GUI - pywebview)**:
   - Carrega o motor nativo Edge WebView2 embutido no Windows.
   - Renderiza a interface SPA com alta performance visual e baixo consumo de RAM.
   - Trata o evento `closing`: se o usuário clicar no botão "X", a janela invoca `janela.hide()`, mantendo o processo vivo e exibindo um balão explicativo na bandeja.
2. **Thread da Bandeja do Sistema (pystray)**:
   - Roda via `icon.run_detached()`.
   - Mantém o controle de ciclo de vida completo através do menu contextual:
     - 🎛️ **Abrir Painel Principal**: Restaura e foca a janela (`janela.show()` / `janela.restore()`).
     - 📱 **Copiar Link Celular**: Identifica o IP local (ex.: `http://192.168.0.115:8000`), copia para a área de transferência do Windows (`clip.exe`) e emite balão informativo.
     - 🔄 **Iniciar com o Windows**: Checkbox dinâmico sincronizado com o Registro do Windows.
     - 🌐 **Abrir no Navegador Externo**: Abre no Chrome/Edge padrão (`webbrowser.open`).
     - ❌ **Sair da Mesa Digital**: Encerra totalmente o WebView2, a bandeja e sinaliza `servidor_uvicorn.should_exit = True`.
3. **Thread do Servidor (Uvicorn + FastAPI)**:
   - Roda como thread *daemon* vinculada à porta configurada (padrão 8000) e host `0.0.0.0`.
   - Gerencia a conexão única com a mesa física (`ws://IP_MESA:8088/`), distribuindo o estado em memória para todos os clientes conectados (PC e celulares).

---

## 🔄 3. Inicialização Automática com o Windows

O módulo [`painel/servidor/autostart.py`](file:///d:/Projeto/interface-mesa-digital/painel/servidor/autostart.py) gerencia a persistência no Registro do Windows:

- **Chave do Registro**: `HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run`
- **Nome do Valor**: `MesaDigitalAxios24S`
- **Comando Registrado**:
  - Em modo desenvolvimento: `"C:\...\pythonw.exe" "D:\...\MesaDigital.py" --minimized`
  - Em modo executável compilado: `"D:\...\MesaDigital.exe" --minimized`

### Comportamento ao Ligar o PC:
Ao receber o argumento `--minimized`:
1. O servidor Uvicorn sobe imediatamente em segundo plano.
2. A bandeja do sistema é carregada ao lado do relógio.
3. A janela principal permanece oculta.
4. É disparada uma notificação do Windows informando que a mesa está pronta e exibindo o IP para celulares.
5. Os celulares e tablets dos músicos já conseguem conectar imediatamente.
6. Quando o operador senta na cabine, basta 1 clique no ícone da bandeja para exibir a interface na tela.

---

## 🌐 4. Descoberta Dinâmica de IP da Rede Local

Para que operadores e músicos saibam onde conectar no Wi-Fi sem precisar abrir o prompt de comando (`ipconfig`):
1. A função `obter_ips_locais_rede()` executa duas estratégias combinadas:
   - Resolução via socket UDP fictício para rota padrão (identifica a interface ativa de saída).
   - Enumeração completa de interfaces via `gethostbyname_ex(gethostname())`.
2. Os IPs são filtrados (removendo `127.x.x.x` e link-local `169.254.x.x`) e ordenados priorizando faixas locais privadas (`192.168.x.x`, `10.x.x.x`).
3. O IP é exposto:
   - No log/console na inicialização.
   - No menu da bandeja do Windows (com opção de copiar).
   - Na API REST em `GET /api/sistema/autostart`.

---

## 🖥️ 5. Criação de Atalhos e Execução sem Terminal

O script [`ferramentas/criar_atalho.py`](file:///d:/Projeto/interface-mesa-digital/ferramentas/criar_atalho.py) gera o atalho `Mesa Digital AXIOS 24S.lnk` na Área de Trabalho:
- **Sem janela preta**: Utiliza `pythonw.exe` em vez de `python.exe`. O operador dá dois cliques e abre apenas a janela bonita do programa.
- **Ícone personalizado**: Vincula o ícone de áudio embutido [`painel/web/icone.ico`](file:///d:/Projeto/interface-mesa-digital/painel/web/icone.ico) com múltiplas resoluções (16px a 256px).

---

## 📦 6. Compilação em Executável Nativo (.exe)

Para distribuir ou instalar em computadores que não possuem ambiente Python:
- O arquivo [`COMPILAR_EXECUTAVEL.bat`](file:///d:/Projeto/interface-mesa-digital/COMPILAR_EXECUTAVEL.bat) automatiza a compilação via **PyInstaller**.
- Inclui os arquivos estáticos da web (`painel/web`), cenas padrão (`painel/cenas`) e dependências ocultas (`uvicorn`, `webview`, `pystray`, etc.).
- Gera a pasta autocontida `dist/MesaDigital/` com `MesaDigital.exe`.
- Copia os arquivos de dados mutáveis (`config.json`, `canais.json`) para a pasta de saída para que fiquem facilmente editáveis pelo usuário.
