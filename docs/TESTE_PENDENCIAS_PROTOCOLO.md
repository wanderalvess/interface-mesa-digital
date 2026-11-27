# Teste guiado na mesa: o que ainda falta descobrir do protocolo

Preparado em 2026-11-27. Tempo total: **cerca de 40 minutos**. Pode parar a qualquer hora (Ctrl+C) e continuar outro dia: o que foi feito fica gravado.

**Por que fazer:** o painel novo ainda adivinha algumas coisas. A mais importante é o **atraso da saída**, que serve para alinhar as caixas de apoio do fundo da igreja. Também falta saber qual valor do botão ON/OFF do DCA significa "ligado": o painel novo hoje supõe que é 1.

Nada aqui altera a mesa sozinho: **você** mexe no app original e o script só **lê** o que mudou. Depois de cada passo ele pede para você desfazer.

## Antes de começar (segurança)
- **Amplificadores DESLIGADOS** (ou volume no mínimo). Nada ligado no **canal 24**.
- Mesa ligada e cabo de rede no PC (mesa em `192.168.1.1`).
- **Feche o painel** (a janela do `INICIAR_PAINEL.bat` ou o `.exe`). Ele e o app original não podem escrever na mesa ao mesmo tempo.
- Abra o **app original** (no PC ou no celular). É nele que você faz as mudanças.
- Abra o PowerShell na pasta do projeto (`D:\Projeto\interface-mesa-digital`).

Se quiser, me avise antes de começar: eu consigo ler o terminal e acompanhar com você.

## Parte 1: controles (cerca de 30 min)
Rode um bloco de cada vez. Em cada passo o script mostra **o que fazer no app**. Faça, aperte Enter, e:
- se ele pedir **"O que a TELA do app mostra agora?"**, digite exatamente o que aparece (ex.: `OFF`, `+12 dB`, `50.0 ms`);
- depois ele pede para **desfazer**: volte o controle como estava e aperte Enter.

Teclas: `p` pula o passo (por exemplo, quando o controle não existe no app), `s` sai.

**1a. Saída MAIN: atraso e compressor (7 passos)**
```powershell
painel\.venv\Scripts\python.exe ferramentas\confirmar_guiado.py 192.168.1.1 --grupo saida
```

**1b. Gate do canal 24 (5 passos)**
```powershell
painel\.venv\Scripts\python.exe ferramentas\confirmar_guiado.py 192.168.1.1 --grupo gate
```

**1c. GEQ da saída (3 passos)**
```powershell
painel\.venv\Scripts\python.exe ferramentas\confirmar_guiado.py 192.168.1.1 --grupo geq
```

**1d. Polaridades: DCA ON/OFF e Hi-Z do canal 2 (2 passos)**
```powershell
painel\.venv\Scripts\python.exe ferramentas\confirmar_guiado.py 192.168.1.1 --grupo polaridade
```

Se aparecer **"Nada mudou"**, a mudança não chegou à mesa: confira se mexeu no controle certo e repita (ou `p` para pular). Se aparecer **"Mudaram N IDs de uma vez"**, provavelmente mexeu em mais de uma coisa: desfaça e repita só a pedida.

No fim, confira no app que ficou tudo como antes: atraso da saída em 0, compressor da saída como estava, GEQ reto e DCA 1 como estava.

## Parte 2: medidores (cerca de 15 min)
Objetivo: ligar o número que a mesa manda ao **dB que o medidor do app mostra**, inclusive nos níveis altos (hoje só está confirmado até cerca de −11 dB), e descobrir qual lado do DIGI é o esquerdo.

Preparação: um celular tocando um **tom contínuo** (app "gerador de tom", 1 kHz) ou uma música, ligado por cabo num canal de **1 a 8** (por exemplo, o canal 8). Amplificadores continuam desligados: o medidor funciona sem som nas caixas.

```powershell
painel\.venv\Scripts\python.exe ferramentas\medidores.py 192.168.1.1 600
```
O script fica gravando por até 10 minutos. **Antes de cada situação, digite um rótulo e aperte Enter**, descrevendo o que o **medidor do app** mostra. Por exemplo:
1. `silencio` (nada tocando)
2. `ch8 ganho 0 app mostra -30` (tom tocando, ganho do canal 8 em 0 dB; escreva o número que o medidor do app indicar)
3. `ch8 ganho 10 app mostra -20`
4. `ch8 ganho 20 app mostra -10`
5. `ch8 ganho 30 app mostra 0`, e assim até acender o **clip** (escreva `clip`)
6. Volte o ganho do canal 8 para onde estava.
7. **DIGI esquerdo/direito**: pelo **Bluetooth** da mesa, toque um vídeo de "teste de som esquerdo e direito". Digite `digi so esquerdo` quando só o lado esquerdo tocar e `digi so direito` quando só o direito tocar.
8. `silencio` de novo e Ctrl+C para terminar.

Espere uns 5 segundos em cada situação antes de digitar o próximo rótulo.

## O que me mandar
Ao terminar, é só me avisar "terminei o teste da mesa". Eu leio estes dois arquivos e atualizo o `PROTOCOLO.md` e o painel:
- `ferramentas\confirmacoes.json` (Parte 1)
- `dados\medidores.log` (Parte 2)

## O que cada resultado resolve
| Bloco | O que descobre | Onde é usado |
|---|---|---|
| saida | unidade e máximo do atraso da saída (ID já conhecido `0x09F9`); confirma os IDs de threshold, attack, release e ganho do compressor da saída (o ON `0x09FA` e o ratio `0x09FB` já foram capturados; os outros são deduzidos e ficam só leitura no painel) | alinhar as caixas de apoio; compressor da saída no painel |
| gate | faixa real do threshold (`0x0043`, hoje suposto 0..80) e IDs de attack/hold/release | tela do canal (F5.3) |
| geq | valor da mesa para +12 dB, −12 dB e −6 dB (o centro é 500 = 0 dB; a faixa 380..620 é suposta) | GEQ da saída (F5.4) |
| polaridade | qual valor do DCA é ON; Hi-Z existe no canal 2? (o LINK L&R já foi confirmado) | tela de Grupos (hoje supõe 1 = ligado), canal |
| medidores | byte → dB até o clip; ordem L/R do DIGI | medidores do mixer (F5.1) |
