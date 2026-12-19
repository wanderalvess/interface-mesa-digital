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

## Mapeamento por leitura na mesa 1.0.3 (2026-12-18)
Só leitura, uma conexão por vez, com cadeado. Fotos em `ferramentas/varreduras/depois_20261218_1927.json` (até 0x0FFF) e `depois_ate2000.json` (até 0x1FFF), comparadas com `antes_20261218_0007.json` (1.0.2, tirada antes de atualizar). Relatório do `DEPOIS_DE_ATUALIZAR`: `software-original/atualizacoes/depois_20261218_1927/relatorio.md`.

**1. A atualização voltou a mesa ao padrão de fábrica.** 325 ajustes conhecidos mudaram, todos para o valor de fábrica: faders dos canais em 0, ganhos em 0, EQ nas frequências padrão (80/250/1k/4k/12k), compressores e gates zerados, DCA e grupos de mute vazios, envios AUX em 0. A mixagem de antes está guardada inteira na foto `antes_20261218_0007.json`. Restaurar é escrita em massa: só com autorização do usuário. **Restaurada em 2026-12-18 com autorização:** 311 valores gravados (15 por segundo, faders por último) e conferidos por nova leitura (`varreduras/restaurado_20261218.json`): 311/311 iguais à foto de antes, nada de som mudou fora da lista. Ficaram de fora de propósito: DCA 1–3 (liga, fader, canais), grupos de mute 1–3 e os solos do Master. **DCA e grupos de mute confirmados e restaurados no mesmo dia:** com o app oficial (Chrome sem janela, uma conexão por vez) liguei o DCA1, pus o CH3 no DCA2, subi o fader do DCA3 e pus o CH2 no grupo de mute 1; a leitura mostrou 0x0BCB, 0x0BD8, 0x0BDE e 0x0BF2, os mesmos endereços da 1.0.2. Depois gravei os 9 valores antigos e conferi 10/10 (inclui 0x003A, estado que o app grava ao abrir o DCA, devolvido a 0). Os solos do Master (0x0A00 e 0x0A6E, 1200 de fábrica) foram desligados com autorização e conferidos por leitura (0x0A00, 0x0A01, 0x0A6D e 0x0A6E = 0) e no app oficial (botões S do MAIN apagados). Isso confirma que 0x0A00 e 0x0A6E são o solo do MAIN L e R. A mixagem agora bate com a foto de antes em todos os ajustes conhecidos. O 48 V já estava desligado em todos os canais antes e depois.

**2. Nenhum ID novo acima de 0x0FFF.** De 0x1000 a 0x1FFF a mesa responde 0 para tudo. O espaço continua sendo 0x0001..0x0FFF.

**3. O bloco a partir de ~0x0C14 andou +0x70 IDs.** 154 de 158 valores da região 0x0C60..0x0F8F casam com deslocamento de +0x70. O registro do cliente conectado (`0x8006, 192.168, 1.50, porta`) caiu exatamente 0x70 adiante. Consequência para o painel: os IDs da mídia mudaram. **Corrigido no código em 2026-12-18** (`DESLOCAMENTO_MEDIA_1_0_3` em `protocolo.py`):

| Função | 1.0.2 | 1.0.3 |
|---|---|---|
| Estado do player | 0x0C68 | 0x0CD8 |
| Cliente atual (flag, IP, IP, porta) | 0x0C6D–0x0C70 | 0x0CDD–0x0CE0 |
| Cliente que tem o player (flag, IP, IP, porta) | 0x0C71–0x0C74 | 0x0CE1–0x0CE4 |
| Trava do player | 0x0C75 | 0x0CE5 |
| Modo (USB, gravador, BT, coax) | 0x0C76 | 0x0CE6 |

A "escrita automática do WASM no 0x0CE5" é a trava do player: ao conectar, o painel pega o player para si (o cliente que tem o player passa a ser o PC, 192.168.1.50). Com vários aparelhos, isso pode bloquear o player para o app oficial. Decidir se o sidecar deve deixar de pegar a trava.

**4. Bloco novo de 112 IDs (0x0C14..0x0C83).** Hipótese forte: 0x0C1C..0x0C83 são **104 = 26 fontes × 4 pares de AUX**, todos com valor 100 (= centro, mesma escala do pan 0..200). Bate com "envio estéreo: canal linkado para AUX linkado, com o PAN virando balance". Os 8 IDs de 0x0C14..0x0C1B podem ser o link dos pares de AUX e afins (0x0C19 = 1, 0x0C1A = 1). **Confirmar** ligando o link do AUX 1&2 no app oficial e vendo quais IDs mudam.

