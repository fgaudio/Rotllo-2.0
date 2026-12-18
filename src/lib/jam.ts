// La jam (docs/jam.md): grupos privados por enlace para decidir planes con votaciones.
// Todo lo que escribe pasa por funciones de la base de datos, que comprueban quién eres.
import { supabase } from './supabase';

export const MAX_MIEMBROS = 30;
export const MIN_OPCIONES = 2;
export const MAX_OPCIONES = 6;
export const MAX_PREGUNTA = 140;
export const MAX_OPCION = 80;
export const MAX_TITULO_JAM = 80;

export type EstadoJam = 'activa' | 'archivada';
export type RolJam = 'creador' | 'miembro';

export type ResumenJam = {
  id: string;
  titulo: string;
  planTitulo: string | null;
  estado: EstadoJam;
  miembros: number;
  soyCreador: boolean;
};

export type Miembro = { userId: string; nombre: string; rol: RolJam };

export type Opcion = { id: string; texto: string; planId: string | null; orden: number };

export type Votacion = {
  id: string;
  pregunta: string;
  creadaPor: string | null;
  cierraEn: string | null;
  estado: 'abierta' | 'cerrada';
  creadoEn: string;
  opciones: Opcion[];
};

export type Voto = { votacionId: string; userId: string; opcionId: string };

export type Jam = {
  id: string;
  titulo: string;
  planId: string | null;
  planTitulo: string | null;
  codigo: string;
  estado: EstadoJam;
  miembros: Miembro[];
  votaciones: Votacion[];
  votos: Voto[];
};

export type JamPublica = { titulo: string; planId: string | null; planTitulo: string | null; miembros: number; maxMiembros: number; soyMiembro: boolean };

// Lo que puede salir mal al entrar o votar. Los códigos RT00x los lanza la base de datos.
export type ErrorJam = 'sin-nombre' | 'enlace' | 'expulsado' | 'llena' | 'cerrada' | 'demasiadas' | 'permiso' | 'red';

export function leerErrorJam(code: string | undefined): ErrorJam {
  switch (code) {
    case 'RT002':
      return 'sin-nombre';
    case 'RT003':
      return 'enlace';
    case 'RT004':
      return 'expulsado';
    case 'RT005':
      return 'llena';
    case 'RT006':
      return 'demasiadas';
    case 'RT007':
      return 'cerrada';
    case '42501':
      return 'permiso';
    default:
      return 'red';
  }
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: ErrorJam };

