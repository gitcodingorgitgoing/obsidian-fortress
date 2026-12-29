@echo off
rem Checks how well your real vault is protected. It never opens the vault.
rem It saves the result beside this file, for the Obsidian Fortress page to show.
where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found. Install it from python.org, then try again.
  if not defined APP_QUIET pause
  exit /b 1
)
python "%~dp0fortress_check.py"
set "APP_RESULT=%errorlevel%"
echo.
if "%APP_RESULT%"=="0" (echo Done. Go back to the Obsidian Fortress page to see it.) else (echo The check did not finish. Nothing was changed.)
if not defined APP_QUIET pause
exit /b %APP_RESULT%
