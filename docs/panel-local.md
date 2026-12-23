# Panel del local

Dónde un bar, una discoteca o un sitio de actividades se da de alta y publica sus planes. Se construye por rondas.

| Ronda | Qué incluye | Estado |
|---|---|---|
| **1. El local** | Alta, estado de la revisión y la pantalla del equipo para aprobar | Hecha (13 de noviembre de 2026) |
| **2. Los planes** | Crear, editar, publicar y cancelar, con el editor de cartel | Hecha (14 de noviembre de 2026) |
| **3. El flyer** | Subir una foto o un flyer propio como cartel | Hecha (15 de noviembre de 2026) |
| **4. La vista previa** | Ver el plan en el feed y en su ficha antes de publicar | Hecha |
| **5. Repetir y duplicar** | Planes que se repiten solos y «Duplicar plan» | Hecha (18 de diciembre de 2026) |
| **6. Ordenar el panel** | Qué tienes hoy, cómo va y qué te falta publicar (fases 1 a 4) | Fase 1 hecha (21 de diciembre de 2026) |

## Ronda 1: el local

### Cómo funciona

1. **Perfil → «¿Tienes un local?»**. Hace falta tener la cuenta completa.
2. **Alta** (`/local/nuevo`): nombre, tipo, dirección, barrio, Instagram (opcional) y email de contacto.
3. El local nace **«En revisión»**. Puede preparar planes en borrador, pero no publicarlos (regla de la base de datos).
4. El equipo de Rotllo lo revisa en **Perfil → «Locales por revisar»** (`/admin/locales`): aprobar, o rechazar con un motivo que el local ve.
5. **Mi local** (`/local`) enseña el estado: en revisión, verificado, no aprobado (con su motivo) o suspendido.

### La dirección

El local escribe la calle y el número y toca «Buscar en el mapa». La app pregunta al buscador gratuito de **OpenStreetMap** (Nominatim), solo dentro de Valencia y su área, y cambia lo escrito por la dirección encontrada, con su punto en el mapa y su barrio.

- Se busca **una vez por toque**, sin autocompletar: es lo que piden las normas de uso del buscador.
- Si Rotllo crece, se cambia por un servicio de pago. Todo está en `src/lib/geocodificar.ts`.
- En el móvil se enseña un mapa pequeño para confirmar el punto. En la web, solo el texto.

### Quién es del equipo

La tabla `admins_rotllo`. Hoy está la cuenta de Fran. Esconder la pantalla no es lo que protege los datos: aunque alguien llegue a `/admin/locales`, la base de datos solo deja ver los pendientes y aprobar a quien está en esa tabla.

### Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/lib/locales.ts` | Alta, mis locales, y revisar (equipo). Validación del formulario |
| `src/lib/geocodificar.ts` | De la dirección escrita al punto en el mapa |
| `src/app/local/nuevo.tsx` | Formulario de alta |
| `src/app/local/index.tsx` | Mi local |
| `src/app/admin/locales.tsx` | Locales por revisar |
| `supabase/tests/database/05_panel_local.test.sql` | Tests de quién ve y quién aprueba |

No ha hecho falta ninguna migración: las tablas y las reglas ya existían desde el diseño del sistema.

### Probado

- **Tests:** dirección web del local, Instagram, validación del alta y lectura de la respuesta del buscador (app); quién ve un local pendiente, quién puede aprobarlo y que el email de contacto es privado (base de datos).
- **Contra el Supabase real, en el navegador, con una cuenta de prueba:** el alta con una dirección real y con una inventada, los avisos del formulario, el estado «en revisión», el bloqueo de la pantalla del equipo para quien no lo es, aprobar y rechazar con motivo.
- **No probado:** en un iPhone o un Android (el mapa pequeño de confirmación solo existe ahí).

### Fuera de esta ronda

Invitar a más personas al mismo local, cambiar los datos del local después del alta, la página pública del local, el logo y la portada. Un local rechazado todavía no puede corregir y volver a enviar: tiene que escribirnos.

## Ronda 2: los planes

### Cómo funciona

1. **Mi local → «Tus planes» → «Crear plan»** (`/local/plan/nuevo`).
2. El formulario tiene cuatro partes:
   - **Lo básico:** título, tipo de plan y de qué va.
   - **Cuándo:** una fila con los próximos 45 días («Hoy», «Mañana», «vie 20»…), la hora de inicio y, si se quiere, la de fin.
   - **Precio y entrada:** gratis o de pago (con el precio «desde»), sin entrada anticipada o con el enlace a su ticketera, y la edad mínima.
   - **El cartel:** estilo, color y texto, con la vista previa cambiando mientras se elige.
