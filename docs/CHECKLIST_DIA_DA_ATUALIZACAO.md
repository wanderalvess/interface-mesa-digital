# Checklist do dia da atualização da mesa (AX24S DUONN-RD 1.0.3)

Para quem vai à igreja. Marque cada item. **Se algum passo marcado "PARE" der errado, não siga: fale com o suporte.**
Contexto e o que já sabemos do pacote: [`ANALISE_UI_NOVA_2027.md`](ANALISE_UI_NOVA_2027.md).

**Quando:** meio da semana, **sem culto por perto** (pelo menos 2 dias de folga para consertar algo). Reserve ~2 horas.
**Quem:** duas pessoas, uma ao lado da mesa e outra no PC.
**Regra de ouro:** uma conexão só com a mesa de cada vez. Amplificadores **desligados** durante tudo.

---

## 1. Dias antes (de casa)
- [ ] **Perguntar ao suporte** (WhatsApp 11 97393-4690), mandando foto da frente da mesa e do número de série:
  - [ ] O arquivo `AX24S DUONN-RD 1.0.3` é o certo para a **Linha S, modelo AXIOS 24S**?
  - [ ] O passo a passo exato (o site só tem vídeo). Precisa de roteador ou de 2 cabos? (o site só diz isso do Axios 32)
  - [ ] **Dá para voltar à versão atual** (26.09.03.003) se algo der errado? Como? O `DFUTool.exe` antigo serve?
  - [ ] Wi-Fi da própria mesa precisa ficar **desligado** durante a atualização? (o site manda desligar)
  - [ ] O que acontece com as cenas e os ajustes guardados na mesa?
- [ ] Conferir que a pasta `software-original/atualização AXIOS 24 S` (firmware atual) e `software-original/atualizacao-AX24S-DUONN-RD-1.0.3` (novo; a 1.0.2 fica guardada, mas **não usar**) estão no PC **e numa cópia fora dele** (pen drive ou nuvem **privada**). Firmware **nunca** vai para o GitHub.
- [ ] Ter o PC da igreja carregado/ligado na tomada, com cabo de rede para a mesa (mesa `192.168.1.1`, PC `192.168.1.50`).
- [ ] Avisar a equipe que a mesa ficará fora do ar nesse dia.

## 2. No local, antes de mexer (só leitura)
- [ ] **Amplificadores desligados.**
- [ ] Fechar o painel e o app original em **todos** os aparelhos (celulares, tablets). A mesa só aceita um controle.
- [x] Versão na tela da mesa (SYSTEM > VERSION), anotada em 16/12/2026: **`AX24S .25.09.12.001`**, nome do aparelho `AXIOS24S`.
- [ ] **Anotar** (foto serve): frente da mesa; número de série.
- Atenção: o firmware antigo guardado em `software-original/atualização AXIOS 24 S` é `26.08.31.003` (SP1) e `26.09.03.003` (SP6), **mais novo** que o da mesa (`25.09.12.001`). Ou seja, a mesa não está nem nesse. Peça ao suporte qual é o passo certo a partir do `25.09.12.001` até o `DUONN-RD 1.0.3`.
- [ ] **Exportar as cenas** da mesa/painel (o app novo marca cenas com `"duonn_rd":1` e pode não aceitar as antigas). Guardar o arquivo fora do PC também.
- [ ] No painel: **Configurações guardadas > exportar** (cópia do que o painel lê da mesa) e o backup do painel (Sistema > Backup).
- [ ] Anotar à mão os nomes dos canais e a cena em uso, se não estiverem exportados.
- [ ] Fechar tudo de novo e rodar **`ANTES_DE_ATUALIZAR.bat`** (duplo clique, pasta do projeto).
  - [ ] Terminou sem erro e mostrou "Guardado em …\atualizacoes\antes_…".
  - **PARE** se a varredura falhar: alguém ainda está conectado. Feche e repita.
- [ ] Conferir que a pasta `antes_…` tem `pagina-da-mesa.html`, `resumo.json` e a varredura em `ferramentas/varreduras/`.

## 3. A atualização (seguir o procedimento do suporte)
- [ ] Rever o vídeo/instruções do suporte **antes** de começar.
- [ ] Desligar o Wi-Fi da própria mesa, se o suporte confirmou.
- [ ] Notebook/PC na tomada, **sem suspender** (desligar descanso de tela e suspensão).
- [ ] Abrir **só** o `Duonn Firmware Updater.exe` da pasta nova. Escolher o pacote `AX24S-DUONN-RD-1.0.3` (`.SP1` e `.SP6`).
  - **PARE** se o programa disser que o modelo não confere ou que o pacote mistura modelos. Não force.
