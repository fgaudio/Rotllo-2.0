# Amigos: tu gente en Rotllo

> Fase 4 (rama `fase4-amigos`). Sirve para invitar a tu gente a las jams de un toque, sin pasar el enlace cada vez.

## Qué es

Una lista de amigos privada: **solo tú ves la tuya**. Nadie ve la lista de otra persona, ni cuántos amigos tiene.

Hay dos formas de añadir a alguien, y **no hay buscador** ni acceso a los contactos del móvil:

1. **Tu enlace personal**, `rotllo.app/a/<codigo>`, que se comparte por WhatsApp o por cualquier otra app.
2. **Su @usuario exacto.** Si no lo escribes entero y bien, no lo encuentras.

En los dos casos se **envía una solicitud** y la otra persona tiene que aceptarla. Abrir un enlace no te hace amigo de nadie: solo le pide amistad a su dueño.

## Cómo se usa

1. **Tu usuario** (opcional): **Perfil → Tu usuario**. Puede tener de 3 a 20 caracteres: letras sin tildes, números, `_` y `.`. La app quita la `@` del principio y pasa todo a minúsculas. Si ya lo tiene otra persona, te avisa.
2. **Pantalla Amigos** (**Perfil → Amigos → Ver mis amigos**, ruta `/amigos`):
   - **Añadir amigos:** «Compartir mi enlace por WhatsApp», «Más formas de compartir», un campo para su @usuario con el botón «Pedir amistad», y «Cambiar mi enlace» (pide confirmación; el enlace viejo deja de funcionar).
   - **Te quieren añadir:** Aceptar o Rechazar. Si rechazas, la solicitud se borra y no se avisa a nadie.
   - **Tus amigos:** el botón «···» de cada uno abre Quitar y Bloquear, y los dos piden confirmación.
   - **Pendientes:** las solicitudes que has enviado, que puedes cancelar.
   - **Bloqueados:** gente que has bloqueado, con el botón Desbloquear.
3. **Abrir el enlace de alguien** (`/a/<codigo>`, funciona en la app y en la web):
   - **sin sesión**, se ven su nombre y su @usuario. «Entra para enviar la solicitud» te manda a entrar y, al terminar, vuelves aquí;
   - **con sesión**, el botón «Enviar solicitud». Si ya sois amigos o ya hay una solicitud, te lo dice. En tu propio enlace sale «Este es tu enlace. Compártelo para que te añadan.»;
   - si el código no existe, o su dueño te ha bloqueado, sale «Este enlace ya no funciona».
4. **Invitar a una jam:**
   - al crearla, en **Nueva jam** («Invita a tus amigos»), tocando sus nombres;
   - dentro de la jam, con el botón «Invitar amigos», que no muestra a quien ya está dentro.
5. **Recibir una invitación:** sale arriba en la **pestaña Jam** («Te han invitado»), con «Unirme» o «No, gracias». **No hay notificaciones push**: se ve al abrir la pestaña.

## Decisiones

| Decisión | Por qué |
|---|---|
| Sin buscador y sin contactos | Nadie puede ir mirando quién está en Rotllo, ni la app lee tus contactos. Solo encuentras a alguien si te da su enlace o su @usuario. |
| Siempre solicitud y aceptación | Que nadie entre en tu lista sin que tú quieras, tampoco con un enlace reenviado. |
| Si los dos os pedís amistad, quedáis como amigos | Si ya te la había pedido y tú se la pides, se acepta sola. Siempre hay una sola fila por pareja. |
| El bloqueo no avisa | Quien está bloqueado recibe el mismo error que si el usuario no existiera (`RT010`), y el enlace le dice «ya no funciona». Así no sabe que le has bloqueado. |
| Bloquear borra la amistad y las invitaciones | Lo que había entre los dos desaparece. Desbloquear no lo recupera: hay que pedir amistad otra vez. |
| **Los perfiles pasan a ser privados** | Antes, cualquier persona con cuenta podía leer todos los perfiles (nombre y @usuario). Ahora solo ves el tuyo, el de la gente con la que tienes amistad o una solicitud, y el de quien está contigo en una jam. Sin esto, el @usuario serviría para hacer una lista de todos los usuarios. |
| Como mucho 30 solicitudes al día | Frena a quien quiera añadir a todo el mundo, sin molestar a nadie normal (`RT012`). |
| Invitar solo a amigos | Las invitaciones a una jam solo llegan a amigos aceptados. Para el resto, sigue estando el enlace de la jam. |
| Las invitaciones caducan con la jam | Solo salen en jams activas. Si quien invitó sale o le expulsan, sus invitaciones se borran. |
| Sin push | Las notificaciones son de una fase posterior (ADR-006). Por ahora la invitación espera en la pestaña Jam. |
| Mismo formato de código que la jam | 12 letras y números sin caracteres que se confundan (`privado.codigo_jam()`). |

