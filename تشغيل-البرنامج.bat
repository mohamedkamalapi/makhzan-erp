@echo off
chcp 65001 >nul
setlocal
title تشغيل مخزن ERP
set "URL=https://mohamedkamalapi.github.io/makhzan-erp/"
echo.
echo   تشغيل برنامج المخزن - جلاسبي فارما
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $u='%URL%'; $exe=$null; foreach($p in @(\"$env:ProgramFiles (x86)\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe\",\"$env:ProgramFiles\Google\Chrome\Application\chrome.exe\",\"$env:ProgramFiles (x86)\Google\Chrome\Application\chrome.exe\")){ if(Test-Path $p){ $exe=$p; break } }; if(-not $exe){ Write-Host 'مفيش متصفح Edge أو Chrome على الجهاز. نزّل Edge من مايكروسوفت وحاول تاني.' -ForegroundColor Red; exit 1 }; $lnk=Join-Path ([Environment]::GetFolderPath('Desktop')) 'مخزن ERP.lnk'; $ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut($lnk); $s.TargetPath=$exe; $s.Arguments='--app='+$u+' --start-maximized'; $s.IconLocation=$exe; $s.WorkingDirectory=Split-Path $exe; $s.Description='مخزن ERP - جلاسبي فارما'; $s.Save(); Start-Process -FilePath $exe -ArgumentList ('--app='+$u),'--start-maximized'; Write-Host 'تم. فيه اختصار على الديسكتوب اسمه: مخزن ERP' -ForegroundColor Green"
if errorlevel 1 goto fail
echo.
echo   البرنامج فتح في نافذة لوحده زي أي أبليكيشن.
echo   المرة الجاية دوس على الاختصار اللي على الديسكتوب: مخزن ERP
echo.
pause
exit /b 0
:fail
echo.
echo   حصل خطأ - راجع الرسالة اللي فوق.
pause
exit /b 1
