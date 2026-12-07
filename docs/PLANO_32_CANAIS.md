# Plano: suporte a mesa de 32 canais + escolha da mesa na tela inicial

Criado em 2026-12-06. Ainda não implementado.

## 1. O que já sabemos (levantamento do código)

- **O "24" está fixo em muitos lugares**, em três camadas:
  - Servidor: `painel/servidor/protocolo.py` (`TOTAL_CANAIS = 24`, mapa de IDs, máscaras de DCA e mute group de 16+8 bits, medidores `0x0002 + (c-1)//2`, DIGI = "canais 25 e 26", offset `0x3E` por canal).
  - Front: `dominio/mixer.ts` e `dominio/grupos.ts` (`CANAIS = 24`), `dominio/perfis.ts` (`TOTAL_CANAIS`), `mesaDireta/cliente.ts` e `nomes.ts` (validação `1..24`), `dominio/medidores.ts`, `Mixer.tsx`, `MixerDetalhado.tsx`, `ProtecaoDeCanais.tsx`, `EditorDeVisao.tsx`, `Macros.tsx`, `demoSom.ts`, `simulador.ts`, `dados/*`, `painel/canais.json` (nomes dos 24 canais) e os `ids-protocolo.json` gerados.
  - Textos e marca: "Painel Mesa AXIOS 24S" em `App.tsx`, `Login.tsx`, `ConectarDireto.tsx`, `PrimeiroAcesso.tsx`, `Sistema.tsx`, na Ajuda e no instalador.
- **A busca da mesa já existe** (`painel/servidor/descoberta.py`, `POST /api/mesa/procurar`, `ModalReconectar.tsx`, `dominio/descoberta.ts`). Ela confirma "é uma mesa" pelo título HTML `AXIOS24S` na porta 80, **sem abrir WebSocket**. Ou seja: hoje ela acha a mesa, mas **não sabe qual modelo é**.
- **`docs/O_QUE_FALTA.md` já registra**: "versão de 32 canais (outro protocolo)". Ou seja, **não temos o mapa de IDs de uma mesa de 32**. Esse é o maior risco do plano.

## 2. Decisão de produto: escolher a mesa ou descobrir sozinho?

**Recomendação: os dois, em camadas.**

1. **Descobrir sozinho (padrão).** Ao procurar, o servidor identifica o modelo de cada mesa achada e mostra "AXIOS 24S · 24 canais" ou "AXIOS 32 · 32 canais". Uma só mesa achada = um toque para usar.
2. **Escolher à mão (garantia).** Na tela inicial, um seletor "Modelo da mesa: 24 canais / 32 canais / Detectar sozinho". Serve quando a detecção falha, no modo demonstração (sem mesa) e para quem monta o painel antes de ligar a mesa.
3. **Detecção só confirma, nunca troca sozinha no meio do culto.** Se o modelo detectado diferir do escolhido, aparece um aviso pedindo confirmação; nada muda de layout sem a pessoa aceitar.

Como detectar o modelo (a validar na mesa de 32, em ordem de preferência):
- a) Título/página HTTP da mesa (hoje `AXIOS24S`; a de 32 deve ter outro título — ler a página dela).
- b) Algum ID de identificação/versão no WebSocket (o PROTOCOLO.md diz que a mesa só manda alterações; ver se há ID de modelo no despejo inicial).
- c) Sondar a existência de IDs que só a de 32 tem (leitura apenas, nunca escrita).
- d) Se nada disso funcionar, fica só a escolha manual.

## 3. Arquitetura proposta: "perfil de modelo"

Em vez de espalhar `if (32)`, criar **um objeto de modelo** que o resto do código consulta:

```ts
interface ModeloMesa {
  id: "ax24s" | "ax32";        // chave salva na configuração
  nome: string;               // "AXIOS 24S"
  canais: number;             // 24 | 32
  retornosAux: number;        // 8 (conferir no de 32)
  dca: number; muteGroups: number;
  temDigi: boolean; ...
}
```

- No front: `dominio/modelo.ts` com os modelos e um sinal `modeloAtual`; `CANAIS`, `TOTAL_CANAIS` e as validações passam a ler dele.
- No servidor: `protocolo.py` deixa de ter constantes globais e passa a gerar o mapa de IDs **a partir do modelo** (`mapa_para(modelo)`); a configuração (`config.json`, chave `"modelo"`, padrão `"ax24s"`) e o simulador escolhem o modelo.
- O gerador `npm run gerar` passa a produzir um JSON de IDs **por modelo**; o teste `test_front_gerado_atualizado.py` cobre os dois.
- **Regra de segurança:** o modelo `ax32` só aceita escrita depois que a fase 0 confirmar os IDs. Antes disso, o painel de 32 abre **somente leitura** (mesma proteção que já temos para IDs não confirmados).

## 4. Fases

### Fase 0 — Mapear a mesa de 32 (bloqueia tudo que escreve)
Precisa da mesa (ou do app/manual dela). Sem isso, só dá para preparar a estrutura.
- Obter: nome/título da página HTTP, porta do WebSocket, firmware, manual.
- Capturar (só leitura, como em `ferramentas/capturar_acao.py`): base e passo (`0x3E`?) dos canais, fader/mute/pan/ganho/EQ/gate/compressor, envios AUX, DCA e mute groups (máscaras agora com 32 bits: provavelmente 2×16), medidores, DIGI/FX, master.
- Entrega: seção nova no `PROTOCOLO.md` ("AXIOS 32") + lista do que **difere** da 24S. Se a estrutura for igual com mais 8 canais, o trabalho cai muito; se for "outro protocolo", é quase um segundo mapa.
- **Decisão sua:** você tem acesso a essa mesa (ou ao app dela)? Sem ela, a Fase 3 fica só no simulador.

