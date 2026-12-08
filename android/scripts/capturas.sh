#!/usr/bin/env bash
# Corre en el emulador (flujo «Widgets Android»): instala la app y la prueba, dibuja los widgets y saca las capturas.
# Uso: bash android/scripts/capturas.sh normal|pequena
set -u
# Paquete de la compilación de desarrollo (debug): com.caobafinanzas.app.dev
P=${CAOBA_PAQUETE:-com.caobafinanzas.app.dev}
if [ "${1:-normal}" = "pequena" ]; then
  adb shell wm size 720x1280
  adb shell wm density 360   # 720 px / 2.25 = 320 dp de ancho
fi
adb shell settings put global window_animation_scale 0 || true
adb install -r -t apks/app-debug.apk
adb install -r -t apks/app-debug-androidTest.apk
adb shell am instrument -w -e class com.caobafinanzas.app.widgets.WidgetCapturaTest "$P.test/androidx.test.runner.AndroidJUnitRunner" | tee instr.txt
mkdir -p capturas
adb exec-out run-as "$P" tar c -C files capturas | tar x -C . || true
ls capturas | head -5; echo "$(ls capturas | wc -l) archivos"
cat capturas/resultado_*.txt 2>/dev/null | head -60
grep -q "OK (1 test)" instr.txt
