# Caoba: plan para centrarse en la información financiera

29 de diciembre de 2026. Desde hoy, Caoba da seguimiento a información financiera; administrar finanzas personales deja de ser su objetivo principal (decisión de Dylan). Este plan reemplaza a `plan-evolucion-caoba.md` y `plan-de-ruta-minimo.md` donde digan otra cosa.

## Qué se queda, qué se mueve y qué sobra

| Parte de la app | Decisión | Detalle |
|---|---|---|
| Mercado: dólar, inflación, tasas, Notas, fondos, pensiones, noticias | Se queda, pasa al centro | Primera pestaña y pantalla de entrada |
| Alertas de mercado | Se queda, crece | Hoy solo avisan con la app abierta |
| Cuenta, sincronización, respaldo y actualizaciones | Se queda | Guardan también las alertas |
| Resumen, Movimientos, Cuentas, Inversión, presupuesto y gastos fijos | Se mueve a segundo plano | Reunidos en «Mis finanzas»; los datos se conservan (decisión de Dylan, 29 dic 2026) |
| Widgets de Android | Se mueve | Mercado primero; hoy 5 de los 6 son de finanzas personales |
| Lector de Gmail (`06-lectores-inactivos.js`) | Sobra en su mayor parte | Fuera de uso desde noviembre; tres de sus funciones aún se llaman desde otros módulos |
| Lista antigua de tasas (`realHTML` en `19-mercado-real.js`) | Sobra | Nada la llama; el resto del archivo sí se usa |

## Etapas

1. **Entrada por el Mercado (PR 19).** Navegación, bienvenida, recorrido, textos, términos de uso, página de descarga y guías.
2. **Lo que sigo.** Elegir series (dólar, una Nota, un fondo, la tasa de una entidad) y verlas juntas al abrir, con su último cambio, su fuente y su fecha.
3. **Finanzas personales en segundo plano (hecha, se adelantó a la etapa 2).** Una sola pestaña, «Mis finanzas», con Resumen, Movimientos, Cuentas e Inversión dentro. La app siempre abre en el Mercado.
4. **Widgets de Android.** Mercado y «Lo que sigo» primero. Depende de las etapas 2 y 3.
5. **Avisos con la app cerrada.** Depende de la etapa 2 y de un servicio de notificaciones en el servidor (configuración externa).
6. **Limpieza y publicación.** Quitar lo que sobra, renovar las capturas de la página de descarga y preparar la ficha de Play Store. Marketing se abre después.

Cada etapa termina en un PR con sus pruebas, y la siguiente empieza cuando la anterior está verificada.

## Dependencias abiertas

- PR 13 (mascotas): sigue abierto. Su selector sale al tocar «Registrar mis finanzas» y su saludo vive en Resumen, así que quien entra directo al Mercado no ve la mascota. Conviene decidir su lugar en la etapa 2.
- Las cifras de audiencia y anuncios del plan de ruta suponían una app de gastos: hay que revisarlas antes de usarlas.

## Portada del Mercado (pedido de Dylan, 29 dic 2026)

La app abre en una portada con la estructura de un portal financiero, más sencilla y solo con datos que ya llegan: cinta de 7 indicadores del BCRD, noticia principal, lo más reciente, noticias por tema, dólar en 3 meses, las 5 entidades (con 1 % o más del saldo) que más pagan por depósitos a plazo y la subasta de Notas. Un bloque sin datos no se muestra.

- **Fuera por falta de fuente conectada:** noticias de medios y de otras instituciones (hoy solo publica el BCRD), índices o acciones de la bolsa, petróleo, oro y lo más leído.
- **Archivos:** `src/js/04d-mercado-portada.js` y `src/css/13-portada.css` (nuevos), `src/js/00-estado.js`, `04-mercado.js`, `07-bienvenida.js`, `10-resumen.js`, `29-novedades.js`, las pruebas del Mercado y los archivos generados. Sin cambios en datos ni en Supabase.

### Orden y color de la portada (pedido de Dylan, 29 dic 2026)

- **Orden:** los datos (dólar, depósitos a plazo, Notas) van antes que las noticias. El dólar sale de la cinta, que queda en 5 indicadores, porque tiene su propia tarjeta con compra, venta, gráfico y «Crear alerta».
- **Color:** una franja azul noche reúne marca, menú e indicadores. El fondo de lectura sigue claro. El verde queda para la acción principal y la tasa más alta; el cambio se marca con ▲ y ▼, sin rojo ni verde.
- **Noticias:** se omite «BCRD informa que» solo en los titulares de la portada (el detalle muestra el título completo), y primero van las de tema económico. Los actos institucionales siguen en la sección Noticias. Se quitaron el marrón y el morado de las portadas generadas.
- **Se movió al final:** nota de fuentes (si hay atraso, el aviso vuelve arriba) y las novedades de 24 horas.
- **Archivos:** `src/js/04d-mercado-portada.js`, `04-mercado.js`, `04b-mercado-noticias.js`, `00-estado.js`, `29-novedades.js`, `src/css/13-portada.css`, `05-componentes.css`, `tools/build.py`, las pruebas que revisan la portada o la versión de novedades y los archivos generados. Sin cambios en datos ni en Supabase.

## Archivos de la etapa 3

`src/js/00-estado.js`, `02-navegacion-graficos.js`, `10-resumen.js`, `16-navegacion.js`, `29-novedades.js`, `src/shell.html`, `src/css/90-estabilidad.css`, las pruebas que tocan la navegación, `tools/perf/` y los archivos generados. Sin cambios en los datos ni en Supabase.

**Barra superior en computadora (pedido de Dylan, 29 dic 2026).** Desde 1000 px, el menú lateral de 248 px pasa a una barra de 60 px arriba, con marca, secciones, moneda, cuenta y ajustes. En teléfono y tableta la barra sigue abajo. Archivos: `src/css/03-guia-ajustes.css`, `04-caoba.css`, `09-identidades-componentes.css`, `11-escritorio.css`, `90-estabilidad.css`, `src/js/04c-mercado-tasas.js`, `07-bienvenida.js`, `29-novedades.js`, `bienvenida/` y `tests/web/enfoque.js`.

## Archivos de la etapa 1

- **Navegación:** `src/js/00-estado.js`, `02-navegacion-graficos.js`, `22-nativo.js`.
- **Bienvenida, recorrido y textos:** `07-bienvenida.js`, `10-resumen.js`, `12-ahorros.js`, `28-ayuda-legal.js`, `29-novedades.js`.
- **Carga del Mercado sin conexión:** `04-mercado.js`, `19-mercado-real.js`. Antes, sin conexión, la app pedía los datos sin parar (2,760 solicitudes en 3 segundos en una prueba); ahora espera 30 segundos y ofrece «Reintentar».
- **Metadatos y guías:** `tools/build.py`, `package.json`, `README.md`, `LEEME.md`, `bienvenida/`.
- **Pruebas:** `tests/web/enfoque.js` (nueva) y las que suponían que la app abre en Resumen; `tools/perf/` mide desde Resumen, como antes.
- **Generados:** `index.html`, `sw.js`, `manifest.webmanifest`, `version.json`.
