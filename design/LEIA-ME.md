# Protótipo de design do painel

Arquivos `*.dc.html`: uma tela cada (HTML estático com marcação `{{...}}` e um bloco de script que só gera dados de exemplo). **Servem de referência visual** (cores, tamanhos, hierarquia, textos em português), não de código para copiar.
`canvas.json` diz o tamanho e a posição de cada tela. Versão navegável: artifact "Painel Mesa AXIOS 24S" (link privado do usuário).

| Arquivo | Tela | Formato |
|---|---|---|
| Main | 1 · Mixer | celular 390 px |
| Canal | 2 · Canal (ganho, atraso, fase, 48 V, Hi-Z, pan, envios, EQ/gate/comp, grupos) | celular |
| Cenas | 3 · Cenas | celular |
| Aviso | 4 · Confirmação "Silenciar tudo" | celular |
| Retornos | 5 · Retornos AUX1–8 | celular |
| EqSaida | 6 · EQ paramétrico da saída | celular |
| Grupos | 7 · DCA e grupos de mute | celular |
| Sistema | 8 · Sistema | celular |
| Tablet | 9 · Mixer, tablet horizontal 1024 px | tablet |
| Notebook | 10 · Mixer, 24 canais, 1440 px | notebook |
| Desconectado | 11 · Mesa desconectada (controles bloqueados, reconexão automática) | celular |
| Confirma48 | 12 · Confirmação para ligar 48 V (muta, liga, espera 3 s, desmuta) | celular |
| Conectar | 13 · Conectar à mesa (endereço, procurar na rede, testar) | celular |
| Ajuda | 14 · Ajuda, início (busca e assuntos) | celular |
| AjudaMesa | 15 · A mesa por dentro (conexões, telas do painel, glossário) | celular |
| AjudaRede | 16 · Rede e Wi-Fi (diagrama, montagem de 2 roteadores, dicas para igreja com vidro) | celular |
| CanalNotebook | 19 · Tela do canal no notebook: 3 colunas, tudo visível, SEM rolagem nem gaveta (volume/entrada | EQ, gate, compressor | envios e grupos) | notebook 1440x900 |
| Medidores | 18 · Medidores de nível: como ler (verde/amarelo/vermelho, pico, entrada x saída). O mixer (Main) já mostra a barra ao lado do fader | celular |
| AjudaProblemas | 17 · Problemas comuns (perguntas que abrem e fecham) + copiar informações | celular |
| Login | 20 · Entrar (PIN e usuário/senha, modo demonstração) | celular |
| CanalTablet | 21 · Canal no tablet, 2 colunas | tablet 1024x768 |
| EqSaidaNotebook | 22 · EQ da saída no notebook | notebook |
| GruposNotebook | 23 · DCA e mute no notebook | notebook |
| CenasNotebook | 24 · Cenas no notebook | notebook |
| MidiaNotebook | 25 · Mídia e gravação no notebook | notebook |
| UsuariosNotebook | 26 · Usuários e permissões (só administrador) | notebook |

O canvas está dividido em páginas: Celular, Tablet, Notebook e Ajuda.

## Tokens visuais (tema escuro)
- Fundo `#0F1318`; cartões `#151B22` com borda `#222A33`; rodapé/lateral `#0C1014`.
- Texto `#E8ECF1`; texto secundário `#98A2B0` / `#C5CDD8`.
- Destaque (selecionado, sliders de envio) `#F5B83D`; nível/volume ativo `#3FCF8E`; perigo `#C93C42` / `#FF9A9E`; curva do EQ `#4DA3FF`.
- Fonte Inter (local ou do sistema; sem CDN no painel final). Botões e alvos de toque com no mínimo 44 px. Raio dos cartões 14 px.

## Atenção
- Fader mostrado em **porcentagem**, não em dB (0 dB ainda não calibrado).
- Telas com funções ainda sem ID mapeado (EQ, gate, comp, DCA, 48 V, AUX 2–8...) são desenho: veja `docs/COBERTURA_FUNCOES.md`. Não implemente controle real do que não tem ID no `PROTOCOLO.md`.
