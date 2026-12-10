#!/usr/bin/env bash
set -uo pipefail
if ! grep -rqsE "^(Components:.*universe|deb .* universe)" /etc/apt/sources.list /etc/apt/sources.list.d/; then
  sudo add-apt-repository -y universe >/dev/null 2>&1 || true
  sudo apt-get update -q || true
fi
for i in 1 2; do
  npx playwright install --with-deps chromium && exit 0
  sudo apt-get update -q || true
  sleep $((i * 15))
done
echo "::warning::playwright --with-deps gagal; pasang chromium + paket sistem yang tersedia saja"
npx playwright install chromium || exit 1
platform="ubuntu$(. /etc/os-release && echo "$VERSION_ID")-x64"
read -r -a wanted <<<"$(node -e '
const s = require("fs").readFileSync("node_modules/playwright-core/lib/coreBundle.js", "utf8");
const i = s.indexOf(JSON.stringify(process.argv[1]) + ": {");
if (i < 0) process.exit(0);
const block = s.slice(i, s.indexOf("firefox:", i));
console.log([...block.matchAll(/"([a-z0-9][a-z0-9.+-]+)"/g)].map((m) => m[1]).filter((p) => p !== process.argv[1]).join(" "));
' "$platform")"
have=()
missing=()
for p in "${wanted[@]}"; do
  if apt-cache policy "$p" 2>/dev/null | grep -qE "Candidate: [^(]"; then have+=("$p"); else missing+=("$p"); fi
done
echo "Paket tidak tersedia di $platform (dilewati): ${missing[*]:-}"
[ ${#have[@]} -eq 0 ] || sudo apt-get install -y --no-install-recommends "${have[@]}" || echo "::warning::sebagian paket sistem gagal dipasang"