3. **Guardar borrador** (solo lo ve el local) o **Publicar** (hace falta el local verificado).
4. Un plan publicado se puede **editar** y **cancelar**; un borrador se puede **borrar**.
5. La lista enseña cada plan con su estado (borrador, publicado, cancelado o terminado) y cuántas veces se ha tocado «Pillar entrada».

### Decisiones

- **La hora se escribe con números** («23:00», «2330» o «23») y siempre es hora de Valencia, tenga el móvil la hora que tenga.
- **Si la hora de fin es anterior a la de inicio**, se entiende que termina al día siguiente (empieza a las 23:00 y termina a las 05:00).
- **Planes de madrugada:** si empieza antes de las 06:00, el formulario avisa de en qué noche saldrá en la app («la 01:00 del jueves sale en la noche del miércoles»).
- **Un plan cancelado no se borra:** deja de salir en el feed, pero su ficha sigue existiendo y dice «Cancelado», para avisar a quien lo había guardado o tiene el enlace. No se puede volver a publicar.
- **El enlace a la ticketera lleva `utm_source=rotllo`** (ADR-003), para que el local vea en sus propias estadísticas la gente que le llega desde Rotllo.
- **El cartel se guarda solo si el local elige algo.** Si lo deja en automático, lo decide la app.

### Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/lib/planesLocal.ts` | Leer la hora, el precio y el enlace; validar el formulario; guardar, cancelar y borrar |
| `src/app/local/plan/[id].tsx` | El formulario (crear y editar) |
| `src/components/PlanesDelLocal.tsx` | La lista «Tus planes» |
| `src/components/SelectorColorCartel.tsx` | Los círculos para elegir el color del cartel |
| `supabase/tests/database/06_planes_del_local.test.sql` | Tests de quién puede crear, editar, publicar, cancelar y ver los clics |

Tampoco ha hecho falta ninguna migración.

### Probado

- **Tests:** 136 de la app y 145 de la base de datos, todos pasan.
- **Contra el Supabase real, en el navegador, con la cuenta de prueba** (22 comprobaciones): los avisos del formulario; guardar un borrador y que no se vea fuera; editarlo y que vuelva con sus datos; publicarlo y que salga en el feed y en su ficha con el precio, el +21 y el cartel elegido; «Pillar entrada» y «Cómo llegar»; el clic contado en el panel; guardar el plan con cuenta (llega a la tabla `favoritos`); editar un plan publicado; el aviso de madrugada; borrar un borrador; y cancelar un plan (deja el feed, su ficha avisa y en Guardados sale como cancelado).
- **No probado:** en un iPhone o un Android.

### Fuera de esta ronda

Subir una foto o un flyer (ronda 3), repetir un plan cada semana y duplicar un plan (ronda 5), y cambiar la dirección de un plan concreto (hoy usa siempre la del local). La vista previa completa llegó en la ronda 4.

## Ronda 3: la foto o el flyer

### Cómo funciona

1. En el formulario del plan, sección «El cartel»: **«Subir foto o flyer»** abre la galería del móvil.
2. Con una imagen elegida, el formulario enseña **los dos recortes**: cómo sale en la ficha (vertical) y cómo sale en el feed (apaisado). Así el local ve antes de publicar si se le corta algo.
3. Las opciones de estilo, color y texto desaparecen: **con foto, el cartel es su imagen, tal cual**, sin nada encima.
4. Al guardar, la imagen se sube. Se puede **cambiar** por otra o **quitar** para volver al cartel generado.

### Decisiones

- **Se encoge antes de subir:** 1600 px por su lado más largo y en JPEG. Un flyer de 3000 × 3750 px se queda en 1280 × 1600 y unos 50 KB. Gasta pocos datos al local y al que lo ve.
- **Se le quitan los datos ocultos** (dónde y con qué móvil se hizo la foto), porque la imagen se guarda de nuevo desde cero.
- **Una sola foto de cartel por plan.** Subir otra sustituye a la anterior y borra el archivo viejo.
- **Primero se guarda el plan y después se sube la foto.** Si la subida falla, el plan no se pierde: el formulario avisa y se puede reintentar sin crear el plan dos veces.
- **Dónde se guarda:** Supabase Storage, carpeta `planes/<id del plan>/`. Cualquiera puede ver la imagen con su enlace; solo puede subirla, cambiarla o borrarla quien puede editar ese plan (regla de la base de datos, pensada desde el diseño inicial).
- **Solo galería:** no se pide permiso de cámara ni de micrófono.

### Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/lib/fotos.ts` | Elegir, encoger, subir, sustituir y quitar la foto |
| `src/app/local/plan/[id].tsx` | La sección «El cartel» del formulario |
| `app.config.ts` | El texto que enseña el iPhone al pedir permiso para ver las fotos |
| `supabase/tests/database/07_fotos_del_plan.test.sql` | Tests de quién puede subir y borrar |

Paquete nuevo: `expo-image-picker`. Es un paquete nativo, así que **hay que rehacer la app de pruebas (development build)** para verlo en el móvil.

### Probado

- **Tests:** 141 de la app y 161 de la base de datos, todos pasan.
- **Contra el Supabase real, en el navegador** (12 comprobaciones): subir un flyer al crear un plan, que quede apuntado y se pueda ver sin cuenta, que salga en el feed y en la ficha, cambiarlo por otro (y que el viejo se borre), quitarlo, y que alguien sin cuenta no pueda subir nada a la carpeta del plan.
- **No probado:** la galería de un iPhone o un Android de verdad (aquí se probó con el selector de archivos del navegador).

### Fuera de esta ronda

Varias fotos por plan (la tabla admite hasta 6), recortar la imagen dentro de la app, hacer la foto con la cámara y el efecto de dos tintas para las fotos, que quedó como idea en la guía de diseño.

## Ronda 4: la vista previa

### Cómo funciona

1. En el formulario del plan, arriba, **«Vista previa»**. Sale en planes nuevos, borradores y publicados (no en los que ya pasaron o están cancelados, que no se pueden editar).
2. Se abre a pantalla completa, encima del formulario, con dos formas: **«En el feed»** (la tarjeta destacada) y **«Ficha»** (la página entera del plan). Usa lo que hay escrito en ese momento, sin guardar nada.
3. Se ve igual que en la app, pero **nada funciona**: guardar, compartir, «Pillar entrada», «Cómo llegar» y «Para tu historia» enseñan el aviso «En la vista previa no funciona».
4. **«Cerrar»** vuelve al formulario tal como estaba, también con la foto elegida que aún no se ha subido.

### Decisiones

- **Un `Modal` encima del formulario**, no otra pantalla: así el formulario no se desmonta y no se pierde nada de lo escrito ni la foto sin subir.
- **La ficha es un solo componente** (`FichaPlan`) para la pantalla `/p/<id>` y para la vista previa. Si la ficha cambia, la vista previa cambia con ella.
- **No se cuenta ningún clic:** en la vista previa «Pillar entrada» no llama a `enlaceEntradas` (la función que apunta el clic para el local). Tampoco se cargan «Más planes» (no tiene sentido y ahorra una consulta).
- **Si falta algo, sale un relleno, nunca un error:**
  - título → «Título del plan»;
  - de qué va → «Aquí irá de qué va tu plan.»;
  - sin día u hora válidos → se enseña con mañana a las 22:00, y la ficha dice «Día y hora por elegir» (en el feed, una nota encima de la tarjeta lo explica);
  - precio mal escrito → sin precio;
  - ticketera marcada sin enlace válido → sigue saliendo «Pillar entrada»;
  - local sin punto en el mapa → «Aquí irá el mapa cuando tu local tenga su punto».
- **Se quita «Ver cómo queda en la app»** de los planes publicados: la vista previa hace lo mismo y sirve también antes de publicar. «Para tu historia» se queda.

### Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/lib/planesLocal.ts` | `planParaVistaPrevia`: convierte lo escrito en un plan con sus rellenos |
| `src/components/FichaPlan.tsx` | La ficha del plan, con su modo vista previa |
| `src/components/TarjetaDestacada.tsx` | La tarjeta del feed, con el mismo modo |
| `src/components/VistaPreviaPlan.tsx` | La pantalla de la vista previa: cerrar, «En el feed» / «Ficha» y el aviso |
| `src/app/p/[id].tsx` | Solo carga el plan y pinta `FichaPlan` |
| `src/app/local/plan/[id].tsx` | El botón «Vista previa» del formulario |

