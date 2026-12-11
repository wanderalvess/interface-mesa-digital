# Roteiro do corte: trocar o front antigo pelo novo (Fase 6)

> **Concluído em 2026-12-11 (versão 1.13.0).** O front antigo (`web/index.html`, `app.js`, `estilo.css`) foi apagado, `/` e os atalhos levam sempre a `/novo/`, a chave `"front"` não é mais lida, o `web/sw.js` virou um service worker que se desinstala e os testes que liam o `app.js` foram trocados (as mesmas garantias estão nos testes do front atual). O build continuou em `/novo/` de propósito: mover para a raiz mudaria o escopo do service worker e o `start_url` de quem já instalou o painel como aplicativo. **Não há mais como voltar ao front antigo pelo `config.json`**; para isso, só instalando a versão 1.12.2. O resto deste arquivo é histórico.

Preparado em 2026-11-27. **Só comece quando a Fase 5 estiver concluída e revisada** (mixer, canal, EQ do canal, EQ da saída, medidores e medição no front novo). Antes disso, o front novo não tem a tela principal do culto.

## Como a troca funciona (já pronto no servidor)
- O front novo continua morando em `/novo/`. Não há mudança de endereço de arquivos.
- O `painel/config.json` ganhou a chave **`"front"`**:
  - `"antigo"` (ou sem a chave): tudo como sempre; `/` abre o front antigo.
  - `"novo"`: `/` e `/index.html` levam para `/novo/`; os atalhos antigos (`/mixer`, `/cenas`, `/retornos`, `/grupos`, `/sistema`, `/midia`, `/media`, `/player`) levam para a tela equivalente (`/novo/#/mixer` etc.).
- **Não precisa reiniciar o painel**: o servidor lê a chave a cada acesso. Basta recarregar a página no aparelho.
- **Voltar atrás** é trocar para `"antigo"` e recarregar. O redirecionamento é temporário (307), o navegador não o guarda.
- A Ajuda (`/ajuda/`) e a página de emergência (`/emergencia.html`) continuam iguais nos dois casos.
- Cabeçalhos de cache: páginas e arquivos sem hash revalidam sempre (`no-cache`, resposta 304 rápida); os arquivos do build novo (`/novo/assets/…`, com hash no nome) ficam guardados para sempre. Assim ninguém fica com versão velha depois de uma atualização.
- Testes: `painel/testes/test_cache_e_troca_de_front.py`.

No executável (`.exe`), o `config.json` fica ao lado do programa; é nele que se troca a chave.

## 1. Antes do corte (no PC de desenvolvimento)
- [x] Fase 5 concluída; tarefas F5.x marcadas no `PLANO_FRONT_B.md` (2026-11-27). Falta a revisão de outra sessão, se quiser.
- [x] Em `painel/frontend`: `npm run lint`, `npm run typecheck`, `npm test` (280), `npm run build` e `npm run lint:legado` (0 erros, 46 avisos antigos).
- [x] Na raiz: `painel/.venv/Scripts/python.exe -m pytest painel` passando.
- [x] Build atualizado em `painel/web/novo/` e `npm run gerar` sem diferenças (`gerar_para_front.py --verificar`: em dia).
- [x] Lista de paridade abaixo conferida com o simulador e com testes (detalhe em cada item; **V** = visto no navegador contra o simulador, **T** = coberto por teste automático).
- [ ] Commit de tudo (as Fases 0 a 5 ainda não estavam commitadas em 2026-11-27).

## 2. Lista de paridade (tudo que o front antigo faz)
Marque só depois de ver funcionando no front novo. Itens com ⚠ mexem em som de verdade: na mesa real, teste só no canal 24 sem nada ligado.

**Entrada e casca**
- [x] **V** Login por usuário e senha, e por PIN (teclado na tela e do aparelho); "manter conectado"; sair.
- [x] **T** Selo de conexão; faixa "sem conexão" com contagem e "Tentar agora"; controles travados sem conexão.
- [x] **T** Aviso "lendo a mesa" enquanto o estado ainda não foi lido (o antigo tinha `banner-lendo-mesa`).
- [x] **V/T** Menu só com as telas que o perfil pode ver (admin, operador, voluntário/básico, músico, leitura).
- [x] **V** Atalho da cena no topo (o antigo tinha `atalho-cena`).
- [x] **V** 5 temas.
- [x] **T** Instalar como aplicativo (PWA) no celular (o antigo tinha `instalar-pwa`).
- [x] **V** "Sobre" / versão do painel (Novidades no Sistema e versão na entrada).

**Mixer** (F5.2)
- [x] **V/T** Faders dos 24 canais em dB, M e S, ganho, pan, nomes; abas CH 1-16 / 17-24 / AUX / DIGI·FX / DCA / todos.
- [x] **T** Master: fader e ⚠ mute do master (L e R juntos).
- [x] **V** ⚠ Silenciar tudo (com confirmação) e Desfazer (volta abertos **só** os que estavam abertos).
- [x] **T** Medidores com pico de 2 s; barras não saltam sozinhas sem sinal.
- [x] **T** Perfil leitura: vê o mixer, não mexe em nada.

**Canal** (F5.3)
- [x] **T** Mute, solo, fase, atraso (±0,1 ms e ±1 ms, máx. 10 ms), pan, ganho, envios AUX/FX.
- [x] **V** ⚠ 48 V: exige confirmar "microfone condensador"; o painel muta, liga e só então reabre.
- [x] **T** Gate e compressor (liga/desliga e valores que já estão mapeados).
- [x] **T** Renomear canal (só administrador).
- [x] **T** Copiar e colar ajustes entre canais (sem 48 V e sem HP).
- [x] **T** Chips de DCA/grupo de mute do canal.
- [x] **V/T** EQ do canal: 5 bandas, tipo, frequência, ganho, Q, HPF; zerar ganhos.

