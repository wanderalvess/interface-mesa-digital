# Interface nova da Duonn (versão 2027): o que mudou e o que aproveitar

Análise de 2026-12-16, feita **sem a mesa**, a partir da página publicada em https://axios32new2027.netlify.app.
Cópia completa e arquivos extraídos em `software-original/AXIOS32-ui-2027/` (fora do git, como o resto do material do fabricante). Lá estão:

- `index-original.html`: a página como veio, salva de `http://172.14.30.1/`;
- `extraido/ui.wasm`: o módulo da interface;
- `extraido/s0.js`: o carregador em JS;
- `extraido/frases.txt`: os textos da interface;
- `NOTAS.md`: o inventário das telas.

## 1. O que é

- É a página web servida pela mesa, agora de uma **AXIOS 32**. O único modelo citado dentro do WASM é `ax32`/`AX32`.
- Os textos `X: not available on this model` (COPY, GEQ INSERT, MUTE GROUP, PHANTOM GROUP, RECORD e SIGNAL) mostram que **a mesma interface foi feita para vários modelos**. É provável que a 24S receba esta interface num firmware futuro, mas isso **não está confirmado**.
- Mudou a tecnologia. O app antigo (`software-original/axios24s.wasm`, 3,8 MB) era LVGL + SDL/Emscripten. O novo tem 1,1 MB, é WASI puro e desenha num canvas em RGB565.
  - Há textos de depuração em português (`painel: tecla 0x%02x sem acao`, `cena: %s sem resposta em 5 s`) e a marca `"duonn_rd":1`. O P&D da Duonn reescreveu a interface.
- A interface ganhou **português** completo, além do inglês. O idioma fica em `localStorage.LANG`.

## 2. Protocolo: o que dá para afirmar sem a mesa

| Fato | Evidência | Consequência para nós |
|---|---|---|
| Mesmo transporte | WebSocket binário em `ws://<host>:8088/` (`?mesa=IP[:porta]` troca o alvo) | `quadros.ts` e `protocolo.py` continuam valendo para o enquadramento |
| Mesmo CRC | A tabela do CRC-16/MODBUS (0xA001) está no WASM novo | Formato `80 LEN TIPO … CRC` provavelmente mantido |
| Batimento | O quadro fixo `80 07 06 00000000 7f13` do app antigo não aparece mais como literal; o novo chama `web_vivo` com a aba oculta e fecha a conexão após 5 s sem receber nada | Conferir na mesa se o batimento mudou |
| **Códigos de fechamento** | Reconecta em 3 s se a mesa fechar com **1013** (tente mais tarde) e em 2 s com **1008** (violação de política) | Indício de que o firmware novo **recusa um segundo controlador com código próprio**, em vez de travar a porta. `cliente.ts` e `protocolo.py` precisam tratar 1008/1013 com espera, sem martelar a mesa |
| **Vários clientes?** | `O player de mídia está em uso por outro cliente.` / `media: free` | O firmware novo talvez aceite mais de um cliente e só tranque o player. **Hipótese**: hoje dois clientes escrevendo derrubam a mesa (ver memória de segurança) |
| Config em texto | `DEVNAME=`, `PWD=`, `NEWPWD=`, `LAYER=`, `LOCK=ON/OFF`, `SCENEKEYLOCK=`, `WIFI_*`, `ETH_*`, `AP_SSID`/`AP_KEY` | Rede, senha e bloqueio trafegam como pares `CHAVE=valor`, não como IDs numéricos |
| Cenas em JSON | `{"magic":%u,"scenes":[{"num":%u,"name":…}]}` mais o arquivo `scene.scn` | Um formato que dá para ler; facilita importar cenas da mesa (F7) |
| Mapa de IDs | **Não dá para extrair por texto** | O mapa da 32 continua desconhecido (ver `docs/PLANO_32_CANAIS.md`, Fase 0) |

## 3. Novidades da interface e onde elas batem no nosso backlog

