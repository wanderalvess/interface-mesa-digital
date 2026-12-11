; Instalador da Mesa Digital AXIOS 24S (Inno Setup 6).
; Gerado por COMPILAR_INSTALADOR.bat:  iscc /DVersao=1.6.2 instalador\MesaDigital.iss
; Instala por usuario (sem pedir administrador) para o programa conseguir gravar config/PIN/cenas na propria pasta.

#ifndef Versao
  #define Versao "0.0.0"
#endif

[Setup]
AppId={{6B2F7C1E-3A54-4D0B-9E7A-5A10D5C24001}
AppName=Mesa Digital AXIOS 24S
AppVersion={#Versao}
AppPublisher=Mesa Digital
DefaultDirName={localappdata}\Programs\MesaDigital
DefaultGroupName=Mesa Digital
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=MesaDigital-Instalador-{#Versao}
SetupIconFile=..\painel\web\icone.ico
UninstallDisplayIcon={app}\MesaDigital.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
AppMutex=MesaDigitalAxios24S_Instancia
CloseApplications=yes
UsePreviousAppDir=yes

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos:"
Name: "iniciarcomwindows"; Description: "Iniciar a Mesa Digital junto com o Windows (servidor em segundo plano)"; GroupDescription: "Opções:"; Flags: unchecked

[Files]
; Programa. Dados da igreja (config, PIN, usuarios, cenas, backups) nunca entram no instalador.
Source: "..\dist\MesaDigital\*"; DestDir: "{app}"; Excludes: "config.json,usuarios.json,canais.json,presets.json,monitor_sessoes.json,auditoria.json,perfis.json,ACESSO_INICIAL.txt,modo_abertura.txt,mesa_digital_erro.log,cenas\*,backup-dados\*"; Flags: recursesubdirs createallsubdirs ignoreversion
; Configuracao inicial so na primeira instalacao (nao sobrescreve a de quem ja usa).
Source: "..\painel\config.exemplo.json"; DestDir: "{app}"; DestName: "config.json"; Flags: onlyifdoesntexist
Source: "..\painel\canais.json"; DestDir: "{app}"; Flags: onlyifdoesntexist

[Icons]
Name: "{autoprograms}\Mesa Digital\Mesa Digital"; Filename: "{app}\MesaDigital.exe"; WorkingDir: "{app}"
Name: "{autoprograms}\Mesa Digital\Mesa Digital (janela do computador)"; Filename: "{app}\MesaDigital.exe"; Parameters: "--janela"; WorkingDir: "{app}"
Name: "{autoprograms}\Mesa Digital\Mesa Digital (no navegador)"; Filename: "{app}\MesaDigital.exe"; Parameters: "--browser"; WorkingDir: "{app}"
Name: "{autoprograms}\Mesa Digital\Mesa Digital (só servidor)"; Filename: "{app}\MesaDigital.exe"; Parameters: "--servidor"; WorkingDir: "{app}"
Name: "{autoprograms}\Mesa Digital\Escolher modo de abertura"; Filename: "{app}\MesaDigital.exe"; Parameters: "--perguntar"; WorkingDir: "{app}"
Name: "{autoprograms}\Mesa Digital\Desinstalar"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Mesa Digital"; Filename: "{app}\MesaDigital.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "MesaDigitalAxios24S"; ValueData: """{app}\MesaDigital.exe"" --minimized"; Tasks: iniciarcomwindows; Flags: uninsdeletevalue

[Run]
Filename: "{app}\MesaDigital.exe"; Description: "Abrir a Mesa Digital agora"; WorkingDir: "{app}"; Flags: nowait postinstall skipifsilent
; Atualizacao feita pelo proprio painel (instalacao silenciosa): abre o programa de novo.
Filename: "{app}\MesaDigital.exe"; WorkingDir: "{app}"; Flags: nowait; Check: WizardSilent

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM MesaDigital.exe"; Flags: runhidden; RunOnceId: "MatarMesa"