## Dónde está cada cosa

| Qué | Archivo |
|---|---|
| Tablas, reglas, funciones y el cambio en `perfiles` | `supabase/migrations/20261220220136_v2_amigos.sql` |
| Tests de la base de datos | `supabase/tests/database/12_amigos.test.sql` (y el 01, adaptado a los perfiles privados) |
| Llamadas a las funciones y errores | `src/lib/amigos.ts` |
| Nombre y @usuario | `src/lib/nombre.ts`, Perfil (`src/app/(tabs)/perfil.tsx`) |
| Pantalla Amigos | `src/app/amigos.tsx` |
| Enlace de amistad | `src/app/a/[codigo].tsx`, `enlaceAmistad()` en `src/lib/enlaces.ts` |
| Elegir amigos en Nueva jam y dentro de una jam | `src/components/ElegirAmigos.tsx` (`ElegirAmigos` e `InvitarAmigos`) |
| Invitaciones en la pestaña Jam | `src/app/(tabs)/jam.tsx` |
| Volver a `/a/...` después de entrar | `src/lib/destino.ts` |
| Deep link de Android para `/a` | `app.config.ts` |

### Tablas

| Tabla | Qué guarda |
|---|---|
| `amistades` | Una fila por pareja (`de`, `para`, `estado` `pendiente`/`aceptada`, `creado_en`, `aceptada_en`). Un índice único sobre la pareja, en cualquier orden, impide que haya dos. |
| `bloqueos` | `quien` bloquea a `bloqueado`. Solo la ve `quien`. |
| `enlaces_amistad` | Tu `codigo` (uno por persona). |
| `invitaciones_jam` | `de` invita a `para` a `jam_id`. Una por persona y jam. |

RLS: cada persona **solo lee sus propias filas**, y nadie escribe directamente. Todo pasa por las funciones de abajo. El admin lo ve todo. Sin cuenta no se lee ninguna de estas tablas.

### Funciones SQL

| Función | Quién | Qué hace |
|---|---|---|
| `pedir_amistad(usuario)` | Con cuenta y nombre | Por @usuario exacto. Si la otra persona ya te la había pedido, quedáis como amigos. |
| `ver_enlace_amistad(codigo)` | Todos, también sin cuenta | Nombre, @usuario, si es tuyo y en qué punto estáis. Nada más. |
| `pedir_amistad_por_enlace(codigo)` | Con cuenta y nombre | Le pide amistad al dueño del enlace. |
| `responder_amistad(de, aceptar)` | Quien la recibe | Acepta la solicitud, o la borra si la rechazas. |
| `quitar_amistad(otro)` | Cualquiera de los dos | Quita la amistad o cancela tu solicitud. También borra las invitaciones a jams entre los dos. |
| `bloquear(otro)`, `desbloquear(otro)` | Con cuenta | Bloquear borra además la amistad, las solicitudes y las invitaciones entre los dos. |
| `mi_enlace_amistad()`, `nuevo_enlace_amistad()` | Con cuenta | Tu código, que se crea la primera vez. El nuevo sustituye al viejo. |
| `mis_amigos()`, `mis_bloqueados()` | Con cuenta | Las listas de la pantalla Amigos. |
| `invitar_a_jam(jam, amigos)` | Miembro activo de la jam | Hasta 29 a la vez. Solo invita a amigos que no están en la jam. Devuelve a cuántos ha invitado. |
| `mis_invitaciones_jam()` | Con cuenta | Las invitaciones a jams activas. |
| `responder_invitacion_jam(jam, aceptar)` | Quien la recibe | Para entrar se hacen las mismas comprobaciones que con el enlace (expulsado, llena). Si dices que no, la invitación se borra. |

