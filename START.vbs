Option Explicit
Dim fso, sh, url, here, desk, exe, lnk
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh  = CreateObject("WScript.Shell")
url  = "https://mohamedkamalapi.github.io/makhzan-erp/"
here = fso.GetParentFolderName(WScript.ScriptFullName)
exe  = ""

exe = FindBrowser(fso, sh)
If exe = "" Then
  MsgBox "Microsoft Edge or Google Chrome was not found on this PC." & vbCrLf & "Install Microsoft Edge, then run START.vbs again.", 16, "Makhzan ERP"
  WScript.Quit 1
End If

On Error Resume Next
desk = sh.SpecialFolders("Desktop")
Set lnk = sh.CreateShortcut(desk & "\Makhzan ERP.lnk")
lnk.TargetPath = exe
lnk.Arguments = "--app=" & url & " --start-maximized"
If fso.FileExists(here & "\app.ico") Then
  lnk.IconLocation = here & "\app.ico"
Else
  lnk.IconLocation = exe & ",0"
End If
lnk.WorkingDirectory = fso.GetParentFolderName(exe)
lnk.Description = "Makhzan ERP"
lnk.Save
If Err.Number <> 0 Then
  MsgBox "Could not create the desktop shortcut: " & Err.Description, 16, "Makhzan ERP"
  Err.Clear
End If
On Error GoTo 0

sh.Run """" & exe & """ --app=" & url & " --start-maximized", 1, False

Function FindBrowser(f, s)
  Dim p, list, i
  list = Array( _
    s.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe", _
    s.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe", _
    s.ExpandEnvironmentStrings("%ProgramFiles%") & "\Google\Chrome\Application\chrome.exe", _
    s.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Google\Chrome\Application\chrome.exe", _
    s.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Google\Chrome\Application\chrome.exe")
  FindBrowser = ""
  For i = 0 To UBound(list)
    p = list(i)
    If InStr(p, "%") = 0 Then
      If f.FileExists(p) Then
        FindBrowser = p
        Exit Function
      End If
    End If
  Next
End Function