- [ ] Não mexer em nada, não fechar o programa, não desligar a mesa nem soltar cabo **até acabar**.
- [ ] Ao terminar, reiniciar a mesa como o suporte mandou e esperar ela subir por completo.
- **Se travar no meio ou a mesa não ligar:** não desligar e religar sem parar para pensar. Fotografar a tela do programa e da mesa e falar com o suporte. Se disserem que dá, a volta usa o firmware atual guardado.

## 4. Logo depois (ainda só leitura)
- [ ] Conferir a versão na tela da mesa (SYSTEM > VERSION) e anotar.
- [ ] Abrir o app original/novo no navegador (`http://192.168.1.1`) e ver se carrega. Anotar o título da aba.
- [ ] Fechar tudo e rodar **`DEPOIS_DE_ATUALIZAR.bat`**. Ler o relatório (aparece no fim e fica em `…\atualizacoes\depois_…\relatorio.md`).
  - **SEGURO**: segue para o passo 5.
  - **CONFERIR**: leia os avisos. Se disser que valores mudaram (a atualização pode ter restaurado a fábrica), reconfira ganhos, nomes e roteamento. Siga com cuidado.
  - **NÃO ESCREVA**: **PARE**. Use só o app da Duonn e me mande a pasta `depois_…` para eu analisar. O painel já avisa sozinho ("Só olhando") se a mesa responder como outro modelo.
- [ ] Abrir o painel (só olhar): a faixa **"Só olhando"** não deve aparecer. Se aparecer, **não** toque em "Liberar mesmo assim".
- [ ] Conferir se os nomes dos canais, faders e mutes mostrados no painel batem com a mesa.

## 5. Testes guiados (escrevendo, com cuidado)
Só se o veredito foi SEGURO ou CONFERIR resolvido. **Amplificadores desligados. Usar o CH24. 48 V só em canal mutado.**
- [ ] Mexer o fader do CH24 pelo painel e ver na mesa e no app novo. Voltar ao lugar.
- [ ] Mute do CH24 liga e desliga (lembrando: valor 0 = mutado).
- [ ] Solo do CH24 e botão **Limpar solo**.
- [ ] Um envio AUX do CH24 e o fader do AUX 1.
- [ ] Carregar uma cena de teste (faders sobem em 3 s) e voltar.
- [ ] **Roteamento** (Sistema > Mesa > Roteamento): só olhar e conferir que mostra "como veio de fábrica"; depois o teste do roteiro em `ANALISE_UI_NOVA_2027.md`.
- [ ] Teste de **dois aparelhos ao mesmo tempo**: com o painel conectado, abrir o app novo/original em outro aparelho. Anotar se a mesa derruba, e o que o painel mostra ("Mesa ocupada por outro aparelho"?). Não repetir várias vezes.
- [ ] Anotar o que o app novo mostra como **disponível** na 24S: GEQ Insert, Phantom group, SIGNAL, RECORD, SOLO MODE, COPY, MUTE GROUP. Isso define o que mapeamos depois.

## 6. Fechamento
- [ ] Religar o Wi-Fi da mesa, se foi desligado.
- [ ] Guardar a pasta `antes_…` e `depois_…` e as fotos. Me mandar o `relatorio.md` e as anotações.
- [ ] **Só ligar os amplificadores** depois de testar o som com a mesa em volume baixo e alguém na frente das caixas.
- [ ] Antes do próximo culto: rodar o roteiro [`ROTEIRO_ANTES_DO_CULTO.md`](ROTEIRO_ANTES_DO_CULTO.md) inteiro.
- [ ] Combinar com a equipe: se algo estranho aparecer, voltar a operar pelo app original da mesa.

---

### Se der errado: resumo
| Situação | O que fazer |
|---|---|
| Atualizador diz que o modelo não confere | Parar. Não forçar. Suporte. |
| Travou no meio | Não mexer. Fotografar. Suporte. |
| Mesa não sobe | Fotografar. Suporte. Voltar com o firmware atual guardado, **só** com orientação deles. |
| Painel mostra "Só olhando" | A mesa respondeu como outro modelo. Não liberar. Falar comigo. |
| Valores diferentes depois | Pode ser restauração de fábrica: conferir ganhos, nomes, roteamento, cenas. |
| Qualquer dúvida | Operar pelo app original e deixar o painel de lado até conferir. |
