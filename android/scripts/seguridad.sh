#!/usr/bin/env bash
# Corre en el emulador (flujo «Android · seguridad»). Usa datos FICTICIOS; no publica nada.
#  1. Release firmado: instalación limpia, no depurable (run-as rechazado), actualización N → N+1 sin perder la instalación.
#  2. Migración real: versión anterior (sin bóveda) con datos en texto plano → versión nueva encima → migra, purga y
#     no queda ni un byte de los datos ficticios en texto plano; luego se actualiza otra vez encima y los datos siguen.
#  3. Pruebas instrumentadas de la bóveda, de la inyección por origen, de los respaldos temporales y de los widgets.
set -u
P=com.caobafinanzas.app
R=com.caobafinanzas.app.test/androidx.test.runner.AndroidJUnitRunner
mkdir -p resultados
FALLAS=0
API=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
SUM=${GITHUB_STEP_SUMMARY:-/dev/null}
echo "## Emulador API $API" >> "$SUM"
WV=$(adb shell dumpsys webviewupdate | grep -m1 -i "Current WebView package" | tr -d '\r' | sed 's/^ *//')
echo "WebView del emulador: $WV"; echo "- WebView del emulador: $WV" >> "$SUM"
bien(){ echo "::notice title=API $API · $1::$2"; echo "- ✅ $1: $2" >> "$SUM"; echo "BIEN $1: $2" >> resultados/resumen.txt; }
mal(){ echo "::error title=API $API · $1::$2"; echo "- ❌ $1: $2" >> "$SUM"; echo "MAL $1: $2" >> resultados/resumen.txt; FALLAS=$((FALLAS+1)); }
instalar(){ local out; out=$(adb install "$@" 2>&1); echo "$out" | tail -2; echo "$out" | grep -q Success; }
dato(){ adb shell dumpsys package $P | grep -m1 "$1" | tr -d '\r' | sed 's/^ *//'; }
instrumentar(){ local n=$1; adb logcat -c; adb shell am instrument -w -e class "$2" $R | tee "resultados/$n.txt"
  adb logcat -d -s CaobaPrueba:I | grep CaobaPrueba | tee "resultados/$n-log.txt"
  if grep -q "Process crashed" "resultados/$n.txt"; then
    echo "--- cierre inesperado del proceso ($n) ---"
    adb logcat -d -b all -v threadtime > "resultados/$n-logcat.txt" 2>/dev/null
    grep -E "AndroidRuntime|FATAL|Fatal signal|DEBUG +:|libc +:|caobafinanzas|Capacitor|chromium|cr_|WebView|lowmemory|ActivityManager: (Process|Killing|Force)" "resultados/$n-logcat.txt" | grep -v "No package ID" | tail -150
    echo "--- fin ---"
    CIERRES="$CIERRES $n"
  fi
  grep -q "^OK (" "resultados/$n.txt"; }
# Un cierre inesperado del proceso se informa siempre; se reintenta una vez para distinguir una falla del entorno de una
# de la app (en la migración, el reintento además prueba que un cierre a mitad de camino no pierde datos).
instrumentar2(){ instrumentar "$@" && return 0; grep -q "Process crashed" "resultados/$1.txt" || return 1; echo "Reintento de $1"; adb shell am force-stop $P; sleep 2; instrumentar "$1-reintento" "$2"; }
CIERRES=""
adb shell settings put global window_animation_scale 0 || true

# ---------- 1 · Release firmado ----------
adb uninstall $P >/dev/null 2>&1
if instalar apks/release-1001.apk; then bien "Instalación limpia (release)" "versión 1001 instalada"; else mal "Instalación limpia (release)" "falló"; fi
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 10
RA=$(adb shell run-as $P ls 2>&1 | tr -d '\r')
if echo "$RA" | grep -qi "not debuggable"; then bien "debuggable=false" "run-as rechazado: $RA"; else mal "debuggable=false" "run-as respondió: $RA"; fi
F1=$(dato firstInstallTime)
if instalar -r apks/release-1002.apk; then
  VC=$(dato versionCode); F2=$(dato firstInstallTime)
  if echo "$VC" | grep -q "versionCode=1002" && [ "$F1" = "$F2" ]; then bien "Actualización N → N+1 (misma firma)" "$VC · $F2 (instalación conservada)"; else mal "Actualización N → N+1" "$VC · antes $F1 · después $F2"; fi
