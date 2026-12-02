; Instalador de Aforia 360 (NSIS). Se compila en Linux con makensis, sin wine:
;   makensis -DVERSION=1.3.0 build-nsis/instalador.nsi
Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"

; Actualización silenciosa desde el programa: "Setup.exe /S /ACTUALIZAR".
; Conserva el acceso directo y el inicio con Windows tal como estaban y vuelve a abrir el programa.
Var teniaEscritorio
Var teniaAutoinicio

!ifndef VERSION
  !define VERSION "1.3.0"
!endif
!define APP "Aforia 360"
!define EXE "Aforia 360.exe"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aforia360"

Name "${APP}"
OutFile "..\dist\Aforia-360-Setup-${VERSION}.exe"
InstallDir "$PROGRAMFILES64\${APP}"
InstallDirRegKey HKLM "${UNINST_KEY}" "InstallLocation"
RequestExecutionLevel admin
BrandingText "${APP} ${VERSION} · Creado por Diego Rodríguez"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1034 "ProductName" "${APP}"
VIAddVersionKey /LANG=1034 "FileDescription" "Instalador de ${APP}"
VIAddVersionKey /LANG=1034 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1034 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1034 "LegalCopyright" "Diego Rodríguez"

!define MUI_ICON "..\resources\icon.ico"
!define MUI_UNICON "..\resources\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEFINISHPAGE_BITMAP "lateral.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "lateral.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "cabecera.bmp"
!define MUI_WELCOMEPAGE_TITLE "Bienvenido a ${APP} ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "Este asistente instala ${APP}, el programa para leer los computadores de flujo DL8000 e imprimir el tiquete de medición, el tiquete de despacho y la guía única.$\r$\n$\r$\nSi ya tiene una versión instalada se actualiza: el historial, la configuración y la licencia se conservan.$\r$\n$\r$\nPulse Siguiente para continuar."
!define MUI_LICENSEPAGE_CHECKBOX
!define MUI_COMPONENTSPAGE_NODESC
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir ${APP}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "licencia.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Spanish"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "${APP} necesita Windows de 64 bits."
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Section "Programa" SecPrograma
  SectionIn RO
  ; Si está abierto (incluso en la bandeja), se cierra para poder actualizar los archivos
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Sleep 800
  SetOutPath "$INSTDIR"
  ; Opciones de la instalación anterior (para respetarlas en la actualización silenciosa)
  StrCpy $teniaEscritorio "0"
  StrCpy $teniaAutoinicio "0"
  IfFileExists "$DESKTOP\${APP}.lnk" 0 +2
    StrCpy $teniaEscritorio "1"
  IfFileExists "$INSTDIR\autoinicio.flag" 0 +2
    StrCpy $teniaAutoinicio "1"
  ; Si se desmarca "Abrir al iniciar Windows" en una actualización, deja de arrancar solo
  Delete "$INSTDIR\autoinicio.flag"
  File /r "..\dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Desinstalar ${APP}.exe"

  CreateDirectory "$SMPROGRAMS\${APP}"
  CreateShortcut "$SMPROGRAMS\${APP}\${APP}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$SMPROGRAMS\${APP}\Desinstalar ${APP}.lnk" "$INSTDIR\Desinstalar ${APP}.exe"

  WriteRegStr HKLM "${UNINST_KEY}" "DisplayName" "${APP}"
  WriteRegStr HKLM "${UNINST_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINST_KEY}" "Publisher" "Diego Rodríguez"
  WriteRegStr HKLM "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKLM "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Desinstalar ${APP}.exe"'
  WriteRegDWORD HKLM "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINST_KEY}" "NoRepair" 1
SectionEnd

Section "Acceso directo en el escritorio" SecEscritorio
  ${If} ${Silent}
  ${AndIf} $teniaEscritorio != "1"
    Return
  ${EndIf}
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}"
SectionEnd

Section "Abrir al iniciar Windows" SecAutoinicio
  ${If} ${Silent}
  ${AndIf} $teniaAutoinicio != "1"
    Return
  ${EndIf}
  ; El programa lee este archivo y se registra para arrancar con Windows
  FileOpen $0 "$INSTDIR\autoinicio.flag" w
  FileClose $0
SectionEnd

Function .onInstSuccess
  ; En la actualización silenciosa no hay página final: se vuelve a abrir el programa
  ${If} ${Silent}
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
FunctionEnd

Function un.onInit
  SetRegView 64
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Sleep 800
  ; Solo se borra el programa. El historial (base de datos), la configuración y los PDF se conservan.
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\${APP}.lnk"
  RMDir /r "$SMPROGRAMS\${APP}"
  DeleteRegKey HKLM "${UNINST_KEY}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Aforia 360"
SectionEnd
