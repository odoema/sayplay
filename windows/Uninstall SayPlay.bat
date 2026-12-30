@echo off
echo This removes SayPlay and its saved playlist. Close SayPlay first.
choice /m "Remove SayPlay"
if errorlevel 2 exit /b
powershell -NoProfile -Command "foreach($p in 'Desktop','Programs'){Remove-Item (Join-Path ([Environment]::GetFolderPath($p)) 'SayPlay.lnk') -ErrorAction SilentlyContinue}; Remove-Item (Join-Path $env:LOCALAPPDATA 'SayPlay') -Recurse -Force"
pause
