@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 星星小屋
echo.
echo   正在启动…… 浏览器会自动打开。
echo.
start "" http://127.0.0.1:5177/
node serve.cjs
echo.
echo   服务已停止。如果上面提示端口被占用，请用提示里的新地址打开。
pause