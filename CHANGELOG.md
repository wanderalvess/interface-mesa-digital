# Histórico de versões

## 1.3.0 - 2026-11-15

- test: ignora mensagens de medidores nos testes de WebSocket
- feat: tela de abertura animada na janela nativa
- fix: espera o servidor subir antes de abrir a janela e registra erros
- fix: abre no navegador quando a janela nativa (pywebview/pythonnet) falha

## 1.2.0 - 2026-11-15

- fix(ui): tornar Studio Forge o tema padrao e adicionar ao seletor de temas
- feat(ui): estender acabamento Studio Forge a todas as telas, modais e subsecoes
- feat(ui): implementar redesign industrial Studio Forge na aplicacao

## 1.1.5 - 2026-11-14

- Tela de canal do DIGI (botao DIGI na barra e clique no Mixer): volume, mute, pan, atraso e fase; barra com os 24 canais; IDs do DIGI confirmados no app original

## 1.1.4 - 2026-11-14

### Equalizador da saída

- **"Zerar ganhos" pede confirmação**: antes zerava as 7 bandas com um toque só. Agora aparece "Zerar ganhos do EQ?" com aviso para abaixar o volume.
- **Bypass e ganho valem para L e R**: o painel agora manda o comando para os dois lados da saída principal, com o LINK L&R ligado ou não.
- **Textos mais claros**: chips HP e LP (iguais aos do EQ do canal), título único, aviso "mexa com o volume baixo" junto ao controle de ganho e atraso mostrado como "Sem atraso" ou "Com atraso".
- **Correção**: o botão de bypass podia mostrar "EQ desligado" antes de ler a mesa; agora começa como "EQ ativo".

## 1.1.3 - 2026-11-14

### Mixer

- **Fader da mídia no Mixer**: depois do CH24 aparece a faixa **DIGI · Mídia**, por onde entra o som do Player USB, do Bluetooth e do Coaxial. Tem fader, mute e medidor; o lado L e o R se movem juntos, como na mesa. Testado na mesa real. Aparece só para quem pode mexer no Master.
- **Escala dos faders mais completa**: agora tem as marcas −50, −60 e −70 dB. Abaixo de −70 o fader continua vazio até o −∞ porque a mesa ainda não foi medida nesse trecho.

### Equalizador do canal

- **Gráfico do EQ redesenhado**: grade de dB e de frequência, curva mais nítida e bolinhas numeradas das bandas, sem distorcer quando a tela muda de tamanho. Toque numa bolinha para escolher a banda.

## 1.1.2 - 2026-11-14

### Correções no Modo Demonstração

- **A mesa virtual agora sempre liga**, mesmo que outro programa do computador esteja usando a porta dela. Antes, o painel ficava "desconectado" e os faders ficavam todos em −∞.
- **Avisos não se repetem mais**: o mesmo aviso não empilha e aparecem no máximo 3 de uma vez. Antes, dezenas de avisos cobriam o mixer.
- **O banner amarelo não cobre mais o topo do painel** (título, cena atual e botão Silenciar tudo), no computador e no celular. No celular, o banner ficou mais curto.

### Outros

- As notas de cada versão publicada no GitHub agora trazem a apresentação do painel, as funcionalidades e a autoria.

## 1.1.1 - 2026-11-14

### Correções

- O programa (MesaDigital.exe) agora mostra as notas da versão em "Sobre e novidades". Na 1.1.0 aparecia "Sem notas de versão."

## 1.1.0 - 2026-11-14

Melhorias na entrada do painel.

### Novidades

- **Tela de abertura** com o nome do painel, a versão e o que está acontecendo ("Conferindo seu acesso..."). Antes, aparecia por um instante o painel vazio antes do login.
- **Ajuda direto no login**: dá para abrir a ajuda antes de entrar.
- **Sobre e novidades no login**: mostra a versão instalada, se a mesa está conectada e o histórico de versões.
- Notas da versão escritas em linguagem de quem opera.

## 1.0.0 - 2026-11-14

Primeira versão estável do painel da mesa Duonn AXIOS 24S.

### Para quem opera

- **Mixer completo pelo celular, tablet ou PC**: volume em dB, mute, nome do canal, 48 V com confirmação, EQ, gate e compressor de cada canal.
- **Retornos (AUX)**: envios por canal, master de cada AUX, GEQ e compressor do retorno.
- **Saída principal**: GEQ de 15 bandas, EQ e compressor da saída.
- **DCA e grupos de mute**, com confirmação antes de ativar um grupo.
- **Cenas**: salvar, renomear e carregar, com aviso quando a cena liga o 48 V.
- **Medidores** calibrados em dB.
- **4 temas visuais** (Clássico, Palco, Claro e Alto contraste) pensados para a igreja escura ou com sol.
- **Modo emergência**: página única para silenciar e controlar o básico direto pelo celular.

### Acesso e segurança

- Entrada por usuário e senha ou por PIN rápido.
- Perfis de acesso editáveis pelo administrador (por exemplo, Voluntário só mexe em volume e mute; modo Leitura só olha).
- A senha inicial do admin é sorteada no primeiro início e aparece na janela do painel.

### Ajuda

- Ajuda offline com guia de referência, problemas comuns e rede da mesa.
- Modo Demonstração com mesa virtual, para treinar sem mexer no som.

### Cuidados conhecidos

- Só um programa pode falar com a mesa por vez: feche o app original antes de abrir o painel.
- Controles de mídia (player/gravador) ainda não foram calibrados na mesa real.
