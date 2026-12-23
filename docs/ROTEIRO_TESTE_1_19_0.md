# Roteiro de teste na mesa: versão 1.19.0

Tudo abaixo foi testado só na demonstração e no simulador. Fazer com as caixas baixas, fora do culto, e num canal e num AUX sem uso. Anotar os valores antes e devolver no fim.

## 1. Canal: medidor e neutro
- [ ] Com som num canal e o compressor agindo, comparar a redução com a do app original. Repetir com o gate.
- [ ] Sair da aba Dinâmica: a mesa volta ao canal que estava selecionado antes. Repetir com o RTA ligado em outro aparelho.
- [ ] Trocar de canal no app original com o medidor ligado: a tela avisa e não disputa o canal.
- [ ] "Voltar ao neutro" e "Desfazer", ouvindo: não pode haver salto de volume.
- [ ] Entrar no app com o perfil Voluntário: vê EQ, gate e compressor e não muda nada.

## 2. Mixer e grupos
- [ ] Solo do DCA no fone: todos os canais do grupo tocam, nos dois lados.
- [ ] Com a mesa em "um por vez": trocar para "vários juntos" sem perder canal, e voltar.
- [ ] Canal com fone em PRE continua em PRE depois de ligar e desligar o solo.
- [ ] Desligar o solo na própria mesa: o botão do DCA apaga.
- [ ] Trava do fader mutado: vale também ao mutar pela mesa e por grupo de mute?
- [ ] Tecla `M`: ligar na Ajuda e testar num canal sem uso.

## 3. Retornos: Tirar e Repor
- [ ] Em POST e em PRE, conferindo no app original que o nível e o PRE/POST voltam iguais.
- [ ] Com par linkado e níveis diferentes nos dois lados.
- [ ] Mídia (DIGI): os lados L e R saem e voltam.
- [ ] Subir o envio pelo app original com o canal fora: o botão volta a "Tirar".
- [ ] Pelo Wi-Fi: "Repor" não some logo depois de tirar.
- [ ] De ouvido: some só daquele retorno.

## 4. Corte contra microfonia
- [ ] Num AUX sem uso: só a banda certa muda, e o desfazer volta ao valor exato.
- [ ] Com o GEQ desligado: ligar junto com o corte e desfazer.
- [ ] Na saída principal com L e R ligados e valores diferentes: ver se a mesa copia um lado no outro.
- [ ] De ouvido: o corte muda o som? O GEQ vale com o EQ em bypass?
- [ ] Com microfonia de verdade, em volume baixo: a frequência está certa e 3 dB bastam?

## 5. Assistente de cena
- [ ] Salvar uma cena do estado atual, para poder voltar.
- [ ] Carregar a cena montada: todos os canais ficam mudos. Os mudos entram um por um, não de uma vez.
- [ ] Medir quanto a cena leva para carregar (10 segundos na demonstração) e se o aviso fica até o fim.
- [ ] Mudar um fader e tocar em "Carregar de novo": volta ao que estava salvo.
- [ ] Canal mudo também cala o envio em PRE para o AUX?
- [ ] DCA e grupos de mute com os canais certos, inclusive do 17 ao 24.
- [ ] Com um canal protegido e com um par de AUX em estéreo.
- [ ] Abrir o assistente também no painel do PC, onde a tela ainda não foi vista.
