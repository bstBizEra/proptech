#!/usr/bin/env bash
# Model-checks ClaimArchive.tla with TLC, one run per (variant, property), and compares
# each outcome with expected.txt. Exit 0 = every outcome matches; 1 = a mismatch.
# Counterexample traces are kept in $OUT (default: a temp dir) as <variant>-<property>.out.
# Usage: apps/api/formal/claim_archive/check.sh [variant [property]]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
JAR_SHA256=936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88   # tla2tools.jar, TLC 2.19, release v1.7.4
JAR="${TLA2TOOLS:-$HOME/.tlaplus/tla2tools.jar}"
if [ ! -f "$JAR" ]; then
  echo "tla2tools.jar not found at $JAR. Get it with:" >&2
  echo "  mkdir -p ~/.tlaplus && gh release download v1.7.4 --repo tlaplus/tlaplus -p tla2tools.jar -D ~/.tlaplus" >&2
  exit 2
fi
if [ "$(sha256sum "$JAR" | cut -d' ' -f1)" != "$JAR_SHA256" ]; then
  echo "tla2tools.jar at $JAR is not the pinned v1.7.4 build (sha256 $JAR_SHA256)" >&2; exit 2
fi
JAVA="${JAVA:-}"
if [ -z "$JAVA" ]; then
  if command -v java >/dev/null; then JAVA=java
  elif [ -n "${JAVA_HOME:-}" ]; then JAVA="$JAVA_HOME/bin/java"
  else JAVA="$(ls -d "/c/Program Files/Eclipse Adoptium"/jdk-*/bin/java.exe 2>/dev/null | tail -1)"; fi
fi
[ -n "$JAVA" ] || { echo "no Java found; install a JDK 11+ or set JAVA" >&2; exit 2; }

OUT="${OUT:-$(mktemp -d)}"
WORK="$(mktemp -d)"
cp "$HERE/ClaimArchive.tla" "$WORK/"
status=0
while read -r variant prop want; do
  want="${want%$'\r'}"                       # a Windows checkout may give expected.txt CRLF line ends
  case "$variant" in ''|\#*) continue;; esac
  [ -n "${1:-}" ] && [ "$1" != "$variant" ] && continue
  [ -n "${2:-}" ] && [ "$2" != "$prop" ] && continue
  fixed=TRUE; [ "$variant" = old ] && fixed=FALSE   # main = the code; old = before WP-0073 and WP-0074
  cat > "$WORK/run.cfg" <<EOF
SPECIFICATION Spec
CONSTANTS MaxToggles = 2
          LockAssetOnJoin = $fixed
          UniqueLivePerParty = $fixed
INVARIANT TypeOK
INVARIANT $prop
EOF
  log="$OUT/$variant-$prop.out"
  (cd "$WORK" && "$JAVA" -XX:+UseParallelGC -cp "$JAR" tlc2.TLC -workers 1 -cleanup \
     -metadir "$WORK/states" -config run.cfg ClaimArchive.tla) > "$log" 2>&1 || true
  if grep -q "Model checking completed. No error has been found" "$log"; then got=PASS
  elif grep -q "Invariant $prop is violated" "$log"; then got=VIOLATED
  else got=ERROR; fi
  states=$(grep -oE '[0-9,]+ distinct states found' "$log" | tail -1 || true)
  if [ "$got" = "$want" ]; then mark=ok; else mark=MISMATCH; status=1; fi
  printf '%-8s %-5s %-22s %-9s (expected %s; %s) %s\n' "$mark" "$variant" "$prop" "$got" "$want" "${states:-?}" "$log"
done < "$HERE/expected.txt"
rm -rf "$WORK"
exit $status