**5. Parâmetro por canal que mudou de sentido.** No deslocamento 0x44 de cada canal (passo 0x3E: 0x0044, 0x0082, … 0x0652, 26 fontes) o valor foi de 128 para 42 em todas. Valor de fábrica novo de um parâmetro que já existia. Candidato: algo do gate ou compressor refeito (lookahead, filtro de sidechain, detecção). Confirmar mexendo no app oficial.

**6. Bloco novo 0x0BC4..0x0BC9** = `[1, 128, 1, 40, 6, 20039]`, antes tudo 0, logo antes do DCA1 (0x0BCB). Candidatos: modo de solo, PHONES ou GEQ INSERT. Os IDs do DCA e dos grupos de mute **não mudaram de lugar** (confirmado com o app oficial em 2026-12-18).

**O que falta e precisa de escrita ou do app oficial** (amplificadores desligados, autorização no chat): link de AUX e balance, parâmetros novos do gate e do compressor, medidor de redução de ganho (só aparece com sinal acima do limiar), modo de solo e Limpar solo, tipo bell/shelf, GEQ INSERT, PHONES, e se a mesa aceita dois aparelhos juntos.

## Mapeamento com o app oficial (2026-12-18, segunda rodada)
Método: app oficial no Chrome sem janela, controlado pela porta de depuração; o próprio Chrome mostra os quadros que o app envia (`Network.webSocketFrameSent`), então cada toque revela o ID e o valor sem conexão extra. Tudo feito em canais e AUX sem uso (CH16, AUX7&8), cada mudança desfeita; leitura final idêntica à foto de partida (`varreduras/base_mapa.json` × `m_volta.json`: 0 diferenças).

| Função | ID | Valores |
|---|---|---|
| Link das saídas (máscara) | 0x0BF0 (no código: `LINK_MAIN`) | bit 0..3 = pares AUX1&2..AUX7&8 (AUX7&8 = 8), bit 4 = MAIN L&R (16) |
| Balance do envio para par de AUX linkado | 0x0C1C + (fonte−1)×4 + (par−1) | 0..200, centro 100 (CH1 → par 7&8 = 0x0C1F) |
| PAN do par de AUX linkado | 0x0C89 para o par 7&8 (os outros pares: a confirmar, provavelmente vizinhos) | 0..200, centro 100 |
| Modo de solo | **0x2008** | 0 = LAST SOLO, 1 = MIX SOLO |
| CLEAR SOLO | **0x2009 = 1** (comando) e um quadro de **tipo 0x25** com os pares de solo a zerar (`80 0b 25 03f9 0000 03fa 0000 …`) | escrita em lote nova |
| Tipo da banda 1 do EQ | `EQ_TIPO_B1` (já no mapa; CH16 = 0x040C) | 7 = bell, 6 = low shelf |
| Tipo da banda 5 do EQ | `EQ_TIPO_B5` (CH16 = 0x041C) | 7 = bell, 5 = high shelf |
| Sidechain do gate | **0x2042 + (canal − 1) × 0x3E** (CH9 = 0x2232, CH16 = 0x23E4; a hipótese "+ canal − 1" estava errada) | 0 = próprio canal, 1..24 = CH1..CH24, 25 = DIGI |
| Sidechain do compressor | **sidechain do gate + 0x1B** (CH9 = 0x224D, CH16 = 0x23FF) | idem |
| Detector do compressor | offset +0x1E da faixa do canal (CH16 = 0x0404) | 0 = PEAK, 64 (bit 6) = RMS |
| PHONES (fonte do fone) | **bit 15 dos IDs de solo** (par A/B de cada fonte: CH1 0x0057/0x0058, CH16 0x03F9/0x03FA, DIGI L 0x0627 e R 0x0666, AUX1 0x0698/0x0699, MAIN L 0x0A00) | 0x8000 = PRE, 0 = POST; solo ligado = 1200 nos bits baixos |

**Faixa nova acima de 0x2000:** a mesa responde de 0x2000 a 0x27FF. Só 0x2000=1, 0x2001=255, 0x2003=255, 0x2005=1 e 0x2006=2570 não são 0 (significado desconhecido).

