# Briefing do projeto: software de análise e controle de som para igreja

> Documento de contexto para o Claude Code. Tudo marcado com **[CONFIRMAR]** é suposição ou ainda não foi verificado. Não trate como fato.

## 1. Objetivo

Criar software para:

1. **Analisar o som** da igreja (medir, diagnosticar problemas, sugerir correções).
2. **Controlar a mesa digital** com uma interface melhor que o app original, que é limitado e ruim.
3. Idealmente, **juntar os dois**: medir, sugerir ajustes e aplicá-los na mesa.

Idioma da conversa e da interface: **português do Brasil**. Usuário: responsável técnico/voluntário da igreja, não necessariamente engenheiro de áudio. A interface precisa ser simples para um operador leigo.

## 2. O espaço

- Igreja grande: **largura 12 m, comprimento maior que 30 m** (medida exata ainda será feita) **[CONFIRMAR]**.
- **Muito vidro** nas paredes: reflexões fortes, reverberação longa, difícil de corrigir.
- O usuário vai enviar fotos do espaço.
- Consequência técnica: com mais de 30 m de comprimento, o fundo da igreja recebe o som da PA com atraso notável. Pode precisar de **caixas de apoio com delay** (fill/delay), ou ao menos alinhamento de tempo entre as caixas.

## 3. Equipamento

### Mesa
- **Duonn Axios 24** (o usuário chamou de "Axion Duon 24S"; o nome correto, pelas fotos e pelo anúncio, é **DUONN Axios 24**).
- Mesa digital de 24 canais, formato "rack/stagebox" sem faders físicos (controle por app/navegador).
- Pelo anúncio e pelas fotos:
  - 24 entradas XLR/P10 combo, phantom 48 V.
  - 8 saídas auxiliares XLR (rotuladas "Aux Outputs"), saídas Master L/R em XLR e P10, saída de fone.
  - Porta **Ethernet** ("Remote"), **USB** tipo B (interface de áudio com o computador), porta USB tipo A ("Audio", provavelmente reprodutor/gravador), S/PDIF RCA.
  - **Wi-Fi** (duas antenas) e Bluetooth. Etiqueta traseira indica IP padrão **192.168.1.1** e um SSID de configuração.
  - 14 buses, 99 efeitos, DSP com compressor, delay, gate, reverb.
  - **Equalizador gráfico de 9 bandas** (segundo o anúncio) e "equalizador automático" **[CONFIRMAR]**.
  - Anúncio de produtos relacionados menciona "controle sem fio HTML5", sugerindo controle via navegador **[CONFIRMAR]**.
- Aparência similar a mesas tipo Behringer XR18/X-Air e Midas MR18. Pode ser um clone com protocolo compatível (OSC) ou protocolo próprio **[CONFIRMAR]**.
- Número de canais USB de áudio **[CONFIRMAR]** (depende do teste no computador).

### Caixas
- **PA:** 2x Attack VRF1550A, uma ativa e uma passiva (a passiva normalmente é alimentada pela ativa; **[CONFIRMAR]** a ligação real).
- **Retornos (monitores de palco):**
  - 2x Oneal OPMV 1400, um ativo e um passivo.
  - 2x retornos genéricos de 15 polegadas com tweeter.
  - Total de 4 retornos.
- Por serem modelos e tipos diferentes, cada caixa tem resposta própria. **Medir cada uma separadamente.**

### Fontes de som
- 4 microfones sem fio.
- Violão.
- Contrabaixo.
- Microfone com fio ("Canon" = conector XLR, **[CONFIRMAR]** se é voz ou outro).
- Bateria.

### Computador
- Sistema operacional ainda **não informado** (Windows, Mac ou Linux). **[PERGUNTAR]**.

## 4. Visão geral da solução proposta

### Módulo A: Análise acústica
Medição com microfone de medição (ex.: miniDSP UMIK-1 ou Behringer ECM8000, faixa de R$ 300–800) ligado ao computador. Funcionalidades:

- **RTA** (analisador em tempo real) com espectro em 1/3 de oitava ou 1/6.
- **Resposta de frequência** da sala e de cada caixa, por varredura (sine sweep) e deconvolução para obter a **resposta ao impulso**.
- **RT60** (tempo de reverberação) por banda e **STI/clareza (C50/C80)**, se possível.
- **Detecção de reflexões fortes** no domínio do tempo (vidros).
- **Detecção de frequências de microfonia** nos retornos (ganho antes do feedback) e sugestão de filtros notch.
- **Medição de atraso entre caixas** (PA vs. apoio) e sugestão de delay.
- Análise de fase e **coerência** (medição de duas fontes, como no Smaart/REW).
- Saída: relatório simples com **sugestões de EQ, delay e posicionamento** em linguagem acessível.

Referência: o **REW (Room EQ Wizard)** é gratuito e já faz boa parte disso. Vale usá-lo como comparação de resultados e para validar o software novo. O software próprio se justifica pela simplicidade para o operador e pela integração com a mesa.

**Limite físico importante:** EQ não resolve reverberação e eco dos vidros. O software deve **diagnosticar e avisar** isso claramente. A correção de fato vem de posicionamento/direcionamento das caixas, delay, cortina pesada ou painéis absorventes e menor nível de retorno.

### Módulo B: Controle da mesa
Substituir o app original por um controle melhor (ideal: página web local, acessível de celular/tablet). Funcionalidades mínimas:

- Faders, mute, solo, pan, ganho de canal.
- EQ por canal e por saída.
- Envios para auxiliares (retornos de palco).
- Efeitos e dinâmica (compressor, gate).
- Medidores de nível.
- Salvar e carregar cenas/presets (por culto, por banda).

