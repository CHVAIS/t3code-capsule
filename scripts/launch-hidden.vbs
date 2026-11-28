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
