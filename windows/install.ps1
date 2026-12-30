$ErrorActionPreference = 'Stop'
$dest = Join-Path $env:LOCALAPPDATA 'SayPlay\app'
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item (Join-Path $PSScriptRoot '*') $dest -Force
$sh = New-Object -ComObject WScript.Shell
foreach ($place in 'Desktop', 'Programs') {
  $l = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath($place)) 'SayPlay.lnk'))
  $l.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
  $l.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$dest\launch.ps1`""
  $l.IconLocation = "$dest\icon.ico"
  $l.WorkingDirectory = $dest
  $l.WindowStyle = 7
  $l.Description = 'Say Play music'
  $l.Save()
}
Start-Process (Join-Path ([Environment]::GetFolderPath('Desktop')) 'SayPlay.lnk')
Write-Host 'SayPlay is installed. Look for its icon on your Desktop.'
