@echo off
rem Starts the system WITHOUT MySQL, using a small built-in test database (backend\data\devdb).
rem Good for trying things out. Use start.bat for real use with MySQL.
cd /d "%~dp0frontend"
if not exist node_modules call npm install
call npm run build || goto :error

cd /d "%~dp0backend"
start "" cmd /c "timeout /t 25 >nul && start http://localhost:8080"
call mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev
goto :eof

:error
echo Build failed.
pause
