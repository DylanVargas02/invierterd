# Mascotas elegibles (diciembre 2026)

Pedido de Dylan (19 dic 2026): que Caoba tenga el formato de los videos de referencia (una mascota que habla con globos de texto durante el inicio y en la app) y que cada persona elija entre cinco mascotas: **León rojo, Tigre azul, Águila amarilla, Elefante verde y Toro naranja**.

## Qué hace

| Lugar | Comportamiento |
|---|---|
| Bienvenida → «Empezar» | Nuevo paso 1 de 2, «Elige a tu compañero»: la mascota se presenta en un globo grande y se elige entre las cinco. Barra de pasos en segmentos. |
| Inicio rápido (nombre) | Paso 2 de 2. La mascota elegida pregunta «¿Cómo te llamas?» (reemplaza al árbol en esta pantalla; si no hay mascota, sigue el árbol). «Volver» regresa al selector. |
| Resumen | Saludo de la mascota con el nombre y una frase que sale solo de los datos de la persona: cobro por confirmar, % del presupuesto del mes usado (≥ 80 %), invitación a registrar los gastos de hoy o felicitación si ya los registró. No inventa cifras. Tocar la mascota la anima. |
| Resumen (personas que ya usaban Caoba) | Tarjeta «Nuevo: elige tu compañero» con las cinco mascotas, «Elegir» y «Ahora no» (se recuerda en `S.mascotaNo`). |
| Ajustes → Cómo ves tu dinero | «Tu mascota»: las cinco y «Ninguna». |
| Guía paso a paso, último paso | La mascota celebra «¡Lo lograste!». |

Personalidad de cada una (frase de presentación y lema): León, valiente con tus metas; Tigre, ágil con tus gastos; Águila, ve las oportunidades (Mercado); Elefante, nunca olvida una fecha de pago; Toro, firme para invertir.

## Datos

- `S.mascota`: `'leon' | 'tigre' | 'aguila' | 'elefante' | 'toro' | 'no'` (sin definir = aún no elige).
- `S.mascotaNo`: `true` si tocó «Ahora no» en la tarjeta del Resumen.
- `blank()` conserva `S.mascota`, así que sobrevive al inicio rápido y a la guía. Se sincroniza con la cuenta como el resto de `S` (la fusión de tres vías trata los campos simples sin cambios).
- Analítica: evento `mascota_elegida` con `m`, `origen` y `cambio` (sin datos personales).

## Dibujos

Personajes originales, hechos en SVG dentro de `mascotaSVG()` (sin imágenes externas, funcionan sin conexión): contorno oscuro grueso, colores planos, ojos grandes. Tres poses: `normal`, `hola` (saluda) y `feliz` (brazos arriba, ojos cerrados). No copian el personaje de los videos de referencia: de ellos se tomó solo el formato (globo de texto, mascota grande, barra de pasos).

## Archivos

- `src/js/32-mascotas.js` (nuevo): datos, dibujo, globo, pantalla «Elige tu compañero», saludo del Resumen y selector de Ajustes.
- `src/css/13-mascotas.css` (nuevo): estilos; la animación se apaga con «reducir movimiento».
- `src/js/07-bienvenida.js`: «Empezar» abre el selector.
- `src/js/08-guia.js`: inicio rápido con la mascota y paso 2 de 2; mascota en el último paso de la guía.
- `src/js/10-resumen.js`: saludo o tarjeta «Nuevo» arriba del Resumen.
- `src/js/14-ajustes-bucles.js`: «Tu mascota» en Ajustes.
- `src/js/00-estado.js`: `blank()` conserva `mascota`.
- `tests/web/mascotas.js` (nuevo, 24 comprobaciones). Pruebas que pasaban por «Empezar» ahora tocan también «Continuar» del selector (`#mzOk`): acct, etapa5, func4, registro, sincronizacion, v3, v3b, widgets2.

## Pendiente / fuera de esta etapa

- Widgets de Android: no muestran la mascota.
- La mascota no cambia la identidad visual (colores de la app). Se puede ligar en otra etapa si Dylan lo quiere.
- No se agregó entrada en Novedades (evitaría que el aviso salga en esta versión beta); la tarjeta «Nuevo» del Resumen cumple ese papel.
