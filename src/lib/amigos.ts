// Amigos (docs/amigos.md): por enlace personal o por @usuario exacto, siempre con solicitud y
// aceptación. Sin contactos ni buscador. Todo lo que escribe pasa por funciones de la base de datos.
import { supabase } from './supabase';

export type Relacion = 'amigo' | 'recibida' | 'enviada';

export type Persona = { userId: string; nombre: string; usuario: string | null };
export type Amistad = Persona & { relacion: Relacion; desde: string };

export type Amigos = { amigos: Amistad[]; recibidas: Amistad[]; enviadas: Amistad[]; bloqueados: Persona[] };

// Lo que se ve al abrir el enlace de alguien. `estado`: si ya hay algo entre los dos.
export type EnlaceAmistad = { nombre: string; usuario: string | null; esYo: boolean; estado: 'aceptada' | 'pendiente' | 'recibida' | null };

export type InvitacionJam = {
  jamId: string;
  titulo: string;
  planTitulo: string | null;
  deNombre: string;
  miembros: number;
  maxMiembros: number;
};

// Lo que puede salir mal. RT010 sirve igual para «no existe» y para «te ha bloqueado»:
// así nadie se entera de que le han bloqueado.
export type ErrorAmigos =
  | 'sin-nombre'
  | 'no-existe'
  | 'enlace'
  | 'la-bloqueaste'
  | 'demasiadas'
  | 'eres-tu'
  | 'expulsado'
  | 'llena'
  | 'ya-no-existe'
  | 'permiso'
  | 'red';

export function leerErrorAmigos(code: string | undefined): ErrorAmigos {
  switch (code) {
    case 'RT002':
      return 'sin-nombre';
    case 'RT003':
      return 'enlace';
    case 'RT004':
      return 'expulsado';
    case 'RT005':
      return 'llena';
    case 'RT010':
      return 'no-existe';
    case 'RT011':
      return 'la-bloqueaste';
    case 'RT012':
      return 'demasiadas';
    case '23514':
      return 'eres-tu';
    case 'P0002':
      return 'ya-no-existe';
    case '42501':
      return 'permiso';
    default:
      return 'red';
  }
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: ErrorAmigos };

async function rpc<T>(nombre: string, args: Record<string, unknown> = {}): Promise<Resultado<T>> {
  if (!supabase) return { ok: false, error: 'red' };
  try {
    const { data, error } = await supabase.rpc(nombre, args);
    if (error) return { ok: false, error: leerErrorAmigos(error.code) };
    return { ok: true, valor: data as T };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// ── Lógica sin conexión (con tests) ─────────────────────────────────────────

type FilaAmistad = { user_id: string; nombre: string | null; username: string | null; relacion: Relacion; desde: string };
type FilaPersona = { user_id: string; nombre: string | null; username: string | null };

function persona(f: FilaPersona): Persona {
  return { userId: f.user_id, nombre: f.nombre?.trim() || (f.username ? `@${f.username}` : '?'), usuario: f.username };
}

// Reparte las filas de mis_amigos() en amigos, recibidas y enviadas.
export function repartirAmistades(filas: FilaAmistad[], bloqueados: FilaPersona[]): Amigos {
  const todas = filas.map((f) => ({ ...persona(f), relacion: f.relacion, desde: f.desde }));
  return {
    amigos: todas.filter((a) => a.relacion === 'amigo'),
    recibidas: todas.filter((a) => a.relacion === 'recibida'),
    enviadas: todas.filter((a) => a.relacion === 'enviada'),
    bloqueados: bloqueados.map(persona),
  };
}

// ── Base de datos ───────────────────────────────────────────────────────────

export async function obtenerAmigos(): Promise<Amigos | null> {
  const [amistades, bloqueados] = await Promise.all([rpc<FilaAmistad[]>('mis_amigos'), rpc<FilaPersona[]>('mis_bloqueados')]);
  if (!amistades.ok || !bloqueados.ok) return null;
  return repartirAmistades(amistades.valor ?? [], bloqueados.valor ?? []);
}

export async function verEnlaceAmistad(codigo: string): Promise<EnlaceAmistad | null> {
  const r = await rpc<{ nombre: string | null; username: string | null; es_yo: boolean; estado: EnlaceAmistad['estado'] }[]>(
    'ver_enlace_amistad',
    { p_codigo: codigo },
  );
  const fila = r.ok ? r.valor?.[0] : undefined;
  if (!fila) return null;
  return { nombre: fila.nombre?.trim() || '?', usuario: fila.username, esYo: fila.es_yo, estado: fila.estado };
}

export async function obtenerInvitacionesJam(): Promise<InvitacionJam[]> {
  const r = await rpc<
    { jam_id: string; titulo: string; plan_titulo: string | null; de_nombre: string | null; miembros: number; max_miembros: number }[]
  >('mis_invitaciones_jam');
  if (!r.ok) return [];
  return (r.valor ?? []).map((f) => ({
    jamId: f.jam_id,
    titulo: f.titulo,
    planTitulo: f.plan_titulo,
    deNombre: f.de_nombre?.trim() || '?',
    miembros: f.miembros,
    maxMiembros: f.max_miembros,
  }));
}

export const pedirAmistad = (usuario: string) => rpc<'pendiente' | 'aceptada'>('pedir_amistad', { p_usuario: usuario });
export const pedirAmistadPorEnlace = (codigo: string) => rpc<'pendiente' | 'aceptada'>('pedir_amistad_por_enlace', { p_codigo: codigo });
export const responderAmistad = (de: string, aceptar: boolean) => rpc<null>('responder_amistad', { p_de: de, p_aceptar: aceptar });
export const quitarAmistad = (otro: string) => rpc<null>('quitar_amistad', { p_otro: otro });
export const bloquear = (otro: string) => rpc<null>('bloquear', { p_otro: otro });
export const desbloquear = (otro: string) => rpc<null>('desbloquear', { p_otro: otro });
export const miEnlaceAmistad = () => rpc<string>('mi_enlace_amistad');
export const nuevoEnlaceAmistad = () => rpc<string>('nuevo_enlace_amistad');
export const invitarAJam = (jamId: string, amigos: string[]) => rpc<number>('invitar_a_jam', { p_jam: jamId, p_amigos: amigos });
export const responderInvitacionJam = (jamId: string, aceptar: boolean) =>
  rpc<string | null>('responder_invitacion_jam', { p_jam: jamId, p_aceptar: aceptar });