| Novidade na UI da Duonn | Nosso item | Situação no painel | O que aproveitar |
|---|---|---|---|
| **GEQ INSERT A/B**: GEQ de 15 bandas num canal de entrada; um par estéreo usa os dois; trocar o canal zera o GEQ; "RECOVER" | F6 (aba GEQ Insert) | Falta | O fluxo e os avisos. Precisa da mesa para os IDs |
| **Mapa de canais** de entrada e saída em grade 32×32, com fontes HARDWARE / AUX / RECORDER / CHANNELS (REC IN e REC OUT), RESET | F6 | IDs de INPUT/OUTPUT mapeados; USB por confirmar | Desenho em grade com "restaurar padrão"; nomes "canal físico × canal lógico" |
| **SOLO MODE**: "o solo novo apaga o anterior" ou "vários ao mesmo tempo"; LAST SOLO; CLEAR SOLO | n/a | Solo controlado; modo de solo não existe | Botão **Limpar solo** no Mixer e escolha do modo (o modo precisa do ID) |
| **Confirmação do 48V**: "Confira se o equipamento nesta entrada aceita 48V." | n/a | Já temos (sequência segura) | Nada; nosso fluxo já é mais seguro |
| **PHANTOM GROUP / MUTE GROUP**: segure o número do grupo para preencher ou limpar a coluna | F9 / mute groups | Mute groups prontos; phantom group falta | Gesto de "segurar para preencher a coluna" na grade de grupos |
| **Cenas**: CALL, SAVE, EXPORT, IMPORT e RENAME; confirmação com reenvio e desistência | F7 | Cenas do painel prontas; cenas da mesa faltam | Mesma lógica de confirmar, reenviar e desistir; ler o JSON exportado |
| **SIGNAL**: seno, ruído rosa e branco | n/a | Não previsto | Útil para a medição da sala (`BRIEFING_PROJETO_SOM_IGREJA.md`). Só depois de mapear, com volume baixo |
| **SENDS ON FADERS** na aba FADER (AUX1-14, FX1-4) | Retornos | Já temos tela de retornos | Nada novo |
| **RECORD / OUTPUT**: gravar o mix no pen drive, níveis REC/PLAY | H12 | Falta | Tela de gravação USB (depende da mesa) |
| **LOCK** com senha de 8 caracteres, TRAVAR MIX1-6, SCENEKEYLOCK | n/a | Não mexido de propósito | Não fazer; registrar que existe |
| **RTA com cor** (SELECT RTA COLOR) | RTA | O RTA vem do microfone do PC; a 24S não tinha RTA | Confirmar se a 24S passa a ter RTA com o firmware novo |
| **Modelo e firmware** na tela VERSION | H14a | Falta | Ler a versão para mostrar em Sistema → Firmware |
| **Painel físico**: CALL/SAVE de cena pelos botões, "modelo sem mapa de teclas" | n/a | n/a | Nada; só saber que a mesa pode mudar de cena sozinha (o painel precisa refletir) |
| Reconexão com tempo por código e recarga automática da página | n/a | Já temos reconexão | Tratar 1008/1013 (ver seção 2) |

## 4. Riscos

1. **Descoberta da mesa.** `painel/servidor/descoberta.py` e `dominio/descoberta.ts` confirmam a mesa pelo título `AXIOS24S` na porta 80. **A página nova se chama `AXIOS32`.** Se o firmware novo da 24S trouxer esta interface, o título pode mudar e a busca deixa de achar a mesa. Correção barata, que pode ser feita já: aceitar `AXIOS*`.
2. **Firmware.** O pacote da 24S que temos é o `AX24S.26.09.03.003` (SP6 e SP1). Esta página é da **32**. **Nunca gravar firmware de outro modelo.** As regras de `PLANO_GERENCIAMENTO_FIRMWARE.md` continuam valendo: Fase 0, forma de recuperação, e S ≠ E.
3. **O protocolo pode ter mudado nos IDs.** Depois de atualizar a mesa, refazer as conferências antes de liberar escrita:
   - rodar `ferramentas/varredura.py` antes e depois e comparar com `diff_varreduras.py`;
   - rodar `confirmar_guiado.py` no CH24.
   O painel e o app direto devem ficar em **somente leitura** até isso passar.

