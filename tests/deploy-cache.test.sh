#!/usr/bin/env bash
# An AWS-free smoke test: fake AWS prints each command, never touches S3.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
ROOT="$TMP/site"
LOG="$TMP/aws.log"
mkdir -p "$ROOT/_framework" "$ROOT/js" "$ROOT/css" "$TMP/bin"
export AWS_LOG="$LOG"
cat > "$TMP/bin/aws" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$AWS_LOG"
MOCK
chmod +x "$TMP/bin/aws"
export PATH="$TMP/bin:$PATH"
for file in dotnet.js blazor.webassembly.js dotnet.js.gz App.abcdefgh12.wasm App.abcdefgh12.wasm.gz; do
    touch "$ROOT/_framework/$file"
done
touch "$ROOT/index.html" "$ROOT/404.html" "$ROOT/blazor-portfolio-2026.styles.css" "$ROOT/appsettings.json" "$ROOT/js/app.js" "$ROOT/css/app.css"
for route in portfolio onboarding resume cv markdown typing pomodoro weather counter cv/licenses; do
    mkdir -p "$ROOT/$route"
    touch "$ROOT/$route/index.html"
done
bash "$REPO/scripts/deploy-static-site.sh" "$ROOT" s3://fixture-only
[[ "$(head -1 "$LOG")" == *"s3 sync $ROOT/_framework s3://fixture-only/_framework"* ]]
[[ "$(head -1 "$LOG")" == *"--cache-control public, max-age=31536000, immutable"* ]]
[[ "$(head -1 "$LOG")" != *"--delete"* ]]
grep -F -- "--exclude dotnet.js" "$LOG" >/dev/null
grep -F -- "--exclude blazor.webassembly.js" "$LOG" >/dev/null
if head -1 "$LOG" | grep -F -- "--exclude App.abcdefgh12.wasm" >/dev/null; then exit 1; fi
grep -F "s3 sync $ROOT s3://fixture-only" "$LOG" | grep -F -- "--exclude _framework/*" >/dev/null
grep -F "s3 cp $ROOT/_framework/dotnet.js s3://fixture-only/_framework/dotnet.js" "$LOG" | grep -F "no-cache, no-store, must-revalidate" >/dev/null
grep -F "s3 cp $ROOT/js/ s3://fixture-only/js/" "$LOG" | grep -F "no-cache, no-store, must-revalidate" >/dev/null
grep -F "s3 cp $ROOT/blazor-portfolio-2026.styles.css s3://fixture-only/blazor-portfolio-2026.styles.css" "$LOG" | grep -F "no-cache, no-store, must-revalidate" >/dev/null
grep -F "s3 cp $ROOT/index.html s3://fixture-only/index.html" "$LOG" | grep -F "no-cache, no-store, must-revalidate" >/dev/null
boot="$(grep -nF "s3 cp $ROOT/_framework/dotnet.js s3://fixture-only/_framework/dotnet.js" "$LOG" | cut -d: -f1)"
shell="$(grep -nF "s3 cp $ROOT/index.html s3://fixture-only/index.html" "$LOG" | cut -d: -f1)"
[[ "$boot" -lt "$shell" ]]
[[ "$(tail -1 "$LOG")" == *"s3://fixture-only/cv/licenses/index.html"* ]]
# Missing shell: no AWS commands at all.
: > "$LOG"
if bash "$REPO/scripts/deploy-static-site.sh" "$TMP/missing" s3://fixture-only; then exit 1; fi
[[ ! -s "$LOG" ]]
echo "PASS: preserved hashed assets, cache-control on runtime/JS/CSS/shells, ordered publication, invalid artifact blocked"
