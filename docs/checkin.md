# Check-in con QR

Cada local verificado tiene un **QR secreto** para poner en la barra. Quien lo escanea **estando en el local** apunta su visita de esa noche.

- **Para la persona:** sus visitas cuentan como «sellos» (cada 5, un canje en la barra; el canje llegará en otra ronda).
- **Para el local:** ve cuánta gente viene cada noche. Solo el número, nunca quién.

## Cómo funciona

1. **El local** abre Mi local → «Tu QR de check-in». Ahí está el QR con el enlace `https://rotllo.app/c/<código>`, que puede compartir para imprimirlo.
   - El propietario puede **cambiar el código** si el QR se ha copiado. El impreso deja de valer.
2. **La persona** escanea el QR:
   - **desde la app:** botón de QR en la cabecera de Planes o en Perfil (`/escanear`);
   - **con la cámara normal del móvil:** el enlace abre la app en `/c/<código>`.
3. **La app** pide cuenta y fecha de nacimiento si faltan, igual que la Jam (al terminar de entrar, se vuelve al check-in). Luego lee la posición una vez y llama a `hacer_checkin(código, lat, lng)`.
4. **La base de datos** comprueba, por este orden:

| Comprobación | Si falla |
|---|---|
| Hay sesión | `42501`: «Entra para hacer check-in» |
| El perfil está completo (fecha de nacimiento) | `RT013`: «Falta tu fecha de nacimiento» |
| El código es de un local **verificado** | `RT010`: «Este QR no funciona» |
| Estás a menos de `radio_m` metros del local (150 m por defecto) | `RT011`: «No pareces estar en el local» |
| No has hecho check-in en 6 locales distintos esta noche | `RT012`: «Muchos locales esta noche» |

Si ya habías hecho check-in esa noche en ese local, no falla: dice «Ya estabas apuntado» y no cuenta dos veces.

La **noche** va de 06:00 a 06:00 (hora de Madrid), igual que en el resto de la app (`privado.dia_nocturno`).

## Decisiones

- **¿Por qué la posición?** Para que una foto del QR no sirva desde casa. Se usa una vez, redondeada a unos 100 m (por eso el radio es de 150 m), y **no se guarda**: solo se apunta el local y la noche.
- **¿Por qué 6 por noche?** Para frenar a quien quiera llenar sellos recorriendo locales. Se puede subir si hace falta.
- **El código lo ven solo el propietario y los editores** (RLS). El portero no.
- **Nadie escribe en `checkins` directamente:** solo `hacer_checkin()` (security definer), que hace todas las comprobaciones.
- **La cámara solo lee el código:** no se hace ni se guarda ninguna foto. El permiso se pide al abrir el lector.

## Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Tablas, funciones y RLS | `supabase/migrations/20261223165141_v2_checkin.sql` |
| Tests de la base de datos | `supabase/tests/database/13_checkin.test.sql` |
| Leer el QR, errores, llamada | `src/lib/checkin.ts` (+ `checkin.test.ts`) |
| Lector de QR | `src/app/escanear.tsx` (`expo-camera`) |
| Enlace del QR | `src/app/c/[codigo].tsx` |
| Flujo del check-in (cuenta, posición, resultado) | `src/components/HacerCheckin.tsx` |
| QR en Mi local | `src/components/QrDelLocal.tsx` (`react-native-qrcode-svg`) |

Estas tablas ya existían en el Supabase real, de la app anterior. La migración las recoge tal cual. Lo único que cambió en la base real es que se quitaron permisos que sobraban: los visitantes sin cuenta (`anon`) ya no tienen ninguno sobre estas tablas.

## Probado

- 30 tests pgTAP:
  - código válido, inventado, de un local sin verificar y de otro local;
  - fuera del radio y sin posición;
  - sin fecha de nacimiento;
  - el séptimo de la noche;
  - repetir la misma noche;
  - quién ve los códigos y quién puede cambiarlos;
  - el código viejo deja de valer;
  - borrar la cuenta borra los check-ins.
- Tests de Jest: leer el QR (enlace, código suelto, QR de otra web) y los errores.
- En la web: `/c/<código>` sin sesión pide entrar; un código mal escrito dice «Este QR no funciona»; el lector pide la cámara.

## Pendiente

- **Universal links / App Links de `rotllo.app/c/…`:** hasta que el dominio esté configurado (ADR-001), la cámara normal del móvil abre la web. Desde el lector de la app funciona ya.
- Canjear los sellos en la app (la tabla `canjes_sellos` ya existe).
- Ver las visitas por noche en el panel del local (`visitas_local()` ya existe en la base).
