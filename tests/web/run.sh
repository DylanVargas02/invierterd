#!/usr/bin/env bash
# Corre todas las pruebas web: compila, levanta dos servidores locales y ejecuta cada archivo.
set -u
export NODE_PATH="${NODE_PATH:-}:/opt/npm-tools/node_modules:$PWD/node_modules"
cd "$(dirname "$0")/../.."
python3 tools/build.py --native >/dev/null || { echo "La compilación falló"; exit 1; }
python3 -m http.server 8765 --directory . >/dev/null 2>&1 & S1=$!
python3 -m http.server 8766 --directory www >/dev/null 2>&1 & S2=$!
trap 'kill $S1 $S2 2>/dev/null' EXIT
sleep 1
TOTAL=0; FALLAS=0; ROTOS=""
SUITES=${*:-$(ls tests/web/*.js | xargs -n1 basename | sed 's/\.js$//' | grep -v -E '^(lib|mkmock|bovmock)$')}
for t in $SUITES; do
  OUTP=$(timeout 600 node "tests/web/$t.js" 2>&1); RC=$?
  P=$(echo "$OUTP" | grep -c -E '^(PASS|✔)'); F=$(echo "$OUTP" | grep -c -E '^(FAIL|✘)')
  TOTAL=$((TOTAL+P+F)); FALLAS=$((FALLAS+F))
  echo "$t: $P bien, $F mal"
  echo "$OUTP" | grep -E '^(FAIL|✘)' | sed 's/^/    /'
  if [ $RC -ne 0 ] && [ $F -eq 0 ]; then ROTOS="$ROTOS $t"; echo "$OUTP" | tail -5 | sed 's/^/    /'; fi
done
echo "Total: $TOTAL comprobaciones, $FALLAS fallas${ROTOS:+, suites interrumpidas:$ROTOS}"
[ $FALLAS -eq 0 ] && [ -z "$ROTOS" ]
