# Plano: gerenciamento de firmware da mesa (tarefa H14)

Pedido (2026-12-05): o AX Control atualiza a mesa pelo próprio programa e muita gente usa só ele. Queremos o equivalente no nosso painel. Este documento diz o que se sabe, o que é arriscado e em que ordem fazer. **Gravar firmware pode deixar a mesa inutilizável e só temos uma mesa**; por isso o plano tem fases, e a última só começa com condições claras.

## 1. O que se sabe (fatos conferidos em 2026-12-04/05)

**Arquivos que já estão em `software-original/` (fora do git, material do fabricante):**
| Arquivo | O que é |
|---|---|
| `AX24S.26.09.03.003.SP6` (9 MB) | pacote principal de firmware (cifrado, não dá para ler) |
| `AX24S.26.08.31.003.SP1` (300 KB) | pacote do controle de áudio; sem ele a mesa fica sem som |
| `DFUTool.exe` v1.0.25.0901 | programa do fabricante que envia os pacotes à mesa |
| `AX24S.26.09.03.003.APP.exe` | app de PC da versão nova (o antigo `25.09.12.001` pede senha depois da atualização) |
| `AXIOS24S-UsbAudio.exe` | driver de áudio USB, MeibaisiUsbAudio 5.68.0 (maio de 2024) |

**Nome do arquivo:** `AX24S.AA.MM.DD.BBB.TIPO` = modelo `AX24S`, data `26.09.03`, build `003`, tipo `SP1`, `SP6` ou `APP`.

**Procedimento oficial (da página de suporte, em texto):** notebook com Wi-Fi e Windows 10 ou 11; descompactar com WinRAR (não com o do Windows); entrar no Wi-Fi da mesa (`AXIOS24S`, sem internet); enviar **primeiro o SP6 e depois o SP1**; se o SP1 não for aceito, fechar o DFUTool, abrir de novo e reenviar o SP1; usar o app novo depois. Avisos da página: a versão de fábrica **S não é compatível com a versão E** (a nossa é a S); o app antigo não é totalmente compatível com a versão nova.

**Origem dos arquivos:** a página que você indicou (`suporteduonnbrasil.com`) é um site Wix com créditos a "Midimovie, Fernando Costa" e "autorizado pela Dylan Group", não o domínio oficial `duonn.com.br`. Os downloads são links do Google Drive, **sem nome de arquivo, versão nem data** (só aparece "VERSION B017" no Liveband 16). Ou seja: não existe lista oficial de versões legível por programa.

**Como o AX Control faz:** o executável dele (um app Tauri em `%LOCALAPPDATA%\AX Control`) tem dentro o endereço `axcontrol.com.br/firmware/indice.json`, além de um atualizador do próprio app e de uma validação de licença. Ou seja, **ele lê o índice de firmware do servidor dele**, e não direto do site da Duonn. **Hipótese do usuário (2026-12-05), coerente com isso:** o AX Control baixa os arquivos do Drive e **guarda uma cópia no servidor dele**, para servir aos clientes sem depender dos links do Google. Não confirmado (não olhamos o tráfego dele). Se for isso, ele resolve dois problemas que nós temos: link do Drive que quebra e falta de lista de versões. O custo é virar redistribuidor do firmware, o que exige autorização (ver seção 4). Não vamos usar esse servidor (é infraestrutura de outra empresa, ligada à licença paga deles, e não temos autorização).

## 2. Princípios de segurança (valem para todas as fases)
1. **Só administrador**, com PIN e confirmação digitada ("ATUALIZAR"), nunca um clique só.
2. **Nada de atualização silenciosa.** O painel nunca baixa nem grava firmware por conta própria.
3. **Conferir o arquivo antes**: modelo (`AX24S`; recusar `E`, 12, 16, 20, 32), tipo, tamanho e **SHA-256** contra o catálogo nosso. Hash desconhecido = aviso grande e confirmação extra.
4. **Backup antes**: o assistente exige o backup do painel (H3) e a exportação das cenas.
5. **Nunca durante o culto**: o assistente pergunta "tem culto agora?"; PC na tomada, sem hibernar, Wi-Fi estável.
6. **Firmware do fabricante não vai para o git** (repositório público). Só vão `catalogo.json` com nome, hash, tamanho e notas.
7. Tudo registrado em log (data, arquivo, hash, resultado).

## 3. Fases

### Fase 0 — Descobrir (sem escrever nada na mesa) · P
1. **Qual firmware a mesa tem hoje?** Procurar no app web da mesa (`AXIOS24S.html`), no protocolo mapeado (`PROTOCOLO.md`) e no "Sobre" do app 26.09.03. Se a mesa informar a versão por WebSocket, ler e mostrar no painel.
2. **Medir o impacto no nosso protocolo**: abrir o app novo em modo só leitura e comparar com o que mapeamos no `25.09.12`. Resultado vai para o `PROTOCOLO.md` (IDs que mudaram, parâmetros novos, talvez o GR do compressor, tarefa F10).
3. **Entender o DFUTool**: ver como ele fala com a mesa (porta, formato) **apenas observando a rede** (captura passiva de pacotes durante uma atualização feita por ele). Sem isso a Fase 3 é impossível.
4. Perguntar à Duonn/Dylan Group pelo procedimento de recuperação ("e se der errado") e se há firmware oficial com versão e data.
**Pronto quando:** sabemos a versão atual da mesa e se o firmware novo muda o protocolo.

