# Guía del jugador · cómo añadir una meta (v2.373)
Norma del usuario (20 dic 2026): el jugador debe saber SIEMPRE cómo llegar a cada cosa (un Santuario, otra dimensión…), de forma profesional y sin sentirse perdido. Por eso cada meta nueva del juego lleva su entrada en `datos/guia.json`. Es solo DATOS: no hace falta tocar código.

## Qué ve el jugador
- **Cartel «OBJETIVO»** (arriba a la izquierda): la meta que sigue, el paso que toca y cuánto falta (nivel y experiencia, o pasos hasta la puerta).
- **Flecha dorada** sobre la puerta que hay que cruzar (en el borde de la pantalla, apuntando, si no se ve).
- **Botón 🧭 Guía** (HUD): todas las metas con sus pasos, la barra de nivel y «Seguir esta meta».

## Una meta
```json
{ "id": "santuario", "nombre": "Santuario Universal", "icono": "hoja", "antes": ["nexus"],
  "para": "Una frase: qué es y para qué sirve.",
  "logro": { "t": "santuario" },
  "despues": "Qué hacer cuando ya la tienes.",
  "pasos": [ …pasos… ] }
```
- `antes`: metas cuyo camino hay que recorrer primero (sus pasos van delante).
- `logro` (cuándo está conseguida): `{t:"dim", dim}` haber estado en una dimensión · `{t:"mapa", mapa}` haber estado en un mapa · `{t:"santuario"}` tener hogar · `{t:"prof", n}` récord de Profundidades ≥ n. «Haber estado» se recuerda en las marcas de progreso (`guia.dim_<dim>`, `guia.mapa_<id>`), que viajan en el guardado; si añades una meta de tipo `dim` o `mapa`, la orden `guia.visto` ya las apunta sola.
## Pasos
- `{ "t":"nivel", "n":5, "portal":"ermita:portal_nexus", "texto":"…", "como":"…" }`: pide nivel de entrenador. `portal` (opcional, `mapa:puerta`) enlaza con la puerta que lo exige: `test.js` comprueba que el número coincide con el mapa.
- `{ "t":"ir", "mapa":"albanota", "lugar":"Albanota", "puerta":"ermita", "texto":"…", "como":"…" }`: en `mapa` hay que cruzar la puerta `puerta` (id real; el test lo comprueba). `lugar` es el nombre del mapa para decir «Vuelve a …» si el jugador se pierde.
- `texto` = lo que hacer (imperativo, corto). `como` = dónde está o cómo se consigue. **La fuente de píxeles no tiene «:» «·» «( )»**: no los uses en los textos del cartel (hay un test).
## Reglas
- Una meta por cosa del juego a la que se llega por un camino. Al añadir un portal, un edificio importante o una región, añade su meta en la misma entrega.
- Pruebas: `node test.js` (grupo «Guía del jugador»), `node tools/prueba_guia.js` no existe: se prueba en navegador con las capturas de `docs/guia_v2373_*`.
- Pruebas: `node test.js` (grupo «Guía del jugador») y la revisión de pantalla a 390×844 (`docs/guia_v2373_*`).
