# Creates the desktop shortcut, named after branding.json (run again if the project folder moves).
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$brand = Get-Content (Join-Path $root "branding.json") -Raw | ConvertFrom-Json
$name = if ($brand.name) { $brand.name } else { "Supply Signal" }
$node = (Get-Command node).Source
$desktop = [Environment]::GetFolderPath("Desktop")
$link = Join-Path $desktop "$name.lnk"
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
# conhost --headless: no console window flashes on the screen
$shortcut.TargetPath = Join-Path $env:SystemRoot "System32\conhost.exe"
$shortcut.Arguments = "--headless `"$node`" `"$(Join-Path $root 'scripts\launch.mjs')`""
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = "$(Join-Path $root 'launcher\supply-signal.ico'),0"
$shortcut.Description = "$name - $($brand.tagline)"
$shortcut.Save()
Write-Output "Shortcut created: $link"