**EQ da saída** (F5.4)
- [x] **V/T** 7 bandas iguais às do app original; L e R juntos; bypass; zerar ganhos; GEQ.

**Retornos e Meu retorno** (F4.4)
- [x] **V/T** Envios por canal em dB, bancos, AUX master até +10 dB, ⚠ mute do AUX, solo, compressor do AUX.
- [x] **V/T** Músico vê só o próprio AUX; faders deitados/em pé, escolha salva no aparelho.

**DIGI/FX e Mídia** (F4.5, F4.6)
- [x] **V/T** DIGI estéreo (L e R juntos), mute invertido; retornos FX; envios FX para AUX.
- [x] **T** Player (anterior, tocar/pausar, próximo, repetir, navegação, atualizar), Bluetooth, gravador.

**Grupos** (F4.3)
- [x] **V/T** DCA: liga/desliga, fader, canais, limpar (com confirmação).
- [x] **V/T** ⚠ Grupo de mute: ativar (com confirmação listando os canais), desativar, canais, limpar.

**Cenas** (F4.2)
- [x] **V/T** Listar, salvar (só com a mesa lida), carregar (faders sobem em ~3 s), renomear, excluir; cena com 48 V pergunta antes.

**Sistema** (F4.1)
- [x] **T** Conectar a mesa: IP, procurar na rede, testar, usar esta mesa, mudar endereço.
- [x] **V** ⚠ Modo demonstração: entrar e sair.
- [x] **V/T** Usuários (criar, editar, redefinir senha/PIN, excluir) e perfis (editar permissões).
- [x] **T** Quem está conectado; novidades; iniciar com o Windows; links da Ajuda e do modo emergência.
- [x] "Bloquear tela" e "reset de fábrica" continuam **desativados** (decisão de 2026-11-13).

**Medição** (F5.5)
- [x] **V/T** RTA e sweep (só administrador; visto no modo simulado).

**Diferenças conscientes em relação à lista** (conferir na revisão):
- Abas do mixer: como no antigo, os bancos seguem o tamanho da tela (PC 24, tablet 8, celular 4) mais "DCA"; não há abas "AUX", "DIGI·FX" nem "todos" (AUX e DIGI/FX têm telas próprias; o DIGI aparece no último banco).
- EQ do canal: o **tipo** da banda (bell/shelf) é só de leitura no protocolo e não aparece (o antigo também não mostrava).
- Conectar à mesa: no lugar do falso "procurar na rede" do antigo (que só preenchia um IP), há atalhos para os endereços conhecidos: cabo de rede `192.168.1.1` e Wi-Fi da mesa `172.14.45.1`.
- Medidores: o simulador manda nível zero, então as barras só foram validadas por teste. **Olhar no celular com a mesa real.**

## 3. O corte, na igreja
1. Feche o app original da mesa (celular e navegador): a mesa não aguenta dois controles escrevendo.
2. Inicie o painel (`INICIAR_PAINEL.bat` ou o `.exe`).
3. Abra `painel/config.json` (ou o `config.json` ao lado do `.exe`) e acrescente, no primeiro nível:
   ```json
   "front": "novo",
   ```
   (Cuidado com a vírgula: o arquivo é JSON.)
4. No navegador, recarregue `http://localhost:8000`: deve abrir a tela de entrada nova.
5. Faça o **teste guiado** de `docs/TESTE_PAINEL_NA_MESA.md` (canal 24 sem nada ligado, amplificadores desligados), agora pelo front novo. Anote OK ou o problema de cada fase.
6. Repita a entrada num celular na mesma rede.

**Se algo der errado:** troque para `"front": "antigo"`, recarregue a página e anote o problema. Nada mais precisa ser desfeito.

## 4. Depois de 2 ou 3 cultos sem problema: limpeza (F6.3 e F6.4)
- [ ] Adaptar os testes Python que leem o front antigo como texto (lista em `INVENTARIO_TESTES_FRONT.md`): `test_front_db_e_visibilidade.py`, `test_visibilidade_voluntario.py` (partes de front), `test_api.py` (`test_index_html*`, `test_estilo_css*`, `test_app_js*`), `test_auth.py` (`/estilo.css`, `/app.js` públicos), `test_front_rotas.py` (passa a varrer `frontend/src`). Apagar `front_harness.js`.
- [ ] **Não apagar o `web/sw.js` antigo de uma vez**: trocá-lo por um service worker que se desregistra e limpa os caches. Em aparelhos onde ele foi instalado (https ou localhost), um arquivo apagado (404) deixa o antigo rodando.
- [ ] Mover `web/index.html`, `web/app.js`, `web/estilo.css` para fora do repositório (ou apagar), mantendo `web/ajuda/`, `web/emergencia.html`, ícones e `web/novo/`.
- [ ] Remover a chave `"front"` e fazer `/` sempre levar a `/novo/` (ou mover o build para a raiz: aí o escopo do service worker e o `start_url` do manifesto mudam; decidir antes).
- [ ] Atualizar README, CHANGELOG, `ROTEIRO_ANTES_DO_CULTO.md` e a ajuda offline (prints e textos do front antigo).
- [ ] Gerar o `.exe` de novo (`COMPILAR_EXECUTAVEL.bat`, que já roda o build do front).
- [ ] Remover `lint:legado` do `package.json` e o bloco do `app.js` no `eslint.config.js`.
