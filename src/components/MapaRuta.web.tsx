import type { Punto } from '@/lib/distancia';
import type { Ruta } from '@/lib/ruta';

// En la web no hay mapa (MapLibre de la app no va en navegador): la pantalla de la ruta enseña el
// tiempo, los pasos y el botón para abrir Google Maps o Apple Maps.
export function MapaRuta(_props: { desde: Punto | null; hasta: Punto; ruta: Ruta | null; etiqueta: string }) {
  return null;
}
