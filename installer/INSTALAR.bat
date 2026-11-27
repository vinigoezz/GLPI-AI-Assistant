@echo off
chcp 65001 >nul
title Instalador - IA local para o GLPI
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar-ia-glpi.ps1"
echo.
pause
