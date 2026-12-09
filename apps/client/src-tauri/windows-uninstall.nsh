; Tauri's uninstall page already has a delete-app-data checkbox, unchecked by default.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode = 1
  ${OrIf} $PassiveMode = 1
  ${OrIf} ${Silent}
    StrCpy $DeleteAppDataCheckboxState 0
  ${ElseIf} $DeleteAppDataCheckboxState = 1
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    ClearErrors
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --review-uninstall' $R0
    ${If} ${Errors}
      Abort
    ${EndIf}
    ${If} $R0 != 17
      Abort
    ${EndIf}
    ; The helper has cleared the reviewed files. Skip the stock recursive AppData deletion.
    StrCpy $DeleteAppDataCheckboxState 0
  ${EndIf}
!macroend