## 5. Plano

**Agora, sem a mesa:**
- [x] Busca da mesa aceita qualquer título `AXIOS*` e guarda o modelo lido (`Achado.modelo`). Mesa de outro modelo aparece com aviso em vermelho e não é oferecida com um toque nem como sugestão automática; o IP digitado continua valendo. Feito no servidor (`descoberta.py`). O app direto não lê a página (sem CORS), então segue como antes.
- [x] Servidor (`mesa.py`) e app direto (`mesaDireta/cliente.ts`) tratam fechamento 1008/1013: esperam pelo menos 3 s e mandam `motivo` no `status_conexao`. O selo vira "Mesa ocupada por outro aparelho" e a janela de reconectar explica. `/api/info` traz `motivo_desconexao`.
- [x] Botão **Limpar solo (n)** no topo do Mixer e no Início, só quando há solo ligado. Desliga o solo A dos canais que a pessoa pode mexer (o solo de AUX e FX é só leitura).
- [x] Roteamento INPUT/OUTPUT no painel: **Sistema > Mesa > Roteamento de entradas e saídas** (só administrador). Abre só para olhar (mostra o que difere da fábrica); para trocar, digitar `SIM`. Troca igual à do app original (quem tinha o valor fica em 0) e botão "Voltar ao padrão de fábrica" com confirmação. IDs `0x0B2F..0x0B46` (entradas, 24) e `0x0B49..0x0B50` (saídas, 8). Nunca entra em cena, foto de configuração nem cena importada (`tipo = "roteamento"`). **Escrita testada na mesa real em 2026-12-16** (firmware antigo, L23/L24 e saídas F7/F8, tudo restaurado e conferido por leitura): a mesa grava só o ID escrito e **não zera sozinha** quem tinha o valor, então o painel precisa zerar o antigo dono (é o que `planejarTroca` faz). Falta só o teste pela tela. Roteiro de teste guiado: ver abaixo.
- [ ] GEQ Insert (desenho, sem escrita): depende de mapear na mesa já atualizada.

**Antes de atualizar a mesa** (com a mesa, só leitura): rodar **`ANTES_DE_ATUALIZAR.bat`** (feito em 16/12, ainda não rodado na mesa). Ele guarda a página da mesa, o que ela diz de versão e uma varredura de todos os IDs em `software-original/atualizacoes/antes_AAAAMMDD_HHMM/` (fora do git).
- [ ] Rodar `ANTES_DE_ATUALIZAR.bat` com painel e app original fechados.
- [ ] Anotar à mão a versão que a tela da mesa mostra (SYSTEM > VERSION), foto da frente e do número de série.
- [ ] Confirmar com o suporte (WhatsApp 11 97393-4690): arquivo da **Linha S, modelo 24S** (o site avisa que S e E não são compatíveis), como voltar se falhar, e que o Wi-Fi nativo da mesa deve ficar desligado durante a atualização. O passo a passo oficial é em vídeo; não há firmware para baixar no site por enquanto (página "em construção" em 16/12).

**Depois de atualizar** (testes guiados, amplificadores desligados, CH24): rodar **`DEPOIS_DE_ATUALIZAR.bat`**. Ele refaz a leitura, compara com o "antes" e dá o veredito **SEGURO / CONFERIR / NAO_ESCREVA** (modelo diferente, IDs do painel que sumiram, mesa respondendo muito menos, valores restaurados, IDs novos).
- [ ] Rodar `DEPOIS_DE_ATUALIZAR.bat` e ler o relatório.
- [ ] Testar se dois clientes ao mesmo tempo ainda derrubam a mesa, e com qual código de fechamento.
- [ ] Mapear GEQ INSERT, SOLO MODE, PHANTOM GROUP, SIGNAL e RECORD, pelo mesmo método usado para o DIGI.


