@echo off
rem Starts the system using MySQL. Open http://localhost:8080 when it says "Started BillingApplication".
rem The database login is read from start.local.bat (kept on this PC only, never uploaded).
rem Create it with these two lines:
rem   set DB_USERNAME=buffalo
rem   set DB_PASSWORD=your-password
if exist "%~dp0start.local.bat" call "%~dp0start.local.bat"
rem Supabase: if supabase.local.bat exists (see supabase.local.example.bat) the data lives in Supabase instead of MySQL.
if exist "%~dp0supabase.local.bat" call "%~dp0supabase.local.bat" && echo Using the Supabase database
if not defined DB_USERNAME set DB_USERNAME=root

cd /d "%~dp0frontend"
if not exist node_modules call npm install
call npm run build || goto :error

cd /d "%~dp0backend"
start "" cmd /c "timeout /t 25 >nul && start http://localhost:8080"
call mvnw.cmd spring-boot:run
goto :eof

:error
echo Build failed.
pause
