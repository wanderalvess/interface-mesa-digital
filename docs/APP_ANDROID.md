# App Android (modo direto, sem o PC)

Projeto em `painel/app-android` (Capacitor). Ele empacota o mesmo front do painel, compilado em `--mode app`
(`VITE_MODO_DIRETO=1`): não há login nem servidor, o aparelho fala direto com a mesa (`ws://IP:8088`).
Só o operador deve instalar. A mesa aceita um controlador por vez: ao conectar, o painel do PC e o app original caem.

## Gerar o APK (no PC de desenvolvimento)
Precisa de Node, JDK 21 e o Android SDK (o do Android Studio serve).

```powershell
cd painel\app-android
npm install
npm run sync            # compila o front em modo app e copia para o projeto Android
cd android
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot"
.\gradlew.bat assembleDebug
```
O arquivo sai em `painel/app-android/android/app/build/outputs/apk/debug/app-debug.apk`.
Se o Gradle reclamar do SDK, crie `android/local.properties` com `sdk.dir=C:/Users/SEU_USUARIO/AppData/Local/Android/Sdk` (barras normais).

## Instalar no celular
Copie o `app-debug.apk` para o aparelho e abra. O Android pede para permitir "fontes desconhecidas" uma vez.
O celular precisa estar na mesma rede da mesa (Wi-Fi do roteador da mesa); digite o IP da mesa (padrão 172.14.45.1).

## Ver o app sem a mesa
Na tela "Conectar à mesa" há o link "Ver o app sem a mesa (demonstração)": o app usa uma mesa simulada dentro dele
(canais 1 a 6 abertos com medidores animados, o resto fechado; escritas são aceitas e ecoadas como na mesa real).
Não grava nada em mesa nenhuma e não derruba o painel do PC. Código: `painel/frontend/src/mesaDireta/simulador.ts`.

## Fone e solo no app
A tela Sistema não existe no app, então o modal "Fone e solo" (modo de solo "Um por vez"/"Vários juntos", "Limpar todos os solos" e PRE/POST do fone em cada fonte) fica em **Configurações > Mesa > cartão "Fone e solo" > Abrir Fone e solo**. É o mesmo modal do painel do PC (`telas/sistema/Fone.tsx`). Só o administrador alcança (Configurações já é só dele no app direto); em perfil somente leitura os botões ficam desativados. A escrita vai pelo cliente direto (`ID_MODO_SOLO`, `ID_LIMPAR_SOLO` e os IDs de `fontesFone()` estão na lista permitida de `quadros.ts`, coberto por `telas/FoneNoApp.test.tsx`). **Não testado em aparelho nem na mesa.**

## Mesa com firmware 1.0.3 ou mais novo
A partir do 1.0.3 a mesa exige duas coisas que o app original faz e um WebSocket comum não faz:
1. **Header `Origin` igual ao endereço dela** (`http://192.168.1.1`). Com qualquer outro (`http://localhost`, que é o do WebView) ela fecha com 1008.
   O WebView não deixa o JavaScript escolher o Origin, então quem abre a conexão é o Android: `PonteSocket.java` (OkHttp), exposta como `AndroidMesaSocket`.
2. **Handshake 0xA1→0xA2→0xA3 e keepalive 0xA7 a cada ~200 ms**, calculados pelo WebAssembly oficial da Duonn.
   `mesaDireta/motorDuonn.ts` roda esse WASM no próprio app; `socketHandshake.ts` faz o handshake por cima do socket e só avisa "aberto" depois do 0xA3.
   O motor é preparado ANTES de abrir a conexão (a mesa desiste se a resposta demorar) e um segundo fica aquecido para a reconexão.

Os arquivos do WASM são do fabricante e **não vão para o git**: ficam em `software-original/oraculo_wasm/` (blob0..blob13.out) e o
`npm run front` os copia para dentro do app (`scripts/copiar_duonn.mjs`). Sem eles o build para com erro. Em navegador comum (fora do app) o modo direto só funciona com firmware anterior ao 1.0.3.
No PC, o equivalente é `ferramentas/sidecar_handshake.mjs` (usado pelo servidor Python).

Para gerar um APK de teste que instala AO LADO do de produção: `.\gradlew.bat assembleDebug -Pteste=true` (pacote `br.igreja.mesadigital.teste`).

## Detalhes que importam
- `androidScheme: "http"` e `usesCleartextTraffic="true"`: sem isso o Android bloqueia `ws://` (a mesa não tem HTTPS).
- O APK é assinado com a chave de depuração: serve para instalar direto, não para a Play Store.
- Ícone e nome ainda são os padrões do Capacitor (nome "Mesa Digital").
- Nomes de canais ficam no aparelho; cenas, mídia, medição, monitor e usuários não existem neste modo.
- Falta testar num celular real, com a mesa, à noite (amplificadores desligados).