## Teste guiado do roteamento (na mesa real, quando houver tempo)
Só com amplificadores desligados e uma pessoa ao lado da mesa. Uma conexão só (painel **ou** app original, nunca os dois).
1. Sistema > Roteamento de entradas e saídas: conferir que tudo aparece "como veio de fábrica" (igual ao que o app original mostra).
2. Liberar com SIM. Trocar CH23 para o conector 24 e conferir no app original (SYSTEM > INPUT) que mostra o mesmo; CH24 deve ficar em "Nenhum".
3. Voltar ao padrão de fábrica pelo botão e conferir que voltou tudo (leitura direta `0x0B2F..0x0B46`).
4. Repetir nas Saídas com AUX7/AUX8.
5. Se algo não voltar: RESET do app original (escreve muita coisa) é a saída de emergência.


## Proteção automática (16/12): mesa de outro modelo = painel só olha
O servidor pede a página da mesa (HTTP comum, sem WebSocket) a cada conexão. Se o título for outro modelo que não AXIOS 24S (ex.: AXIOS32), **recusa toda escrita**, mostra a faixa "Só olhando" e o perfil vira somente leitura em todos os aparelhos. Até a conferência terminar (um instante), também não escreve. Se a página não puder ser lida, não bloqueia. O administrador pode "Liberar mesmo assim" (vale até reiniciar o painel). O app Android sem o PC não tem essa conferência (não consegue ler a página: CORS).


## Firmware 1.0.3 (16/12, mesmo dia): usar este, não o 1.0.2

Recebido o `AX24S DUONN-RD 1.0.3.zip` (SHA-256 do zip `637fef711539404a80d59f7bc47e5e9f52976cd5dbfdcb48f104e77c9bb841ac`), guardado em `software-original/atualizacao-AX24S-DUONN-RD-1.0.3/` (fora do git). Comparado com o 1.0.2, sem executar nada:
- `Duonn Firmware Updater.exe` e `.dmg`: **idênticos**. `.SP1`: **idêntico**.
- `.SP6` (o firmware principal, cifrado): mesmo tamanho, conteúdo **diferente**. Não dá para ler o que mudou.
- `APP.exe` recompilado. O 1.0.2 trazia pistas de teste do fabricante (variáveis `DUONN_LOG`, `DUONN_CAPTURA`, `DUONN_PORTA`, mensagens "etapa 1 ok"); o 1.0.3 não tem mais nenhuma. Parece uma versão de teste trocada pela versão final. O que mudou na interface embutida não deu para ver.
- Conclusão: tratar a 1.0.2 como **descartada**. Para o dia da atualização vale só a 1.0.3.

## Firmware recebido: AX24S DUONN-RD 1.0.2 (16/12)
Guardado em `software-original/atualizacao-AX24S-DUONN-RD-1.0.2/` (fora do git; firmware nunca entra no repositório). SHA-256 do zip: `76813824abe6b44899411d8167678d6c20f470df2737816f211e3e288527c205`. **Não foi executado nada**: só li cabeçalhos e textos.
- **É para a 24S** ("AX24S" no nome). Os arquivos `.SP1` e `.SP6` têm o mesmo cabeçalho dos firmwares da 24S que já temos (`AX24S.26.08.31.003.SP1` e `AX24S.26.09.03.003.SP6`, em `software-original/atualização AXIOS 24 S`), mas o conteúdo é cifrado: não dá para ver o modelo lá dentro.
- **O atualizador confere o modelo**: o `Duonn Firmware Updater.exe` conhece AX12/16/20/24/28/32, AT20/32 e tem mensagens "o pacote mistura modelos", "modelo n…" e "firmware instalado sem suporte". O app novo ignora quadros de "outro modelo (máquina 0x..)". Isso protege, mas é leitura de textos, não teste.
- **O pacote traz**: `AX24S-DUONN-RD-1.0.2.APP.exe` (app novo para PC, mesma interface nova que vimos), o atualizador para Windows e para Mac (`.dmg`).
- **"RD"** é a linha nova: o app grava `"duonn_rd":1` nas cenas exportadas e recusa arquivo de cena errado ("WRONG SCENE FILE!"). **Exporte e guarde as cenas da mesa antes** (a nova pode não aceitar as antigas).
- Mensagens "not available on this model" para GEQ INSERT, MUTE GROUP, PHANTOM GROUP, RECORD, SIGNAL e COPY: o app decide por modelo. Não dá para saber, pelos textos, quais valem na 24S: só vendo na mesa.
- **Caminho de volta provável**: temos o firmware atual (26.09.03.003) e o `DFUTool.exe` antigo. Falta confirmar com o suporte que o atualizador aceita voltar a versão.

