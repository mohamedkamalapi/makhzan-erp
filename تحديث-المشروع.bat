@echo off
chcp 65001 >nul
setlocal
title تحديث المشروع
echo.
echo   تحديث المشروع - جلاسبي فارما
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $here='%~dp0'.TrimEnd('\'); $tmp=Join-Path $env:TEMP ('makhzan-update-'+[guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $tmp -Force | Out-Null; $zip=Join-Path $tmp 'main.zip'; try { Invoke-WebRequest -Uri 'https://github.com/mohamedkamalapi/makhzan-erp/archive/refs/heads/main.zip' -OutFile $zip -UseBasicParsing -TimeoutSec 60 } catch { Write-Host 'مفيش نت أو التحميل فشل. اتأكد من الاتصال بالإنترنت وحاول تاني.' -ForegroundColor Red; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; exit 1 }; try { Expand-Archive -Path $zip -DestinationPath $tmp -Force } catch { Write-Host 'الملف اللي اتحمّل تالف. حاول تاني.' -ForegroundColor Red; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; exit 1 }; $src=Get-ChildItem -Path $tmp -Directory | Where-Object { $_.Name -like 'makhzan-erp-*' } | Select-Object -First 1; if (-not $src) { Write-Host 'مش لاقي ملفات المشروع جوه الأرشيف.' -ForegroundColor Red; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; exit 1 }; try { Get-ChildItem -Path $src.FullName -Force | Where-Object { $_.Name -ne 'README.md' } | ForEach-Object { Copy-Item -Path $_.FullName -Destination $here -Recurse -Force } } catch { Write-Host 'تعذر نسخ الملفات. اقفل التطبيق اللي شغال من الفولدر وحاول تاني.' -ForegroundColor Red; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; exit 1 }; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; Write-Host 'تم التحديث' -ForegroundColor Green"
if errorlevel 1 goto fail
echo.
echo   تم التحديث
echo.
pause
exit /b 0
:fail
echo.
echo   حصل خطأ - راجع الرسالة اللي فوق.
echo.
pause
exit /b 1