### Módulo C: Integração
Se o protocolo da mesa permitir, aplicar automaticamente na mesa os ajustes sugeridos pelo Módulo A (EQ das saídas, delay).

## 5. Arquitetura sugerida (a refinar após descobrir o protocolo)

- **Backend:** Python (FastAPI) ou Node.js.
  - Captura de áudio: `sounddevice`/PortAudio (Python) ou `naudiodon` (Node).
  - DSP: `numpy`/`scipy` (FFT, deconvolução, RT60 por integral de Schroeder).
  - Comunicação com a mesa: depende do protocolo (ver seção 6).
- **Frontend:** página web (React ou HTML/JS simples), servida localmente, responsiva para celular.
- **Distribuição:** rodar em um notebook ou mini PC na igreja, acessível pela rede local.

## 6. Descoberta do protocolo da mesa (primeira prioridade técnica)

Ninguém sabe ainda como o app original fala com a mesa. Três cenários:

1. **Protocolo aberto/conhecido** (ex.: OSC compatível com Behringer X-Air/Midas MR). Cenário mais fácil.
2. **Protocolo próprio simples** (HTTP, WebSocket com JSON, UDP). Dá para descobrir observando o tráfego entre app e mesa.
3. **Protocolo fechado/criptografado.** Pior caso, improvável.

Passos para descobrir:

1. Identificar o **nome do app** original e se ele é app instalado ou página web aberta por IP.
2. Conectar o computador na rede da mesa (Wi-Fi ou Ethernet) e tentar abrir `http://192.168.1.1` no navegador. Ver se há página de controle.
3. Varredura da mesa na rede (`nmap`) para ver portas abertas (TCP/UDP) **na própria mesa, que é do usuário**.
4. Capturar tráfego (Wireshark ou `tcpdump`) enquanto o app original faz ações simples (mexer um fader, mutar um canal, mudar o EQ) e correlacionar pacotes com ações.
5. Se for app web: inspecionar no navegador (DevTools, aba Network) as requisições e WebSockets, e ler o JavaScript da página.
6. Testar se responde a OSC na porta 10024 (X-Air) ou 10023 (X32). **[CONFIRMAR]**, é só uma hipótese.
7. Documentar o protocolo achado num arquivo `PROTOCOLO.md`.

Regras de segurança do projeto:
- Trabalhar **só na mesa do usuário**, na rede local dele. Não alterar firmware nem fazer nada irreversível.
- Antes de qualquer comando que envie ajustes reais, **testar com o sistema de som desligado ou com volume baixo** para evitar estouros e microfonia.
- Se o protocolo for fechado, o plano B é o software **medir e sugerir**, e o operador aplica manualmente na mesa.

## 7. Limitações já identificadas

- O EQ da mesa é de apenas **9 bandas gráficas** (segundo o anúncio), insuficiente para cortes precisos de microfonia. Se confirmado, recomendar **processador externo com EQ paramétrico** (ex.: dbx DriveRack, miniDSP) ou checar se há EQ paramétrico por canal/saída.
- O novo controle só pode expor o que o hardware já faz.
- Latência e estabilidade do Wi-Fi em ambiente grande com muitos microfones sem fio: preferir **Ethernet** para o computador de medição/controle.
- Possível interferência entre o Wi-Fi da mesa e os microfones sem fio. Verificar faixas de frequência dos microfones **[CONFIRMAR]**.

## 8. Plano de entrega (fases)

**Fase 0: Descoberta**
- Teste USB: o computador reconhece a mesa como placa de som? Quantos canais de entrada/saída?
- Teste de rede: página web em 192.168.1.1? Quais portas abertas?
- Identificar o app original e capturar o protocolo.

**Fase 1: Medição básica**
- Captura de áudio (microfone de medição ou canal USB da mesa).
- RTA, resposta de frequência por sweep, RT60.
- Interface web simples com gráficos.

**Fase 2: Medição por caixa e diagnóstico**
- Resposta por caixa (PA, retornos).
- Detecção de microfonia e reflexões.
- Alinhamento de delay entre caixas.
- Relatório com sugestões em linguagem simples.

**Fase 3: Controle da mesa**
- Cliente do protocolo descoberto na fase 0.
- Controle web de canais, EQ, auxiliares, cenas.

**Fase 4: Integração**
- Aplicar na mesa os ajustes sugeridos, com confirmação do operador antes de enviar.

## 9. Pendências e perguntas abertas

- [ ] Sistema operacional do computador da igreja.
- [ ] Nome do app original da mesa e se é web ou instalado.
- [ ] Prints das telas do app original (canais, EQ, auxiliares) para desenhar o novo controle.
- [ ] Resultado dos testes USB e de rede (seção 8, fase 0).
- [ ] Medidas exatas da igreja e fotos (vidros, teto, piso, posição das caixas e do palco).
- [ ] Modelo do microfone de medição que será usado.
- [ ] Como as caixas passivas estão ligadas às ativas.
- [ ] Faixa de frequência dos 4 microfones sem fio.
- [ ] Se existe EQ paramétrico em algum ponto da mesa, ou só o gráfico de 9 bandas.

## 10. Como o Claude Code deve começar

1. Ler este documento inteiro.
2. Perguntar ao usuário o que estiver nas pendências (seção 9) antes de assumir qualquer coisa.
3. Começar pela **Fase 0** (descoberta do protocolo e teste USB), pois ela define toda a arquitetura.
4. Entregar a Fase 1 como primeira versão funcional e simples, antes de qualquer sofisticação.
5. Manter tudo em português do Brasil na interface e nos relatórios.
6. Nunca enviar comandos de ajuste para a mesa sem confirmação do usuário e sem aviso de risco de volume alto/microfonia.
