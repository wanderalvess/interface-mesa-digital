# Roteiro guiado: a mesa como placa de som USB (cerca de 15 minutos)

Objetivo: descobrir se o PC (e depois o tablet ou celular) reconhece a mesa pela porta **USB tipo B** como placa de som, para:
1. **Gravar** o som da mesa no computador (Master, ou canais separados).
2. **Mandar áudio do PC para a mesa** (música, pads) e fazê-lo sair nos Masters e nos auxiliares.

Faça à noite ou com a igreja vazia. **Amplificadores desligados** e fader Master baixo. Anote tudo na tabela do fim; não precisa dar certo para ser útil.

## Antes
- Cabo USB tipo A-B (o de impressora), do PC até a porta USB tipo B traseira da mesa (a mesma do manual: "interface de áudio com o computador").
- Programa de gravação instalado no PC: Audacity (gratuito) serve.
- Painel e app original fechados (a mesa aceita um controle por vez).

## Parte A: o PC enxerga a mesa?
1. Ligue a mesa e conecte o cabo USB ao PC.
2. No Windows: Configurações → Sistema → Som. Veja se surgiu um dispositivo novo em **Saída** e em **Entrada** (nome parecido com AXIOS, USB Audio ou Meibaisi).
3. Se aparecer um aviso de "instalando driver" ou nada aparecer, espere 1 minuto e veja o Gerenciador de Dispositivos (clique direito no Menu Iniciar). Anote se há item com triângulo amarelo.
4. Anote: **o nome exato**, quantos canais de entrada e de saída o Windows mostra (Propriedades do dispositivo → Avançado).

Se nada aparecer: pare aqui, anote "não reconhece" e o que apareceu no Gerenciador de Dispositivos. O driver (Meibaisi/ASIO, item 9 da lista) é o próximo passo.

## Parte B: gravar o som da mesa no PC
1. Toque uma música pelo **Bluetooth** da mesa (canal DIGI) com o fader DIGI e o Master em nível baixo.
2. No Audacity: Editar → Preferências → Dispositivos. Em **Gravação**, escolha o dispositivo da mesa. Em **Canais**, escolha 2 (estéreo).
3. Grave 10 segundos.
4. Ouça no próprio PC (fone, não pela mesa). Anote: **ouviu a música? Está em estéreo? Nível bom ou muito baixo/alto?**
5. Se o Audacity listar mais de 2 canais de gravação, teste 2 ou 3 canais ligados e veja qual deles tem o quê (Master? canais? retornos?).

## Parte C: mandar áudio do PC para a mesa
1. No PC, escolha a mesa como **saída** de som (Configurações → Som → Saída).
2. Na mesa, num canal livre, escolha a fonte **Retorno USB (REC PLAY)** (no painel: Canal → aba Entrada). Deixe o fader em −∞ e suba aos poucos.
3. Toque uma música no PC. Veja se o medidor do canal se mexe.
4. Suba o fader do canal e confira se o som sai nos **Masters**.
5. Aba Envios do mesmo canal: suba um **AUX** e confira se sai no retorno. Anote.
6. Pad: toque um pad longo (por exemplo, no YouTube ou num arquivo) e veja se mantém estável por 2 minutos sem cortes.

## Parte D (opcional): tablet ou celular
- Cabo USB-C/OTG do aparelho até a porta USB tipo B da mesa. Android costuma reconhecer placas de som USB; veja se o som do aparelho passa a sair pela mesa e se um app de gravação enxerga a mesa como entrada.
- iPhone e iPad pedem adaptador próprio e não serão testados aqui.

## O que anotar

| Item | Resultado |
|---|---|
| PC reconhece a mesa como placa de som? Nome exato | |
| Canais de entrada e saída que o Windows mostra | |
| Precisou instalar driver? Qual? | |
| Gravou música do Bluetooth em estéreo? Nível | |
| Mais de 2 canais de gravação? O que tem em cada um | |
| Música do PC chegou ao canal (Retorno USB)? | |
| Saiu nos Masters? Nos AUX? | |
| Pad de 2 minutos sem cortes? | |
| Tablet ou celular reconheceu? | |

Com isso dá para decidir o que o app pode oferecer: gravar pelo PC, tocar pads do PC para a mesa, ou apenas comandar a gravação do pendrive (o que já funciona).
