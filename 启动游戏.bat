@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 星星小屋
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js。请从官网下载并安装 LTS 版：
  echo https://nodejs.org/en/download
  echo 安装完成后，请关闭此窗口，再次双击启动游戏。
  pause
  exit /b 1
)
node serve.cjs --open
if errorlevel 1 pause
