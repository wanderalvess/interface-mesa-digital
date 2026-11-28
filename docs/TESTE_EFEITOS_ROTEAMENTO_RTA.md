# Teste guiado na mesa, parte 2: efeitos, TAP TEMPO, cenas da mesa, RTA e roteamento

Preparado em 2026-11-27. Serve para descobrir como a mesa guarda o que o AX Control (app pago concorrente) já controla e o nosso painel ainda não: **efeitos (FX), TAP TEMPO, cenas gravadas na própria mesa, analisador de espectro (RTA) e roteamento (INPUT/OUTPUT/USB)**.

Faça o `docs/TESTE_PENDENCIAS_PROTOCOLO.md` primeiro (é mais importante: atraso da saída). Este aqui pode ficar para outro dia. **Pode parar a qualquer hora** (Ctrl+C); o que foi feito fica gravado.

## O que já descobri sem mexer na mesa
Olhando as fotos que já tinham sido salvas (`ferramentas/varreduras/base.json`), achei quatro tabelas "em identidade" (1, 2, 3, 4…). Elas têm exatamente o tamanho das telas de roteamento do app:

| Onde na mesa | Faixa de IDs | Tamanho | Parece ser |
|---|---|---|---|
| `0x0B2F` a `0x0B48` | 26 | 24 canais + DIGI L e R | **SYSTEM > INPUT** (de onde cada canal tira o sinal) |
| `0x0B49` a `0x0B52` | 10 | AUX 1 a 8 + MAIN L e R | **SYSTEM > OUTPUT** (para onde vai cada saída) |
| `0x0ADF` a `0x0AEE` | 16 | 16 | placa de som USB, **entrada** (provável) |
| `0x0AEF` a `0x0AFE` | 16 | 16 | placa de som USB, **saída** (provável) |

Isso é **hipótese**, não está confirmado e nada disso entrou no painel. Para confirmar é preciso mudar uma linha na mesa (parte 5 abaixo).

## Antes de começar (segurança)
- **Amplificadores DESLIGADOS** e **nada ligado nas entradas** da mesa (nem microfone, nem cabo).
- **Feche o painel** (a janela do `INICIAR_PAINEL.bat` ou o `.exe`): a mesa aceita um controle por vez.
- Use o **app original** (no PC ou no celular) para fazer as mudanças. O script só **lê**.
- Abra o PowerShell na pasta do projeto (`D:\Projeto\interface-mesa-digital`).
- Este roteiro não sabe exatamente como é a tela de efeitos do seu app. Se a tela for diferente do descrito, **pule o passo com `p`** e escreva num papel o que você viu (nomes dos efeitos e dos parâmetros): isso já ajuda.

## Parte 1: efeitos (FX 1 e FX 2): cerca de 15 minutos
```powershell
painel\.venv\Scripts\python.exe ferramentas\confirmar_guiado.py 192.168.1.1 --grupo efeitos
```
São 5 passos: trocar o tipo do efeito, mexer no primeiro e no segundo parâmetro, levar o primeiro ao máximo, e mexer no primeiro parâmetro do FX 2. Em cada um o script mostra o que fazer, você faz no app e aperta Enter; depois ele pede para você **desfazer** e conferir que voltou.

Quando ele perguntar **"O que a TELA do app mostra agora?"**, escreva o nome e o valor como aparecem (ex.: `Tipo: Delay` ou `Decay 2,5 s`).

## Parte 2: TAP TEMPO: cerca de 5 minutos
Só faz sentido se algum dos efeitos for um **delay (eco)**.
```powershell
painel\.venv\Scripts\python.exe ferramentas\confirmar_guiado.py 192.168.1.1 --grupo tap
```
São 2 passos: pôr o tempo do delay em 500 ms e depois bater o TAP TEMPO duas vezes, com cerca de 1 segundo entre elas. Anote o tempo que a tela mostrou.

## Parte 3: cenas da própria mesa (só olhar): cerca de 5 minutos
**Não carregue, não salve e não apague nenhuma cena.** Salvar apaga a cena que estava naquele lugar; carregar muda a mesa inteira. Aqui só vamos **ouvir o que a mesa envia ao abrir a lista de cenas**.

```powershell
python ferramentas\captura_ws.py 192.168.1.1 90 --ka
```
Durante os 90 segundos, **digite um rótulo e Enter antes de cada ação**:
1. `vou abrir o menu SCENE` (e abra o menu SCENE no app)
2. `rolando a lista de cenas` (role a lista para cima e para baixo; pode tocar numa cena **só para selecioná-la**, sem confirmar)
3. `fechei o menu SCENE`

O resultado fica em `dados\captura_ws.log`.

## Parte 4: RTA (analisador de espectro): cerca de 5 minutos
Só se o seu app tiver a tela RTA (as versões "S" têm). Também só olhar.
```powershell
python ferramentas\captura_ws.py 192.168.1.1 60 --ka
```
Rótulos: `abri a tela RTA`, `RTA aberto, sem som` (espere uns 10 s), `fechei a tela RTA`. Se puder, toque um som no Bluetooth da mesa por 10 s no meio (`RTA com música`).

O resultado fica em `dados\captura_ws.log` (se fizer a parte 3 antes, **renomeie o arquivo** para não perder).

## Parte 5 (opcional, com risco): confirmar o roteamento
**Só faça se tudo o resto já estiver feito e a mesa estiver sem nada ligado.** Mudar o roteamento muda de onde um canal tira o sinal; o painel não consegue desfazer isso (só o app original, escolhendo de volta o número que estava, ou o RESET, que apaga ajustes).

Para o script nem começar sem você querer, ele pede para digitar a palavra `SIM`:
```powershell
painel\.venv\Scripts\python.exe ferramentas\confirmar_guiado.py 192.168.1.1 --grupo roteamento
```
São 2 passos: mudar **uma** linha do INPUT (a do CH24) e **uma** do OUTPUT (a do AUX8), e **desfazer na hora**, escolhendo de volta o número que estava. Anote qual era e qual ficou. O script confere se voltou ao que era.

Se alguma coisa ficar fora do lugar e você não souber voltar: **pare, não aperte RESET**, e me chame.

## O que me mandar
Ao terminar, é só dizer "terminei a parte 2 do teste da mesa". Eu leio:
- `ferramentas\confirmacoes.json` (partes 1, 2 e 5)
- `dados\captura_ws.log` (partes 3 e 4)
- e o que você anotou no papel, se pulou algum passo.

## Para que serve cada resultado
| Parte | Se der certo, o painel ganha |
|---|---|
| 1 e 2 | tela de efeitos (tipo e parâmetros) e TAP TEMPO |
| 3 | ver e carregar as 12 cenas gravadas na própria mesa (hoje o painel só tem as cenas dele) |
| 4 | analisador de espectro da própria mesa, sem precisar do microfone de medição no PC |
| 5 | tela de roteamento (INPUT, OUTPUT, placa USB) |
