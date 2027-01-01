# Verbena

Juego de adivinar canciones para la familia. Son archivos estáticos: basta con publicarlos en una web con HTTPS (por ejemplo, GitHub Pages).

- **En la tele**: abre la web en un portátil conectado a la tele (o en el navegador de la tele) y elige «Crear partida en la tele». Los móviles entran con el QR.
- **Un solo móvil**: el teléfono en el centro de la mesa, un botón por equipo.
- **Instalarlo en el móvil**: menú del navegador, «Añadir a pantalla de inicio».
- **Catálogo**: unas 25.000 canciones en `db.js`, generadas con `tools/`. Para añadir artistas o canciones, edita `tools/artistas.txt` o `tools/sueltas.txt` y ejecuta los pasos 0, 0c, 0d, 0b, 0d, 1 y 2 (cada archivo explica su uso).
- **Jugar a distancia**: en los ajustes, «También en los móviles». Abrid una llamada aparte para oíros; el juego no transmite la voz.
- **Modo huecos**: solo entran las canciones de `gaps.js`, que guarda tiempos, no letras (las letras se piden a LRCLIB al jugar). Si añades canciones, regénéralo con los dos pasos de `tools/`.

La música son fragmentos de 30 segundos de Deezer (o iTunes si falla). Los móviles y la tele se comunican por servidores públicos de mensajes (Eclipse, EMQX, HiveMQ y Mosquitto). Por ahí pasan los nombres y las respuestas, y quien supiera el código de la sala podría leerlos: mejor apodos que datos personales.