Las funciones de ayuda de las reglas están en `privado`: `hay_bloqueo`, `son_amigos`, `ve_perfil` y `pedir_amistad_a`.

Errores propios: `RT010` no existe (o te ha bloqueado), `RT011` la tienes bloqueada, `RT012` demasiadas solicitudes hoy. Además, `23514` es tu propio usuario y `P0002` la solicitud ya no existe. Los de la jam (`RT003`, `RT004`, `RT005`) también valen al aceptar una invitación.

### Borrar la cuenta

`borrar_mi_cuenta()` borra la cuenta, y con ella, en cascada, tus amistades, solicitudes, bloqueos (los que haces y los que te hacen), tu enlace y las invitaciones que has enviado y recibido. Está probado en `12_amigos.test.sql`.

## Qué está probado

- **Base de datos** (`12_amigos.test.sql`, 92 tests):
  - los perfiles no se pueden listar;
  - las solicitudes por @usuario, también cuando los dos os la pedís, y que solo haya una fila por pareja;
  - nadie ve las amistades de otra persona y no se puede insertar a mano;
  - los errores;
  - quitar, volver a pedir, aceptar y rechazar;
  - el enlace, también sin cuenta, y cambiarlo;
  - el bloqueo: es invisible para el bloqueado, da el mismo error que un usuario que no existe y el enlace parece no existir;
  - las invitaciones: solo a amigos, sin repetir, a una jam llena o por parte de un expulsado;
  - el perfil se ve gracias a una jam compartida;
  - salir de la jam borra las invitaciones que enviaste;
  - `borrar_mi_cuenta` lo limpia todo.

  En total pasan 424 tests.
- **App** (`src/lib/amigos.test.ts`): limpiar el @usuario, el enlace y WhatsApp, el destino `/a/...`, los errores y el reparto en amigos, recibidas y enviadas.
- **En el navegador** (con Supabase simulado, 24 comprobaciones):
  - el enlace sin sesión y con sesión, y tu propio enlace;
  - la pantalla Amigos: WhatsApp, pedir por @usuario, un usuario que no existe, aceptar, quitar, bloquear y desbloquear;
  - la invitación en la pestaña Jam;
  - invitar al crear la jam y desde dentro;
  - el @usuario en Perfil, también uno ocupado.

**En el Supabase real** (20 de diciembre de 2026): aplicada `20261220220136_v2_amigos.sql`. Comprobado:
- las 4 tablas tienen RLS y una regla cada una, solo para leer;
- `perfiles` queda con «editar el mío» y «ver (los que te tocan)»;
- sin cuenta solo se puede llamar a `ver_enlace_amistad`, y ninguna tabla nueva se lee;
- con cuenta se pueden llamar las 14 funciones;
- el trigger `miembros_jam_quitar_invitaciones` existe;
- los avisos de seguridad de Supabase no traen nada nuevo: son los mismos tipos que con la jam.

Desde aquí, los perfiles son privados: las páginas del boceto antiguo que leían perfiles ajenos ya no los ven.

**No probado todavía:** la app contra el Supabase real, los deep links `/a/...` en un móvil y dos móviles a la vez.

## Probar el enlace en local

```bash
EXPO_PUBLIC_URL_PUBLICA=http://localhost:8081 npm run web
```

En **Amigos**, «Más formas de compartir» copia tu enlace. Ábrelo con otra cuenta (o en una ventana privada para verlo sin sesión): `http://localhost:8081/a/<codigo>`.

En Android, con la development build:

```bash
adb shell am start -a android.intent.action.VIEW -d "rotllo://a/<codigo>"
```

Cuando `rotllo.app` esté activo, el archivo `apple-app-site-association` de iOS tiene que incluir también `/a/*` (ver «Cuando `rotllo.app` esté activo» en `docs/jam.md`).
