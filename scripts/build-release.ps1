$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $projectRoot
try {
    node scripts/check-syntax.js
    if ($LASTEXITCODE -ne 0) { throw 'Syntax validation failed.' }
    node --test test/*.test.js
    if ($LASTEXITCODE -ne 0) { throw 'Tests failed.' }
    node scripts/build-update.js
    if ($LASTEXITCODE -ne 0) { throw 'Signed package creation failed.' }
    $version = (Get-Content -LiteralPath manifest.json -Raw | ConvertFrom-Json).version
    $zipPath = Join-Path $projectRoot "dist/x-auto-ad-blocker-v$version.zip"
    # Only explicitly named runtime/source files; no generated registry manifests or signing keys.
    $staging = Join-Path $projectRoot ('dist/package-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $staging -Force | Out-Null
    foreach ($item in @('manifest.json','src','_locales','icons','README.md','UPDATING.md','RELEASE_NOTES.md','LICENSE')) { Copy-Item -LiteralPath (Join-Path $projectRoot $item) -Destination $staging -Recurse -Force }
    $nativeStage = Join-Path $staging 'native-host'
    New-Item -ItemType Directory -Path $nativeStage -Force | Out-Null
    foreach ($item in @('app-updater.js','native-host.js','update-bootstrap.js','update-public-key.pub','install.ps1','install_host.bat')) { Copy-Item -LiteralPath (Join-Path $projectRoot "native-host/$item") -Destination $nativeStage -Force }
    Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $zipPath -Force
    $sha256 = [Security.Cryptography.SHA256]::Create()
    try {
        $checksums = @($zipPath, (Join-Path $projectRoot 'dist/paracci-update.json')) | ForEach-Object {
            $stream = [IO.File]::OpenRead($_)
            try { $hash = [BitConverter]::ToString($sha256.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
            finally { $stream.Dispose() }
            "$hash  $([IO.Path]::GetFileName($_))"
        }
    } finally { $sha256.Dispose() }
    [IO.File]::WriteAllLines((Join-Path $projectRoot 'dist/SHA256SUMS.txt'), $checksums)
    Write-Host "Release artifacts ready: $zipPath"
} finally { Pop-Location }
