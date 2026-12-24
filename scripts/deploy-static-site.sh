#!/usr/bin/env bash
# Publish hashed framework assets before mutable boot files and HTML. Retain
# earlier hashed assets so a visitor's cached boot manifest never gets a 404.
set -euo pipefail

ROOT="${1:?Usage: deploy-static-site.sh <published-wwwroot> <s3-bucket>}"
BUCKET="${2:?Provide an S3 destination}"
[[ "$BUCKET" == s3://* ]] || { echo "Expected s3:// destination" >&2; exit 1; }
[[ -f "$ROOT/index.html" && -f "$ROOT/404.html" && -d "$ROOT/_framework" ]] || { echo "Incomplete publish output" >&2; exit 1; }

CACHE="no-cache, no-store, must-revalidate"
IMMUTABLE="public, max-age=31536000, immutable"
ROUTES=(portfolio onboarding resume cv markdown typing pomodoro weather counter cv/licenses)

# Validate all shells before uploading anything.
for route in "${ROUTES[@]}"; do
    [[ -f "$ROOT/$route/index.html" ]] || { echo "Missing shell for $route" >&2; exit 1; }
done

# Fingerprinted files are content-addressed in .NET 10. Any other file
# (e.g. dotnet.js, blazor.webassembly.js, maps or future manifest names)
# is mutable and must not be served with a long browser/CDN TTL.
stable=()
framework_excludes=()
while IFS= read -r -d '' file; do
    relative="${file#"$ROOT/_framework/"}"
    name="${relative##*/}"
    if [[ ! "$name" =~ \.[a-z0-9]{10}\.[a-z0-9]+(\.(gz|br))?$ ]]; then
        stable+=("$relative")
        framework_excludes+=(--exclude "$relative")
    fi
done < <(find "$ROOT/_framework" -type f -print0)
[[ -f "$ROOT/_framework/dotnet.js" && -f "$ROOT/_framework/blazor.webassembly.js" ]] || { echo "Missing boot scripts" >&2; exit 1; }

# No --delete here. Old, content-addressed assemblies must remain available
# while older browser tabs finish loading. Only changed files are uploaded.
aws s3 sync "$ROOT/_framework" "$BUCKET/_framework" --acl public-read \
    --cache-control "$IMMUTABLE" "${framework_excludes[@]}"

# Publish other assets, preserving both the fingerprinted framework and
# the currently live HTML shells until the last step.
asset_excludes=(--exclude '_framework/*' --exclude '*.html' --exclude 'js/*' --exclude 'css/*' --exclude '*.styles.css' --exclude 'appsettings*.json')
for route in "${ROUTES[@]}"; do asset_excludes+=(--exclude "$route"); done
aws s3 sync "$ROOT" "$BUCKET" --acl public-read --delete "${asset_excludes[@]}"

# Stable application files are revalidated every load. Explicit cp also
# replaces stale cache headers even if the file bytes did not change.
for dir in js css; do
    if [[ -d "$ROOT/$dir" ]]; then
        aws s3 cp "$ROOT/$dir/" "$BUCKET/$dir/" --recursive --acl public-read --cache-control "$CACHE"
    fi
done
for file in "$ROOT"/*.styles.css "$ROOT"/appsettings*.json; do
    [[ -f "$file" ]] || continue
    aws s3 cp "$file" "$BUCKET/${file##*/}" --acl public-read --cache-control "$CACHE"
done

# Only switch the boot manifest after all referenced resources are present.
for relative in "${stable[@]}"; do
    aws s3 cp "$ROOT/_framework/$relative" "$BUCKET/_framework/$relative" --acl public-read --cache-control "$CACHE"
done

aws s3 cp "$ROOT/index.html" "$BUCKET/index.html" --acl public-read --content-type text/html --cache-control "$CACHE"
aws s3 cp "$ROOT/404.html" "$BUCKET/404.html" --acl public-read --content-type text/html --cache-control "$CACHE"
for route in "${ROUTES[@]}"; do
    aws s3 cp "$ROOT/$route/index.html" "$BUCKET/$route" --acl public-read --content-type text/html --cache-control "$CACHE"
    aws s3 cp "$ROOT/$route/index.html" "$BUCKET/$route/index.html" --acl public-read --content-type text/html --cache-control "$CACHE"
done
