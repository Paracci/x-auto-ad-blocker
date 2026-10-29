param(
    [Parameter(Mandatory=$true)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId,
    [ValidateSet('Chrome','Edge','Brave')][string]$Browser = 'Chrome'
)
$ErrorActionPreference = 'Stop'
$runtime = (Get-Command node.exe -ErrorAction Stop).Source
$installRoot = Split-Path -Parent $PSScriptRoot
# Fixed launcher quotes both Unicode/space-containing paths; no PATH lookup at runtime.
$launcher = Join-Path $PSScriptRoot 'native-host.bat'
$bootstrap = Join-Path $PSScriptRoot 'update-bootstrap.js'
$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText($launcher, "@echo off`r`nchcp 65001 >nul`r`n`"$runtime`" `"$bootstrap`"`r`n", $utf8)
$manifestPath = Join-Path $PSScriptRoot 'com.paracci.x_updater.json'
$manifest = @{ name = 'com.paracci.x_updater'; description = 'Paracci X signed GitHub updater'; path = $launcher; type = 'stdio'; allowed_origins = @("chrome-extension://$ExtensionId/") }
[IO.File]::WriteAllText($manifestPath, ($manifest | ConvertTo-Json), $utf8)
$vendor = @{Chrome='Google\Chrome';Edge='Microsoft\Edge';Brave='BraveSoftware\Brave-Browser'}[$Browser]
$key = "HKCU:\Software\$vendor\NativeMessagingHosts\com.paracci.x_updater"
New-Item -Path $key -Force | Out-Null
Set-Item -LiteralPath $key -Value $manifestPath
Write-Host "Updater registered for $Browser and extension $ExtensionId."
if (Test-Path -LiteralPath (Join-Path $installRoot '.git')) { Write-Host 'Development checkout: update checks work; automatic installation is disabled. Use a release installation to apply updates.' }
