<#
.SYNOPSIS
  Launch, check, drive and tear down the BizProp+ web app for verification (verify-bizprop skill). Local dev only.
.EXAMPLE
  .\.claude\skills\verify-bizprop\verify.ps1 doctor                               # is :3000/:8000 worth driving, and whose is it?
  .\.claude\skills\verify-bizprop\verify.ps1 launch                               # API + production web build from THIS checkout
  .\.claude\skills\verify-bizprop\verify.ps1 drive -Spec valuation                # run one e2e spec on desktop, keep evidence
  .\.claude\skills\verify-bizprop\verify.ps1 drive -Spec assets -Grep "registers" # one test of a spec
  .\.claude\skills\verify-bizprop\verify.ps1 cleanup                              # stop only what launch started
#>
param(
    [Parameter(Mandatory)][ValidateSet('doctor', 'launch', 'drive', 'cleanup')][string]$Step,
    [string]$Spec = 'valuation',
    [string]$Grep
)
$ErrorActionPreference = 'Continue'   # native tools write progress to stderr; failures are checked by exit code (as in local-windows.ps1)
$Root = [IO.Path]::GetFullPath((git -C $PSScriptRoot rev-parse --show-toplevel))
$Home_ = Join-Path $env:LOCALAPPDATA 'bizprop-verify'          # state + evidence; outside the repo, survives cleanup
$State = Join-Path $Home_ 'instance.json'
$Logs = Join-Path $Home_ 'instance'
$Lw = Join-Path $Root 'scripts\local-windows.ps1'
$Pnpm = @('-y', 'pnpm@10.28.0')

function Find-EnvFile {
    # The .env lives in the checkout that ran `setup` (it started the shared containers); worktrees reuse it.
    $own = Join-Path $Root 'infrastructure\compose\.env'
    if (Test-Path $own) { return $own }
    $main = ((git -C $Root worktree list --porcelain) -match '^worktree ' | Select-Object -First 1) -replace '^worktree ', ''
    $f = [IO.Path]::GetFullPath((Join-Path $main 'infrastructure\compose\.env'))
    if (Test-Path $f) { return $f }
    throw "No infrastructure\compose\.env in $Root or $main. Run scripts\local-windows.ps1 setup first."
}
function Use-AppEnv { $env:PROPTECH_ENV_FILE = Find-EnvFile; & $Lw env }
function Get-Build {
    # commit plus a digest of uncommitted tracked changes, so a stale instance is visible (untracked files are not counted)
    $d = (git -C $Root diff HEAD) -join "`n"
    $tag = if ($d) { '+' + ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($d)))).Replace('-', '').Substring(0, 8) } else { '' }
    "$(git -C $Root rev-parse --short HEAD)$tag"
}
function Get-PortOwner([int]$Port) {
    $c = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $c) { return $null }
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)"
    [pscustomobject]@{ Pid = [int]$c.OwningProcess; Cmd = $p.CommandLine }
}
function Read-State { if (Test-Path $State) { Get-Content $State -Raw | ConvertFrom-Json } }
function Test-Ours($owner, $st) {
    # ours = the listener is a process launch started, or a descendant of one (uvicorn.exe and node hand the socket to a child)
    if (-not $owner -or -not $st) { return $false }
    $id = $owner.Pid
    for ($i = 0; $i -lt 8 -and $id; $i++) {
        if (@($st.pids) -contains $id) { return $true }
        $id = (Get-CimInstance Win32_Process -Filter "ProcessId=$id").ParentProcessId
    }
    $false
}
function Get-Status([string]$Url) {
    try { (Invoke-WebRequest -UseBasicParsing $Url -TimeoutSec 5 -MaximumRedirection 0).StatusCode }
    catch { if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 } }
}

