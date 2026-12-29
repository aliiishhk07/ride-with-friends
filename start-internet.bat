@echo off
echo First start start-multiplayer.bat and keep it open.
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo cloudflared is not installed. Run this once in PowerShell, then open this file again:
  echo     winget install --id Cloudflare.cloudflared
  pause
  exit /b 1
)
echo Look below for a link ending in trycloudflare.com. Open it yourself, create the room, then send the invite.
cloudflared tunnel --url http://localhost:8080
pause
