@echo off
echo ================================================
echo   CSRF Attack Simulation - Starting Servers
echo ================================================
echo.

echo Starting Bank App on http://localhost:5000 ...
start "Bank App" cmd /k "cd /d %~dp0 && node bank-app.js"

timeout /t 2 /nobreak > nul

echo Starting Attacker Site on http://localhost:8080 ...
start "Attacker Site" cmd /k "cd /d %~dp0 && node attacker-app.js"

echo.
echo ================================================
echo   Both servers started!
echo.
echo   Bank App:      http://localhost:5000
echo   Attacker Site: http://localhost:8080
echo.
echo   Login:  alice / password123
echo   Admin:  http://localhost:5000/admin
echo ================================================
echo.
pause
