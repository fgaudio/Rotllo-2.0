// Tipos de «Cómo llegar» (función `directions`).
// La app tiene una copia en src/lib/ruta.ts: si cambias algo aquí, cámbialo también allí.

export type ModoRuta = 'walk' | 'bicycle' | 'drive' | 'transit';
export const MODOS_RUTA: readonly ModoRuta[] = ['walk', 'bicycle', 'drive', 'transit'];

/** Coordenada GeoJSON: [longitud, latitud]. */
export type Posicion = [number, number];
export type LineString = { type: 'LineString'; coordinates: Posicion[] };
export type MultiLineString = { type: 'MultiLineString'; coordinates: Posicion[][] };
export type RutaFeature = { type: 'Feature'; geometry: LineString | MultiLineString; properties: { mode: ModoRuta; isApproximated: boolean } };
export type RutaGeoJSON = { type: 'FeatureCollection'; features: RutaFeature[] };

export type DirectionsRequest = { fromLat: number; fromLng: number; toLat: number; toLng: number; mode?: ModoRuta };

export type PasoRuta = { instruction: string; distance: number; time: number };

export type DirectionsResponse = {
  geojson: RutaGeoJSON;
  distanceMeters: number;
  durationSeconds: number;
  steps: PasoRuta[];
  mode: ModoRuta;
  /** true solo si «transit» no encontró ruta y se usó «approximated_transit». */
  isApproximated: boolean;
  /** true si la respuesta salió de la caché del servidor. */
  cached: boolean;
};

export type DirectionsErrorCode = 'invalid_input' | 'route_not_found' | 'quota_exceeded' | 'upstream_error' | 'timeout';
export type DirectionsError = { error: string; code: DirectionsErrorCode };
