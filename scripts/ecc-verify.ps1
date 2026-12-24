param([switch]$ConfigOnly)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Push-Location $Root
try {
    foreach ($tool in @('git','node','python')) {
        $null = Get-Command $tool -CommandType Application
    }
    python scripts/ecc-check-roles.py
    if ($LASTEXITCODE -ne 0) { throw 'Codex role validation failed (requires Python 3.11+).' }
    $Manifest = Get-Content -LiteralPath 'docs/ecc/install-manifest.json' -Raw | ConvertFrom-Json
    $assets = @($Manifest.upstream_hashes.PSObject.Properties.Name)
    $attributes = @(git check-attr eol -- $assets)
    if ($LASTEXITCODE -ne 0 -or $attributes.Count -ne $assets.Count -or ($attributes -notmatch ': eol: lf$')) {
        throw 'Manifest assets require LF checkout rules in .gitattributes.'
    }
    foreach ($entry in $Manifest.upstream_hashes.PSObject.Properties) {
        if (!(Test-Path -LiteralPath $entry.Name -PathType Leaf)) { throw "Missing upstream asset: $($entry.Name)" }
        if ((Get-FileHash -LiteralPath $entry.Name).Hash.ToLowerInvariant() -ne $entry.Value) { throw "Upstream asset changed: $($entry.Name)" }
    }
    foreach ($skill in $Manifest.skills) {
        $a = ".agents/skills/$skill/SKILL.md"
        $header = (Get-Content -LiteralPath $a -Raw) -split '(?m)^---\s*$'
        if ($header.Count -lt 3 -or $header[1] -cnotmatch "(?m)^name: $skill\s*$" -or $header[1] -notmatch '(?m)^description: \S') {
            throw "Invalid skill metadata: $skill"
        }
        foreach ($hostDir in @('.agents','.claude','.cursor','.github')) {
            $file = "$hostDir/skills/$skill/SKILL.md"
            if (!$Manifest.upstream_hashes.$file -or $Manifest.upstream_hashes.$file -ne $Manifest.upstream_hashes.$a) {
                throw "Missing or inconsistent skill pin: $file"
            }
        }
    }
    foreach ($role in $Manifest.roles) {
        foreach ($file in @(".codex/agents/$role.toml",".agents/agents/ecc-$role.md",".claude/agents/ecc-$role.md")) {
            if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing role: $file" }
        }
    }
    foreach ($workflow in $Manifest.workflows) {
        foreach($file in @(".agents/workflows/$workflow.md",".claude/commands/$workflow.md")) {
            if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Missing workflow: $file" }
        }
    }
    $settings = Get-Content -LiteralPath '.claude/settings.json' -Raw | ConvertFrom-Json
    foreach ($eventName in @('SessionStart','PostToolUse')) {
        $groups = $settings.hooks.$eventName
        if ($eventName -eq 'PostToolUse') {
            $groups = $groups | Where-Object { $_.matcher -eq 'Edit|Write|MultiEdit' }
        }
        if (!($groups.hooks | Where-Object {
            $_.type -eq 'command' -and $_.command -ceq 'node "$CLAUDE_PROJECT_DIR/scripts/ecc-session-hook.cjs"'
        })) { throw "Missing Claude hook registration: $eventName" }
    }
    $result = '{"hook_event_name":"SessionStart"}' | node scripts/ecc-session-hook.cjs | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $result.hookSpecificOutput.hookEventName -ne 'SessionStart') { throw 'SessionStart hook failed' }
    $result = '{"hook_event_name":"PostToolUse","tool_input":{"file_path":"Pages/Index.razor"}}' | node scripts/ecc-session-hook.cjs | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $result.hookSpecificOutput.hookEventName -ne 'PostToolUse') { throw 'PostToolUse hook failed' }
    git diff --check
    if ($LASTEXITCODE -ne 0) { throw 'Git diff check failed' }
    git diff --cached --check
    if ($LASTEXITCODE -ne 0) { throw 'Staged Git diff check failed' }
    Write-Host "ECC config verified: $($Manifest.skills.Count) skills, $($Manifest.roles.Count) roles, $($Manifest.workflows.Count) workflows."
    if (!$ConfigOnly) {
        if (!(Test-Path -LiteralPath 'tests/obj/project.assets.json')) {
            throw 'Restore the offline suite first with dotnet restore tests/Onboarding.Tests.csproj'
        }
        # Compile directly to avoid the existing BeforeBuild .env -> appsettings generation.
        dotnet msbuild -t:Compile -p:Configuration=Debug -v:minimal
        if ($LASTEXITCODE -ne 0) { throw 'Local compile failed' }
        dotnet test tests/Onboarding.Tests.csproj --no-restore
        if ($LASTEXITCODE -ne 0) { throw 'Onboarding tests failed. Check dotnet restore tests/Onboarding.Tests.csproj.' }
        node tests/stream.test.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Stream tests failed' }
        node tests/discovery.test.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Search discovery tests failed' }
        Write-Host 'Compile and offline tests passed. No full website build, live or browser tests were run.'
    }
} finally { Pop-Location }