**Consequências para o painel (a corrigir):**
- **Solo e PHONES dividem o mesmo ID.** O painel grava solo como 0/1200 e compara `=== 1200`; com o fone em PRE o valor é 0x8000|1200, a tela erraria e um toque em Solo apagaria o PRE. Tratar como o PRE/POST dos envios: preservar o bit 15 e comparar só os bits baixos.
- **DECAY do gate agora é em ms** (o app mostra "2 ms" para o valor 2; o padrão de fábrica do 1.0.3 é 6). A 1.0.2 tratava como multiplicador (×2..×32). Os valores restaurados (2) agora significam 2 ms; conferir de ouvido e ajustar o texto do painel.
- Gate: a tela do 1.0.3 não mostra lookahead nem detecção; o ID novo entre o limiar e o ataque (offset do 0x0044 em cada canal, 128 → 42) continua sem nome.

**Ainda não mapeado (o que sobrou depois de 2026-12-19: ver as seções seguintes):** medidor de redução de ganho (precisa de sinal), significado de 0x2000..0x2006 e do bloco 0x0BC4..0x0BC9.

## Mapeamento com o app oficial (2026-12-18, terceira rodada)
Mesmo método (captura dos quadros que o app envia). Testes no AUX3&4, CH16, CH2 e CH3 (fader em −∞ ou mutados); tudo desfeito e conferido: varredura até 0x27FF idêntica à base (`m2_volta.json` × `base_mapa.json`/`ate2800.json`).

| Função | ID | Valores |
|---|---|---|
| PAN do par de AUX linkado | **0x0C86 + (par − 1)** (3&4 = 0x0C87, 7&8 = 0x0C89) | 0..200, centro 100. Desligar o link não volta o PAN para o centro |
| PHASE do AUX | AUX3 = **0x0767**, AUX4 = 0x07D4 (passo entre AUX = 0x6D) | 1 = normal, 0 = invertida; com link, o app grava os dois |
| MODE do AUX | AUX3 = **0x0769** (fase + 2) | 0 = AUX, 8192 (bit 13) = GROUP (subgrupo); com link, os dois |
| DELAY do AUX | AUX3 = **0x076B** (fase + 4) | décimos de ms; independente em cada lado do par |
| **Ligar o link de um par de AUX copia o AUX da esquerda para o da direita** | ~200 escritas: envios de todos os canais, compressor, EQ e GEQ do AUX (bloco do AUX4 = 0x07D3..0x083F), DCA e grupos de mute | O painel precisa avisar antes: linkar apaga o AUX da direita |
| RECORD LEVEL do canal | **0x0AFE + canal**, só CH1..CH16 (CH1 = 0x0AFF, CH16 = 0x0B0E; medido nos 16) | porcentagem, padrão 50; CH17..24 não têm trilha no gravador |
| PLAY LEVEL do canal | **0x0B0E + canal**, só CH1..CH16 (CH16 = 0x0B1E) | porcentagem, padrão 50; só ativo com a origem em REC PLAY |
| GEQ INSERT | **0x0BAE** = canal do INSERT A, **0x0BAF** = canal do INSERT B (0 = nenhum) | APPLY também zera as 15 bandas do GEQ do insert (0x0BB0..0x0BBE e 0x0BC0); RECOVER não testado |
| RTA | **0x0CD7** liga (1) e desliga (0); dados por quadro **tipo 0x46**: pedido `80 05 46 00 1f`, resposta `80 24 46 00 1f` + **31 bytes, um por banda** | ~20 pedidos por segundo com o RTA ligado |
| Canal selecionado na mesa | **0x003A** | 16 = CH16; o app grava ao escolher canal, AUX ou DCA |
| Página de cenas | o app só pergunta a trava com o comando de texto tipo 0x39 `CMD=SCENEKEYLOCK` | as 12 vagas aparecem sem nome no 1.0.3; CALL e SAVE não testados (proibidos sem autorização) |

**Não mapeado de propósito ou sem como:** medidor de redução de ganho (precisa de sinal acima do limiar), o parâmetro do gate que a tela não mostra (0x0044 + passo 0x3E, 42 no 1.0.3), 0x2000..0x2006 e 0x0BC4..0x0BC9, e as telas proibidas sem autorização (PHANTOM GROUP, SIGNAL, RECORD, COPY, NETWORK, LOCK, LANGUAGE, CALL/SAVE de cena).

