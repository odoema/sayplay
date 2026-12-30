# Opens SayPlay in its own window and serves its files to this laptop only.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$url = 'http://localhost:47615/'
$data = Join-Path $env:LOCALAPPDATA 'SayPlay\profile'
function Fail($m) { Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show($m, 'SayPlay'); exit 1 }
$exe = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) { Fail 'SayPlay needs Google Chrome or Microsoft Edge.' }
$opts = @("--app=$url", "--user-data-dir=`"$data`"", '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--no-default-browser-check', '--window-size=1120,820')

$first = $false
$mutex = New-Object System.Threading.Mutex($true, 'SayPlayApp', [ref]$first)
if (-not $first) { Start-Process $exe -ArgumentList $opts; exit }

$web = New-Object System.Net.HttpListener
$web.Prefixes.Add($url)
try { $web.Start() } catch { Fail 'SayPlay could not start: port 47615 is being used by another program.' }
$types = @{ 'index.html' = 'text/html; charset=utf-8'; 'app.js' = 'text/javascript; charset=utf-8'; 'icon.png' = 'image/png'; 'manifest.webmanifest' = 'application/manifest+json' }
$app = Start-Process $exe -ArgumentList $opts -PassThru
try {
  $next = $web.GetContextAsync()
  while (-not $app.HasExited) {
    if (-not $next.Wait(500)) { continue }
    $c = $next.Result
    $next = $web.GetContextAsync()
    try {
      $name = $c.Request.Url.AbsolutePath.TrimStart('/')
      if (-not $name) { $name = 'index.html' }
      if ($types.ContainsKey($name)) {
        $bytes = [IO.File]::ReadAllBytes((Join-Path $root $name))
        $c.Response.ContentType = $types[$name]
        $c.Response.Headers.Add('Cache-Control', 'no-cache')
        $c.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } else { $c.Response.StatusCode = 404 }
      $c.Response.Close()
    } catch { }
  }
} finally { $web.Stop(); $mutex.ReleaseMutex() }
