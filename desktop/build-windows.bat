@echo off
setlocal
cd /d "%~dp0.."
echo Installing root dependencies if needed...
if not exist "node_modules" call npm install
cd /d "%~dp0"
echo Installing desktop packager dependencies...
if not exist "node_modules" call npm install
echo Building standalone Windows .exe...
call npm run build:exe
echo.
echo Done! Your standalone FolioPress .exe is inside: desktop\release
pause
