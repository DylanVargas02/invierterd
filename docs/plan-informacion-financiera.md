# Caoba: plan para centrarse en la información financiera

29 de diciembre de 2026. Desde hoy, Caoba da seguimiento a información financiera; administrar finanzas personales deja de ser su objetivo principal (decisión de Dylan). Este plan reemplaza a `plan-evolucion-caoba.md` y `plan-de-ruta-minimo.md` donde digan otra cosa.

## Qué se queda, qué se mueve y qué sobra

| Parte de la app | Decisión | Detalle |
|---|---|---|
| Mercado: dólar, inflación, tasas, Notas, fondos, pensiones, noticias | Se queda, pasa al centro | Primera pestaña y pantalla de entrada |
| Alertas de mercado | Se queda, crece | Hoy solo avisan con la app abierta |
| Inversiones registradas | Se queda (propuesta) | Sirven para comparar lo propio con el mercado |
| Cuenta, sincronización, respaldo y actualizaciones | Se queda | Guardan también las alertas |
| Resumen, Movimientos, Cuentas, presupuesto y gastos fijos | Pendiente de Dylan | No se ocultan ni se borran hasta que decida |
| Widgets de Android | Se mueve | Mercado primero; hoy 5 de los 6 son de finanzas personales |
| Lector de Gmail (`06-lectores-inactivos.js`) | Sobra en su mayor parte | Fuera de uso desde noviembre; tres de sus funciones aún se llaman desde otros módulos |
| Lista antigua de tasas (`realHTML` en `19-mercado-real.js`) | Sobra | Nada la llama; el resto del archivo sí se usa |

## Etapas

1. **Entrada por el Mercado (hecha en este PR).** Navegación, bienvenida, recorrido, textos, términos de uso, página de descarga y guías.
2. **Lo que sigo.** Elegir series (dólar, una Nota, un fondo, la tasa de una entidad) y verlas juntas al abrir, con su último cambio, su fuente y su fecha.
3. **Finanzas personales.** Aplicar lo que Dylan decida sobre esos módulos, sin perder datos guardados. Depende de su respuesta.
4. **Widgets de Android.** Mercado y «Lo que sigo» primero. Depende de las etapas 2 y 3.
5. **Avisos con la app cerrada.** Depende de la etapa 2 y de un servicio de notificaciones en el servidor (configuración externa).
6. **Limpieza y publicación.** Quitar lo que sobra, renovar las capturas de la página de descarga y preparar la ficha de Play Store. Marketing se abre después.

Cada etapa termina en un PR con sus pruebas, y la siguiente empieza cuando la anterior está verificada.

## Dependencias abiertas

- Decisión sobre los módulos de finanzas personales (etapa 3).
- PR 13 (mascotas): sigue abierto. Su selector sale al tocar «Registrar mis finanzas» y su saludo vive en Resumen, así que quien entra directo al Mercado no ve la mascota. Conviene decidir su lugar en la etapa 2.
- Dos pruebas de Notas vigentes fallan en `main` porque dependen de la fecha; corresponden al hilo de datos.
- Las cifras de audiencia y anuncios del plan de ruta suponían una app de gastos: hay que revisarlas antes de usarlas.

## Archivos de la etapa 1

- **Navegación:** `src/js/00-estado.js`, `02-navegacion-graficos.js`, `22-nativo.js`.
- **Bienvenida, recorrido y textos:** `07-bienvenida.js`, `10-resumen.js`, `12-ahorros.js`, `28-ayuda-legal.js`, `29-novedades.js`.
- **Carga del Mercado sin conexión:** `04-mercado.js`, `19-mercado-real.js`. Antes, sin conexión, la app pedía los datos sin parar (2,760 solicitudes en 3 segundos en una prueba); ahora espera 30 segundos y ofrece «Reintentar».
- **Metadatos y guías:** `tools/build.py`, `package.json`, `README.md`, `LEEME.md`, `bienvenida/`.
- **Pruebas:** `tests/web/enfoque.js` (nueva) y las que suponían que la app abre en Resumen; `tools/perf/` mide desde Resumen, como antes.
- **Generados:** `index.html`, `sw.js`, `manifest.webmanifest`, `version.json`.
