// Cómo te ven los demás: tu nombre (perfiles.nombre_visible) y tu @usuario (perfiles.username).
// El nombre hace falta para entrar en una jam o tener amigos: la app lo pide la primera vez y se
// cambia en Perfil. El @usuario es opcional: sirve para que te añadan sin enlace (docs/amigos.md).
import { useEffect, useSyncExternalStore } from 'react';

import { useSesion } from './sesion';
import { supabase } from './supabase';

export const MAX_NOMBRE = 50;
export const MIN_USUARIO = 3;
export const MAX_USUARIO = 20;

// Quita espacios de más. Devuelve null si no vale (vacío o demasiado largo).
export function limpiarNombre(nombre: string): string | null {
  const limpio = nombre.trim().replace(/\s+/g, ' ');
  return limpio.length === 0 || limpio.length > MAX_NOMBRE ? null : limpio;
}

// Un @usuario: de 3 a 20 letras minúsculas sin tildes, números, «_» o «.». Se aceptan la @ del
// principio, espacios alrededor y mayúsculas, y se limpian. Devuelve null si no vale.
export function limpiarUsuario(usuario: string): string | null {
  const limpio = usuario.trim().replace(/^@+/, '').toLowerCase();
  return new RegExp(`^[a-z0-9_.]{${MIN_USUARIO},${MAX_USUARIO}}$`).test(limpio) ? limpio : null;
}

// 'cargando' mientras no se sabe; null si no lo tiene.
type Perfil = { nombre: string | null; usuario: string | null };
type Estado = { userId: string | null; perfil: Perfil | 'cargando' };
let actual: Estado = { userId: null, perfil: 'cargando' };
const oyentes = new Set<() => void>();

function fijar(nuevo: Estado) {
  actual = nuevo;
  oyentes.forEach((o) => o());
}

async function leer(userId: string) {
  if (!supabase) return;
  const { data, error } = await supabase.from('perfiles').select('nombre_visible, username').eq('id', userId).maybeSingle();
  if (actual.userId !== userId) return;
  fijar({
    userId,
    perfil: error ? { nombre: null, usuario: null } : { nombre: data?.nombre_visible?.trim() || null, usuario: data?.username || null },
  });
}

function useMiPerfil(): Perfil | 'cargando' | null {
  const sesion = useSesion();
  const userId = sesion.estado === 'con-sesion' ? sesion.userId : null;
  const estado = useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => actual,
    () => actual,
  );
  useEffect(() => {
    if (userId && actual.userId !== userId) {
      fijar({ userId, perfil: 'cargando' });
      leer(userId);
    }
  }, [userId]);
  return userId && estado.userId === userId ? estado.perfil : userId ? 'cargando' : null;
}

// Tu nombre (null si aún no tienes, 'cargando' mientras se lee). Se actualiza al guardarlo.
export function useMiNombre(): string | null | 'cargando' {
  const perfil = useMiPerfil();
  return perfil === 'cargando' ? 'cargando' : (perfil?.nombre ?? null);
}

// Tu @usuario, sin la @ (null si no tienes).
export function useMiUsuario(): string | null | 'cargando' {
  const perfil = useMiPerfil();
  return perfil === 'cargando' ? 'cargando' : (perfil?.usuario ?? null);
}

function perfilActual(): Perfil {
  return actual.perfil === 'cargando' ? { nombre: null, usuario: null } : actual.perfil;
}

export async function guardarNombre(nombre: string): Promise<boolean> {
  const limpio = limpiarNombre(nombre);
  const userId = actual.userId;
  if (!supabase || !limpio || !userId) return false;
  const { error } = await supabase.from('perfiles').update({ nombre_visible: limpio }).eq('id', userId);
  if (error) return false;
  fijar({ userId, perfil: { ...perfilActual(), nombre: limpio } });
  return true;
}

// 'ocupado' si otra persona ya lo tiene (la base de datos no deja repetirlo).
export async function guardarUsuario(usuario: string): Promise<'ok' | 'no-vale' | 'ocupado' | 'red'> {
  const limpio = limpiarUsuario(usuario);
  const userId = actual.userId;
  if (!limpio) return 'no-vale';
  if (!supabase || !userId) return 'red';
  const { error } = await supabase.from('perfiles').update({ username: limpio }).eq('id', userId);
  if (error) return error.code === '23505' ? 'ocupado' : error.code === '23514' ? 'no-vale' : 'red';
  fijar({ userId, perfil: { ...perfilActual(), usuario: limpio } });
  return 'ok';
}
