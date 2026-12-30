@echo off
title Installing SayPlay
if not exist "%~dp0app\install.ps1" (
  echo Please right-click the zip, choose Extract All, then run this again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\install.ps1"
if errorlevel 1 pause
