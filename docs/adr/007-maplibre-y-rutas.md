# ADR-007: Mapa con MapLibre y ruta dentro de la app

**Estado:** Aceptado (2026-12-23). Sustituye a la parte del **mapa** del [ADR-004](004-mapa-y-como-llegar.md). Los enlaces a Google Maps y Apple Maps de «Cómo llegar» se quedan.
**Decide:** responsable de Rotllo

## Contexto

Con `react-native-maps`, Android necesita una **clave de Google Maps**. Sin ella el mapa sale gris, y por eso la APK 0.7.x enseñaba una lista en vez del mapa. Además, «Cómo llegar» solo abría Google Maps o Apple Maps: la persona salía de Rotllo para ver cuánto tardaba.

Se pidió:
- ver en el mapa la posición de la persona y los planes;
- ver la ruta hasta el plan sin salir de la app.

## Decisión

1. **Mapa: `@maplibre/maplibre-react-native` (v11) con los mapas de [OpenFreeMap](https://openfreemap.org).**
   - MapLibre es la versión libre del motor de Mapbox. Dibuja el mapa en el móvil a partir de "teselas vectoriales" (trozos de mapa en datos, no en imagen).
   - OpenFreeMap sirve esas teselas **gratis, sin clave y sin límite de uso**, con datos de OpenStreetMap.
   - Dos estilos: **Positron** (claro) y **Dark** (oscuro), según el tema del móvil. Son sobrios, así que los puntos de Rotllo (rosa) resaltan.
   - Es el mismo motor que el boceto web (MapLibre GL JS).
2. **Ruta: Edge Function `directions` de Supabase, que llama a [Geoapify](https://www.geoapify.com/routing-api).**
   - La app manda el origen, el destino y el modo (a pie, bici, coche o transporte) y recibe la línea en GeoJSON, el tiempo, la distancia y los pasos.
   - La **clave de Geoapify** está en los secretos de Supabase (`GEOAPIFY_API_KEY`): nunca está en la app ni en el repositorio.
   - La función solo acepta rutas dentro de Valencia (60 km alrededor del centro, 50 km como máximo). Tiene un límite de 30 rutas por minuto por IP y guarda un rato en caché las rutas repetidas.
   - El código está en `supabase/functions/directions` (los tipos, en `supabase/functions/_shared/directions-types.ts`, copiados en `src/lib/ruta.ts`).
3. **«Cómo llegar»** abre la pantalla `/ruta/<id>`:
   - mapa con la ruta, tiempo, distancia y paso a paso;
   - botón «Abrir en Google Maps o Apple Maps» para seguirla con el navegador del móvil.
   - En la web (sin MapLibre nativo) se mantiene la hoja para elegir Google Maps o Apple Maps.

## Opciones consideradas

| Opción | Pros | Contras |
|---|---|---|
| **MapLibre + OpenFreeMap (elegida)** | Gratis y sin clave. Mismo motor que el boceto. Estilo controlable | Librería nativa: obliga a rehacer la APK. Sin Street View |
| Seguir con `react-native-maps` y crear una clave de Google | No cambia el código | Hace falta una cuenta de Google Cloud con tarjeta. Sin estilo propio. La clave hay que restringirla y guardarla |
| Mapbox | Muy completo | Pide clave y cobra a partir de cierto uso |

Para la ruta, la alternativa era que la app abriera siempre Google Maps o Apple Maps, como antes. Se mantiene como botón, pero ya no es la única opción.

## Coste

| Concepto | 1.000 usuarios | 20.000 usuarios |
|---|---|---|
| Teselas (OpenFreeMap) | 0 € | 0 € |
| Rutas (Geoapify, plan gratis de 3.000 peticiones al día) | 0 € | 0 € mientras no pase de ~3.000 rutas al día; después, desde ~59 $/mes |
| Edge Function (Supabase) | Incluida | Incluida |

## Privacidad

- **Tu posición solo sale del móvil al pedir una ruta.** Es tocar «Cómo llegar» lo que la pide, una sola vez. Va de la app a nuestra función, y de ahí a Geoapify (encargado del tratamiento) para calcular la ruta.
- **No se guarda:** ni en la base de datos ni en los registros de la función. La caché de rutas vive unos minutos en la memoria de la función y se pierde al reiniciarse.
- **El mapa:** el móvil pide las teselas a OpenFreeMap, que ve la zona del mapa que miras y tu IP, como cualquier web.
- El punto de tu posición en la pestaña Mapa sigue las reglas de «Cerca de mí» (`docs/cerca-de-mi.md`).

## Consecuencias

- Hay que **rehacer la APK**: MapLibre es nativo (Android usa MapLibre Native).
- Se quitan `react-native-maps`, la clave `GOOGLE_MAPS_ANDROID_API_KEY` y la lista de reserva del móvil (`src/lib/mapaNativo.ts`).
- Si Geoapify falla o se pasa del límite, la pantalla de la ruta lo explica y sigue ofreciendo Google Maps o Apple Maps.
