# Jam: votaciones con tu gente por WhatsApp

> Fase 3 (rama `fase3-jam`). La jam **se adelanta a las entradas** y va **sin chat**: la gente ya habla por WhatsApp. Lo que le falta a un grupo de WhatsApp es decidir; eso es lo que hace la jam.

## Qué es

Una jam es un **grupo privado** de hasta **30 personas** para decidir un plan juntos. Se entra con un enlace (`rotllo.app/j/<codigo>`) y sin el enlace no se ve. Puede ir ligada a un plan de Rotllo («Montar jam» en la ficha) o no tener ninguno («¿Qué hacemos el finde?»).

Dentro hay **votaciones**: una pregunta con 2 a 6 opciones, que pueden ser texto («Bar Ricardo») o planes de Rotllo. Cada persona tiene un voto por votación y puede cambiarlo mientras esté abierta. Los resultados se ven en directo.

## Cómo se usa

1. **Crear.** Desde la pestaña **Jam** («Nueva jam») o desde la ficha de un plan («Montar jam», que rellena el título con el del plan).
2. **Tu nombre.** Si tu perfil no tiene `nombre_visible`, la app te lo pide antes de crear o unirte (una tarjeta en la misma pantalla, `PedirNombre`). Se cambia en **Perfil → Tu nombre**. Es lo que ven los demás miembros.
3. **Invitar.** En la jam, «Compartir por WhatsApp» abre `https://wa.me/?text=` con la pregunta (o el título) y el enlace, todo codificado. «Más formas de compartir» abre el menú normal del móvil.
4. **Abrir el enlace.** `/j/<codigo>` funciona en la app y en la web:
   - **sin sesión** solo enseña el título, el plan y cuánta gente hay (nunca los nombres). «Entra para votar» guarda el destino y, después de entrar (email, enlace y fecha de nacimiento), vuelves a esa jam;
   - **con sesión**, «Entrar en la jam»; si ya eras miembro, te lleva directo.
5. **Votar.** Toca una opción. Tocar otra cambia el voto. Cualquier miembro puede crear votaciones.
6. **Cerrar.** La cierra quien la creó o quien creó la jam; si tiene fecha («En 3 horas», «En 1 día»...), se cierra sola.
7. **Gestionar.** El creador puede **expulsar** (no vuelve ni con el enlace) y **cambiar el enlace** (el viejo deja de funcionar). Cualquiera puede **salir**. Si sale el creador, pasa a serlo el miembro más antiguo; si no queda nadie, la jam se borra.
8. **Archivo.** Cada noche (`pg_cron`, 03:30 UTC) se archivan las jams 7 días después de su plan o tras 30 días sin votos. Una jam archivada se puede leer, pero no se vota.

## Decisiones

| Decisión | Por qué |
|---|---|
| Sin chat, sin tabla `mensajes` | El chat ya está en WhatsApp. Menos moderación, menos datos personales y menos trabajo. Si se pide, se añade más tarde. |
| Antes que las entradas | Trae usuarios nuevos por invitación (cada jam se comparte en un grupo) y no necesita Stripe. |
| Nadie escribe directamente en las tablas | RLS solo deja **leer**. Crear, unirse, votar, cerrar y expulsar pasan por funciones SQL que comprueban todo de una vez. |
| Voto único que se puede cambiar | `votos` tiene clave (`votacion_id`, `user_id`): es imposible votar dos veces. `votar()` hace un upsert. Se quitó `multiple` del diseño. |
| Opción de plan guarda también su título | Si el plan se borra, la opción sigue diciendo qué era. |
| Código de 12 letras y números sin ambiguos (sin 0/O, 1/l/I) | Difícil de adivinar (57¹² combinaciones) y se lee bien si alguien lo dicta. |
| Límite de 20 jams nuevas al día por persona | Frena el abuso sin molestar a nadie normal. |
| Dominio en un solo sitio | `src/lib/dominio.ts`, con `EXPO_PUBLIC_URL_PUBLICA`. Lo usan los enlaces y `app.config.ts`. |

## Dónde está cada cosa

| Qué | Archivo |
|---|---|
| Tablas, reglas, funciones y archivado | `supabase/migrations/20261218171315_v2_jam.sql` |
| Tests de la base de datos | `supabase/tests/database/11_jam.test.sql` |
| Consultas, Realtime y llamadas a las funciones | `src/lib/jam.ts` |
| Nombre visible | `src/lib/nombre.ts`, `src/components/PedirNombre.tsx`, Perfil |
| Volver a la jam después de entrar | `src/lib/destino.ts` (y las pantallas de `src/app/entrar/`) |
| Enlaces y WhatsApp | `src/lib/enlaces.ts`, `src/lib/compartir.ts`, `src/lib/dominio.ts` |
| Pestaña Jam | `src/app/(tabs)/jam.tsx` |
| Nueva jam | `src/app/jam/nueva.tsx` |
| La jam | `src/app/jam/[id]/index.tsx` |
| Nueva votación | `src/app/jam/[id]/votacion.tsx` |
| Una votación | `src/components/VotacionJam.tsx` |
| Enlace de invitación | `src/app/j/[codigo].tsx` |
| Deep links de Android (`/p` y `/j`) | `app.config.ts` |