**Implementado no painel em 2026-12-18:** aba Dinâmica com sidechain do gate e do compressor, detector PEAK/RMS e decaimento em ms (faixa ainda 2..32, a do 1.0.3 não foi medida). **Corrigido:** o solo preserva o bit 15 (fone em PRE) no servidor, no modo direto e no front; `soloLigado` olha só os bits baixos.

## Mapeamento com o app oficial (2026-12-19, quarta rodada)
Mesma captura; testes no CH16, AUX7, DIGI e CH1..CH16 (RECORD LEVEL); tudo devolvido e conferido (`m4_volta.json` × `m3_fim.json`: 0 diferenças).

**Faixas do gate e do compressor no 1.0.3** (extremos do fader do app; o painel ainda usa as faixas da 1.0.2):

| Parâmetro | 1.0.3 | Painel hoje |
|---|---|---|
| Gate limiar | 0..80 (−80..0 dB) | igual |
| Gate ataque | **0..200 ms** | 3..200 |
| Gate decaimento | **5..5000 ms** (fábrica 6) | 2..32 |
| Gate espera | 0..2000 ms | igual |
| Compressor limiar | **0..−80,0 dB** (0x8000 \| 800) | até −60 dB |
| Compressor razão | **100..4000** | 100..2025 e ∞ (6000) |
| Compressor ataque | **1..10000** (0,1..1000 ms) | 10..1000 |
| Compressor liberação | **50..50000** (5 ms..5 s) | 100..20000 |
| Compressor ganho | **1200..1400** (0..+20 dB) | 1080..1320 (−12..+12 dB) |

**RESET do gate** grava ON 1, limiar 80, **0x03E6 = 42** (parâmetro do gate que a tela não mostra; continua sem nome), ataque 3, decaimento 6, espera 0 e sidechain 0. **RESET do compressor** grava ON 1, razão 100, ataque 100, liberação 5000, limiar 0, detector 0, ganho 1200 e sidechain 0.

| Função | ID | Valores |
|---|---|---|
| Solo do AUX (escrita) | **0x0698 + (k − 1) × 0x6D** e +1 (AUX7 = 0x0926/0x0927) | o app grava os dois com 1200 ou 0 |
| Sidechain do DIGI | gate L/R = **0x2612/0x2650**, compressor = **0x262D/0x266B** (a fórmula do canal com DIGI L = 25 e R = 26) | o app grava L e R juntos |

**Telas abertas só para olhar** (VERSION, SIGNAL, PHANTOM GROUP, RECORD): o app não pede nada à mesa ao abri-las; os IDs delas só aparecem mexendo, o que exige autorização. VERSION mostra o nome AXIOS24S e o firmware `AX24S-DUONN-RD-1.0.3`.

**Continua sem mapear:** medidor de redução de ganho (precisa de sinal), o parâmetro 0x03E6 do gate, 0x2000..0x2006, 0x0BC4..0x0BC9, GEQ do insert B, e as telas que exigem autorização (SIGNAL, PHANTOM GROUP, RECORD, COPY, NETWORK, LOCK, LANGUAGE, CALL/SAVE de cena).

## Gerador de sinal e compressor do AUX (2026-12-19, com autorização para ligar o gerador)
Gerador em pink noise a −40 dB, com destino só no AUX7 (sem uso); depois desligado e tudo devolvido (`m5_volta.json` × `m4_volta.json`: 0 diferenças).

| Função | ID | Valores |
|---|---|---|
| Tipo do gerador | **0x0AD2** | 0 = nada, 2 = pink noise (white e sine: a confirmar) |
| Botão OFF do gerador | **0x0AD1** | o app grava 1 no OFF; para voltar ao estado de antes foi preciso 0x0AD1 = 0 e 0x0AD2 = 0 |
| Destinos do gerador | **0x0AD5..0x0ADE** = AUX1..AUX8, LEFT, RIGHT | 0 = desmarcado; o app grava 1200 ao marcar (estado de fábrica 1) |
| Limiter e ceiling do compressor do AUX | **base do AUX + 3** (AUX7 = 0x091D) | bit 7 (128) = limiter ligado; byte alto = ceiling em −dB (0x1F00 = −31 dB, 0 = 0 dB) |
| **Infinity da razão no 1.0.3** | razão = **4000** | o app mostra "Infinity"; na 1.0.2 era 6000. O painel agora grava 4000 para ∞ e continua aceitando 6000 |
| Medidores | IDs **0x0003..0x002F** (lidos com o pedido 0x06) | 0xB5B5 = silêncio; com o gerador no AUX7, 0x002B..0x002F foram para 0xDFDF |