async function rpc<T>(nombre: string, args: Record<string, unknown>): Promise<Resultado<T>> {
  if (!supabase) return { ok: false, error: 'red' };
  try {
    const { data, error } = await supabase.rpc(nombre, args);
    if (error) return { ok: false, error: leerErrorJam(error.code) };
    return { ok: true, valor: data as T };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// ── Lógica sin conexión (con tests) ─────────────────────────────────────────

// Un código de invitación válido: 12 letras y números. Lo demás ni se pregunta a la base de datos.
export function codigoValido(codigo: string): boolean {
  return /^[A-Za-z0-9]{12}$/.test(codigo);
}

// ¿Se puede votar todavía? Cerrada a mano o pasada su hora de cierre.
export function votacionAbierta(v: Pick<Votacion, 'estado' | 'cierraEn'>, ahora: Date = new Date()): boolean {
  return v.estado === 'abierta' && (v.cierraEn === null || new Date(v.cierraEn).getTime() > ahora.getTime());
}

export type Recuento = {
  total: number;
  porOpcion: Record<string, number>;
  miVoto: string | null;
  ganadoras: string[]; // las opciones con más votos (varias si hay empate; ninguna sin votos)
};

export function recuento(votacion: Pick<Votacion, 'id' | 'opciones'>, votos: Voto[], yo: string | null): Recuento {
  const porOpcion: Record<string, number> = Object.fromEntries(votacion.opciones.map((o) => [o.id, 0]));
  let miVoto: string | null = null;
  let total = 0;
  for (const voto of votos) {
    if (voto.votacionId !== votacion.id || !(voto.opcionId in porOpcion)) continue;
    porOpcion[voto.opcionId] += 1;
    total += 1;
    if (voto.userId === yo) miVoto = voto.opcionId;
  }
  const maximo = Math.max(0, ...Object.values(porOpcion));
  const ganadoras = maximo === 0 ? [] : votacion.opciones.filter((o) => porOpcion[o.id] === maximo).map((o) => o.id);
  return { total, porOpcion, miVoto, ganadoras };
}

// El porcentaje redondeado para la barra (0 si nadie ha votado).
export function porcentaje(votos: number, total: number): number {
  return total === 0 ? 0 : Math.round((votos / total) * 100);
}

// Una opción del formulario: un texto o un plan de Rotllo.
export type OpcionNueva = { tipo: 'texto'; texto: string } | { tipo: 'plan'; planId: string; titulo: string };

export type ErrorVotacion = 'pregunta' | 'pocas' | 'muchas' | 'vacia' | 'repetida' | 'cierre';

// Comprueba la votación antes de enviarla (la base de datos lo vuelve a comprobar).
export function validarVotacion(pregunta: string, opciones: OpcionNueva[], cierraEn: Date | null, ahora: Date = new Date()): ErrorVotacion | null {
  const limpia = pregunta.trim();
  if (limpia.length === 0 || limpia.length > MAX_PREGUNTA) return 'pregunta';
  if (opciones.some((o) => o.tipo === 'texto' && (o.texto.trim().length === 0 || o.texto.trim().length > MAX_OPCION))) return 'vacia';
  if (opciones.length < MIN_OPCIONES) return 'pocas';
  if (opciones.length > MAX_OPCIONES) return 'muchas';
  const claves = opciones.map((o) => (o.tipo === 'plan' ? `plan:${o.planId}` : `texto:${o.texto.trim().toLocaleLowerCase('es')}`));
  if (new Set(claves).size !== claves.length) return 'repetida';
  if (cierraEn && (cierraEn.getTime() <= ahora.getTime() || cierraEn.getTime() > ahora.getTime() + 30 * 24 * 3600 * 1000)) return 'cierre';
  return null;
}

// Lo que se envía a crear_votacion.
export function opcionesParaEnviar(opciones: OpcionNueva[]): ({ texto: string } | { plan_id: string })[] {
  return opciones.map((o) => (o.tipo === 'plan' ? { plan_id: o.planId } : { texto: o.texto.trim() }));
}

// ── Con conexión ─────────────────────────────────────────────────────────────

type FilaJam = {
  id: string;
  titulo: string;
  estado: EstadoJam;
  ultima_actividad: string;
  planes: { titulo: string } | null;
  miembros_jam: { user_id: string; rol: RolJam; estado: string }[];
};

// Mis jams: las activas primero y, dentro, las que se han movido hace menos.
export async function obtenerMisJams(yo: string): Promise<ResumenJam[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('jams')
    .select('id, titulo, estado, ultima_actividad, planes(titulo), miembros_jam(user_id, rol, estado)')
    .order('ultima_actividad', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as FilaJam[])
    .map((j) => {
      const activos = j.miembros_jam.filter((m) => m.estado === 'activo');
      return {
        id: j.id,
        titulo: j.titulo,
        planTitulo: j.planes?.titulo ?? null,
        estado: j.estado,
        miembros: activos.length,
        soyCreador: activos.some((m) => m.user_id === yo && m.rol === 'creador'),
      };
    })
    .sort((a, b) => Number(a.estado === 'archivada') - Number(b.estado === 'archivada'));
}

type FilaJamCompleta = {
  id: string;
  titulo: string;
  plan_id: string | null;
  codigo_invitacion: string;
  estado: EstadoJam;
  planes: { titulo: string } | null;
  miembros_jam: { user_id: string; rol: RolJam; estado: string; unido_en: string; perfiles: { nombre_visible: string | null } | null }[];
  votaciones: {
    id: string;
    pregunta: string;
    creada_por: string | null;
    cierra_en: string | null;
    estado: 'abierta' | 'cerrada';
    creado_en: string;
    opciones_voto: { id: string; texto: string; plan_id: string | null; orden: number }[];
  }[];
};

// Una jam entera (solo si eres miembro: si no, null).
export async function obtenerJam(id: string): Promise<Jam | null> {
  if (!supabase) return null;
  const [jam, votos] = await Promise.all([
    supabase
      .from('jams')
      .select(
        'id, titulo, plan_id, codigo_invitacion, estado, planes(titulo), miembros_jam(user_id, rol, estado, unido_en, perfiles(nombre_visible)), votaciones(id, pregunta, creada_por, cierra_en, estado, creado_en, opciones_voto(id, texto, plan_id, orden))',
      )
      .eq('id', id)
      .maybeSingle(),
    obtenerVotos(id),
  ]);
  if (jam.error) throw jam.error;
  if (!jam.data) return null;
  const j = jam.data as unknown as FilaJamCompleta;
  return {
    id: j.id,
    titulo: j.titulo,
    planId: j.plan_id,
    planTitulo: j.planes?.titulo ?? null,
    codigo: j.codigo_invitacion,
    estado: j.estado,
    miembros: j.miembros_jam
      .filter((m) => m.estado === 'activo')
      .sort((a, b) => Number(b.rol === 'creador') - Number(a.rol === 'creador') || a.unido_en.localeCompare(b.unido_en))
      .map((m) => ({ userId: m.user_id, nombre: m.perfiles?.nombre_visible?.trim() || '?', rol: m.rol })),
    // Las más nuevas arriba.
    votaciones: j.votaciones
      .map((v) => ({
        id: v.id,
        pregunta: v.pregunta,
        creadaPor: v.creada_por,
        cierraEn: v.cierra_en,
        estado: v.estado,
        creadoEn: v.creado_en,
        opciones: [...v.opciones_voto].sort((a, b) => a.orden - b.orden).map((o) => ({ id: o.id, texto: o.texto, planId: o.plan_id, orden: o.orden })),
      }))
      .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)),
    votos,
  };
}

