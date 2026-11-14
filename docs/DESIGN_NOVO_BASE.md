# Design novo do painel — base de pesquisa e direção

Status: **proposta para aprovação**. O painel atual (e as telas em `design/`) foram só um protótipo para validar o mapeamento; o design novo substitui tudo.

## 1. O que a pesquisa mostrou (concorrentes)
Fontes: páginas das lojas de apps, resenhas e fóruns. Parte é anedótica; onde não achei confirmação, não afirmo.

| App | O que copiar | O que evitar |
|---|---|---|
| **Soundcraft Ui24R** (navegador, igual ao nosso caso) | Roda em qualquer aparelho sem instalar; cor por tipo de canal (retorno de efeito, grupos, aux master); faixa de ganho com destaque ao ajustar; resposta sem atraso perceptível | Gestos escondidos (renomear só com toque longo; duplo toque abre o medidor, não o EQ) |
| **Mixing Station** | Layouts personalizáveis: o técnico guarda o completo e cria um **simplificado para voluntários**; picos mantidos nos medidores; modo de alto contraste; mix de monitor salvo e recarregado | Interface densa, curva de aprendizado alta para leigo |
| **Allen & Heath Qu-You** | App de **monitor pessoal**: o músico vê só o próprio mix, escolhe o que ouvir, 4 botões de grupo; "fácil, sem problema para quem usa pela primeira vez"; até 7 aparelhos juntos | Limitado: pedidos de mais controle (ligar canal) |
| **X32-Mix / Midas** | "Sends on Fader" e camadas (1–16, 17–32, retornos); DCA como atalho simples para voluntário | O modo "sends on fader" confunde: faders deixam de controlar volume sem aviso claro |
| **Yamaha / Wing** | (não confirmei na pesquisa; ver em teste de uso real antes de citar) | — |

Lições principais: (1) o mesmo painel deve servir ao leigo e ao experiente por **níveis de acesso e de detalhe**, não por telas separadas; (2) o músico quer **só o próprio retorno**; (3) todo modo "diferente" (enviar por fader) precisa de **faixa/cor de aviso inconfundível**; (4) nada de gesto escondido; (5) cor significa a mesma coisa em todo lugar.

## 2. O que a atualização da mesa traz
Na pasta `software-original/atualização AXIOS 24 S` (firmware `26.09.03.003` e `DFUTool`): não há texto de novidades. Nas cadeias do software do PC aparecem mensagens como "O player de mídia está sendo usado por outro cliente", "Lista de dispositivos" e exportar/importar cena, o que combina com **vários clientes ao mesmo tempo**. Os "15 dispositivos simultâneos" vêm da promessa do fabricante (você me disse); **não consegui confirmar no arquivo**. Tratar como plano: o painel precisa funcionar com muitos aparelhos e com recursos exclusivos (player de mídia, gravador) que só um cliente usa por vez. **A confirmar no teste real:** quantos clientes WebSocket a mesa aceita e se o limite "1 escritor por vez" acabou.

## 3. Quem usa e em que aparelho
- **Leigo (voluntário do culto):** poucos controles, rótulos em português simples, sem como estragar. Celular ou tablet.
- **Músico:** só o próprio retorno (AUX), no celular dele, por link/QR.
- **Operador:** culto inteiro: faders, mutes, cenas, DCA. Tablet ou notebook.
- **Técnico (avançado):** EQ, dinâmica, roteamento, 48 V, sistema. Notebook.

## 4. Princípios
1. **Três níveis na mesma tela:** *Simples* (faders, mute, cenas), *Completo* (tudo do canal), *Técnico* (roteamento, 48 V, sistema). O nível vem do perfil do usuário e pode ser trocado por quem tem permissão.
2. **Tudo que a mesa faz está em algum lugar** (lista em `COBERTURA_FUNCOES.md`), mas fica atrás de **um toque** a partir do canal, nunca atrás de gesto escondido.
3. **Sem rolagem infinita:** cada tela cabe na altura do aparelho; o que sobra vira abas ou seções.
4. **Segurança visível:** mesa conectada/desconectada, "silenciar tudo", 48 V e carregar cena sempre pedem confirmação clara e aparecem sempre no mesmo lugar.
5. **Cor com um significado só:** destaque (azul Titânio) = selecionado; verde = sinal/ligado; vermelho = mudo/perigo; âmbar = atenção. Nunca só cor: sempre também texto ou ícone.
6. **Multi-aparelho:** cada aparelho mostra quem mais está conectado, avisa quando outra pessoa mexe no mesmo controle e mostra a mudança ao vivo.
7. **Toque primeiro:** alvos de 44 px ou mais, fader com área grande, funciona com dedo molhado de suor e com mouse.