**Medidor de redução de ganho (GR): não mapeado.** O gerador entra na saída do AUX depois do compressor, então o compressor não age. Para o GR é preciso som de verdade entrando num canal (por exemplo, uma música tocando pelo player de USB no DIGI), com o compressor do canal agindo.

**Faixas atualizadas no painel em 2026-12-19:** servidor aceita a união das faixas 1.0.2 e 1.0.3; os controles da aba Dinâmica (canal e DIGI) usam as faixas do 1.0.3; a curva do compressor vai até −80 dB.

## Medidor de redução de ganho (GR) mapeado com som pelo Bluetooth (2026-12-19)
Som de um celular pelo Bluetooth do player da mesa, que entra no DIGI. O app oficial, na tela do compressor ou do gate, pede só os IDs 0x0001, 0x000E, 0x001B, 0x0028 (níveis), **0x0034** e 0x0035 do canal **selecionado** (0x003A: 1..24 = CH, 25 = DIGI).

| Situação (DIGI selecionado) | 0x0034 |
|---|---|
| Sem compressão nem gate agindo | 0x0000 |
| Compressor com limiar −44,5 dB (entrada ~−20 dB, razão 1:31) | 0x0014..0x0016 |
| Gate fechado (limiar 0 dB) | 0x5400 |

**0x0034 = redução de ganho do canal selecionado: byte alto = gate, byte baixo = compressor**, em dB (o compressor deu ~20..22, o que bate com 24 dB acima do limiar × (1 − 1/31)). 0x0035 ficou fixo em 0x7F19. Para mostrar o GR de um canal o painel precisa gravar 0x003A (canal selecionado, um estado de tela da mesa) e ler 0x0034 com frequência, como faz com os medidores.

Tudo devolvido e conferido (`m6_fim.json`: só medidores com o Bluetooth tocando e 0x003A, devolvido a 0). No caminho, um arrasto ligou por engano o solo do DIGI por alguns segundos; foi desligado na hora e a leitura final confirma o estado de antes.

## Testes na mesa real (2026-12-19)
- **Gravação pelas telas novas do painel**: no CH16, o detector (RMS), o sidechain do gate (CH1), o do compressor (DIGI) e o PRE do envio para o AUX1 foram gravados pela aba Dinâmica e pela aba Envios; a leitura direta mostrou 0x0404 = 0x0040, 0x23E4 = 1, 0x23FF = 25 e 0x03EF = 0x8000. Tudo devolvido e conferido (`p1_volta.json`: 0 diferenças).
- **Dois clientes ao mesmo tempo**: painel (via sidecar) e app oficial conectados juntos. O app inverteu a fase do CH16 e o painel recebeu na hora; o painel desfez e o app recebeu. Nenhum caiu, sem código 1008/1013, leitura do painel com ~62 ms de atraso. **No 1.0.3 dois aparelhos gravando juntos funcionam** (na 1.0.2 a mesa derrubava a conexão). Mais de dois e o APK falando direto ainda não foram testados.

## Itens que exigiam autorização (2026-12-19, liberados pelo usuário)
Mapeados com o app oficial; tudo desfeito e conferido (`a1_volta.json`: 0 diferenças).

