// El nombre que ven los demás (perfiles.nombre_visible). Hace falta para entrar en una jam:
// la app lo pide la primera vez (/entrar/nombre) y se cambia en Perfil.
import { useEffect, useSyncExternalStore } from 'react';

import { useSesion } from './sesion';
import { supabase } from './supabase';

export const MAX_NOMBRE = 50;

// Quita espacios de más. Devuelve null si no vale (vacío o demasiado largo).
export function limpiarNombre(nombre: string): string | null {
  const limpio = nombre.trim().replace(/\s+/g, ' ');
  return limpio.length === 0 || limpio.length > MAX_NOMBRE ? null : limpio;
}

// 'cargando' mientras no se sabe; null si no tiene nombre.
type Estado = { userId: string | null; nombre: string | null | 'cargando' };
let actual: Estado = { userId: null, nombre: 'cargando' };
const oyentes = new Set<() => void>();

function fijar(nuevo: Estado) {
  actual = nuevo;
  oyentes.forEach((o) => o());
}

async function leer(userId: string) {
  if (!supabase) return;
  const { data, error } = await supabase.from('perfiles').select('nombre_visible').eq('id', userId).maybeSingle();
  if (actual.userId !== userId) return;
  fijar({ userId, nombre: error ? null : (data?.nombre_visible?.trim() ?? null) || null });
}

// Tu nombre (null si aún no tienes, 'cargando' mientras se lee). Se actualiza al guardarlo.
export function useMiNombre(): string | null | 'cargando' {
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
      fijar({ userId, nombre: 'cargando' });
      leer(userId);
    }
  }, [userId]);
  return userId && estado.userId === userId ? estado.nombre : userId ? 'cargando' : null;
}

export async function guardarNombre(nombre: string): Promise<boolean> {
  const limpio = limpiarNombre(nombre);
  const userId = actual.userId;
  if (!supabase || !limpio || !userId) return false;
  const { error } = await supabase.from('perfiles').update({ nombre_visible: limpio }).eq('id', userId);
  if (error) return false;
  fijar({ userId, nombre: limpio });
  return true;
}
