@echo off
title Questlog Mobile - iPhone Server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8765
pause