| Tela | O que o app faz | IDs e quadros |
|---|---|---|
| **LANGUAGE** | só do app (guardado no navegador); não manda nada para a mesa | — |
| **SCENE: SAVE** | quadro de **tipo 0x11** com 1 byte = número da vaga (1..12) | `80 04 11 <vaga>` + CRC |
| **SCENE: RENAME** | quadro de **tipo 0x10**: vaga (1 byte) + nome em ASCII; nome vazio apaga | `80 10 10 0B 54 45 53 54 45 20 50 41 49 4E 45 4C 34 1C 00 00 01 82 …` (o nome vem seguido de 4 bytes, data/hora ou tamanho) |
| **SCENE: EXPORT** | o app envia **62 quadros de tipo 0x5A** pedindo pedaços de 60 bytes (`80 07 5A 0B <offset 2 bytes> 3C`, offset 0, 0x3C, 0x78 …) e a mesa responde com 62 quadros de 129 bytes, mais um de 69 (`80 43 5A 0B 1E 0E 2E …`, o fim) e 42 quadros de tipo 0x5D (`80 05 5D 0B <n> CRC`, n = 0..41); o arquivo tem ~3,7 KB: nome da cena no começo e a mixagem inteira em seguida | A cena é um instantâneo da mixagem em ~3.700 bytes, lido em pedaços. Só é preciso o formato para importar/exportar cenas |
| **SCENE: CALL e IMPORT** | **não testados** (CALL troca a mixagem inteira da igreja) | |
| **RECORD: REC IN** | grade 16 trilhas × 26 origens (CH1..24, L, R); APPLY grava **0x0ADF..0x0AEE** (trilha 1..16) com o número da origem (1..24; L e R ainda a medir). Duas trilhas com a mesma origem ficam em vermelho e o APPLY não envia nada | |
| **RECORD: REC OUT** | mesma grade, destino em CH1..24; APPLY grava **0x0AEF..0x0AFE** | |
| **COPY** | **não é um comando da mesa**: o app lê o canal de origem e grava um por um os IDs do destino (74 para CH1 → CH16: **0x03E2..0x041F** da faixa do canal, mais um ID de máscara de cada DCA e grupo de mute: 0x0BCF, 0x0BD8, 0x0BE1, 0x0BEA, 0x0BF2, 0x0BF7, 0x0BFC, 0x0C01, 0x0C07, 0x0C0A, 0x0C0D, 0x0C10). Copiar um canal também o coloca nos mesmos DCAs e grupos | 0x03E2 é um ID do começo da faixa que não tinha nome (CH16 = faixa 0x03E2) |
| **PHANTOM GROUP** | colocar um canal no grupo grava a máscara: grupo 4, CH16 = **0x0C10 = 0x8000**; os botões ON ligam o 48 V e **não foram tocados** | máscaras em 0x0BF0..0x0C13 (a faixa do link, DCA, mute e phantom é a mesma tabela) |

**Cuidado que o COPY mostrou:** o app grava o canal destino por cima sem pedir confirmação. O painel já tem "Copiar ajustes" e "Copiar para vários canais" com Desfazer; isso continua valendo.

## RTA da mesa: formato calibrado com tons conhecidos (2026-12-19)
Bluetooth do PC como fonte (entra no DIGI). Tons de 6 s gerados em Python e tocados com `System.Windows.Media.MediaPlayer` (o `SoundPlayer` não abre a sessão A2DP e a mesa fica em silêncio). Liga: 0x0CD7 = 1; desliga: 0x0CD7 = 0.

| | |
|---|---|
| **Pedido (cliente → mesa)** | quadro de tipo **0x46**: **`80 05 46 00 1F` + CRC `0F85`** (o 0x1F é o número de bandas; o `0F` que antes parecia um byte de dados é o início do CRC), com o sufixo de assinatura do 1.0.3. Igual para o DIGI e para o CH16: **não leva o canal**; a mesa analisa o canal **selecionado** (0x003A), como no medidor de GR. ~20 pedidos por segundo |
| **Resposta (mesa → cliente)** | tipo **0x46**, `80 24 46 00 1F` + **31 bytes** (um por banda, de 20 Hz a 20 kHz em 1/3 de oitava) + CRC |
| **Bandas (índice 0..30)** | 20, 25, 31,5, 40, 50, 63, 80, 100, 125, 160, 200, **250 (11)**, 315, 400, 500, 630, 800, **1000 (17)**, 1250, 1600, 2000, 2500, 3150, **4000 (23)**, 5000, 6300, 8000, 10000, 12500, 16000, 20000 |
| **Escala** | **1 unidade ≈ 1 dB**: tom de 1 kHz a −20 dBFS → 48..49; −30 dBFS → 39; −40 dBFS → 29 (10 dB = ~10 unidades). 0 = silêncio. Um tom puro cai nas bandas vizinhas em ~−10, −20 e −30 dB do pico (ex.: 49, 15, 4, 1) |
| **Conferido** | 250 Hz → banda 11, 1 kHz → banda 17, 4 kHz → banda 23 (a −30 dBFS os três deram 37..39) |

**Cuidados para o painel:** o pedido precisa ser assinado como qualquer escrita; ao ligar o RTA é preciso gravar 0x003A com o canal e 0x0CD7 = 1, e ao sair gravar 0x0CD7 = 0 (e devolver 0x003A). O pedido é sempre o mesmo (`80 05 46 00 1F` + CRC).