### Funciones SQL

| Función | Quién | Qué hace |
|---|---|---|
| `crear_jam(titulo, plan)` | Con cuenta y nombre | Crea la jam y te pone de creador. El plan debe estar publicado. |
| `unirse_a_jam(codigo)` | Con cuenta y nombre | Comprueba enlace activo, que no estás expulsado y que no está llena. Si ya eres miembro, no hace nada. |
| `ver_jam_publica(codigo)` | Todos, también sin cuenta | Título, plan, cuántos son, máximo y si ya eres miembro. Nada más. |
| `nuevo_enlace_jam(jam)` | Creador | Código nuevo; el viejo deja de valer. |
| `expulsar_de_jam(jam, persona)` | Creador | La marca `expulsado` y borra sus votos. |
| `salir_de_jam(jam)` | Miembro | Sale. Pasa el rol de creador o borra la jam vacía. |
| `crear_votacion(jam, pregunta, opciones, cierra_en)` | Miembro activo | 2 a 6 opciones; cierre opcional, como mucho a 30 días. |
| `votar(opcion)` | Miembro activo | Guarda o cambia tu voto si la votación sigue abierta. |
| `cerrar_votacion(votacion)` | Quien la creó o el creador de la jam | La cierra. |

Errores propios (los traduce la app): `RT002` falta tu nombre, `RT003` enlace no válido, `RT004` expulsado, `RT005` llena, `RT006` demasiadas jams hoy, `RT007` votación cerrada.

### Realtime

La pantalla de la jam escucha cambios en `votos` y `votaciones` filtrados por `jam_id`. Realtime respeta RLS: solo los miembros reciben los cambios. Al recibir uno, la pantalla vuelve a pedir los datos (con 300 ms de espera para juntar varios votos seguidos).

## Qué está probado

- **Base de datos** (`11_jam.test.sql`, unos 70 tests): quien no es miembro y quien no tiene cuenta no leen nada; el expulsado no vuelve ni con el enlace nuevo; el enlace viejo no vale; la jam llena no admite a nadie más; no hay votos dobles (cambiar el voto deja una sola fila; insertar a mano está prohibido); no se vota en una votación cerrada ni pasada su fecha; solo quien puede cierra; el archivado; salir pasa el rol de creador; `borrar_mi_cuenta` quita membresías y votos, deja la jam sin autor y borra la que se queda vacía.
- **App** (`src/lib/jam.test.ts`): validación de votaciones, recuento y porcentajes, códigos, errores, WhatsApp bien codificado y el destino después de entrar.
- **En el navegador** (con Supabase simulado): enlace sin sesión, pedir el nombre, unirse, WhatsApp, votar, crear votación, la pestaña y «Montar jam».

**En el Supabase real** (18 de diciembre de 2026): aplicadas `20261218171128_v2_quitar_jam_antigua.sql` (quita la jam del prototipo antiguo, que no tenía datos y chocaba con esta) y `20261218171315_v2_jam.sql`. Comprobado: RLS y una regla en cada tabla, la tarea `rotllo-archivar-jams` programada, `votos` y `votaciones` en Realtime y que sin cuenta solo se puede llamar a `ver_jam_publica`. La Jam de la APK 0.6.0 deja de funcionar. Queda borrar a mano la Edge Function `jam-publica` del prototipo (ya no hace nada).

**No probado todavía:** la app contra el Supabase real, Realtime de verdad entre dos móviles y los deep links en un móvil.

## Probar el enlace en local

En la web, con el dominio apuntando a tu ordenador:

```bash
EXPO_PUBLIC_URL_PUBLICA=http://localhost:8081 npm run web
```

Crea una jam, copia el enlace con «Más formas de compartir» y ábrelo en otra ventana (o en una ventana privada para verlo sin sesión): `http://localhost:8081/j/<codigo>`.

En Android, con la development build instalada:

```bash
adb shell am start -a android.intent.action.VIEW -d "rotllo://j/<codigo>"
```

En el simulador de iOS:

```bash
xcrun simctl openurl booted "rotllo://j/<codigo>"
```

## Cuando `rotllo.app` esté activo

Para que el enlace `https://rotllo.app/j/...` abra la app en vez de la web:

1. **Android**: publicar `https://rotllo.app/.well-known/assetlinks.json` con el paquete y la huella SHA-256 de la firma (EAS la da con `eas credentials`).
2. **iOS**: publicar `https://rotllo.app/.well-known/apple-app-site-association` con `applinks` para `/p/*`, `/j/*` y `/a/*` y el Team ID de Apple.
3. Si el dominio cambia, solo hay que cambiar `EXPO_PUBLIC_URL_PUBLICA` y rehacer la build.
