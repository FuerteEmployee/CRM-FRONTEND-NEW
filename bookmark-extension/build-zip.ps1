# Builds the zip staff download from the CRM (Universal Bookmarks > Connect extension).
# Run after changing the extension:  powershell -File build-zip.ps1
# Output: Frontend/public/downloads/fuerte-crm-save-to-crm.zip
# (then rebuild + push the frontend dist so the live CRM serves the new zip).
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$src = $PSScriptRoot
$out = [IO.Path]::GetFullPath((Join-Path $src "..\public\downloads\fuerte-crm-save-to-crm.zip"))
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
if (Test-Path $out) { Remove-Item $out -Force }
$zip = [IO.Compression.ZipFile]::Open($out, [IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($f in "manifest.json", "lib.js", "popup.html", "popup.js", "popup.css", "README.md") {
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, (Join-Path $src $f), "fuerte-crm-save-to-crm/$f") | Out-Null
  }
} finally {
  $zip.Dispose()
}
$v = (Get-Content (Join-Path $src "manifest.json") -Raw | ConvertFrom-Json).version
Write-Output "Built $out (version $v)"
