# Como lançar uma versão e como atualizar o PC da igreja

Duas partes: **lançar** (você, no computador de desenvolvimento) e **atualizar** (no PC da igreja). A atualização troca **só o programa**; os dados da igreja não mudam.

## 1. Lançar uma versão (desenvolvimento)

Na raiz do projeto, com tudo commitado:

```powershell
painel\.venv\Scripts\python.exe ferramentas\lancar_versao.py minor --simular
```

A simulação mostra a versão nova e as notas (os títulos dos commits desde a última versão) sem alterar nada. Para lançar de verdade, tire o `--simular`:

```powershell
painel\.venv\Scripts\python.exe ferramentas\lancar_versao.py minor
```

`minor` = novidades (1.3.0 → 1.4.0), `patch` = só correções (1.3.1), `major` = mudança grande, ou um número exato como `1.4.2`.

O que o comando faz, nesta ordem, e **para se algo falhar**:
1. Recusa se houver alteração sem commit.
2. Roda os testes Python.
3. Roda o front novo: tipos, lint, testes e build. Se o build (`painel/web/novo`) mudar ao refazer, ele recusa: o front que vai no `.exe` estava desatualizado. Faça o commit e rode de novo.
4. Atualiza `painel/servidor/versao.py` e o `CHANGELOG.md`, cria o commit "Versão X", a tag `vX` e envia ao GitHub.
5. O GitHub Actions (`.github/workflows/release.yml`) repete os testes, compila o `.exe` e gera o instalador (`MesaDigital-Instalador-X.Y.Z.exe`, Inno Setup) e publica a Release com ele (acompanhe em *Actions*).

Antes de lançar a primeira versão com as novidades de 27 e 28/11, faça o teste guiado na mesa ([O_QUE_FALTA.md](O_QUE_FALTA.md), item A1).

## 2. Atualizar o PC da igreja

### Pelo próprio painel (o jeito normal)
Quando sai uma versão nova, o **administrador** vê uma faixa no topo: "Versão X disponível". O painel consulta a última Release pública do GitHub ao abrir e de hora em hora (sem login). Opções da faixa:
- **Atualizar agora**: o painel baixa o instalador, **confere o código SHA-256** que o GitHub publica na Release (se não bater, não instala nada), fecha por uns segundos, instala por cima da pasta atual (só o programa; os dados não mudam) e **abre sozinho de novo**. A página recarrega quando a versão nova responde. Faça fora do culto: durante a troca o painel fica fora do ar (a mesa continua como está).
- **Ver novidades**: abre a página da Release.
- **Depois**: esconde o aviso daquela versão neste aparelho (uma versão ainda mais nova avisa de novo).

Em **Sistema** aparece a versão atual e o botão **Procurar atualização** (consulta na hora).

Só instala sozinho no programa instalado (`MesaDigital.exe`, Windows). Rodando pelo Python, ou sem internet, só avisa. Só o administrador consegue instalar; o servidor só baixa do repositório do projeto, só aceita o arquivo `MesaDigital-Instalador-X.Y.Z.exe` e exige o hash.

### À mão (se o painel não abrir ou estiver sem internet)
Baixe o `MesaDigital-Instalador-X.Y.Z.exe` na [página de Releases](https://github.com/wanderalvess/interface-mesa-digital/releases) e execute. Ele atualiza o programa e **não mexe nos dados**: `config.json` (IP da mesa e PIN), `canais.json`, `usuarios.json`, `presets.json`, `perfis.json` e a pasta `cenas`. Se o programa estava numa pasta fora do padrão, escolha essa mesma pasta quando o instalador perguntar.

### Instalação nova (primeira vez)
Execute o instalador (não pede administrador). Ele instala em `%LOCALAPPDATA%\Programs\MesaDigital`, cria os atalhos no Menu Iniciar (um para cada modo: janela, navegador ou só servidor) e, se você quiser, na Área de Trabalho. Na **primeira execução** o programa pede para você **criar o PIN do administrador** (só no computador onde está instalado) e oferece um passo a passo opcional: achar a mesa na rede, modo demonstração e como conectar celular, tablet e navegador. Se aparecer um aviso do Windows (SmartScreen), escolha *Mais informações → Executar assim mesmo*.

## O que a atualização nunca toca
`config.json`, `canais.json`, `usuarios.json`, `presets.json`, `perfis.json`, `modo_abertura.txt` e as pastas `cenas` e `backup-dados`. O teste `painel/testes/test_atualizador.py` falha se o instalador passar a levar ou apagar esses arquivos. Desinstalar também não apaga os dados.

## Limitações conhecidas
- Versões instaladas pelo `.zip` antigo (até a 1.6.2) não enxergam o instalador: atualize uma vez **à mão**, executando o instalador, e daí em diante pelo painel.
- O `.exe` não é assinado, então o Windows pode avisar na primeira vez.
- A API pública do GitHub limita consultas sem login (60 por hora por endereço). O painel consulta de hora em hora e guarda o resultado, então não chega perto.
- O que mudar nos arquivos de dados em versões futuras (ex.: um campo novo no `config.json`) o programa precisa tratar como "ausente"; hoje os dados antigos continuam valendo.
