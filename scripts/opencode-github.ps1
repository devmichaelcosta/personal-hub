param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string] $Prompt,

    [string] $Model
)

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$opencodeRoot = Join-Path $repoRoot ".opencode-sandbox"

foreach ($name in @("data", "config", "cache", "state")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $opencodeRoot $name) | Out-Null
}

$env:XDG_DATA_HOME = Join-Path $opencodeRoot "data"
$env:XDG_CONFIG_HOME = Join-Path $opencodeRoot "config"
$env:XDG_CACHE_HOME = Join-Path $opencodeRoot "cache"
$env:XDG_STATE_HOME = Join-Path $opencodeRoot "state"

$arguments = @("run", "--agent", "github-ops")
if (-not [string]::IsNullOrWhiteSpace($Model)) {
    $arguments += @("--model", $Model)
}
$arguments += $Prompt

& opencode @arguments
exit $LASTEXITCODE