function Invoke-Doctor {
    $ok = $true; $st = Read-State
    $names = docker ps --format '{{.Names}}' 2>$null
    foreach ($n in 'postgres-postgis', 'keycloak', 's3-compatible-storage', 'malware-scanner') {
        $up = [bool]($names | Where-Object { $_ -like "proptech-$n-*" }); if (-not $up) { $ok = $false }
        "container $n : $(if ($up) { 'up' } else { 'DOWN' })"
    }
    $kc = Get-Status 'http://localhost:8080/realms/proptech/.well-known/openid-configuration'; if ($kc -ne 200) { $ok = $false }
    "keycloak realm proptech : $kc"
    $h = try { Invoke-RestMethod 'http://localhost:8000/health' -TimeoutSec 5 } catch { $null }; if (-not $h) { $ok = $false }
    "api /health : $(if ($h) { "$($h.status) model $($h.valuation_model_version)" } else { 'DOWN' })"
    $prov = try { ((Invoke-RestMethod 'http://localhost:8000/api/v1/reference/provinces' -TimeoutSec 5) | Measure-Object).Count } catch { 0 }; if ($prov -lt 1) { $ok = $false }
    "reference provinces : $prov"
    $web = Get-Status 'http://localhost:3000/'; if ($web -ne 200) { $ok = $false }
    "web / : $web"
    $login = Get-Status 'http://localhost:3000/auth/login?returnTo=%2F'; if ($login -notin 302, 303, 307) { $ok = $false }
    "web /auth/login redirect : $login"
    foreach ($port in 8000, 3000) {
        $o = Get-PortOwner $port
        "port $port : $(if (-not $o) { 'free' } elseif (Test-Ours $o $st) { 'ours' } else { "NOT OURS pid $($o.Pid): $($o.Cmd)" })"
    }
    if ($st) {
        $now = Get-Build
        if ($st.root -ne $Root -or $st.build -ne $now) { $ok = $false; "build : STALE, instance is $($st.root) @ $($st.build), this checkout is $Root @ $now" }
        else { "build : matches this checkout ($now)" }
    } else { 'build : unknown (no instance started by verify.ps1; check the command lines above)' }
    "verdict : $(if ($ok) { 'READY' } else { 'NOT READY' })"
}

function Invoke-Launch {
    $st = Read-State
    foreach ($port in 8000, 3000) {
        $o = Get-PortOwner $port
        if (Test-Ours $o $st) { throw "port ${port}: an instance from an earlier launch is still running. Run cleanup first." }
        if ($o) { throw "port $port is held by pid $($o.Pid), which verify.ps1 did not start: $($o.Cmd). Do not stop it; see SKILL.md (Launch)." }
    }
    Use-AppEnv
    $envRoot = Split-Path (Split-Path (Split-Path $env:PROPTECH_ENV_FILE))
    $started = $false
    if ((Get-Status 'http://localhost:8080/realms/proptech/.well-known/openid-configuration') -ne 200) {
        & (Join-Path $envRoot 'scripts\local-windows.ps1') up; $started = $true    # compose project of the checkout that owns .env
    }
    $run = { param($dir, $block) Push-Location (Join-Path $Root $dir); try { & $block; if ($LASTEXITCODE) { throw "failed in ${dir}: exit $LASTEXITCODE" } } finally { Pop-Location } }
    & $run 'database' { uv sync --frozen; uv run alembic -c migrations/alembic.ini upgrade head }
    & $run 'apps\api' { uv sync --frozen }
    & $run '.' { npx @Pnpm install --frozen-lockfile }
    & $run 'apps\web' { npx @Pnpm build }
    foreach ($port in 8000, 3000) {                                  # again: another session may have taken it during the build
        $o = Get-PortOwner $port
        if ($o) { throw "port $port was taken during the build by pid $($o.Pid): $($o.Cmd). Another session is running the app; do not stop it." }
    }
    New-Item -ItemType Directory -Force $Logs | Out-Null
    $env:PROPTECH_REQUEST_LOG = '1'
    $api = Start-Process -PassThru -WindowStyle Hidden -WorkingDirectory (Join-Path $Root 'apps\api') `
        -FilePath (Join-Path $Root 'apps\api\.venv\Scripts\uvicorn.exe') -ArgumentList 'proptech_api.main:app', '--port', '8000', '--timeout-keep-alive', '75' `
        -RedirectStandardOutput (Join-Path $Logs 'api.out.log') -RedirectStandardError (Join-Path $Logs 'api.log')
    $web = Start-Process -PassThru -WindowStyle Hidden -WorkingDirectory (Join-Path $Root 'apps\web') `
        -FilePath 'node' -ArgumentList 'node_modules\next\dist\bin\next', 'start', '--port', '3000' `
        -RedirectStandardOutput (Join-Path $Logs 'web.log') -RedirectStandardError (Join-Path $Logs 'web.err.log')
    $pids = @($api.Id, $web.Id)
    $state = @{ root = $Root; build = Get-Build; startedAt = (Get-Date).ToString('s'); startedContainers = $started; pids = $pids }
    New-Item -ItemType Directory -Force $Home_ | Out-Null
    $state | ConvertTo-Json | Set-Content $State                    # written before the wait, so cleanup works even if it times out
    $st = [pscustomobject]$state
    foreach ($i in 1..90) {
        $mine = @(8000, 3000 | Where-Object { Test-Ours (Get-PortOwner $_) $st }).Count -eq 2
        if ($mine -and (Get-Status 'http://localhost:8000/health') -eq 200 -and (Get-Status 'http://localhost:3000/') -eq 200) { break }
        if ($api.HasExited -or $web.HasExited) {
            $who = (8000, 3000 | ForEach-Object { $o = Get-PortOwner $_; if ($o -and -not (Test-Ours $o $st)) { "port $_ is held by pid $($o.Pid): $($o.Cmd)" } }) -join '; '
            throw "a server exited during start ($who). See $Logs, then run cleanup."
        }
        if ($i -eq 90) { throw "not ready after 3 minutes; see $Logs, then run cleanup." }
        Start-Sleep 2
    }
    Invoke-Doctor
}