else mal "Actualización N → N+1" "Android rechazó la instalación encima"; fi
adb shell am force-stop $P; adb uninstall $P >/dev/null 2>&1

# ---------- 2 · Migración real con datos ficticios ----------
python3 - <<'PY'
import json, time
from xml.sax.saxutils import escape
t=int(time.time()*1000)
s={"ver":4,"example":False,"onboarded":True,"onbDismissed":True,"name":"Migrada","base":"DOP","theme":"","alta":t-86400000,
   "savings":[{"id":"zz9","name":"Cuenta Ficticia Z9","entity":"Banco Ficticio","type":"Cuenta de ahorro","cur":"DOP","principal":777777,"rate":0,
               "start":t-86400000,"months":1,"open":True,"isr":False,"liquid":True}],
   "expenses":[{"id":"g1","desc":"Gasto Ficticio Z9","cat":"comida","amt":1234,"cur":"DOP","date":t-3600000,"via":"a:zz9"}],
   "incomes":[],"loans":[],"cards":[],"transfers":[],"recurring":[],"goals":[],"_upd":t-60000}
xml="<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n    <string name=\"alcancia.v1\">%s</string>\n</map>\n"%escape(json.dumps(s,ensure_ascii=False))
open('resultados/semilla.xml','w',encoding='utf-8').write(xml)
PY
cat > resultados/buscar.py <<'PY'
import sys, tarfile
M="Cuenta Ficticia Z9"
pats=[(M.encode('utf-8'),'utf-8'),(M.encode('utf-16-le'),'utf-16le'),(M.encode('utf-16-be'),'utf-16be')]
t=tarfile.open(sys.argv[1]); n=0
for m in t.getmembers():
    if not m.isfile(): continue
    b=t.extractfile(m).read()
    for p,cs in pats:
        if p in b: print("  encontrado:", m.name, cs); n+=1; break
print(n)
PY
if instalar apks/viejo.apk; then
  adb exec-in run-as $P sh -c 'mkdir -p shared_prefs && cat > shared_prefs/CapacitorStorage.xml' < resultados/semilla.xml
  adb shell am start -W -n $P/.MainActivity >/dev/null; sleep 20; adb shell am force-stop $P
  adb exec-out run-as $P tar c app_webview shared_prefs > resultados/antes.tar 2>/dev/null
  N0=$(python3 resultados/buscar.py resultados/antes.tar | tee resultados/antes.txt | tail -1)
  if [ "${N0:-0}" -ge 2 ]; then bien "Versión anterior con texto plano" "$N0 archivos con los datos ficticios (localStorage y Preferences)"; else mal "Versión anterior con texto plano" "solo $N0 archivos: la siembra no funcionó"; cat resultados/antes.txt; fi
else mal "Versión anterior" "no se instaló"; fi
if instalar -r apks/nuevo.apk && instalar -r -t apks/prueba.apk; then bien "Versión nueva encima de la anterior" "misma firma, sin reinstalar"; else mal "Versión nueva encima" "Android la rechazó"; fi
instrumentar2 fase1 com.caobafinanzas.app.boveda.MigracionTest#fase1Migracion; R1=$?
SOP=$(adb shell run-as $P cat files/prueba-soporte.txt 2>/dev/null | tr -d '\r')
if [ "$SOP" = "no" ]; then
  # WebView sin DOCUMENT_START_SCRIPT / WEB_MESSAGE_LISTENER: la bóveda no se activa; lo correcto es que nada se pierda
  [ $R1 -eq 0 ] && bien "WebView sin soporte: bóveda inactiva" "comportamiento previsto; datos intactos en texto plano, como antes" || mal "WebView sin soporte" "ver resultados/fase1.txt"
  adb shell am force-stop $P
  instrumentar fase2 com.caobafinanzas.app.boveda.MigracionTest#fase2Purga && bien "WebView sin soporte: segundo arranque" "datos intactos" || mal "WebView sin soporte: segundo arranque" "ver resultados/fase2.txt"
  instalar -r apks/nuevo.apk && instrumentar fase3 com.caobafinanzas.app.boveda.MigracionTest#fase3Actualizacion && bien "WebView sin soporte: actualización" "datos intactos" || mal "WebView sin soporte: actualización" "ver resultados/fase3.txt"
