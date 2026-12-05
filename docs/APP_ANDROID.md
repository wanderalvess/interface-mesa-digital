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

## Detalhes que importam
- `androidScheme: "http"` e `usesCleartextTraffic="true"`: sem isso o Android bloqueia `ws://` (a mesa não tem HTTPS).
- O APK é assinado com a chave de depuração: serve para instalar direto, não para a Play Store.
- Ícone e nome ainda são os padrões do Capacitor (nome "Mesa Digital").
- Nomes de canais ficam no aparelho; cenas, mídia, medição, monitor e usuários não existem neste modo.
- Falta testar num celular real, com a mesa, à noite (amplificadores desligados).