Sin migraciones ni paquetes nuevos: no hace falta rehacer la development build.

### Probado

- **Tests:** 10 nuevos de `planParaVistaPrevia` (formulario vacío, hora mal escrita, madrugada, precio, ticketera, foto, cartel, local sin punto…). En total, 183 de la app, todos pasan.
- **En el navegador, con un Supabase simulado** (no se tocó el real): abrir la vista previa con el formulario vacío y con un título, las dos formas, los rellenos, el aviso al tocar guardar y «Pillar entrada», la caja del mapa con un local sin punto, que al cerrar el formulario siga igual y que **no se haga ninguna escritura** en la base de datos.
- **La prueba de humo** (`npm run e2e`) sigue pasando entera: la ficha `/p/<id>` funciona igual que antes.
- **No probado:** en un móvil de verdad (iPhone y Android) y con una foto elegida de la galería.

### Fuera de esta ronda

Ver la vista previa en claro y en oscuro a la vez, y en otros tamaños de pantalla.

## Ronda 5: planes que se repiten y duplicar

### Cómo funciona

1. En el formulario, al final de «Cuándo», **«Se repite»**: «No», «Cada semana» o «Cada dos semanas». Con repetición, **«Hasta»**: «Sin fin», «1 mes», «2 meses» o «3 meses», y una línea con las próximas fechas («Próximas fechas: sáb 19, sáb 26, sáb 2, sáb 9…»).
2. Al **publicar**, Rotllo crea y publica sola las fechas de las **próximas 4 semanas**. Cada día, de madrugada, añade la que toque para que siempre haya 4 semanas por delante.
3. Cada fecha es un plan normal: sale en el feed, se guarda, se comparte y cuenta sus clics por separado. En «Tus planes» lleva la marca «Se repite».
4. **Editar una fecha** pregunta **«Solo esta fecha»** o **«Esta y las siguientes»**. Con «Esta y las siguientes» cambian esa fecha, las que vienen después (menos las canceladas) y las que se creen a partir de ahora. Una hora nueva vale para todas; el día no se mueve (cada fecha conserva el suyo).
5. **Cancelar una fecha** pregunta lo mismo. «Cancelar esta y las siguientes» cancela esas fechas y para la serie.
6. **«Dejar de repetir»** (en la propia fecha, en «Se repite»): no se crean más fechas. Las ya publicadas se quedan, porque puede haber gente que las guardó; se pueden cancelar una a una.
7. **«Duplicar plan»** (el botón de copiar en cada plan de «Tus planes») abre un plan nuevo con los mismos datos y la misma foto, sin día y sin repetirse.

### Decisiones

- **Cada fecha es una fila de `planes`** con `serie_id`, no un plan con «reglas de repetición». Así no cambia nada para la gente: el feed, los filtros, guardar y los clics ya funcionaban con planes normales.
- **4 semanas por delante**, ni más ni menos: suficientes para que se vea en «Lo que viene» y se pueda guardar, y pocas para que un cambio de última hora no haya que repetirlo en 20 fechas.
- **Nunca se duplica una fecha:** cada fecha guarda el día que le toca (`serie_fecha`) y la base de datos no deja dos iguales. Por eso se puede ejecutar la tarea tantas veces como haga falta.
- **Una fecha cancelada no vuelve:** sigue existiendo, cancelada, para avisar a quien la guardó, y su día ya está ocupado.
- **Si el local deja de estar verificado, no se crean fechas nuevas** (las publicadas se quedan como estaban).
- **La tarea de cada día usa `pg_cron`** (03:15 UTC, de madrugada en Valencia). La migración solo la programa si `pg_cron` está instalado: en el Postgres de pruebas no está y no falla; en Supabase sí.
- **Fotos compartidas:** las fechas de una serie (y un plan duplicado) usan el mismo archivo, sin subirlo otra vez. Para que quitar la foto de una fecha no rompa las demás, **Storage no deja borrar un archivo mientras alguna fecha o serie lo use**. La regla de seguridad S8 (cada foto en la carpeta de su plan) pasa a ser «en la carpeta de un plan **del mismo local**»: sigue sin poder usarse una foto de otro local ni de otra web.
- **Cambiar la repetición de una serie ya creada** (de semanal a quincenal, o la fecha de fin) no se puede: se para la serie y se crea otra.

### Dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `supabase/migrations/20261218164704_v1_planes_que_se_repiten.sql` | La tabla `series_plan`, las columnas de `planes`, la creación de fechas, las funciones de la app, la regla de las fotos y `pg_cron` |
| `supabase/tests/database/10_planes_que_se_repiten.test.sql` | 51 tests de todo lo anterior |
| `src/lib/planesLocal.ts` | Las próximas fechas, «Hasta», duplicar y las llamadas `repetirPlan`, `actualizarSerieDesde`, `cancelarSerieDesde` y `dejarDeRepetir` |
| `src/lib/fotos.ts` | `usarFotoDePlan`: el plan duplicado usa la foto del original |
| `src/app/local/plan/[id].tsx` | «Se repite», la pregunta «Solo esta fecha / Esta y las siguientes», cancelar y «Dejar de repetir» |
| `src/components/PlanesDelLocal.tsx` | La marca «Se repite» y el botón «Duplicar plan» |

**En el Supabase real** la migración está aplicada (18 de diciembre de 2026). Activó `pg_cron` y programó la tarea `rotllo-fechas-de-series` (03:15 UTC cada día).

### Probado

- **Tests:** 51 nuevos de la base de datos (en total 262, todos pasan) y 4 nuevos de la app (187 en total).
- **En el navegador, con un Supabase simulado** (no se tocó el real): crear un plan semanal hasta dentro de 2 meses y que se llame a `crear_serie`; editar una fecha de una serie y que pregunte antes de guardar; «Esta y las siguientes»; cancelar esta y las siguientes; «Dejar de repetir»; la marca en la lista; y duplicar un plan con su foto.
- **En el Supabase real:** aplicada la migración; la tabla tiene RLS con sus 3 reglas, la tarea de `pg_cron` está activa y ejecutarla a mano funciona (0 fechas, porque aún no hay planes).
- **No probado:** con planes reales y en un móvil.

### Fuera de esta ronda

Repetir cada mes o ciertos días de la semana, cambiar la repetición de una serie ya creada, y avisar a quien guardó una fecha cuando cambia o se cancela (llegará con las notificaciones).

## Ronda 6: ordenar el panel

El objetivo: que el dueño de un bar abra el panel un jueves a las 18:00 y vea en 5 segundos qué tiene hoy, cómo va y qué le falta publicar. La referencia visual es el boceto `prototipos/panel-local/index.html` (los 7 estados; `?solo=e1` enseña uno y `?modo=claro` el modo claro). Va en cuatro fases: 1, ordenar el panel; 2, datos del local e Instagram; 3, números por plan; 4, resumen y cierre.

### Fase 1: cómo funciona

1. **Cabecera:** «Mi local», el nombre y, si está verificado, solo un tilde (los lectores de pantalla leen «Local verificado»). La tarjeta grande de estado queda para «En revisión», «Rechazado» y «Suspendido». El botón de ajustes, arriba a la derecha, abre **Datos del local**.
2. **Datos del local** (`/local/datos`): nombre, tipo, dirección, barrio y «Ver en el mapa», que ya no están en el panel. En un local verificado, nombre y dirección llevan un candado y se explica cómo pedir el cambio (escribir a `hola@rotllo.app` desde el email de contacto del local). En esta fase es de solo lectura; la fase 2 deja editar Instagram, barrio y email.
3. **Arriba del todo, el próximo plan publicado**, con cartel, «Esta noche · 22:00» (o «Mañana», o el día con su fecha), el precio y dos botones: «Editar» y «Compartir». Si empieza en menos de unas horas, el rótulo vivo dice «Empieza en 4 h».
4. **Aviso del finde:** si el local está verificado y no tiene nada publicado entre ahora y el domingo a las 06:00, sale en amarillo «Nada publicado este finde», con «Crear plan para el finde», que abre el formulario con el viernes ya elegido (o hoy, si ya es finde).
5. **«Crear plan»**, siempre a la vista sin bajar.
6. **Dos pestañas:**
   - **Próximos:** publicados en curso o futuros y borradores, de lo más cercano a lo más lejano, en grupos: «Por arreglar» (borradores con la fecha pasada, con el aviso «La fecha ya ha pasado. Cámbiala para publicarlo.»), «Hoy», «Esta semana», «Este finde» y «Más adelante».
   - **Anteriores:** terminados y cancelados, de lo más reciente a lo más antiguo, de 30 en 30 con «Ver más».
