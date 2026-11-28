Function IsInjectorRunning()
  On Error Resume Next
  IsInjectorRunning = False
  Dim wmi, procs
  Set wmi = GetObject("winmgmts:\\.\root\cimv2")
  If Err.Number <> 0 Or wmi Is Nothing Then Exit Function
  Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE Name = 'node.exe' AND CommandLine LIKE '%injector.mjs%'")
  If Err.Number = 0 And Not procs Is Nothing Then
    If procs.Count > 0 Then IsInjectorRunning = True
  End If
  On Error GoTo 0
End Function

If IsInjectorRunning() Then WScript.Quit 0

Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

rootDir = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
shell.CurrentDirectory = rootDir

nodeBin = shell.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe")
If Not fso.FileExists(nodeBin) Then
  altBin = shell.ExpandEnvironmentStrings("%LocalAppData%\Programs\nodejs\node.exe")
  If fso.FileExists(altBin) Then
    nodeBin = altBin
  Else
    nodeBin = "node"
  End If
End If

shell.Run """" & nodeBin & """ ""src\injector.mjs"" --relaunch-if-no-cdp", 0, False
