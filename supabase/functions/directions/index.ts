// «Cómo llegar»: calcula la ruta con Geoapify Routing API y la devuelve lista para pintar en MapLibre.
// La clave de Geoapify (GEOAPIFY_API_KEY) vive en los secretos de Supabase y nunca sale de aquí.
// Los usuarios de la app no tienen sesión hasta su primer check-in, así que esta función no pide login:
// se protege validando las coordenadas (solo Valencia y alrededores), con un límite por IP y con caché.
import type {
  DirectionsError, DirectionsErrorCode, DirectionsRequest, DirectionsResponse,
  LineString, ModoRuta, MultiLineString, PasoRuta, RutaGeoJSON,
} from '../_shared/directions-types.ts';

const MODOS: readonly ModoRuta[] = ['walk', 'bicycle', 'drive', 'transit'];
const ORIGENES = ['https://rotllo-boceto.vercel.app', 'http://localhost:8765', 'http://127.0.0.1:8766'];

const VALENCIA = { lat: 39.4699, lng: -0.3763 };
const RADIO_KM = 60;          // los dos puntos tienen que estar cerca de Valencia
const MAX_TRAYECTO_KM = 50;   // distancia máxima en línea recta entre origen y destino
const TIMEOUT_MS = 10_000;
const CACHE_TTL_MS = 12 * 60 * 1000;
const CACHE_MAX = 500;
const LIMITE_POR_MINUTO = 30;