7. **Duplicar** (el botón de copiar en cada fila) abre el formulario relleno, sin día y como plan nuevo. Si lleva foto, **se copia el archivo** a la carpeta del plan nuevo.
8. Quien tiene **más de un local** elige arriba cuál ve.

### Fase 1: decisiones

- **El día va de 06:00 a 06:00**, como en el feed (`src/lib/filtros.ts`): un plan a las 02:00 del viernes es «de hoy» el jueves.
- **Dos consultas en vez de una:** antes se traían los 200 planes más recientes por fecha, así que un local con muchos planes pasados podía perder los próximos. Ahora «Próximos» se pide entero (hasta 500, ordenados por fecha) y «Anteriores» por páginas. Un plan sin hora de fin cuenta como terminado 6 horas después de empezar, igual que en el feed.
- **Las fechas del panel no son las del feed:** el feed nunca enseña planes pasados y cuenta como «de hoy» uno que empezó ayer y sigue. En el panel sí hay planes pasados, así que fuera de «Hoy» y «Mañana» cada fila lleva su fecha («sáb 12 dic · 22:00»), y un plan pasado ya no sale como «Hoy».
- **Duplicar copia la foto** en vez de compartirla: «Quitar la foto» y «Cambiar la foto» borran el archivo, y con la foto compartida podían romper la del plan original. Ahora cada plan duplicado tiene su archivo (`copiarFotoDePlan`, que sustituye a `usarFotoDePlan`). Las fechas de una serie siguen compartiendo la suya, protegida por la regla de Storage de la ronda 5.
- **Sin números en la tabla de pestañas:** el boceto enseñaba cuántos planes había en «Próximos»; se quitó porque ya se ven en la lista y añadía ruido.

### Fase 1: dónde está cada cosa

| Archivo | Qué hace |
|---|---|
| `src/lib/panelLocal.ts` | Las reglas sin red: en qué pestaña va cada plan, los filtros de cada consulta, el orden, los grupos, el próximo publicado, el aviso del finde y el día para el finde |
| `src/lib/panelLocal.test.ts` | 25 tests de lo anterior y de las fechas de las filas |
| `src/lib/planesLocal.ts` | `obtenerPlanesDeLocal(local, pestaña, ahora, desde)`: las dos consultas |
| `src/lib/textosPlan.ts` | `rotuloDelPanel`: «Hoy · 22:00», «Mañana · 20:30» o «sáb 12 dic · 22:00» |
| `src/lib/fotos.ts` | `copiarFotoDePlan`: copia la foto del plan original al duplicar |
| `src/components/PlanesDelLocal.tsx` | El próximo plan, el aviso del finde, «Crear plan», las pestañas y las filas |
| `src/app/local/index.tsx` | La cabecera, el tilde, el selector de locales y la tarjeta de estado |
| `src/app/local/datos.tsx` | Datos del local (solo lectura en esta fase) |
| `src/app/local/plan/[id].tsx` | Acepta `?dia=AAAA-MM-DD` para abrir un plan nuevo con el día elegido |

No hay cambios en la base de datos en esta fase.

### Fase 1: probado

- **Tests:** 237 de la app (25 nuevos del panel y 3 de copiar la foto) y los 424 de la base de datos, todos pasan. `typecheck` y `lint` sin errores.
- **En el navegador, con un Supabase simulado** (jueves a las 18:00): local verificado con plan esta noche (tilde, «Esta noche · 22:00», los cuatro grupos, el borrador con fecha pasada con su fecha y su aviso, «Crear plan» sin bajar y el orden de las dos consultas); sin nada el finde (el aviso y que su botón abra el formulario con el viernes elegido); local en revisión (sin tilde, con la tarjeta y sin aviso); dos locales; «Anteriores» y «Duplicar»; y Datos del local.
- **No probado:** en un móvil y con el Supabase real (copiar una foto de verdad en Storage).

## QR de check-in

En Mi local, debajo de los planes, los locales **verificados** ven «Tu QR de check-in» (solo propietario y editores):

- el QR con el enlace `https://rotllo.app/c/<código>`, para imprimirlo y ponerlo en la barra;
- «Compartir para imprimir», que manda el enlace a otra app (por ejemplo, a uno mismo por WhatsApp para abrirlo en el ordenador);
- «Cambiar el código», solo para el propietario y con confirmación: el QR impreso deja de valer.

Cómo funciona el check-in, en `docs/checkin.md`.

