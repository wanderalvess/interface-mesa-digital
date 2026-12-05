# App independente do PC (celular fala direto com a mesa)

Começou em 2026-12-04. Objetivo: um app Android (APK instalado direto, sem loja) que controla a mesa sem o PC do painel ligado, como o AX Control. O painel do PC continua existindo para vários aparelhos, perfis e medição.

## Por que não é só empacotar o front
- PWA comum não serve: a página `https` não pode abrir `ws://` direto na mesa. Por isso o caminho é Capacitor (app nativo com o front dentro).
- Hoje o PC faz: conexão com a mesa, cache do estado, validação das escritas, sequências de segurança (48 V), login e perfis, cenas, presets, monitor pessoal, mídia e medição. Sem o PC, cada uma precisa de outra solução ou fica de fora.
- A mesa aceita **um controlador por vez**: o celular conectado derruba o painel do PC e o app original.

## Etapas
1. **Núcleo do protocolo em TypeScript** — FEITO (2026-12-04). `painel/frontend/src/mesaDireta/quadros.ts`: CRC, quadros de escrita/leitura/batimento, decodificação, leitura de fluxo de bytes e a mesma validação de escrita do servidor. Os testes comparam byte a byte com quadros gerados pelo Python (`vetores-protocolo.json`, 1071 casos de validação, gerado por `npm run gerar`; o IDs permitidos vêm de `parametros-protocolo.json`).
2. **Cliente da mesa no navegador** — escrito e testado com socket falso (2026-12-04): `src/mesaDireta/cliente.ts` (`ClienteMesaDireta`). Batimento de 1 s, medidores a 10 Hz, leitura inicial em lotes de 30 com repetição, reconexão com espera dobrando (1, 2, 4… até 10 s), no máximo 20 escritas por segundo por ID, bit 15 preservado (PRE/POS e filtro do EQ), recusa sem conexão, e nunca escreve ao conectar. As sequências de segurança também foram portadas (silenciar/desmutar tudo, 48 V com mute e espera, rampa de fader >25%, espelho L/R do EQ da saída). **Falta testar com a mesa de verdade** (à noite, amplificadores desligados): abrir uma página de teste na rede da mesa e conferir leitura, fader no canal 24 e reconexão.
3. **Trocar o transporte do front** — PARTE FEITA (2026-12-04): `src/mesaDireta/transporte.ts` (`TransporteDireto`) traduz o cliente nas mesmas mensagens do servidor (`estado_inicial` com operador admin, `mudanca`, `status_conexao`, `estado_lido`, `medidores` normalizados como no Python) e aceita `definir`, `silenciar_tudo`, `desmutar_tudo`; o resto devolve false. LIGADO ao front (2026-12-04): `estado/modoDireto.ts` (flag no aparelho; `VITE_MODO_DIRETO=1` no build do APK força o modo), `controlador.ts` escolhe `TransporteDireto` ou `ClienteWs`, tela `ConectarDireto` (IP + aviso de que o PC desconecta; sempre exige o toque em Conectar), link no login do painel, telas Cenas/Mídia/Medição/Meu retorno/Sistema escondidas. 48 V (`canal48v` no controlador), DCA, grupos de mute (máscara lida, 1 bit mudado, escrita; recusa se a máscara ainda não foi lida) e zerar EQ do canal também funcionam no modo direto. Nomes de canais e retornos ficam guardados no aparelho (`mesaDireta/nomes.ts`, localStorage). **Falta:** ativar/desativar grupo de mute e liga do DCA se as telas usarem, e testar na mesa. Antes era: hoje o front fala com `api/ws.ts` e `api/rest.ts` (JSON). Criar um transporte "direto" que entregue os mesmos eventos a partir dos quadros. Funções que dependem do servidor (usuários, cenas, presets, monitor, medição, atualizador) ficam escondidas nesse modo ou guardadas no próprio aparelho.
4. **Capacitor e APK** — APK de teste GERADO (2026-12-04): `painel/app-android` (Capacitor 8, build `npm run build:app` em `painel/frontend`, ver `docs/APP_ANDROID.md`). Assinado com chave de depuração (instala direto). **Falta:** ícone próprio, instalar e testar num celular real com a mesa.

## Decisões suas, antes da etapa 3
- **Perfis (decidido em 2026-12-04):** o app direto é só do operador/administrador. Sem login, sem perfis, sem PIN no aparelho. Músicos e voluntários continuam usando o painel do PC.
- **Convivência com o PC:** só um dos dois fica conectado. Mostrar um aviso claro ("o painel do PC vai desconectar") antes de conectar.
- **48 V e outras sequências de segurança** (silenciar, esperar, ligar, reabrir): precisam ser portadas junto, com o mesmo teste do servidor. Sem isso, o app direto não liga 48 V.

## O que o app direto não terá
Medição da sala e mídia (dependem do áudio do PC), multiusuário, monitor pessoal para músicos, atualizador do painel.
