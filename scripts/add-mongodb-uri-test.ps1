# Adds MONGODB_URI_TEST to .env.local from MONGODB_URI (faclis -> faclis_test). Does not print secrets.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root ".env.local"
if (-not (Test-Path $envFile)) {
  throw ".env.local not found"
}

$lines = Get-Content $envFile
foreach ($line in $lines) {
  if ($line -match '^\s*MONGODB_URI_TEST\s*=') {
    Write-Output "MONGODB_URI_TEST already present in .env.local"
    exit 0
  }
}

$mongoUri = $null
foreach ($line in $lines) {
  if ($line -match '^\s*MONGODB_URI\s*=\s*(.+)$') {
    $mongoUri = $Matches[1].Trim().Trim('"').Trim("'")
    break
  }
}
if (-not $mongoUri) {
  throw "MONGODB_URI not found in .env.local"
}

$testUri = $mongoUri
if ($testUri -match '/faclis_test') {
  # already test db in path
} elseif ($testUri -match '/faclis') {
  $testUri = $testUri.Replace('/faclis', '/faclis_test')
} else {
  $q = $testUri.IndexOf('?')
  if ($q -lt 0) {
    $testUri = "$testUri/faclis_test"
  } else {
    $testUri = $testUri.Substring(0, $q) + '/faclis_test' + $testUri.Substring($q)
  }
}

Add-Content -Path $envFile -Value ""
Add-Content -Path $envFile -Value "# Isolated integration / QA database (faclis_test — not production faclis)"
Add-Content -Path $envFile -Value "MONGODB_URI_TEST=$testUri"
Write-Output "Added MONGODB_URI_TEST to .env.local (database faclis_test). Values were not displayed."