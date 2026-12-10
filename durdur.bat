@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "PGBIN=C:\Program Files\PostgreSQL\15\bin"

echo ==================================================
echo   AKY-KDS Servisleri Durduruluyor...
echo ==================================================

:: 1) Vite (5173), NestJS (3000), FastAPI (8000) sureclerini ve pencerelerini durdur
powershell -NoProfile -Command ^
  "foreach ($port in @(5173, 3000, 8000)) {" ^
  "  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue;" ^
  "  foreach ($c in $conns) {" ^
  "    if ($c.OwningProcess -gt 0) {" ^
  "      Write-Host ('Port ' + $port + ' sureci kapatiliyor (PID ' + $c.OwningProcess + ')...');" ^
  "      Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue;" ^
  "    }" ^
  "  }" ^
  "}"
taskkill /FI "WINDOWTITLE eq AKY-KDS*" /F >nul 2>&1

:: 2) PostgreSQL 15 (Port 5433) temiz kapatma
"%PGBIN%\pg_isready.exe" -h localhost -p 5433 >nul 2>&1
if not errorlevel 1 (
    echo PostgreSQL 15 kapatiliyor ^(port 5433^)...
    "%PGBIN%\pg_ctl.exe" -D "%ROOT%\backend\.pgdata" -m fast stop
) else (
    echo PostgreSQL 15 zaten kapali.
)

echo.
echo Tum AKY-KDS servisleri durduruldu.
timeout /t 3 >nul
endlocal