## 5. Estrutura proposta
Navegação fixa em todos os aparelhos (barra inferior no celular, lateral no notebook): **Mixer · Retornos · Cenas · Mídia · Mais**. Em "Mais": EQ das saídas, Grupos, Sistema, Usuários, Ajuda.

- **Mixer:** faixas com fader, mute, solo e medidor; camadas 1–12 / 13–24 / Retornos / Master no celular; no notebook, todas as 24.
- **Canal (tela cheia, não gaveta):** abas Entrada · EQ · Dinâmica · Envios · Grupos; o tablet e o notebook mostram várias seções lado a lado.
- **Meu retorno (modo músico):** uma tela única com o mix do próprio AUX, "mais de mim" e 4 botões de grupo (voz, banda, bateria, cordas).
- **Cenas:** cartões grandes; confirmar antes de carregar.
- **Mídia:** player USB, gravador, bluetooth e coaxial; aviso "em uso por outro aparelho".
- **Conectados:** lista dos aparelhos ligados, quem está mexendo no quê, perfil de cada um.
- **Sistema/Ajuda:** rede, Wi-Fi, atualização, ajuda offline com busca.

## 6. Decisões do usuário (rodada 2)
1. **Nosso próprio cliente, com perfis configuráveis pelo administrador.** O administrador cria perfis e marca o que cada um pode fazer. Exemplo: o voluntário do dia a dia só sobe e desce volume e muta; não mexe em compressor, EQ, 48 V, roteamento nem configuração da mesa. O músico só vê o próprio retorno. O que o perfil não pode fazer **nem aparece** (não fica só bloqueado), para o leigo não se perder.
2. **Perfis prontos, editáveis:** Voluntário (volume e mute dos canais permitidos), Músico (só o próprio retorno), Operador (culto inteiro, cenas, DCA), Técnico (tudo, menos usuários), Administrador (tudo). Permissões por função (master, EQ, dinâmica, ganho, 48 V, cenas, mídia, sistema) e por canal/retorno. Já existe a base no servidor (`usuarios.json`, perfis e permissões); o desenho novo coloca a tela de edição de perfis no centro, com um botão "Ver como este perfil" para o administrador testar.
3. **Vários temas (correção do usuário: o azul Titânio NÃO é obrigatório).** O **padrão é o tema Clássico**, fiel ao software original da mesa (azul-marinho, abas CH1-8 etc.), para quem já conhece. Os demais são **modernos**: *Palco* (escuro, destaque azul-ciano), *Claro* (sala iluminada), *Alto contraste* (sol/vista cansada), e podem entrar outros. Convenções de mercado em todos: mute vermelho, solo amarelo, medidor verde→amarelo→vermelho, canais coloridos por tipo. Os temas mudam só as cores; a posição dos controles é igual.
4. Músico entra por link/QR na rede da mesa; nível inicial de aparelho novo = o do perfil dele (Simples para voluntário).

Pendente: não achei documentação pública das cores de X32-Edit, Mixing Station e Ui, então as convenções acima vêm de uso comum do mercado, não de fonte confirmada. **Tema "Mesa clássico" (visto no software original rodando, `software-original/AXIOS24S.html`; cores estimadas da captura):** fundo azul-marinho escuro (~`#0B2236`), painéis azul-petróleo (~`#11304A`), abas superiores azuis (ativa ~`#1E7BC8`, inativas ~`#17496E`), botões M/S/48v cinza-azulados pequenos, solo/ligado em verde (~`#1FA55A`), medidores verdes nas laterais e fader com trilha fina, mixer por **8 canais por aba** (CH1-8, CH9-16, CH17-24, DIGI-FX, AUX1-8, DCA1-4, FADER, MEDIA, SYSTEM) com 8 envios AUX e 2 FX em cada faixa e MAIN L/R à direita, faixa de medidores de todos os canais embaixo. O tema reproduz cores e rótulos dessas abas para quem já conhece o original, mantendo nossa disposição de controles.

## 7. Próximos passos
1. Você aprova (ou ajusta) esta direção.
2. Eu desenho as telas novas do zero em 3 formatos (celular, tablet, notebook), começando por Mixer, Canal, Meu retorno e Conectados.
3. Você revisa; só então o código é refeito para seguir o desenho.
