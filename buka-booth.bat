@echo off
setlocal
cd /d "%~dp0"

rem Untuk memakai versi Vercel, ganti alamat ini. Server lokal tidak akan dinyalakan.
set "ALAMAT=http://localhost:8107"

set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" (
  echo Google Chrome tidak ditemukan. Pasang Chrome dulu.
  pause
  exit /b 1
)

if not "%ALAMAT%"=="http://localhost:8107" goto buka

if not exist node_modules call npm install || goto gagal
if not exist dist\index.html call npm run build || goto gagal
start "Server Photobooth" /min node server\lokal.js

for /l %%i in (1,1,20) do (
  curl -s -o nul "%ALAMAT%/" && goto buka
  timeout /t 1 /nobreak >nul
)

:gagal
echo Booth gagal dinyalakan. Baca pesan di atas.
pause
exit /b 1

:buka
rem Profil terpisah: tanda --kiosk-printing diabaikan kalau Chrome biasa sudah terbuka.
start "" "%CHROME%" --user-data-dir="%LocalAppData%\Photobooth" --no-first-run --kiosk-printing --start-fullscreen --app="%ALAMAT%/"
