# App independente do PC (celular fala direto com a mesa)

Começou em 2026-12-04. Objetivo: um app Android (APK instalado direto, sem loja) que controla a mesa sem o PC do painel ligado, como o AX Control. O painel do PC continua existindo para vários aparelhos, perfis e medição.

## Por que não é só empacotar o front
- PWA comum não serve: a página `https` não pode abrir `ws://` direto na mesa. Por isso o caminho é Capacitor (app nativo com o front dentro).
- Hoje o PC faz: conexão com a mesa, cache do estado, validação das escritas, sequências de segurança (48 V), login e perfis, cenas, presets, monitor pessoal, mídia e medição. Sem o PC, cada uma precisa de outra solução ou fica de fora.
- A mesa aceita **um controlador por vez**: o celular conectado derruba o painel do PC e o app original.

## Etapas
1. **Núcleo do protocolo em TypeScript** — FEITO (2026-12-04). `painel/frontend/src/mesaDireta/quadros.ts`: CRC, quadros de escrita/leitura/batimento, decodificação, leitura de fluxo de bytes e a mesma validação de escrita do servidor. Os testes comparam byte a byte com quadros gerados pelo Python (`vetores-protocolo.json`, 1071 casos de validação, gerado por `npm run gerar`; o IDs permitidos vêm de `parametros-protocolo.json`).
2. **Cliente da mesa no navegador** — falta: WebSocket em `ws://IP:8088`, batimento, leitura inicial do estado, reconexão, fila com limite de 20 mensagens por segundo (como o servidor). Testar de um navegador na rede da mesa (precisa da mesa ligada, à noite).
3. **Trocar o transporte do front** — falta: hoje o front fala com `api/ws.ts` e `api/rest.ts` (JSON). Criar um transporte "direto" que entregue os mesmos eventos a partir dos quadros. Funções que dependem do servidor (usuários, cenas, presets, monitor, medição, atualizador) ficam escondidas nesse modo ou guardadas no próprio aparelho.
4. **Capacitor e APK** — falta: projeto Android, ícone, assinatura, instalação direta.

## Decisões suas, antes da etapa 3
- **Perfis:** sem servidor, nada impede o aparelho de escrever tudo. Aceitar que o app direto é só do operador/administrador (recomendado), ou travar por PIN guardado no aparelho (só aparência de segurança).
- **Convivência com o PC:** só um dos dois fica conectado. Mostrar um aviso claro ("o painel do PC vai desconectar") antes de conectar.
- **48 V e outras sequências de segurança** (silenciar, esperar, ligar, reabrir): precisam ser portadas junto, com o mesmo teste do servidor. Sem isso, o app direto não liga 48 V.

## O que o app direto não terá
Medição da sala e mídia (dependem do áudio do PC), multiusuário, monitor pessoal para músicos, atualizador do painel.
