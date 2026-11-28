# Creates a "Motion Foundry" shortcut on the Desktop pointing at the packaged app.
$exe = Join-Path $PSScriptRoot '..\release\Motion Foundry-win32-x64\Motion Foundry.exe' | Resolve-Path
$desk = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desk 'Motion Foundry.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = "$exe"
$s.WorkingDirectory = Split-Path "$exe"
$s.IconLocation = "$exe,0"
$s.Description = 'Motion Foundry video studio'
$s.Save()
Get-Item $lnk | Select-Object FullName, Length