### Fase 1 — Gerenciador e assistente guiado (o que entregamos primeiro) · M
Tela **Sistema → Firmware** (PC, só administrador). Faz tudo menos gravar:
- **Versão da mesa** (da Fase 0) e **versão disponível** (do catálogo).
- **Biblioteca local** de arquivos de firmware: importar (arrastar o arquivo), ler o nome, calcular SHA-256, classificar (SP6, SP1, APP, driver) e conferir modelo. Guardada em pasta própria (`painel/firmware/`, no `.gitignore`).
- **Catálogo** `painel/servidor/firmware_catalogo.json` mantido por nós: conjuntos conhecidos (ex.: `26.09.03.003` = SP6 + SP1 + APP), hashes, ordem (SP6, depois SP1), compatibilidade com o nosso `PROTOCOLO.md`, e o selo **"testado na nossa mesa em AAAA-MM-DD"** só depois do teste real.
- **Assistente passo a passo** (lista de conferência que só avança marcando cada item): 1) backup do painel e cenas; 2) PC na tomada e sem culto; 3) fechar o painel e o app original (a mesa aceita um controle por vez); 4) conectar o notebook ao Wi-Fi da mesa; 5) abrir o DFUTool (botão que abre a pasta/programa); 6) enviar SP6; 7) enviar SP1; 8) esperar a mesa reiniciar; 9) reconectar o painel; 10) **teste pós-atualização** automático e só de leitura (conecta, lê a versão, confere alguns IDs conhecidos, faders e mutes batem com o esperado).
- **Cartão de drivers:** detecta se o MeibaisiUsbAudio está instalado (consulta somente leitura) e abre o instalador (destrava o H12).
- **"Verificar atualizações":** abre a página de suporte no navegador e mostra o que temos na biblioteca. Opcional: o servidor guarda um resumo (hash) da página e avisa "a página mudou" para o administrador olhar. Sem baixar nada.
- **Baixar pelo painel:** só com clique explícito, mostrando origem, nome, tamanho e pedindo confirmação; arquivo vai para a biblioteca e **fica bloqueado até o hash ser conferido**. Links do Google Drive pedem uma confirmação própria e quebram com facilidade: manter como conveniência, não como caminho principal (o caminho principal é importar o arquivo baixado no navegador).
**Servidor (`servidor/firmware.py`):** `GET /api/firmware/estado`, `GET /api/firmware/biblioteca`, `POST /api/firmware/importar`, `POST /api/firmware/verificar`, `GET /api/firmware/drivers`. Nenhuma rota grava na mesa.
**Testes:** nome inválido recusado; modelo errado (E, 16, 12…) bloqueado; hash errado alerta; sem ser administrador dá 403; assistente não avança sem marcar; simulador devolve versão fixa.
**Pronto quando:** do zero, o administrador importa os 3 arquivos, o painel os reconhece e o assistente mostra os passos certos.

### Fase 2 — Atualização dentro do painel (o equivalente ao AX Control) · G, **bloqueada**
Só começa se **todas** as condições forem verdadeiras:
- A Fase 0 entendeu o protocolo do DFUTool (ou a Duonn forneceu a documentação).
- Existe forma de recuperação documentada (modo DFU/bootloader) e, de preferência, **uma segunda mesa ou o aval do fabricante** para testar. Não vamos testar a primeira gravação na única mesa da igreja.
- A Fase 1 foi usada com sucesso em pelo menos uma atualização real.
**Plano técnico, se liberado:** módulo `servidor/dfu.py` (assíncrono, processo separado) que envia SP6 e depois SP1 na mesma ordem do DFUTool, com barra de progresso, verificação de cada bloco, tempo limite, relato de erro em português e **sem nunca interromper no meio**; reenvio do SP1 automático como a página manda. Testado primeiro contra um **simulador de DFU** nosso (como o simulador da mesa), depois na mesa real com o plano de recuperação à mão. Aviso de que a gravação pode ficar suspensa se o PC dormir (travar suspensão enquanto grava).
**Não vale** para o app de celular sem PC (modo direto): firmware só pelo PC.

## 4. Riscos e decisões suas
- **Brick:** se a gravação falhar no meio, a mesa pode não voltar. Mitigação: Fase 1 não grava; Fase 2 só com recuperação documentada.
- **Compatibilidade do nosso protocolo:** firmware novo pode mudar IDs. Por isso a Fase 0 vem antes e o catálogo só marca "compatível" depois do teste.
- **Fonte dos arquivos:** site de terceiros e Google Drive. Pedir à Duonn um canal oficial; até lá, o hash do catálogo é a nossa garantia de que o arquivo é o mesmo que testamos.
- **Direitos / espelho próprio:** por padrão **não hospedamos nem redistribuímos o firmware**; cada igreja importa o arquivo que baixou (Fase 1). Hospedar uma cópia como o AX Control (provável) só com **autorização escrita da Duonn ou de quem publica os arquivos** (Midimovie/Dylan Group). Com autorização, o caminho é: servidor simples e estático com `indice.json` (nome, versão, data, tamanho, SHA-256, notas) e os arquivos, o painel baixa só com clique do administrador e confere o hash do catálogo embutido no programa (não só o do índice, para um servidor invadido não distribuir firmware trocado). Sem autorização, publicamos só o catálogo de hashes, sem os arquivos.
- **Concorrente:** não usar o `indice.json` do AX Control nem o servidor de licença deles.

## 5. Ordem e esforço
Fase 0 (P, depende da mesa para a versão e do app novo) → Fase 1 (M, no front e servidor, sem mesa) → Fase 2 (G, bloqueada). Acompanhamento em `docs/O_QUE_FALTA.md`, seção H, item H14.