### Fase 1 — Modelo configurável, ainda com 24 (sem mudar comportamento)
- Criar `ModeloMesa` (front e servidor) com só `ax24s`.
- Trocar as ~30 constantes e validações `24` por leitura do modelo. Nada muda para o usuário.
- Teste de não-regressão: os 420 testes do front e 590 do Python continuam passando sem alteração de valores.

### Fase 2 — Interface para 32 canais (no simulador)
- Simulador (`simulador.py` e `mesaDireta/simulador.ts`) com 32 canais.
- Mixer: visão Geral com 32 faixas (hoje 24 em ≥1151 px; recalcular larguras e manter "sem rolagem" em 1366×768 e 1920×1080), Detalhada com 8 por página = 4 páginas, abas e setas de canal, Grupos (DCA/mute com máscara de 32 bits), Proteção de canais, Editor de Visão, Macros, perfis ("Canais 1-32"), nomes padrão em `canais.json` (arquivo por modelo).
- Presets, cenas e backups: guardar o modelo junto; **recusar importar um backup de 24 numa mesa de 32 e vice-versa** (ou mapear com aviso).
- Verificar no navegador em 1920×1080, 1366×768, tablet e celular.

### Fase 3 — Protocolo real da 32 (depende da Fase 0)
- Preencher `ids` do modelo `ax32` no servidor, gerar o JSON do front, testes de IDs como os da 24 (`test_protocolo*`).
- Teste guiado na mesa (sempre guiado, amplificadores desligados, uma conexão só), começando por leitura, depois um canal "de teste" para escrita, com foto antes/depois como já fazemos.

### Fase 4 — Tela inicial: escolher/descobrir a mesa
- **Tela inicial (Login / ConectarDireto / Início):** cartão "Sua mesa" com: modelo (Detectar sozinho / 24 canais / 32 canais), botão "Procurar mesa na rede" (reusa `procurar` e `ModalReconectar`) e lista dos achados com **modelo e número de canais** em cada um.
- Servidor: `Achado` ganha `modelo` e `canais`; `descoberta.py` lê o título da página (já faz HTTP na porta 80) e classifica. `AchadoMesa` em `api/tipos.ts` e `dominio/descoberta.ts` (textos) acompanham.
- Escolha lembrada por aparelho (e salva no `config.json` no PC). Modo direto (app sem PC): o modelo escolhido vale para o simulador também.
- Aviso de modelo diferente do detectado (ver seção 2).
- Textos: "Painel Mesa AXIOS 24S" passa a usar o nome do modelo ativo; o marca "Duonn AXIOS 24S" idem.

### Fase 5 — Acabamento
- Ajuda (artigos de rede e mesa), `README`, `CHANGELOG`, notas de versão, instalador e APK (nome do app genérico: "Painel Mesa Digital").
- Atualizar `O_QUE_FALTA.md` e o `PROTOCOLO.md`.

## 5. Ordem recomendada e o que dá para fazer já
1. **Já, sem a mesa:** Fase 1 e Fase 2 (estrutura e interface no simulador) e a parte de **escolha manual** da Fase 4.
2. **Quando houver a mesa de 32:** Fase 0, depois Fase 3, depois a **detecção automática** da Fase 4.
3. Fase 5 no fim.

Cada fase vira um commit/PR separado; a Fase 1 sozinha já é segura de lançar.

## 6. Riscos

| Risco | Efeito | Como reduzir |
|---|---|---|
| Protocolo da 32 diferente da 24S (já anotado como "outro protocolo") | Fase 3 vira trabalho grande de mapeamento | Fase 0 antes de prometer prazo; modelo `ax32` só leitura até confirmar |
| Escrever IDs da 24S numa mesa de 32 | Pode mexer em outro parâmetro (ex.: o mute é invertido, 0 = mutado) | Nunca deixar o `ax32` herdar IDs da 24S sem confirmação; recusar escrita |
| Mixer com 32 faixas estoura a tela | Quebra o requisito "sem rolagem" | Calcular larguras na Fase 2 e testar em 1366×768 |
| Backups/presets/cenas de um modelo aplicados no outro | Valores nos canais errados | Guardar o modelo no arquivo e conferir ao importar |
| Detecção automática errada | Layout e IDs do modelo errado | Detecção só sugere; a pessoa confirma; mostrar o modelo sempre visível |
| Firmware (`PLANO_GERENCIAMENTO_FIRMWARE.md` recusa 32 de propósito) | Gravar firmware errado | Manter a recusa; suporte a 32 canais é só controle, não firmware |

## 7. Perguntas que precisam de resposta antes da Fase 0
1. Qual é o modelo exato (nome na caixa, ex.: AXIOS 32?) e **vocês têm a mesa de 32 aí** para mapear, ou só o app/manual?
2. A mesa de 32 tem os mesmos recursos (8 AUX, 4 DCA, 4 mute groups, DIGI, 2 FX), ou mais?
3. Na igreja só existe a 24S hoje? Ou o painel precisa atender as duas mesas ao mesmo tempo (instalações diferentes) — isso muda a prioridade da detecção automática.
