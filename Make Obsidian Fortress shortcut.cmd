@echo off
rem Creates "Obsidian Fortress.lnk" in this folder: a shortcut that opens Obsidian Fortress and has its icon.
rem Keep this file, obsidianfortress.ico and obsidianfortress.html in the same folder.
rem Nothing is installed. If you move the folder, run this again.
setlocal DisableDelayedExpansion
set "APP_HOME=%~dp0"
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; try { $d=$env:APP_HOME.TrimEnd('\'); $i=Join-Path $d 'obsidianfortress.ico'; $p=Join-Path $d 'obsidianfortress.html'; foreach($f in 'obsidianfortress.ico','obsidianfortress.html'){ if(-not (Test-Path -LiteralPath (Join-Path $d $f))){ throw ($f+' was not found next to this file.') } }; $n=Join-Path $d 'Obsidian Fortress.lnk'; $t=Join-Path (New-Object -ComObject Scripting.FileSystemObject).GetFolder($env:TEMP).ShortPath ('app-'+$PID+'.lnk'); $b=(New-Object -ComObject WScript.Shell).CreateShortcut($t); $b.TargetPath=$env:ComSpec; $b.Description='Obsidian Fortress'; $b.Save(); Move-Item -LiteralPath $t -Destination $n -Force; $l=(New-Object -ComObject Shell.Application).NameSpace($d).ParseName('Obsidian Fortress.lnk').GetLink; $l.Path=$p; $l.WorkingDirectory=$d; $l.ShowCommand=1; $l.SetIconLocation($i,0); $l.Save(); Write-Host 'Done. Created Obsidian Fortress.lnk. You can move it to your Desktop.' } catch { Write-Host $_.Exception.Message; exit 1 }"
set "APP_RESULT=%errorlevel%"
if not defined APP_QUIET pause
exit /b %APP_RESULT%