## Mesa atualizada para o 1.0.3 (18/12/2026, 00h)
- O atualizador oficial gravou e mostra `AX24S-DUONN-RD-1.0.3` ("Instalação limpa" desmarcada).
- **Rede mudou:** a porta de cabo (LAN) veio em DHCP (`0.0.0.0` ligada direto no PC); o Wi-Fi da mesa virou AP `AXIOS24S` em `172.14.45.1` (`http://AXIOS24S/`). O usuário pôs a LAN de novo fixa em `192.168.1.1/255.255.255.0` pela tela SYSTEM > NETWORK, e a mesa voltou a responder no cabo (ping, porta 80 e 8088).
- **WebSocket sem cabeçalho `Origin` é recusado com 1008** (por isso a varredura do `DEPOIS_DE_ATUALIZAR` falhou com 0 IDs, mesmo sem outro cliente). Com `Origin: http://192.168.1.1` a conexão abre, mas a mesa manda **um único quadro tipo `0xA1`** (`80 26 a1 02 00 00 …`, 38 bytes que parecem aleatórios) e não responde mais nada, nem ao heartbeat. **Hipótese forte: desafio de autenticação** que a UI nova (WASM embutido na página) responde. Até decifrar isso, painel, scripts e varreduras **não falam com a mesa**.
- Página nova salva em `software-original/atualizacoes/depois_20261218_0041/pagina-da-mesa.html` (2,5 MB, SHA-256 `2342d9314ce4a9aa…`). Próximo passo: estudar o WASM fora da mesa para achar a resposta ao `0xA1`; só depois rodar o `DEPOIS_DE_ATUALIZAR` (que também precisa mandar `Origin`).

## Handshake do 1.0.3 decifrado por ORÁCULO (18/12/2026, madrugada)
Contexto: a Duonn incentiva apps da comunidade (AX Control, DS Mixer voltaram a operar após o update); é interoperabilidade com equipamento próprio, não quebra de proteção de conteúdo.

- O firmware 1.0.3 exige, além do cabeçalho **Origin**, um **handshake de cliente** na porta 8088: a mesa manda `0xA1` (desafio, 40 bytes, nonce de 32 bytes) e espera `0xA2` (resposta, 69 bytes). Depois vêm `0xA3`, `0xA7` e `0xA9` (keepalive). Sem isso a mesa fecha com 1008.
- A resposta é **determinística** (mesmo nonce → mesma resposta) e é calculada **inteiramente pelo WASM da página nova** (ofuscado, CRC16 igual ao protocolo). Não depende de segredo do aparelho.
- **Solução que funciona (testada, só leitura):** rodar o WASM oficial headless como motor de handshake. Em `scratchpad` há `node_cliente.mjs` (abre o WS com Origin, roda o WASM, troca os quadros de handshake) e `ui103/oraculo.mjs` (calcula só o `0xA2` de um `0xA1`). Em 18/12 o `node_cliente.mjs` completou o handshake e **leu 11.276 IDs da mesa**.
- Material do WASM: extraído de `software-original/atualizacoes/depois_20261218_0041/pagina-da-mesa.html` (blobs base64 → deflate-raw; blob13 = WASM, blobs 0-12 = fontes/PNGs que viram o vfs). É código do fabricante: **não vai para o git**, fica em software-original/.
- **Falta:** integrar o motor de handshake no painel (opções: sidecar Node que dona o socket, ou porta para Python+wasmtime). Enquanto não integra, painel/scripts antigos não conectam. O `DEPOIS_DE_ATUALIZAR` também precisa do handshake para comparar antes/depois.

