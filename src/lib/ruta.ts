// «Cómo llegar» dentro de la app (docs/adr/007-maplibre-y-rutas.md): la ruta desde donde estás hasta
// el plan, dibujada en el mapa, con el tiempo, la distancia y los pasos.
//
// La calcula la Edge Function `directions` (supabase/functions/directions), que llama a Geoapify con
// la clave guardada en los secretos de Supabase: la app nunca habla con Geoapify ni ve la clave.
// Tu posición solo se envía en el momento de pedir la ruta y no se guarda en ningún sitio.
import type { LngLatBounds } from '@maplibre/maplibre-react-native';

import type { Punto } from './distancia';
import { supabase } from './supabase';

// ── Tipos: copia de supabase/functions/_shared/directions-types.ts (si cambias uno, cambia el otro) ──
export type ModoRuta = 'walk' | 'bicycle' | 'drive' | 'transit';
export const MODOS_RUTA: readonly ModoRuta[] = ['walk', 'bicycle', 'drive', 'transit'];
type Posicion = [number, number]; // GeoJSON: [longitud, latitud]
type LineString = { type: 'LineString'; coordinates: Posicion[] };
type MultiLineString = { type: 'MultiLineString'; coordinates: Posicion[][] };
type RutaFeature = { type: 'Feature'; geometry: LineString | MultiLineString; properties: { mode: ModoRuta; isApproximated: boolean } };
export type RutaGeoJSON = { type: 'FeatureCollection'; features: RutaFeature[] };
export type PasoRuta = { instruction: string; distance: number; time: number };
export type Ruta = {
  geojson: RutaGeoJSON;
  distanceMeters: number;
  durationSeconds: number;
  steps: PasoRuta[];
  mode: ModoRuta;
  isApproximated: boolean; // transporte público sin ruta exacta: es aproximada
  cached: boolean;
};
type CodigoError = 'invalid_input' | 'route_not_found' | 'quota_exceeded' | 'upstream_error' | 'timeout';

// Lo que puede salir mal, ya en el idioma de la app.
export type ErrorRuta = 'sin-servicio' | 'lejos' | 'sin-ruta' | 'limite' | 'red';
export type ResultadoRuta = { ok: true; ruta: Ruta } | { ok: false; error: ErrorRuta };

// Traduce el código de la función (o el estado HTTP, si no hay código) a un error de la app.
export function errorDeRuta(codigo: string | null | undefined, estado?: number): ErrorRuta {
  const c = codigo as CodigoError | undefined;
  if (c === 'invalid_input' || estado === 400) return 'lejos'; // fuera de Valencia o demasiado lejos
  if (c === 'route_not_found' || estado === 404) return 'sin-ruta';
  if (c === 'quota_exceeded' || estado === 429) return 'limite';
  return 'red';
}

function esRuta(datos: unknown): datos is Ruta {
  const r = datos as Partial<Ruta> | null;
  return !!r && typeof r.distanceMeters === 'number' && typeof r.durationSeconds === 'number' && !!r.geojson && Array.isArray(r.geojson.features) && Array.isArray(r.steps);
}

export async function pedirRuta(desde: Punto, hasta: Punto, modo: ModoRuta): Promise<ResultadoRuta> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  try {
    const { data, error } = await supabase.functions.invoke('directions', {
      body: { fromLat: desde.lat, fromLng: desde.lng, toLat: hasta.lat, toLng: hasta.lng, mode: modo },
    });
    if (error) {
      // FunctionsHttpError trae la respuesta: de ahí sale el código (invalid_input, route_not_found…).
      const respuesta = (error as { context?: Response }).context;
      let codigo: string | null = null;
      if (respuesta && typeof respuesta.json === 'function') codigo = ((await respuesta.json().catch(() => null)) as { code?: string } | null)?.code ?? null;
      return { ok: false, error: errorDeRuta(codigo, respuesta?.status) };
    }
    return esRuta(data) ? { ok: true, ruta: data } : { ok: false, error: 'red' };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// El recuadro que enseña la ruta entera (y siempre los dos extremos): [oeste, sur, este, norte].
export function limitesDeRuta(desde: Punto, hasta: Punto, ruta?: Ruta | null): LngLatBounds {
  const puntos: Posicion[] = [
    [desde.lng, desde.lat],
    [hasta.lng, hasta.lat],
  ];
  for (const f of ruta?.geojson.features ?? []) {
    const lineas = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const linea of lineas) puntos.push(...linea);
  }
  const lngs = puntos.map((p) => p[0]);
  const lats = puntos.map((p) => p[1]);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

// La duración como se dice: "4 min", "1 h 05 min". Nunca menos de 1 minuto.
export function duracionRuta(segundos: number): { horas: number; minutos: number } {
  const total = Math.max(1, Math.round(segundos / 60));
  return { horas: Math.floor(total / 60), minutos: total % 60 };
}