function Invoke-Drive {
    Use-AppEnv
    if (-not $env:CHROMIUM_PATH) {
        $env:CHROMIUM_PATH = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
            Where-Object { Test-Path $_ } | Select-Object -First 1
    }
    $env:E2E_SCREENSHOT = 'on'
    $out = Join-Path $Home_ ("runs\{0}-{1}" -f (Get-Date -Format 'yyyyMMdd-HHmmss'), $Spec)
    New-Item -ItemType Directory -Force $out | Out-Null
    Invoke-Doctor | Tee-Object (Join-Path $out 'doctor.txt')
    $since = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm:ss') + '+00'
    $a = @('exec', 'playwright', 'test', "e2e/$Spec.spec.ts", '--project=desktop', '--trace', 'on', '--reporter', 'list', '--output', (Join-Path $out 'playwright'))
    if ($Grep) { $a += @('--grep', $Grep) }
    Push-Location (Join-Path $Root 'apps\web')
    try { npx @Pnpm @a 2>&1 | ForEach-Object { "$_" } | Tee-Object (Join-Path $out 'playwright.txt'); $code = $LASTEXITCODE } finally { Pop-Location }
    # Side effects, read from the database: the assets and valuations this run wrote.
    $sql = "SELECT 'asset' AS kind, asset_code AS ref, created_at FROM asset.asset WHERE created_at >= '$since' " +
           "UNION ALL SELECT 'valuation', evaluation_no || ' ' || outcome || ' ' || coalesce(indicative_value::text, '-') || ' ' || currency, created_at " +
           "FROM valuation.evaluation WHERE created_at >= '$since' ORDER BY 3;"
    $sql | docker exec -i proptech-postgres-postgis-1 sh -c 'psql -h 127.0.0.1 -p 5433 -U $POSTGRES_USER -d $POSTGRES_DB' 2>&1 |
        ForEach-Object { "$_" } | Tee-Object (Join-Path $out 'db-rows.txt')
    if (Test-Path $Logs) { Copy-Item (Join-Path $Logs '*.log') $out }
    $shots = @(Get-ChildItem -Recurse (Join-Path $out 'playwright') -Filter *.png -ErrorAction SilentlyContinue).Count
    "spec=$Spec grep=$Grep exit=$code screenshots=$shots build=$(Get-Build)" | Tee-Object (Join-Path $out 'summary.txt')
    "evidence: $out"
    exit $code
}

function Invoke-Cleanup {
    $st = Read-State
    if (-not $st) { 'Nothing to clean up: verify.ps1 started no instance.'; return }
    foreach ($p in $st.pids) {
        if (Get-Process -Id $p -ErrorAction SilentlyContinue) { taskkill /T /F /PID $p 2>&1 | Out-Null; "stopped pid $p (and its children)" }
    }
    if ($st.startedContainers) {
        $env:PROPTECH_ENV_FILE = Find-EnvFile
        & (Join-Path (Split-Path (Split-Path (Split-Path $env:PROPTECH_ENV_FILE))) 'scripts\local-windows.ps1') stop
    }
    Remove-Item $State
    if (Test-Path $Logs) { Remove-Item -Recurse $Logs }
    foreach ($port in 8000, 3000) { if (Get-PortOwner $port) { "port $port is still held: check it before the next launch" } }
    "evidence kept in $(Join-Path $Home_ 'runs')"
}

switch ($Step) {
    'doctor' { Invoke-Doctor }
    'launch' { Invoke-Launch }
    'drive' { Invoke-Drive }
    'cleanup' { Invoke-Cleanup }
}
