# Novidades do AX Control (2.4.0 a 2.6.1) e o que fazer no nosso app

Feito em 2026-12-22, a partir dos anúncios que o usuário recebeu, comparados com o código da versão 1.18.7. Serve só como referência de recursos: não copiar textos, presets nem arte deles.

## Atenção: firmware 1.0.4

Eles anunciam que estão prontos para o firmware 1.0.4. O nosso app reconhece "1.0.3 ou mais novo" como uma coisa só e usaria na 1.0.4 o mapa de IDs da 1.0.3. Da 1.0.2 para a 1.0.3 parte dos IDs mudou de lugar, então isso pode acontecer de novo.

- **Não atualizar a mesa para a 1.0.4** antes de comparar o mapa por leitura, como foi feito na 1.0.3.
- [ ] **X0.** Descobrir se a mesa informa a versão exata, para o app só gravar em versão conferida.

## Já temos

| Novidade deles | No nosso app |
|---|---|
| Modo Voluntário com PIN | Perfis com PIN (a tela Volume e mute está escondida desde 2026-12-23). Desde a 1.19.0 ele vê EQ, gate e compressor sem mexer |
| Gerente de Monitor | Perfil liberado para vários retornos, na tela Retornos |
| Monitor Pessoal | Meu retorno, com pedido e aprovação |
| Solo LAST ou MIX e limpar solo | Sistema, Fone e solo |
| AUX estéreo com PAN por envio | Retornos e Meu retorno, com o par linkado |
| RTA ao vivo | EQ do canal (falta nos equalizadores gráficos) |
| Aviso de microfonia | Medição: mostra a frequência e, desde a 1.19.0, sugere e aplica o corte |
| Presets com desfazer, copiar canal, visões | Canal e Mixer |
| Demonstração com som | Música sintetizada; a deles usa gravação real |

## Dá para fazer sem mapear nada novo

Feito na 1.19.0 (2026-12-22), na demonstração e no simulador. Falta o teste na mesa: [ROTEIRO_TESTE_1_19_0.md](ROTEIRO_TESTE_1_19_0.md).

- [x] **X1. Assistente de cena.** Perguntar o que vai ter no palco e montar nomes, presets, retornos, DCA e grupos de mute, com tudo mudo. Mostrar o resumo antes de gravar. Nunca ligar 48 V: só avisar quais canais precisam. Tamanho: grande.
- [x] **X2. Medidor de redução de ganho do gate e do compressor.** Mapeado em 2026-12-19 (`0x0034`, ver `ANALISE_UI_NOVA_2027.md`), sem tela. Precisa gravar o canal selecionado (`0x003A`), como o RTA já faz. Tamanho: médio.
- [x] **X3. Voltar gate e compressor ao neutro**, com desfazer. Tamanho: pequeno.
- [x] **X4. Travar o fader do canal mutado**, opcional e desligado de fábrica. Tamanho: pequeno.
- [x] **X5. Mudo só do envio.** O app baixa o envio até o fim e guarda o nível para devolver. Não é um mute da mesa: outro aparelho vê só o envio no mínimo. Tamanho: médio.
- [x] **X6. Sugestão de cortes contra microfonia**, com prévia, aplicar e desfazer, no GEQ dos AUX e da saída. Tamanho: grande.
- [x] **X7. Atalhos de teclado no computador** (trocar de tela, de banco e mute). Tamanho: pequeno.
- [x] **X8. Voluntário vê EQ, gate e compressor sem mexer.** Tamanho: médio.
- [x] **X9. Solo do DCA** (solo em todos os canais do grupo). Tamanho: pequeno.

## Precisa de teste na mesa antes

- [ ] **X10. Áudio pela USB:** som para o OBS, gravação multipista e passagem de som virtual. Tudo depende de `ROTEIRO_TESTE_USB_PLACA_DE_SOM.md` (cerca de 15 minutos), que nunca foi executado.
- [ ] **X11. Cenas da própria mesa e arquivo `.scn`.** Falta conhecer o formato do arquivo; chamar cena muda tudo de uma vez.
- [ ] **X12. Cor do DCA gravada na mesa.** ID não mapeado.
- [ ] **X13. Wi-Fi e senha da mesa pelo app.** Um erro pode deixar todos sem conexão. Recomendação: continuar pelo app original.

## Não compensa agora

- Outras marcas de mesa (X32, XR18, StudioLive, Ui24R).
- Estúdio com plugins VST e editor de áudio: programas prontos, como o Reaper, já fazem isso.
- Controlador MIDI: adiado em 2026-12-05 por falta de aparelho para testar (H11).
- Conta na nuvem.