## Destaques oficiais da 1.0.3 (slide da Duonn, 2026-12-18) e o que mapear

Fonte: slide "O que muda na 1.0.3" (DUONN-RD 1.0.3). Checklist para a próxima vez que a mesa estiver ligada (amplificadores desligados, CH24, uma conexão por vez, exceto o teste de múltiplos clientes).

| Destaque oficial | O que significa para o painel | Fazer |
|---|---|---|
| **Monitor Pessoal**: cada músico ajusta o próprio retorno pelo celular | Forte indício de que a mesa aceita **vários celulares ao mesmo tempo** | Testar 2 clientes juntos (painel + app), anotar código de fechamento se cair. Se passar, o APK dispensa o servidor do PC |
| **Gate e compressor refeitos**: curva na tela e **Gain Reduction real no medidor** | Existe leitura de GR (F10/E6) e as faixas medidas na 1.0.2 podem ter mudado | Achar o ID do GR (varredura com sinal acima do threshold); reconferir faixas do gate e do compressor |
| **Par estéreo de verdade**: PAN, DELAY e PHASE independentes em cada lado | Delay por canal/par novo (relacionado ao F5) | Mapear IDs de PAN, DELAY e PHASE do par |
| **Solo inteligente**: LAST SOLO, MIX SOLO, CLEAR SOLO, solo automático | É o SOLO MODE já listado | Mapear o modo de solo e o ID de limpar solo; depois botão "Limpar solo" no Mixer |
| **Cena sem corte de som** | Carregar cena na mesa não silencia | Conferir se o app ainda precisa subir os faders em 3 s ao carregar cena |
| **RTA de 31 bandas** na linha E, mais rápido e preciso | RTA da própria mesa (item C) | Mapear o fluxo de dados do RTA no protocolo |
| **Wi-Fi mais estável** (escolhe a faixa de rádio sozinha) | Pode haver chave de Wi-Fi on/off em Rede | Ver se existe ID para ligar e desligar o Wi-Fi da mesa |
| **Auxiliar Link Estéreo** (versão anterior) | Pares de AUX linkados com pan | Mapear o ID do link de AUX |

### Tela "Tudo do canal em uma tela" (material da Duonn, 2026-12-18)
Print da UI nova (32 canais, faixa inferior com AUX1–14, FX1–4, LEFT e RIGHT). Comparar com a nossa visão Strip (E4):
- **Entrada:** seletor MIC/LINE × REC PLAY, 48 V, Hi-Z, ganho e fase no mesmo bloco. Nós já temos tudo isso, em abas.
- **Processamento em 4 cartões com prévia ao vivo:** GATE, DELAY, PEQ e COMP, cada um com liga/desliga e abrindo o editor com um toque. **Ideia a copiar:** cartões com miniatura da curva na tela do canal (hoje nossas seções são abas).
- **DELAY por canal** (mostra "0.0 ms" e a distância em metros): não temos atraso de entrada por canal; é um ID a mapear (ligado ao F5 e ao "par linkado livre").
- **GEQ no canal:** com o GEQ inserido, ele aparece direto no processamento do canal (liga com F6/GEQ INSERT).
- **Gravação/saída:** RECORD LEVEL → REC IN e PLAY LEVEL → REC 1, mais PAN: dois níveis novos para mapear.
- **Lateral:** grupos DCA e MUTE, LINK (CH1&2), COPY/PASTE e SELECT PARAMETERS/FADER. Nós já temos DCA, grupos de mute e cópia de canal.
- **Par linkado livre:** PAN, DELAY e PHASE independentes em cada lado (mesmo item do slide dos destaques).