else
  [ $R1 -eq 0 ] && bien "Migración" "cifrada, hash verificado, texto plano borrado de localStorage y Preferences, purga programada" || mal "Migración" "ver resultados/fase1.txt"
  adb shell am force-stop $P; sleep 2
  if instrumentar2 fase2 com.caobafinanzas.app.boveda.MigracionTest#fase2Purga; then bien "Purga física" "0 archivos con los datos ficticios en texto plano; preferencias restauradas"; else mal "Purga física" "ver resultados/fase2.txt"; fi
  adb shell am force-stop $P
  adb exec-out run-as $P tar c . > resultados/despues.tar 2>/dev/null
  N1=$(python3 resultados/buscar.py resultados/despues.tar | tee resultados/despues.txt | tail -1)
  if [ "${N1:-1}" = "0" ]; then bien "Revisión externa de todos los archivos de la app" "0 coincidencias (UTF-8 y UTF-16)"; else mal "Revisión externa" "$N1 archivos con texto plano"; cat resultados/despues.txt; fi
  if instalar -r apks/nuevo.apk; then
    if instrumentar2 fase3 com.caobafinanzas.app.boveda.MigracionTest#fase3Actualizacion; then bien "Actualización con bóveda" "los datos cifrados siguen después de instalar encima"; else mal "Actualización con bóveda" "ver resultados/fase3.txt"; fi
  else mal "Actualización con bóveda" "Android rechazó la instalación encima"; fi
fi

# ---------- 3 · Pruebas instrumentadas ----------
if instrumentar boveda com.caobafinanzas.app.boveda.BovedaTest; then bien "Bóveda (Keystore real)" "$(grep '^OK (' resultados/boveda.txt)"; else mal "Bóveda" "ver resultados/boveda.txt"; fi
if instrumentar respaldos com.caobafinanzas.app.widgets.RespaldosTest; then bien "Respaldos temporales" "se borran los de más de 10 minutos"; else mal "Respaldos temporales" "ver resultados/respaldos.txt"; fi
for M in soloElOrigenDeLaAppRecibeLosDatos iframeDeOtroOrigenNoRecibeLosDatos navegarAfueraNoSaleDeLaApp; do
  adb shell am force-stop $P
  if instrumentar2 "iny-$M" "com.caobafinanzas.app.boveda.InyeccionTest#$M"; then bien "Inyección · $M" "$(tr '\n' ' ' < resultados/iny-$M-log.txt | cut -c1-220)"; else mal "Inyección · $M" "ver resultados/iny-$M.txt"; fi
done
adb shell am force-stop $P
if instrumentar widgets com.caobafinanzas.app.widgets.WidgetCapturaTest; then bien "Widgets" "las capturas de todos los tamaños pasan"; else mal "Widgets" "ver resultados/widgets.txt"; fi

rm -f resultados/*.tar
if [ -n "$CIERRES" ]; then echo "::warning title=API $API · cierres inesperados::$CIERRES"; echo "- ⚠️ Cierres inesperados del proceso (con reintento):$CIERRES" >> "$SUM"; fi
echo "Fallas: $FALLAS"; echo "**Fallas: $FALLAS**" >> "$SUM"
[ "$FALLAS" -eq 0 ]
