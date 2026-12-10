!macro NSIS_HOOK_PREINSTALL
  ; Silently remove legacy Electron Rivulet installation if present
  StrCpy $0 0
  loop_hkcu:
    EnumRegKey $1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall" $0
    StrCmp $1 "" done_hkcu
    IntOp $0 $0 + 1
    ReadRegStr $2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$1" "DisplayName"
    StrCmp $2 "Rivulet" 0 loop_hkcu
    ReadRegStr $3 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$1" "UninstallString"
    StrCmp $3 "" loop_hkcu
    ; Electron-builder uses "Uninstall Rivulet.exe", Tauri uses "uninstall.exe"
    Push $3
    Push "Uninstall Rivulet.exe"
    Call StrStrPreinstall
    Pop $4
    StrCmp $4 "" loop_hkcu
    ExecWait 'cmd.exe /C taskkill /F /IM "Rivulet.exe" >nul 2>&1'
    ExecWait '$3 /S'
  done_hkcu:
!macroend

Function StrStrPreinstall
  Exch $R1 ; needle
  Exch
  Exch $R2 ; haystack
  Push $R3
  Push $R4
  Push $R5
  StrLen $R3 $R1
  StrCpy $R4 0
  loop:
    StrCpy $R5 $R2 $R3 $R4
    StrCmp $R5 $R1 done
    StrCmp $R5 "" done
    IntOp $R4 $R4 + 1
    Goto loop
  done:
    StrCpy $R1 $R2 "" $R4
    Pop $R5
    Pop $R4
    Pop $R3
    Pop $R2
    Exch $R1
FunctionEnd
