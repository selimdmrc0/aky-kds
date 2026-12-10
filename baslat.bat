@echo off
chcp 65001 >nul
setlocal
set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"
set "PGBIN=C:\Program Files\PostgreSQL\15\bin"

echo ==================================================
echo   AKY-KDS Tum Servisler Baslatiliyor...
echo ==================================================

:: 1) PostgreSQL (Port 5433)
"%PGBIN%\pg_isready.exe" -h localhost -p 5433 >nul 2>&1
if errorlevel 1 (
    echo [1/4] PostgreSQL 15 baslatiliyor ^(port 5433^)...
    if exist "%ROOT%\backend\.pgdata\postmaster.pid" del /f /q "%ROOT%\backend\.pgdata\postmaster.pid" >nul 2>&1
    "%PGBIN%\pg_ctl.exe" -D "%ROOT%\backend\.pgdata" -l "%ROOT%\backend\.pgdata.log" -o "-p 5433" -w start
    if errorlevel 1 (
        echo HATA: PostgreSQL baslatilamadi!
        pause
        exit /b 1
    )
) else (
    echo [1/4] PostgreSQL 15 zaten calisiyor ^(port 5433^).
)

:: 2) FastAPI Model Servisi (Port 8000)
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 (
    echo [2/4] FastAPI Model Servisi baslatiliyor ^(port 8000^)...
    start "AKY-KDS Model (8000)" /D "%ROOT%\model" /min cmd /k ".\.venv\Scripts\python.exe -m uvicorn service.main:app --host 127.0.0.1 --port 8000"
) else (
    echo [2/4] FastAPI Model Servisi zaten calisiyor ^(port 8000^).
)

:: 3) NestJS Klinik API (Port 3000)
if not exist "%ROOT%\backend\dist\src\main.js" (
    echo [3/4] Backend derleniyor ^(npm run build^)...
    pushd "%ROOT%\backend"
    call npm run build
    popd
)
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 (
    echo [3/4] NestJS Klinik API baslatiliyor ^(port 3000^)...
    start "AKY-KDS Backend (3000)" /D "%ROOT%\backend" /min cmd /k "npm start"
) else (
    echo [3/4] NestJS Klinik API zaten calisiyor ^(port 3000^).
)

:: 4) React + Vite Onyuz (Port 5173)
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }" >nul 2>&1
if errorlevel 1 (
    echo [4/4] React + Vite Onyuz baslatiliyor ^(port 5173^)...
    start "AKY-KDS Frontend (5173)" /D "%ROOT%\frontend" /min cmd /k "npm run dev"
) else (
    echo [4/4] React + Vite Onyuz zaten calisiyor ^(port 5173^).
)

echo.
echo Servislerin hazir olmasi bekleniyor...
powershell -NoProfile -Command ^
  "$urls = @('http://127.0.0.1:8000/health','http://127.0.0.1:3000/api/health','http://localhost:5173');" ^
  "foreach ($u in $urls) {" ^
  "  $ok = $false;" ^
  "  for ($i=0; $i -lt 60; $i++) {" ^
  "    try { $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {}" ^
  "    Start-Sleep -Milliseconds 500;" ^
  "  }" ^
  "  if ($ok) { Write-Host ('  HAZIR: ' + $u) -ForegroundColor Green } else { Write-Host ('  ZAMAN ASIMI: ' + $u) -ForegroundColor Red; exit 1 }" ^
  "}"

if errorlevel 1 (
    echo.
    echo Bazi servisler zamaninda yanit vermedi. Alt cubuktaki terminal pencerelerini kontrol edin.
    pause
    exit /b 1
)

echo.
echo ==================================================
echo   Tum servisler hazir! Tarayici aciliyor...
echo   Adres : http://localhost:5173
echo   Hekim : hekim@akykds.local / Hekim123!
echo   Admin : yonetici@akykds.local / Admin123!
echo   Kapatmak icin: durdur.bat dosyasini calistirin.
echo ==================================================
start "" "http://localhost:5173"
timeout /t 4 >nul
endlocal
