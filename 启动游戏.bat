@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 星星小屋
node serve.cjs --open
if errorlevel 1 pause
