// Check-in con QR (docs/checkin.md). Cada local tiene un QR con su código; quien lo escanea estando
// allí apunta su visita de esta noche. La base de datos comprueba el código, la distancia al local
// (con la posición de ese momento, que no se guarda) y el límite de 6 locales por noche.
import { supabase } from './supabase';

// El código es de 8 a 32 letras minúsculas y números (hoy, 16).
const CODIGO = /^[a-z0-9]{8,32}$/;

export const enlaceCheckin = (codigo: string) => `https://rotllo.app/c/${codigo}`;

// Saca el código de lo que lee la cámara: el enlace del QR (rotllo.app/c/<codigo>, o el de la web
// de respaldo) o el código suelto. Cualquier otra cosa (un QR de otra web, un texto) no vale.
export function codigoDeQr(texto: string | null | undefined): string | null {
  const limpio = (texto ?? '').trim();
  if (!limpio) return null;
  const enlace = limpio.match(/^(?:https?:\/\/[^/\s]+|rotllo:\/)\/c\/([A-Za-z0-9]{8,32})\/?(?:[?#].*)?$/);
  const codigo = (enlace ? enlace[1] : limpio).toLowerCase();
  return CODIGO.test(codigo) ? codigo : null;
}

// Lo que puede salir mal, ya como lo dice la app.
export type ErrorCheckin = 'codigo' | 'lejos' | 'muchos' | 'perfil' | 'sesion' | 'red';

export function leerErrorCheckin(code: string | undefined): ErrorCheckin {
  switch (code) {
    case 'RT010':
      return 'codigo';
    case 'RT011':
      return 'lejos';
    case 'RT012':
      return 'muchos';
    case 'RT013':
      return 'perfil';
    case '42501':
      return 'sesion';
    default:
      return 'red';
  }
}

export type Sellos = { total: number; disponibles: number };
export type Checkin = { nuevo: boolean; local: { id: string; nombre: string; barrio: string | null }; sellos: Sellos };
export type ResultadoCheckin = { ok: true; checkin: Checkin } | { ok: false; error: ErrorCheckin };

// Lo que devuelve hacer_checkin(), con los nombres de la app.
export function leerCheckin(datos: unknown): Checkin | null {
  const d = datos as {
    nuevo?: unknown;
    local?: { id?: unknown; nombre?: unknown; barrio?: unknown } | null;
    sellos?: { total?: unknown; disponibles?: unknown } | null;
  } | null;
  if (!d || typeof d.nuevo !== 'boolean' || !d.local || typeof d.local.id !== 'string' || typeof d.local.nombre !== 'string') return null;
  return {
    nuevo: d.nuevo,
    local: { id: d.local.id, nombre: d.local.nombre, barrio: typeof d.local.barrio === 'string' ? d.local.barrio : null },
    sellos: { total: Number(d.sellos?.total ?? 0), disponibles: Number(d.sellos?.disponibles ?? 0) },
  };
}

export async function hacerCheckin(codigo: string, lat: number, lng: number): Promise<ResultadoCheckin> {
  if (!supabase) return { ok: false, error: 'red' };
  try {
    const { data, error } = await supabase.rpc('hacer_checkin', { p_codigo: codigo, p_lat: lat, p_lng: lng });
    if (error) return { ok: false, error: leerErrorCheckin(error.code) };
    const checkin = leerCheckin(data);
    return checkin ? { ok: true, checkin } : { ok: false, error: 'red' };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// Para el panel del local: el código de su QR. Solo lo ven su propietario y sus editores (RLS).
export async function codigoDeMiLocal(localId: string): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('locales_checkin').select('codigo').eq('local_id', localId).maybeSingle();
  if (error || !data) return null;
  return (data as { codigo: string }).codigo;
}