Ao tocar no Bluetooth o app oficial pega a trava do player (0x0CE5 = 1) e a devolve ao sair (0).

## RTA da mesa implementado no painel (2026-12-19)
- **Servidor** (`mesa.py`, `protocolo.py`, `api.py`): IDs 0x0CD7 (`rta_liga`) e 0x003A (`canal_selecionado`) no mapa; `ClienteMesa.rta_pedir(canal)` grava o canal e liga o RTA, pede as 31 bandas a ~20/s e repassa cada resposta (callback `registrar_callback_rta`); `rta_parar()` desliga e **devolve o canal selecionado de antes**. Sem renovar o pedido por 5 s, desliga sozinho; perder a conexão só cancela, sem escrever. WebSocket do painel: `{"tipo":"rta_mesa","canal":c}` (liga/renova) e `{"tipo":"rta_mesa_parar"}`; resposta `{"tipo":"rta_mesa","canal":c,"bandas":[31]}` só para quem pediu, e `canal`/`bandas` nulos ao desligar. Permissão: ver o EQ do canal. Quando o último aparelho que olhava sai (ou fecha a aba), o servidor desliga o RTA.
- **Modo direto (APK)** (`mesaDireta/cliente.ts`, `quadros.ts`, `transporte.ts`): o mesmo no cliente TypeScript (`rtaPedir`, `rtaParar`, `quadroRtaPedido`, `bandasRta`).
- **Tela** (`EqCanal.tsx`, `useRtaMesa.ts`, `estado/rtaMesa.ts`): botão "RTA da mesa" no EQ do canal; renova o pedido a cada 2 s; as barras aparecem atrás da curva (escala −69..0 dBFS: valor − 69); avisa se a mesa não responde em 3 s (firmware anterior ao 1.0.3); ao sair da tela o RTA desliga e não religa sozinho.
- **Teste na mesa real**: com o tom de 1 kHz (−20 dBFS) pelo Bluetooth, o servidor devolveu pico na banda 17 = 49 (vizinhas 15 e 4), 83 respostas em 5 s; ao parar de renovar, ao fechar a aba e ao sair da tela o RTA desligou e 0x003A voltou a 0. Mesa idêntica à base no fim (`r2_fim.json`).
- **Limite**: só no EQ de canais 1..24; o DIGI (25) funciona no servidor e no cliente direto, mas ainda não tem tela de EQ com curva para mostrar as barras. O APK precisa ser recompilado para trazer isso.

## Retornos com par linkado, balance, PAN e solo (implementado em 2026-12-19)
- **Servidor** (`protocolo.py`, `api.py`): solo do AUX (`solo_a`/`solo_b`) agora é gravável (o app grava os dois juntos, 1200 = ligado, preservando o PRE do fone); 104 balances de envio (`BALANCE_F<fonte>_PAR<par>`, 0x0C1C + (fonte−1)×4 + (par−1); fonte 1..24 = CH, 25 e 26 = DIGI L/R) e 4 PANs de par (0x0C86 + par − 1), 0..200 com 100 = centro. Permissão: ter o retorno dos dois AUX do par.
- **Tela** (`Retornos.tsx`, `ControleBalance.tsx`): abas dos AUX linkados com ⇄; cartão "AUX n & m" com o PAN do par; em cada faixa de envio um balance (duplo toque centraliza; o do DIGI grava as fontes 25 e 26); botão Solo de verdade (antes era só um rótulo); caixa "Solo automático" (o solo do retorno escolhido liga sozinho, passa para o novo ao trocar e desliga ao sair da tela; fica salvo no aparelho); sem link aparece "Sem link".
- **Correção importante**: o ID do link das saídas virou uma máscara (bits 0..3 = pares de AUX, bit 4 = MAIN L&R) e o painel lia "diferente de zero" como "MAIN linkado": com um par de AUX linkado ele passaria a gravar L e R do Master juntos sem querer. Agora só conta o bit do MAIN (`estado/linkMaster.ts`).
- **Não implementado de propósito**: ligar e desligar o link pelo painel. O app oficial, ao ligar, grava ~200 valores (envios de todos os canais, o bloco inteiro do AUX da direita, máscaras de DCA e grupos); ao desligar, zera o link e devolve os balances a 100. Sem copiar esse bloco o par ficaria inconsistente. A tela mostra "Sem link" com a explicação de que o link é feito no app da mesa.
- **Teste na mesa real** (AUX7&8, sem uso): link ligado pelo app; o painel mostrou as abas com ⇄, o cartão do par e 9 faixas com balance; gravou balance do CH1 = 130 (0x0C1F), PAN = 60 (0x0C89) e o solo do AUX7 (0x0926/0x0927 = 1200), tudo conferido por leitura direta; o solo automático ligou, passou para o AUX8 e desligou ao sair. Link desfeito pelo app; mesa idêntica à base no fim (`l1_volta.json`).