// ---------- utilidades HTTP (mismo estilo que stripe-suscripcion) ----------
function cors(req: Request) {
  const o = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ORIGENES.includes(o) ? o : ORIGENES[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
const json = (req: Request, status: number, body: DirectionsResponse | DirectionsError) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

const ESTADO: Record<DirectionsErrorCode, number> = {
  invalid_input: 400, route_not_found: 404, quota_exceeded: 429, upstream_error: 502, timeout: 504,
};
class FalloRuta extends Error {
  constructor(public code: DirectionsErrorCode, mensaje: string) { super(mensaje); }
}
const fallo = (req: Request, e: FalloRuta) => json(req, ESTADO[e.code], { error: e.message, code: e.code });

// ---------- validación ----------
const km = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = Math.PI / 180;
  const x = (bLng - aLng) * r * Math.cos(((aLat + bLat) / 2) * r);
  const y = (bLat - aLat) * r;
  return Math.hypot(x, y) * 6371;
};

function validar(body: unknown): Required<DirectionsRequest> {
  const b = (body ?? {}) as Record<string, unknown>;
  const num = (k: string) => {
    const v = typeof b[k] === 'string' ? Number(b[k]) : b[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new FalloRuta('invalid_input', `Falta ${k} o no es un número.`);
    return v;
  };
  const fromLat = num('fromLat'), fromLng = num('fromLng'), toLat = num('toLat'), toLng = num('toLng');
  for (const [k, v] of [['fromLat', fromLat], ['toLat', toLat]] as const)
    if (v < -90 || v > 90) throw new FalloRuta('invalid_input', `${k} tiene que estar entre -90 y 90.`);
  for (const [k, v] of [['fromLng', fromLng], ['toLng', toLng]] as const)
    if (v < -180 || v > 180) throw new FalloRuta('invalid_input', `${k} tiene que estar entre -180 y 180.`);
  const mode = (b.mode ?? 'walk') as ModoRuta;
  if (!MODOS.includes(mode)) throw new FalloRuta('invalid_input', `mode tiene que ser uno de: ${MODOS.join(', ')}.`);
  if (km(fromLat, fromLng, VALENCIA.lat, VALENCIA.lng) > RADIO_KM || km(toLat, toLng, VALENCIA.lat, VALENCIA.lng) > RADIO_KM)
    throw new FalloRuta('invalid_input', 'Rotllo solo calcula rutas en Valencia y alrededores.');
  if (km(fromLat, fromLng, toLat, toLng) > MAX_TRAYECTO_KM)
    throw new FalloRuta('invalid_input', `El trayecto es demasiado largo (máximo ${MAX_TRAYECTO_KM} km).`);
  return { fromLat, fromLng, toLat, toLng, mode };
}

// ---------- límite por IP (en memoria, por instancia) ----------
const llamadas = new Map<string, number[]>();
function dentroDelLimite(ip: string): boolean {
  const ahora = Date.now();
  const recientes = (llamadas.get(ip) ?? []).filter(t => ahora - t < 60_000);
  if (recientes.length >= LIMITE_POR_MINUTO) { llamadas.set(ip, recientes); return false; }
  recientes.push(ahora);
  llamadas.set(ip, recientes);
  if (llamadas.size > 5000) for (const k of llamadas.keys()) { llamadas.delete(k); if (llamadas.size < 4000) break; }
  return true;
}

// ---------- caché (en memoria, por instancia) ----------
type Calculada = Omit<DirectionsResponse, 'cached'>;
type Entrada = { hasta: number; ok: Calculada } | { hasta: number; noRuta: string };
const cache = new Map<string, Entrada>();
const enVuelo = new Map<string, Promise<Calculada>>();
const r4 = (n: number) => n.toFixed(4);
const claveCache = (q: Required<DirectionsRequest>) => `${q.mode}|${r4(q.fromLat)},${r4(q.fromLng)}|${r4(q.toLat)},${r4(q.toLng)}`;

function guardar(clave: string, e: Entrada) {
  cache.delete(clave);
  cache.set(clave, e);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
}

// ---------- Geoapify ----------
type GeoapifyFeature = {
  geometry?: LineString | MultiLineString;
  properties?: { distance?: number; time?: number; legs?: { steps?: { distance?: number; time?: number; instruction?: { text?: string } }[] }[] };
};
type GeoapifyRespuesta = { features?: GeoapifyFeature[]; message?: string };
type ModoGeoapify = Exclude<ModoRuta, 'transit'> | 'transit' | 'approximated_transit';

async function geoapify(q: Required<DirectionsRequest>, modo: ModoGeoapify): Promise<GeoapifyFeature | null> {
  const key = Deno.env.get('GEOAPIFY_API_KEY');
  if (!key) { console.error('directions: falta el secreto GEOAPIFY_API_KEY'); throw new FalloRuta('upstream_error', 'El servicio de rutas no está configurado.'); }
  const p = new URLSearchParams({
    // Geoapify quiere lat,lon (no lon,lat).
    waypoints: `${q.fromLat},${q.fromLng}|${q.toLat},${q.toLng}`,
    mode: modo, lang: 'es', units: 'metric', details: 'instruction_details', apiKey: key,
  });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let r: Response;
  try {
    r = await fetch(`https://api.geoapify.com/v1/routing?${p}`, { signal: ctrl.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new FalloRuta('timeout', 'El servicio de rutas tarda demasiado. Prueba otra vez.');
    console.error('directions: error de red', (e as Error).message);
    throw new FalloRuta('upstream_error', 'No se pudo conectar con el servicio de rutas. Prueba otra vez.');
  } finally { clearTimeout(t); }

  const j = (await r.json().catch(() => ({}))) as GeoapifyRespuesta;
  if (r.status === 429) throw new FalloRuta('quota_exceeded', 'Hemos llegado al límite de rutas por hoy. Abre la ruta en Google Maps.');
  if (r.status === 401 || r.status === 403) {
    console.error('directions: Geoapify rechaza la clave', r.status);
    throw new FalloRuta('upstream_error', 'El servicio de rutas no está disponible ahora mismo.');
  }
  if (r.status >= 500) {
    console.error('directions: Geoapify', r.status, j.message ?? '');
    throw new FalloRuta('upstream_error', 'El servicio de rutas no está disponible ahora mismo. Prueba otra vez.');
  }
  if (!r.ok) {
    // Las coordenadas ya están validadas: un 400/404/422 de Geoapify casi siempre es «no hay ruta».
    console.warn('directions: sin ruta', modo, r.status, j.message ?? '');
    return null;
  }
  const f = j.features?.[0];
  return f?.geometry && f.properties ? f : null;
}

function limpiar(f: GeoapifyFeature, mode: ModoRuta, isApproximated: boolean): Calculada {
  const props = f.properties!;
  const steps: PasoRuta[] = [];
  for (const leg of props.legs ?? []) for (const s of leg.steps ?? []) {
    const instruction = s.instruction?.text?.trim();
    if (instruction) steps.push({ instruction, distance: Math.round(s.distance ?? 0), time: Math.round(s.time ?? 0) });
  }
  const geojson: RutaGeoJSON = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry: f.geometry!, properties: { mode, isApproximated } }],
  };
  return { geojson, distanceMeters: Math.round(props.distance ?? 0), durationSeconds: Math.round(props.time ?? 0), steps, mode, isApproximated };
}

async function calcular(q: Required<DirectionsRequest>): Promise<Calculada> {
  const f = await geoapify(q, q.mode);
  if (f) return limpiar(f, q.mode, false);
  if (q.mode === 'transit') {
    const aprox = await geoapify(q, 'approximated_transit');
    if (aprox) return limpiar(aprox, q.mode, true);
  }
  throw new FalloRuta('route_not_found', 'No hay ruta entre estos puntos en este modo. Prueba con otro o abre la ruta en Google Maps.');
}

async function rutaConCache(q: Required<DirectionsRequest>): Promise<DirectionsResponse> {
  const clave = claveCache(q);
  const e = cache.get(clave);
  if (e && e.hasta > Date.now()) {
    if ('noRuta' in e) throw new FalloRuta('route_not_found', e.noRuta);
    return { ...e.ok, cached: true };
  }
  if (e) cache.delete(clave);

  let p = enVuelo.get(clave);
  if (!p) {
    p = calcular(q)
      .then(ok => { guardar(clave, { hasta: Date.now() + CACHE_TTL_MS, ok }); return ok; })
      .catch(err => {
        if (err instanceof FalloRuta && err.code === 'route_not_found') guardar(clave, { hasta: Date.now() + CACHE_TTL_MS, noRuta: err.message });
        throw err;
      })
      .finally(() => enVuelo.delete(clave));
    enVuelo.set(clave, p);
  }
  return { ...(await p), cached: false };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'Método no permitido', code: 'invalid_input' });

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'desconocida';
  if (!dentroDelLimite(ip)) return fallo(req, new FalloRuta('quota_exceeded', 'Demasiadas rutas seguidas. Espera un minuto y prueba otra vez.'));

  let body: unknown;
  try { body = await req.json(); } catch { return fallo(req, new FalloRuta('invalid_input', 'Petición no válida.')); }

  try {
    const q = validar(body);
    return json(req, 200, await rutaConCache(q));
  } catch (e) {
    if (e instanceof FalloRuta) return fallo(req, e);
    console.error('directions: error inesperado', (e as Error).message);
    return fallo(req, new FalloRuta('upstream_error', 'No se pudo calcular la ruta. Prueba otra vez.'));
  }
});
