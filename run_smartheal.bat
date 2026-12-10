@echo off
title SmartHeal Launcher
echo ========================================================
echo   SmartHeal - Wound Image Processing & Healing Analytics
echo ========================================================
echo.

cd /d "%~dp0"

if not exist "backend\.venv\Scripts\python.exe" (
    echo [1/4] Creating Python virtual environment...
    python -m venv backend\.venv
    backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
)

if not exist "frontend\node_modules" (
    echo [2/4] Installing frontend dependencies...
    pushd frontend
    call npm install
    popd
)

echo [3/4] Starting Flask Backend API on http://127.0.0.1:5000 ...
start "SmartHeal Backend (Flask)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python.exe app.py"

echo [4/4] Starting React + Vite Frontend on http://localhost:5174 ...
start "SmartHeal Frontend (Vite)" cmd /k "cd /d "%~dp0frontend" && npm run dev -- --port 5174"

echo.
echo Both servers are starting! Open http://localhost:5174 in your browser.
echo.
pause
