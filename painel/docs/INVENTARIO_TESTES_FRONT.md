# Testes que dependem do texto do front antigo (Fase 0 — F0.3)

Em 2026-11-26. Ao migrar cada tela, o teste correspondente precisa ser portado (para Vitest ou para o novo HTML) ou trocado por outro equivalente. Nada pode simplesmente sumir.

## Leem `app.js` / `index.html` / `estilo.css` como texto ou executam funções do `app.js`

| Arquivo | O que garante | Destino |
|---|---|---|
| `test_front_db_e_visibilidade.py` → `TestDbTexto` (6) | dB de fader, envio (bit PRE, satura) e ganho de EQ, **executando** funções do `app.js` via `front_harness.js` | **Vitest** em `dominio/` (F2.4), mesmos casos |
| `test_front_db_e_visibilidade.py` → `TestVisibilidadePerfil` (10) | `perfilPodeVer`/`perfilSomenteLeitura` por perfil e bordas | **Vitest** em `dominio/permissoes` (F2.6) |
| `test_front_db_e_visibilidade.py` → `TestSemPorcentagemNosNiveis` (3) | `app.js`/`index.html` sem `%` ligado a nível | Trocar por teste/lint que varra `frontend/src` (F2.x) |
| `test_visibilidade_voluntario.py` → `TestFrontEscondeOQueNaoPode` (7) | seletores CSS escondem o que o voluntário não pode, sem `window.confirm`, master usa seletor real, botão EQ retorno removido | Reescrever como teste do componente/tela (F4–F5) |
| `test_visibilidade_voluntario.py` → `TestPadraoDoVoluntario.test_rotulo_do_perfil_no_front`, `TestAjustesCanal.test_front_esconde_pan_atraso_e_modal_48v` | textos/regras no front | Idem |
| `test_api.py` → `test_index_html*`, `test_estilo_css*`, `test_app_js*` | o servidor serve `index.html`, `estilo.css`, `app.js` e eles contêm certos trechos (login/PIN, trava, toast, `construirCanais`, `submeterPin`) | Manter enquanto o antigo existir; no corte (F6.3) trocar por "o servidor serve o build" |
| `test_auth.py` (linhas ~91–92) | `/estilo.css` e `/app.js` abertos sem login | Idem: no corte, valem para os arquivos do build |

## Só tocam o servidor (não dependem do front)
`TestMusicoServidor`, `TestPreEmEnvioAux`, `TestRenomearCanal`, `TestWebSocketEntradaInvalida`, `TestPadraoDoVoluntario` (exceto o rótulo), `TestAjustesCanal` (exceto o último): continuam valendo sem mudança.

## Ajuda offline
`test_ajuda.py` e `test_ajuda_cobertura.py` só leem `web/ajuda/`, que fica fora da migração.

## Harnesses em Node
- `front_harness.js`: extrai funções puras do `app.js` por regex e as roda em `vm`. **Some junto com o `app.js`**; os casos migram para Vitest.
- `emergencia_harness.js`: testa `emergencia.html`, que não muda.

## Andamento da portagem (atualizado na Fase 4, 2026-11-27)
Os testes Python continuam rodando enquanto o front antigo existe; cada garantia abaixo já tem equivalente em Vitest.

| Garantia do teste Python | Equivalente no front novo |
|---|---|
| `TestDbTexto` (dB de fader, envio, ganho de EQ) | `dominio/db.test.ts` (Fase 2) |
| `TestVisibilidadePerfil` | `dominio/permissoes.test.ts` (Fase 2) |
| `TestSemPorcentagemNosNiveis` | `regras.test.ts` (varre `src/`, mesma regex) + testes de tela que conferem "nenhum `%` no texto" |
| `TestFrontEscondeOQueNaoPode`: `#tab-tipo-mg`, `#btn-abrir-conectar-mesa`, `#btn-alternar-modo-demo-sistema`, `#btn-abrir-modal-nova-cena` | `Grupos.test.tsx` (abas por perfil), `Sistema.test.tsx` (opções só do admin), `Cenas.test.tsx` (salvar só com `cenas_salvar`) |
| `test_sem_window_confirm` | `regras.test.ts` (sem `confirm`/`alert`/`prompt`) + testes de excluir cena/usuário e ativar grupo (diálogo próprio) |
| `test_rotulo_do_perfil_no_front` ("Só sobe e desce o volume e muta os canais.") | `regras.test.ts` e `Sistema.test.tsx` |
| `test_front_esconde_pan_atraso_e_modal_48v`, rótulo "Ajustes do canal: pan, atraso e nomes" | rótulo: `Sistema.test.tsx` (8 capacidades). Pan/atraso/48 V/EQ/dinâmica/silenciar tudo/renomear canal: `MixerCanal.test.tsx` (voluntário só vê volume; 48 V com confirmação e rota segura; silenciar com confirmação; renomear só admin). EQ do Master: `MixerCanal.test.tsx` (sem atalho para quem não pode) |
| `test_botao_eq_retorno_removido`, `test_card_cuidado_escondido`, `test_handler_ignora_faixa_sem_canal`, `test_master_usa_seletor_real` | específicos do HTML antigo. No novo: Master escondido/travado por perfil e escrevendo L+R (`MixerCanal.test.tsx`); o "card de cuidado" não existe |
| `TestDbTexto` dos medidores (texto em dB, nunca %) | `dominio/fase5.test.ts` e `estado/medidores.test.ts` |
