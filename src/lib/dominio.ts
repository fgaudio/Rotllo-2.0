// La dirección pública de Rotllo, en un solo sitio (ADR-001). La usan los enlaces de los planes
// y de las jams, y app.config.ts para los universal links (iOS) y App Links (Android).
//
// rotllo.app todavía no está comprado. Para probar los enlaces en local, arranca la web con
//   EXPO_PUBLIC_URL_PUBLICA=http://localhost:8081 npm run web
// y los enlaces que comparte la app apuntarán a tu ordenador (docs/jam.md).
// Este archivo no importa nada de la app: así también lo puede leer app.config.ts.

export const URL_PUBLICA = (process.env.EXPO_PUBLIC_URL_PUBLICA || 'https://rotllo.app').replace(/\/+$/, '');

// Solo el dominio (sin https:// ni puerto), para la configuración de iOS y Android.
export const DOMINIO = URL_PUBLICA.replace(/^https?:\/\//, '').split(/[/:]/)[0];

// Adónde escriben los locales para lo que solo puede cambiar el equipo (nombre y dirección).
export const EMAIL_EQUIPO = 'hola@rotllo.app';
