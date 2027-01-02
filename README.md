# Verbena

Juego de adivinar canciones para la familia. Son archivos estáticos: basta con publicarlos en una web con HTTPS (por ejemplo, GitHub Pages).

- **En la tele**: abre la web en un portátil conectado a la tele (o en el navegador de la tele) y elige «Crear partida en la tele». Los móviles entran con el QR.
- **Un solo móvil**: el teléfono en el centro de la mesa, un botón por equipo.
- **Instalarlo en el móvil**: menú del navegador, «Añadir a pantalla de inicio».
- **Catálogo**: unas 29.000 canciones en `db.js`, generadas con `tools/`. Para añadir artistas o canciones, edita `tools/artistas.txt`, `tools/sueltas.txt`, `tools/espana.txt`, `tools/peliculas.txt` o `tools/seriestv.txt` y ejecuta los pasos 0, 0c, 0e, 0f, 0d, 0b, 0d, 1, 2, 3, 4 y 5 (cada archivo explica su uso).
- **Jugar a distancia**: en los ajustes, «También en los móviles». Abrid una llamada aparte para oíros; el juego no transmite la voz.
- **Cuatro opciones**: la canción suena en todos los dispositivos y cuenta la primera respuesta de cada equipo. El tiempo lo mide cada móvil desde que le empieza a sonar, para que una conexión lenta no reste puntos. «Cada uno con su móvil, sin tele» abre la sala desde un móvil que también juega.
- **Modo huecos**: solo entran las canciones de `gaps.js`, que guarda tiempos, no letras (las letras se piden a LRCLIB al jugar). Si añades canciones, regénéralo con los pasos 1, 2 y 3 de `tools/`, que se pueden parar y seguir.
- **Modo palabra**: el móvil de quien canta usa el reconocimiento de voz del navegador (en Chrome lo procesa Google; en Safari, Apple) y el texto se compara con el índice de `lyr/`, que solo dice qué palabras lleva cada canción. Necesita permiso de micrófono. Si el navegador no sabe escuchar, deciden los rivales.

La música son fragmentos de 30 segundos de Deezer (o iTunes si falla). Los móviles y la tele se comunican por servidores públicos de mensajes (Eclipse, EMQX, HiveMQ y Mosquitto). Por ahí pasan los nombres, las respuestas y el texto de lo que se canta en el modo palabra, y quien supiera el código de la sala podría leerlos: mejor apodos que datos personales.
