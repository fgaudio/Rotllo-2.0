// A dónde volver después de entrar. Por ejemplo: alguien abre una invitación a una jam sin
// sesión, toca «Entra para votar» y, al terminar de entrar, vuelve a esa jam. Igual con el
// enlace de amistad de alguien (/a/<codigo>).
// Se guarda también en el móvil (o el navegador), porque el enlace del correo puede abrir la
// app de nuevo o una pestaña nueva. Caduca en una hora.
import AsyncStorage from '@react-native-async-storage/async-storage';

const CLAVE = 'rotllo.destino';
const CADUCA_MS = 60 * 60 * 1000;

// Solo rutas de la app que tiene sentido recuperar (nunca una dirección de fuera): una jam, un enlace
// de jam o de amistad, o la pestaña Jam (si se entra desde ella, se vuelve a ella y no a Perfil).
export function destinoValido(ruta: unknown): ruta is string {
  return typeof ruta === 'string' && (ruta === '/jam' || ruta === '/escanear' || /^\/(j|jam|a|c)\/[A-Za-z0-9-]{1,64}$/.test(ruta));
}

let enMemoria: string | null = null;

// Al arrancar la app se recupera el guardado, si no ha caducado.
Promise.resolve(AsyncStorage.getItem(CLAVE))
  .then((guardado) => {
    if (!guardado || enMemoria) return;
    const { ruta, hasta } = JSON.parse(guardado) as { ruta?: unknown; hasta?: number };
    if (destinoValido(ruta) && typeof hasta === 'number' && hasta > Date.now()) enMemoria = ruta;
  })
  .catch(() => undefined);

export function guardarDestino(ruta: string) {
  if (!destinoValido(ruta)) return;
  enMemoria = ruta;
  AsyncStorage.setItem(CLAVE, JSON.stringify({ ruta, hasta: Date.now() + CADUCA_MS })).catch(() => undefined);
}

// A dónde ir al terminar de entrar: el destino guardado o, si no hay, Perfil.
export function destinoTrasEntrar(): string {
  return enMemoria ?? '/perfil';
}

// La pantalla de destino lo borra al abrirse, para no volver a ella otra vez más adelante.
export function olvidarDestino() {
  enMemoria = null;
  AsyncStorage.removeItem(CLAVE).catch(() => undefined);
}
