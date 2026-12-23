// Estilo del mapa (docs/adr/007-maplibre-y-rutas.md): los mapas de OpenFreeMap, gratis y sin clave.
// Claro y tranquilo de día (Positron) y oscuro de noche (Dark), para que los puntos de Rotllo resalten.
import type { Plan } from './tipos';

export const CENTRO_VALENCIA: [number, number] = [-0.3763, 39.4699]; // [longitud, latitud]
export const ZOOM_CIUDAD = 12.5;
export const ZOOM_BARRIO = 14.5;

export function estiloDelMapa(modo: 'claro' | 'oscuro'): string {
  return `https://tiles.openfreemap.org/styles/${modo === 'oscuro' ? 'dark' : 'positron'}`;
}

// Los planes de un mismo sitio, juntos: una sola chincheta por local, con sus planes en orden.
export type Sitio = { clave: string; lat: number; lng: number; planes: Plan[] };

export function agruparPorSitio(planes: Plan[]): Sitio[] {
  const sitios = new Map<string, Sitio>();
  for (const plan of planes) {
    if (!Number.isFinite(plan.lat) || !Number.isFinite(plan.lng)) continue;
    const clave = `${plan.lat.toFixed(5)},${plan.lng.toFixed(5)}`;
    const sitio = sitios.get(clave) ?? { clave, lat: plan.lat, lng: plan.lng, planes: [] };
    sitio.planes.push(plan);
    sitios.set(clave, sitio);
  }
  return [...sitios.values()];
}

// En la tarjeta del sitio, un plan que se repite (el mismo título, otro día) sale una sola vez:
// el próximo pase y cuántas fechas más tiene. Los planes ya llegan ordenados por fecha.
export type Pase = { plan: Plan; mas: number };

export function pasesDelSitio(planes: Plan[]): Pase[] {
  const pases = new Map<string, Pase>();
  for (const plan of planes) {
    const clave = plan.titulo.trim().toLocaleLowerCase('es');
    const pase = pases.get(clave);
    if (pase) pase.mas += 1;
    else pases.set(clave, { plan, mas: 0 });
  }
  return [...pases.values()];
}