export async function obtenerVotos(jamId: string): Promise<Voto[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from('votos').select('votacion_id, user_id, opcion_id').eq('jam_id', jamId);
  if (error) throw error;
  return (data ?? []).map((v) => ({ votacionId: v.votacion_id, userId: v.user_id, opcionId: v.opcion_id }));
}

// Escucha los votos y las votaciones de una jam (Realtime). Solo llegan si eres miembro (RLS).
// Devuelve la función para dejar de escuchar.
export function escucharJam(jamId: string, alCambiar: () => void): () => void {
  if (!supabase) return () => undefined;
  const cliente = supabase;
  const canal = cliente
    .channel(`jam:${jamId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'votos', filter: `jam_id=eq.${jamId}` }, alCambiar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'votaciones', filter: `jam_id=eq.${jamId}` }, alCambiar)
    .subscribe();
  return () => {
    cliente.removeChannel(canal);
  };
}

export async function verJamPublica(codigo: string): Promise<JamPublica | null> {
  if (!supabase || !codigoValido(codigo)) return null;
  const { data, error } = await supabase.rpc('ver_jam_publica', { p_codigo: codigo });
  if (error) throw error;
  const fila = (data as { titulo: string; plan_id: string | null; plan_titulo: string | null; miembros: number; max_miembros: number; soy_miembro: boolean }[] | null)?.[0];
  return fila
    ? { titulo: fila.titulo, planId: fila.plan_id, planTitulo: fila.plan_titulo, miembros: fila.miembros, maxMiembros: fila.max_miembros, soyMiembro: fila.soy_miembro }
    : null;
}

export async function crearJam(titulo: string, planId: string | null): Promise<Resultado<string>> {
  const r = await rpc<{ id: string }>('crear_jam', { p_titulo: titulo.trim(), p_plan: planId });
  return r.ok ? { ok: true, valor: r.valor.id } : r;
}

export const unirseAJam = (codigo: string) => rpc<string>('unirse_a_jam', { p_codigo: codigo });
export const nuevoEnlaceJam = (jamId: string) => rpc<string>('nuevo_enlace_jam', { p_jam: jamId });
export const expulsarDeJam = (jamId: string, userId: string) => rpc<null>('expulsar_de_jam', { p_jam: jamId, p_user: userId });
export const salirDeJam = (jamId: string) => rpc<null>('salir_de_jam', { p_jam: jamId });
export const votar = (opcionId: string) => rpc<null>('votar', { p_opcion: opcionId });
export const cerrarVotacion = (votacionId: string) => rpc<null>('cerrar_votacion', { p_votacion: votacionId });

export function crearVotacion(jamId: string, pregunta: string, opciones: OpcionNueva[], cierraEn: Date | null) {
  return rpc<string>('crear_votacion', {
    p_jam: jamId,
    p_pregunta: pregunta.trim(),
    p_opciones: opcionesParaEnviar(opciones),
    p_cierra_en: cierraEn ? cierraEn.toISOString() : null,
  });
}