## Fone e solo, tipo bell/shelf, GEQ do insert, saída do AUX e retorno no celular (implementado em 2026-12-19)
Testado na mesa real com o cadeado, fora de uso (CH16, AUX7); tudo devolvido e a varredura até 0x27FF ficou idêntica à base (`g4_fim.json` × `l1_volta.json`).

| Tela | O que grava | Observações |
|---|---|---|
| **Fone e solo** (Sistema > Mesa, só administrador) | PRE/POST = **bit 15** dos IDs de solo da fonte: CH1..24 e AUX1..8 nos dois IDs do solo, FX1 0x0B5F e 0x0B60, FX2 0x0B8C e 0x0B8D, DIGI L 0x0627 e R 0x0666, MAIN L **0x0A00** e MAIN R **0x0A6E** (o 0x0A01 e o 0x0A6D ficam 0). Modo de solo **0x2008** (0 = um por vez, 1 = vários). Limpar solo: gravar **1 em 0x2009** | PRE = antes do fader. O botão "Todas" grava em todas as fontes. O solo da fonte (1200 nos bits 0..14) é preservado |
| **Tipo bell/shelf** (EQ do canal, bandas 1 e 5) | ID do tipo da banda: banda 1 = **7 sino / 6 prateleira de graves**; banda 5 = **7 sino / 5 prateleira de agudos** | Só esses valores são aceitos (servidor e cliente direto); bandas 2..4 seguem só leitura. A curva do painel desenha a prateleira |
| **GEQ do insert** (EQ do canal, só quem tem a permissão Master) | **0x0BAE** (A) e **0x0BAF** (B) = canal onde o GEQ está (0 = livre). Ganhos: **dois por ID**, byte baixo = banda ímpar, byte alto = par; cada byte é **inteiro com sinal em décimos de dB** (120 = +12,0; 136 = −12,0; 239 = −1,7). A = 0x0BB0..0x0BB7; B = 0x0BB8..0x0BBE e **0x0BC0** (pula o 0x0BBF); a banda 15 fica no byte baixo do 8º ID | Ligar usa o GEQ livre e zera os 8 IDs dele antes de gravar o canal (como o APPLY do app); desligar grava 0 só no canal. Conferido na mesa: 0x0BB0 = (17<<8)\|0xEF e 0x0BB7 = 120 aceitos |
| **Saída do AUX** (Retornos > Compressor) | Fase **F+1** (1 normal, 0 invertida), modo **F+3**, atraso **F+5** (décimos de ms), com F = 0x068C + 0x6D × (AUX − 1). **Modo é uma palavra só**: bit 13 = subgrupo, bit 7 = limiter, bits 8..12 = ceiling em −dB (0..31) | O atraso está limitado a 100 (10,0 ms, como o canal e o MAIN): o limite real do AUX ainda não foi medido. Com o par linkado a mudança vale para os dois AUX, como o app oficial |
| **Retorno no celular** (Meu retorno) | mesmos IDs dos Retornos: balance 0x0C1C + 4 × fonte + (par − 1), PAN 0x0C86 + (par − 1), solo | Par linkado: título "AUX 1 & 2 ⇄", PAN do par, balance por instrumento e Solo. Sem link, igual ao que era |

## Teste no celular (2026-12-19): GEQ do insert, par de AUX, compressor, atraso

Resumo igual ao de `docs/O_QUE_FALTA.md`. Fatos novos para o mapa: atraso do AUX aceita até 400 (40,0 ms) e vale para os dois AUX do par (0x091F e 0x098C); o compressor do AUX linkado NÃO é espelhado (só o AUX 7 mudou; o app oficial pode espelhar, não medido); balance do par 0x0C1F aceita 200 e PAN do par 0x0C89 aceita 187; mute e solo gravam nos dois AUX (0x091C/0x0989, solo 0x0926/0x0927/0x0993/0x0994). O código já limita o atraso do AUX a 400 (commit 080db5c).