### Tela "Equalizador de 5 bandas" (material da Duonn, 2026-12-18)
- **5 bandas paramétricas + HPF e LPF** por canal, cada uma com frequência, ganho e Q (LOW 80 Hz, LMID 250 Hz, MID 1 kHz, HMID 4 kHz, HIGH 12 kHz de fábrica). É o que o painel já tem.
- **TYPE nas bandas 1 e 5:** Bell ou Shelf (Low Shelf e High Shelf). É o item **F3**, ainda sem ID mapeado: mapear tocando no app oficial, no CH24, como foi feito com o tipo do HP/LP em 2026-12-14.
- **HP/LP com tipo (Butterworth) e inclinação (24 dB):** já mapeados em 2026-12-14; conferir se a edição pelo painel já está liberada.
- **"Filtros sem estalo":** HPF e LPF respondem limpos ao arrastar a frequência. Não muda o protocolo, mas vale lembrar o limite de 20 envios por segundo ao arrastar.
- **Botão RTA e COLOR na tela do EQ:** RTA ao fundo do gráfico do EQ (o app já faz pelo microfone; o da mesa depende do mapeamento) e cor do canal.

### Slides oficiais da 1.0.3, segunda leva (2026-12-18)
- **Vários aparelhos ao mesmo tempo (confirmado pela Duonn):** Axios 12, 16 e 24 e Atrium 20 aceitam **10 aparelhos**; Axios 32 e Atrium 32, **16**. Falta testar na mesa real, mas muda a premissa "a mesa aceita uma conexão só": o APK pode falar direto com a mesa em vários aparelhos, sem o servidor do PC.
- **"Só aplicativos autorizados":** é o handshake 0xA1/0xA2/0xA3 e a assinatura. **"Valores inválidos são limitados, em vez de travar o canal":** a mesa passa a limitar valores fora da faixa (na 1.0.2 gravava qualquer valor). Manter as nossas faixas no painel mesmo assim.
- **Monitor Pessoal nativo:** o músico abre `http://<ip da mesa>/monitor` no celular. Verificar essa página (porta 80) e decidir se o nosso Monitor pessoal ainda faz sentido.
- **Wi-Fi:** a mesa escolhe sozinha a faixa de rádio mais livre e deixa de aceitar o modo antigo e lento.
- **Gate:** lookahead, detecção Peak e filtro de sidechain. **Compressor:** detecção RMS ou Peak, release até 5 s, **Gain Reduction real no medidor** e sidechain externo. Novos parâmetros a mapear.
- **Retornos:** ao escolher uma mandada (AUX), os faders passam a controlar os envios dela e o **SOLO do AUX liga sozinho**. Envio estéreo entre canal linkado e AUX linkado (PAN vira balance); envio de FX ao par linkado vai para os dois.
- **SOLO MODE** (Sistema): MIX SOLO (vários somados) ou LAST SOLO (o novo apaga o anterior); **CLEAR SOLO** na aba FADER, sem perder PRE/POST; solo de par linkado sai em estéreo no fone.
- **PHONES:** fonte do fone PRE/POST por canal e por AUX, todas as mandadas numa grade (CH1–32, AUX1–14, L e R).
- **GEQ INSERT:** INSERT A e B, cada um com seletor de canal, APPLY e RECOVER.
- **Cenas sem corte:** 12 cenas locais com CALL, SAVE, RENAME, IMPORT e EXPORT; chamar a mesma cena de novo não faz nada audível; arquivos compatíveis com a versão de fábrica; cenas protegidas por senha e PIN da mesa.
- **Mídia:** abas Player, Bluetooth, Record e USB; tocar, pausar e Bluetooth corrigidos.
