# Tonavia Online · primera versión privada
Base: v2.372 de Tonavia. Rama independiente; el HTML de GitHub Pages continúa usando localStorage y PeerJS. El modo online se activa exclusivamente en el HTML compilado para Cloudflare Workers.

## Uso previsto
Existen dos enlaces de acceso privados, uno para Oli y otro para Lali. Ambos abren el mismo mundo (una semilla persistente). No hay registro público, salas públicas, CDN de PeerJS ni necesidad de abrir puertos. Los enlaces no se deben publicar. El acceso se guarda en el navegador; se puede volver a abrir el enlace desde otro dispositivo. El modo online arranca una partida nueva, no importa ni modifica las ranuras locales existentes.

## Diseño
- Worker + Durable Object SQLite con WebSocket hibernable. Un único objeto/sala privada, dos claves aleatorias de 256 bits y un socket activo por personaje.
- La capa de transporte conserva los mensajes de red existentes: posiciones, pesca, progreso declarado, barcos, expediciones y visitas, entrenadores y reloj. El primer jugador conectado es anfitrión de la población de entrenadores; si sale, el otro toma el relevo. Los checkpoints de poblaciones y reloj se escriben en SQLite.
- Cada personaje tiene su guardado v2 separado en SQLite, con revisión y confirmación de escritura. Se excluye la copia del jugador remoto y las poblaciones (se guardan en checkpoints separados). Se limita el tamaño y se rechazan revisiones antiguas para impedir sobrescrituras accidentales. Los mensajes de guardado reintentados con el mismo identificador son idempotentes.
- El modo online pausa el juego si pierde el servidor, vuelve a conectar con espera creciente y resuelve el último guardado confirmado. Si el compañero sale, el conectado sigue. En el HUD se muestra el estado. Las visitas mantienen su carácter de solo lectura.
- **No es un servidor de simulación completamente autoritativo**: sigue siendo un juego cooperativo de confianza entre dos personas. El cliente conserva el motor y su progreso; el servidor coordina, autentica roles y guarda. Combates, recompensas, captura salvaje y otras mecánicas individuales mantienen la lógica existente. No implementa combate conjunto nuevo, intercambio competitivo ni economía compartida. Las expediciones conservan el protocolo existente; no se ha creado una resolución autoritativa de puzzles.
- Si Safari suspende/cierra una página antes de recibir confirmación, pueden perderse las acciones posteriores al último guardado confirmado. El modo local jamás se sobrescribe.

## Coste
Usar **Workers Free**, no activar Workers Paid. Límites gratuitos diarios según Cloudflare: 100.000 solicitudes de Durable Objects (ratio 20 mensajes entrantes de WebSocket por solicitud), 13.000 GB-s de ejecución, 100.000 filas escritas y 5 GB de almacenamiento total. Un objeto SQLite individual gratuito admite 1 GB. El diseño no ejecuta ticks de servidor si nadie está conectado; sólo transmite posiciones cuando el resumen cambia, y utiliza guardados cada pocos segundos + checkpoints limitados. No se garantiza consumo real hasta medirlo en producción. Si se agota una cuota, puede haber interrupciones; no se autoriza subir a pago.

Documentación: https://developers.cloudflare.com/durable-objects/platform/pricing/ y https://developers.cloudflare.com/durable-objects/best-practices/websockets/

## Desarrollo y publicación
- Node.js >=22.19; ejecutar `npm ci`.
- `npm test`: build convencional + suite histórica.
- `npm run test:online`: validación del protocolo.
- `npm run test:online:runtime`: servidor real workerd local, sockets y SQLite.
- `npm run test:online:browser`: dos navegadores Chromium de tamaño móvil (Python Playwright y Chromium instalado). El test sirve los assets estáticos mediante un binding local de prueba; las operaciones WebSocket y SQLite sí ejecutan el Worker real.
- `npm run build:online`: genera dist/online/index.html, aislado del HTML local.
- Para dev, definir OLI_KEY/LALI_KEY en .dev.vars (dos valores hexadecimales diferentes, 64 caracteres; usar claves de prueba).
- Para producción, autenticarse en una cuenta Cloudflare con Workers Free; publicar con Wrangler y definir dos secretos OLI_KEY y LALI_KEY mediante `wrangler secret bulk` (archivo privado que NO viaja a Git). El endpoint queda cerrado si no hay dos claves válidas y distintas. No colocar claves en configuración, HTML, repositorio ni logs. No rotar claves en futuras publicaciones salvo solicitud explícita.
- Enlaces privados: URL HTTPS real devuelta tras el deploy seguida de `#acceso=<clave del personaje>`. Las claves se quitan de la URL visible tras entrar y se conservan en almacenamiento local si está disponible.

## Criterios de validación pendientes de despliegue
Abrir dos iPhones reales en redes distintas (uno Wi-Fi y otro datos móviles); reconectar tras cambiar de app; entrar en distintos mapas y volver; probar pesca, entrenadores, portales y visita de santuario; confirmar guardado de ambos; revisar métricas de la cuenta gratuita. No declarar online público validado hasta realizar estas pruebas.
