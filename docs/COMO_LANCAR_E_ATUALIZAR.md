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
5. O GitHub Actions (`.github/workflows/release.yml`) repete os testes, compila o `.exe` e publica a Release com o `.zip` (acompanhe em *Actions*). O zip leva o `ATUALIZAR.bat`.

Antes de lançar a primeira versão com as novidades de 27 e 28/11, faça o teste guiado na mesa ([O_QUE_FALTA.md](O_QUE_FALTA.md), item A1).

## 2. Atualizar o PC da igreja

Cada instalação guarda os dados ao lado do `MesaDigital.exe`: `config.json` (IP da mesa e PIN), `canais.json` (nomes de canais e AUX), `usuarios.json`, `presets.json`, `perfis.json` e a pasta `cenas`. **Copiar a pasta nova por cima da antiga apagaria isso.** Use o `ATUALIZAR.bat`:

1. Baixe o `.zip` da Release (repositório privado: precisa estar logado no GitHub).
2. Extraia em **outra** pasta, por exemplo `Downloads\MesaDigital`.
3. Abra o `ATUALIZAR.bat` que está dentro dela. Se o programa não estiver em `C:\MesaDigital`, ele pergunta a pasta.
4. Responda **S**. Ele fecha o programa, guarda uma cópia dos dados em `backup-dados\AAAA-MM-DD_HHMM` dentro da pasta instalada, troca só o `MesaDigital.exe` e a pasta `_internal`, e oferece abrir o programa.

Se algo der errado, os dados continuam intactos e a cópia está em `backup-dados`. Para voltar atrás, instale de novo a versão anterior do mesmo jeito.

Para automatizar: `ATUALIZAR.bat C:\MesaDigital /s` (sem perguntas).

### Instalação nova (primeira vez)
Extraia o `.zip` na pasta definitiva (ex.: `C:\MesaDigital`) e abra o `MesaDigital.exe`. Na **primeira execução** o programa gera o PIN de acesso e a senha do usuário `admin` e mostra numa janela (também ficam em `ACESSO_INICIAL.txt`, ao lado do `config.json`). **Anote e apague o arquivo**; a janela volta a aparecer enquanto ele existir. Se aparecer um aviso do Windows na primeira vez (SmartScreen), escolha *Mais informações → Executar assim mesmo*.

## O que a atualização nunca toca
`config.json`, `canais.json`, `usuarios.json`, `presets.json`, `perfis.json`, `ACESSO_INICIAL.txt` e a pasta `cenas`. O teste `painel/testes/test_config_seguro.py` falha se o `ATUALIZAR.bat` passar a mexer nesses arquivos.

## Limitações conhecidas
- Não há atualização automática de dentro do programa: o repositório é privado e o download da Release exige login no GitHub. Se o repositório virar público, dá para o programa avisar "há versão nova" e baixar sozinho.
- O `.exe` não é assinado, então o Windows pode avisar na primeira vez.
- O que mudar nos arquivos de dados em versões futuras (ex.: um campo novo no `config.json`) o programa precisa tratar como "ausente"; hoje os dados antigos continuam valendo.
