// Los planes vistos desde el panel del local: crearlos, editarlos, publicarlos y cancelarlos.
// Arriba, lo que no necesita red (leer la hora y el precio, validar el formulario): tiene tests.
// Abajo, las llamadas a la base de datos, que es la que decide quién puede qué.
import { ESTILOS_CARTEL, TEXTO_CARTEL_MAX } from './cartel';
import { diaNocturno, enValencia, instanteValencia } from './filtros';
import { urlDeFoto } from './fotos';
import { ANTERIORES_POR_PAGINA, filtrosDePestana, type Pestana } from './panelLocal';
import { supabase } from './supabase';
import type { ConfigCartel, EstiloCartel, ModoEntradas, Plan } from './tipos';

export type EstadoPlan = 'borrador' | 'publicado' | 'cancelado' | 'finalizado';

// «Se repite»: 0 = no; 1 = cada semana; 2 = cada dos semanas.
export type Repeticion = 0 | 1 | 2;
export const REPETICIONES: Repeticion[] = [0, 1, 2];
// La fecha de fin de la repetición, en meses desde la primera fecha (null = sin fin).
export const MESES_HASTA = [null, 1, 2, 3] as const;

// La serie de la que es una fecha (docs/panel-local.md, ronda 5).
export type SeriePlan = { id: string; cadaSemanas: 1 | 2; activa: boolean; hasta: string | null };

// Un plan tal como lo ve su local (incluye borradores y cuántos clics lleva "Pillar entrada").
export type PlanLocal = {
  id: string;
  titulo: string;
  descripcion: string;
  categoria: string;
  empiezaEn: string;
  terminaEn: string | null;
  esGratis: boolean;
  precioDesdeCentimos: number | null;
  edadMinima: number;
  modoEntradas: ModoEntradas;
  urlTicketera: string | null;
  cartel: ConfigCartel | null;
  fotoUrl: string | null; // la foto o el flyer que ha subido el local, si hay
  fotoRuta: string | null; // dónde está en Storage (para compartirla al duplicar)
  serie: SeriePlan | null; // si se repite
  estado: EstadoPlan;
  motivoCancelacion: string | null;
  clics: number;
};

// Lo que se escribe en el formulario, tal cual (todo texto y opciones).
export type DatosPlan = {
  titulo: string;
  categoria: string | null; // slug
  descripcion: string;
  dia: string | null; // "2026-11-20", día de calendario en Valencia
  hora: string; // "23:00"
  horaFin: string; // opcional
  gratis: boolean;
  precio: string; // "8" o "8,50"; solo si no es gratis
  conTicketera: boolean;
  urlTicketera: string;
  edadMinima: number;
  cartelEstilo: EstiloCartel | null; // null = lo decide la app
  cartelColor: string | null;
  cartelTexto: string;
  repetir: Repeticion; // solo cuenta en un plan que aún no se repite
  repetirHasta: string | null; // último día posible, "2027-01-29"; null = sin fin
};

export type CampoPlan = 'titulo' | 'categoria' | 'dia' | 'hora' | 'horaFin' | 'precio' | 'urlTicketera' | 'cartelTexto' | 'repetirHasta';

export const EDADES = [18, 21, 23, 25] as const;
export const TITULO_MAX = 80;
export const DESCRIPCION_MAX = 1200;
const PRECIO_MAX_CENTIMOS = 100000; // 1.000 €: más que eso es una errata

export const PLAN_VACIO: DatosPlan = {
  titulo: '',
  categoria: null,
  descripcion: '',
  dia: null,
  hora: '',
  horaFin: '',
  gratis: true,
  precio: '',
  conTicketera: false,
  urlTicketera: '',
  edadMinima: 18,
  cartelEstilo: null,
  cartelColor: null,
  cartelTexto: '',
  repetir: 0,
  repetirHasta: null,
};

// ── Sin red ─────────────────────────────────────────────────────────────────

// "23:00", "9:30", "2300" o "23" → { h, min }. Null si no es una hora.
export function leerHora(texto: string): { h: number; min: number } | null {
  const limpio = texto.trim().replace(/[.,hH]/, ':').replace(/:$/, ''); // "21h" → "21"
  const partes = limpio.match(/^(\d{1,2})(?::(\d{1,2}))?$/) ?? limpio.match(/^(\d{2})(\d{2})$/);
  if (!partes) return null;
  const h = Number(partes[1]);
  const min = Number(partes[2] ?? 0);
  return h <= 23 && min <= 59 ? { h, min } : null;
}

// "8", "8,50", "8.5" o "8 €" → céntimos. Null si no es un precio mayor que cero.
export function leerPrecio(texto: string): number | null {
  const limpio = texto.replace(/[€\s]/g, '').replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(limpio)) return null;
  const centimos = Math.round(Number(limpio) * 100);
  return centimos > 0 && centimos <= PRECIO_MAX_CENTIMOS ? centimos : null;
}

// Añade "https://" si falta. Null si no parece una dirección web.
export function leerEnlace(texto: string): string | null {
  const limpio = texto.trim();
  if (!limpio || /\s/.test(limpio)) return null;
  const conHttps = /^https?:\/\//i.test(limpio) ? limpio.replace(/^http:\/\//i, 'https://') : `https://${limpio}`;
  try {
    const url = new URL(conHttps);
    return url.protocol === 'https:' && url.hostname.includes('.') ? url.toString() : null;
  } catch {
    return null;
  }
}

const dosCifras = (n: number) => String(n).padStart(2, '0');

// Los próximos días para elegir, empezando por hoy (día de calendario en Valencia).
export function diasParaElegir(ahora: Date, cuantos = 45): string[] {
  const { y, m, d } = enValencia(ahora);
  return Array.from({ length: cuantos }, (_, i) => new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10));
}

// El instante exacto en que empieza y termina, a partir del día y las horas de reloj de Valencia.
// Si la hora de fin es anterior o igual a la de inicio, es que termina al día siguiente.
export function fechasDelPlan(dia: string, hora: string, horaFin: string): { empieza: Date; termina: Date | null } | null {
  const partes = dia.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const inicio = leerHora(hora);
  if (!partes || !inicio) return null;
  const [y, m, d] = [Number(partes[1]), Number(partes[2]), Number(partes[3])];
  const empieza = instanteValencia(y, m, d, inicio.h, inicio.min);
  const fin = horaFin.trim() ? leerHora(horaFin) : null;
  if (!fin) return { empieza, termina: null };
  const mismoDia = fin.h * 60 + fin.min > inicio.h * 60 + inicio.min;
  return { empieza, termina: instanteValencia(y, m, d + (mismoDia ? 0 : 1), fin.h, fin.min) };
}

// Si empieza de madrugada (antes de las 06:00), en la app sale en la noche del día anterior.
// Devuelve ese día (medianoche UTC) para avisar al local, o null si no hace falta.
export function nocheALaQuePertenece(dia: string, hora: string): Date | null {
  const fechas = fechasDelPlan(dia, hora, '');
  const inicio = leerHora(hora);
  if (!fechas || !inicio || inicio.h >= 6) return null;
  return diaNocturno(fechas.empieza);
}

// Qué campos están mal. Vacío = se puede guardar.
export function validarPlan(datos: DatosPlan, ahora: Date): CampoPlan[] {
  const mal: CampoPlan[] = [];
  const titulo = datos.titulo.trim();
  if (titulo.length < 3 || titulo.length > TITULO_MAX) mal.push('titulo');
  if (!datos.categoria) mal.push('categoria');
  if (!datos.dia) mal.push('dia');
  if (!leerHora(datos.hora)) mal.push('hora');
  else if (datos.dia) {
    const fechas = fechasDelPlan(datos.dia, datos.hora, '');
    if (!fechas || fechas.empieza.getTime() <= ahora.getTime()) mal.push('hora'); // ya ha pasado
  }
  if (datos.horaFin.trim() && !leerHora(datos.horaFin)) mal.push('horaFin');
  if (!datos.gratis && leerPrecio(datos.precio) === null) mal.push('precio');
  if (datos.conTicketera && !leerEnlace(datos.urlTicketera)) mal.push('urlTicketera');
  if (datos.cartelTexto.trim().length > TEXTO_CARTEL_MAX) mal.push('cartelTexto');
  // Con fecha de fin, que deje al menos una fecha más que la primera.
  if (datos.repetir && datos.repetirHasta && datos.dia && datos.repetirHasta < sumarDias(datos.dia, 7 * datos.repetir)) mal.push('repetirHasta');
  return mal;
}

// "2026-11-20" + 7 → "2026-11-27". Días de calendario, sin horas (no le afecta el cambio de hora).
export function sumarDias(dia: string, dias: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// "2026-11-20" + 2 meses → "2027-01-20". Si ese día no existe (31 de febrero), el último del mes.
export function sumarMeses(dia: string, meses: number): string {
  const [y, m, d] = dia.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m - 1 + meses + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

// Las próximas fechas de un plan que se repite, empezando por la primera: para enseñarlas en el formulario.
export function proximasFechas(dia: string, repetir: Repeticion, hasta: string | null, cuantas = 4): string[] {
  if (!repetir) return [dia];
  const fechas: string[] = [];
  for (let i = 0; fechas.length < cuantas; i++) {
    const fecha = sumarDias(dia, 7 * repetir * i);
    if (hasta && fecha > hasta) break;
    fechas.push(fecha);
  }
  return fechas;
}

// «Duplicar plan»: los mismos datos y la misma foto, pero sin día y sin repetirse.
export function duplicarDatos(plan: PlanLocal): DatosPlan {
  return { ...aFormulario(plan), dia: null, repetir: 0, repetirHasta: null };
}

// El cartel tal como se guarda: solo lo que el local ha elegido; null si lo deja todo automático.
export function cartelDe(datos: Pick<DatosPlan, 'cartelEstilo' | 'cartelColor' | 'cartelTexto'>): ConfigCartel | null {
  const cartel: ConfigCartel = {};
  if (datos.cartelEstilo && ESTILOS_CARTEL.includes(datos.cartelEstilo)) cartel.estilo = datos.cartelEstilo;
  if (datos.cartelColor) cartel.color = datos.cartelColor;
  const texto = datos.cartelTexto.trim().slice(0, TEXTO_CARTEL_MAX);
  if (texto) cartel.texto = texto;
  return Object.keys(cartel).length > 0 ? cartel : null;
}

// De un plan guardado a los campos del formulario (para editarlo).
export function aFormulario(plan: PlanLocal): DatosPlan {
  const reloj = (iso: string) => {
    const v = enValencia(new Date(iso));
    return { dia: `${v.y}-${dosCifras(v.m)}-${dosCifras(v.d)}`, hora: `${dosCifras(v.h)}:${dosCifras(v.min)}` };
  };
  const inicio = reloj(plan.empiezaEn);
  return {
    titulo: plan.titulo,
    categoria: plan.categoria,
    descripcion: plan.descripcion,
    dia: inicio.dia,
    hora: inicio.hora,
    horaFin: plan.terminaEn ? reloj(plan.terminaEn).hora : '',
    gratis: plan.esGratis,
    precio: plan.precioDesdeCentimos ? String(plan.precioDesdeCentimos / 100).replace('.', ',') : '',
    conTicketera: plan.modoEntradas === 'enlace_externo',
    urlTicketera: plan.urlTicketera ?? '',
    edadMinima: plan.edadMinima,
    cartelEstilo: plan.cartel?.estilo ?? null,
    cartelColor: plan.cartel?.color ?? null,
    cartelTexto: plan.cartel?.texto ?? '',
    repetir: plan.serie?.cadaSemanas ?? 0,
    repetirHasta: plan.serie?.hasta ?? null,
  };
}

// ── Vista previa ────────────────────────────────────────────────────────────

// Los textos de relleno, ya traducidos (lib no usa i18n): salen cuando falta un dato.
export type RellenosVistaPrevia = { titulo: string; descripcion: string };

export type VistaPrevia = {
  plan: Plan;
  fechaProvisional: boolean; // sin día u hora válidos: se enseña «Día y hora por elegir»
  sinMapa: boolean; // el local aún no tiene punto en el mapa
};

// Lo que hay escrito en el formulario, convertido en un plan para enseñarlo como en la app.
// No guarda nada y nunca falla: lo que falta o está mal escrito se cambia por un relleno.
export function planParaVistaPrevia(
  datos: DatosPlan,
  local: { id: string; nombre: string; direccion: string; barrio: string | null; punto: { lat: number; lng: number } | null },
  opciones: { id?: string; fotoUrl: string | null; ahora: Date; rellenos: RellenosVistaPrevia },
): VistaPrevia {
  const { ahora, rellenos } = opciones;
  const fechas = datos.dia ? fechasDelPlan(datos.dia, datos.hora, datos.horaFin) : null;
  // Sin fecha válida: mañana a las 22:00 en Valencia, solo para poder pintar la tarjeta.
  const manana = enValencia(new Date(ahora.getTime() + 24 * 60 * 60 * 1000));
  const empieza = fechas?.empieza ?? instanteValencia(manana.y, manana.m, manana.d, 22);
  const precio = datos.gratis ? null : leerPrecio(datos.precio);
  return {
    plan: {
      id: opciones.id ?? `vista-previa-${local.id}`,
      titulo: datos.titulo.trim() || rellenos.titulo,
      descripcion: datos.descripcion.trim() || rellenos.descripcion,
      categoria: datos.categoria ?? '',
      empiezaEn: empieza.toISOString(),
      terminaEn: fechas?.termina?.toISOString() ?? null,
      local: local.nombre,
      direccion: local.direccion,
      barrio: local.barrio ?? '',
      lat: local.punto?.lat ?? 0,
      lng: local.punto?.lng ?? 0,
      esGratis: datos.gratis,
      precioDesdeCentimos: precio,
      edadMinima: datos.edadMinima,
      // Con la ticketera marcada sale «Pillar entrada» aunque el enlace aún esté mal escrito.
      modoEntradas: datos.conTicketera ? 'enlace_externo' : 'ninguna',
      urlTicketera: datos.conTicketera ? (leerEnlace(datos.urlTicketera) ?? 'https://rotllo.app') : null,
      fotoUrl: opciones.fotoUrl,
      cartel: cartelDe(datos),
    },
    fechaProvisional: !fechas,
    sinMapa: !local.punto,
  };
}

// Cómo está un plan para quien lo gestiona. "terminado" = publicado, pero ya ha pasado.
export type Situacion = EstadoPlan | 'terminado';
export function situacionDe(plan: Pick<PlanLocal, 'estado' | 'empiezaEn' | 'terminaEn'>, ahora: Date): Situacion {
  if (plan.estado !== 'publicado') return plan.estado;
  const fin = plan.terminaEn ? Date.parse(plan.terminaEn) : Date.parse(plan.empiezaEn) + 6 * 60 * 60 * 1000;
  return fin <= ahora.getTime() ? 'terminado' : 'publicado';
}

// ── Con la base de datos ────────────────────────────────────────────────────

export type ErrorPlan = 'sin-servicio' | 'sin-verificar' | 'sin-permiso' | 'no-editable' | 'red';
export type Resultado<T = undefined> = { ok: true; valor: T } | { ok: false; error: ErrorPlan };

type ErrorBd = { code?: string; message?: string } | null;
function tipoDeError(error: ErrorBd): ErrorPlan {
  if (error?.code === '42501') return 'sin-permiso';
  if (error?.code === '23514' && /verificado/i.test(error.message ?? '')) return 'sin-verificar';
  if (error?.code === '23514' && /(ya no se puede editar|cancelado)/i.test(error.message ?? '')) return 'no-editable';
  return 'red';
}

type FilaPlan = {
  id: string;
  titulo: string;
  descripcion: string;
  empieza_en: string;
  termina_en: string | null;
  es_gratis: boolean;
  precio_desde_centimos: number | null;
  edad_minima: number;
  modo_entradas: ModoEntradas;
  url_ticketera: string | null;
  cartel: ConfigCartel | null;
  estado: EstadoPlan;
  motivo_cancelacion: string | null;
  categorias: { slug: string } | null;
  clics_ticketera: { count: number }[] | null;
  fotos_plan: { storage_path: string; orden: number }[] | null;
  series_plan: { id: string; cada_semanas: 1 | 2; activa: boolean; hasta: string | null } | null;
};
const COLUMNAS =
  'id, titulo, descripcion, empieza_en, termina_en, es_gratis, precio_desde_centimos, edad_minima, modo_entradas, url_ticketera, cartel, estado, motivo_cancelacion, categorias (slug), clics_ticketera (count), fotos_plan (storage_path, orden), series_plan (id, cada_semanas, activa, hasta)';

function aPlanLocal(f: FilaPlan): PlanLocal {
  const ruta = [...(f.fotos_plan ?? [])].sort((a, b) => a.orden - b.orden)[0]?.storage_path ?? null;
  const serie = f.series_plan;
  return {
    id: f.id,
    titulo: f.titulo,
    descripcion: f.descripcion,
    categoria: f.categorias?.slug ?? '',
    empiezaEn: f.empieza_en,
    terminaEn: f.termina_en,
    esGratis: f.es_gratis,
    precioDesdeCentimos: f.precio_desde_centimos,
    edadMinima: f.edad_minima,
    modoEntradas: f.modo_entradas,
    urlTicketera: f.url_ticketera,
    cartel: f.cartel,
    fotoUrl: urlDeFoto(ruta),
    fotoRuta: ruta,
    serie: serie ? { id: serie.id, cadaSemanas: serie.cada_semanas, activa: serie.activa, hasta: serie.hasta } : null,
    estado: f.estado,
    motivoCancelacion: f.motivo_cancelacion,
    clics: f.clics_ticketera?.[0]?.count ?? 0,
  };
}

// Los planes de una pestaña del panel (src/lib/panelLocal.ts). «Próximos» se pide entero, del
// más cercano al más lejano, para que ninguno se quede fuera aunque el local tenga cientos de
// planes antiguos. «Anteriores» va por páginas, del más reciente al más antiguo.
export async function obtenerPlanesDeLocal(localId: string, pestana: Pestana, ahora: Date, desde = 0): Promise<PlanLocal[]> {
  if (!supabase) return [];
  const consulta = supabase.from('planes').select(COLUMNAS).eq('local_id', localId).or(filtrosDePestana(ahora)[pestana]);
  const { data, error } =
    pestana === 'proximos'
      ? await consulta.order('empieza_en', { ascending: true }).limit(500)
      : await consulta.order('empieza_en', { ascending: false }).range(desde, desde + ANTERIORES_POR_PAGINA - 1);
  if (error) throw error;
  return (data as unknown as FilaPlan[]).map(aPlanLocal);
}

export async function obtenerPlanDeLocal(id: string): Promise<PlanLocal | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('planes').select(COLUMNAS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? aPlanLocal(data as unknown as FilaPlan) : null;
}

// Guarda un plan nuevo (sin `id`) o los cambios de uno que ya existe.
// `publicar`: true lo publica (hace falta el local verificado); false lo deja como esté.
export async function guardarPlan(localId: string, datos: DatosPlan, opciones: { id?: string; publicar: boolean }): Promise<Resultado<string>> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  const fechas = datos.dia ? fechasDelPlan(datos.dia, datos.hora, datos.horaFin) : null;
  if (!fechas || !datos.categoria) return { ok: false, error: 'red' };
  try {
    const { data: categoria } = await supabase.from('categorias').select('id').eq('slug', datos.categoria).maybeSingle();
    if (!categoria) return { ok: false, error: 'red' };
    const enlace = datos.conTicketera ? leerEnlace(datos.urlTicketera) : null;
    const fila = {
      categoria_id: categoria.id as string,
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion.trim().slice(0, DESCRIPCION_MAX),
      empieza_en: fechas.empieza.toISOString(),
      termina_en: fechas.termina?.toISOString() ?? null,
      es_gratis: datos.gratis,
      precio_desde_centimos: datos.gratis ? null : leerPrecio(datos.precio),
      edad_minima: datos.edadMinima,
      modo_entradas: enlace ? 'enlace_externo' : 'ninguna',
      url_ticketera: enlace,
      cartel: cartelDe(datos),
      ...(opciones.publicar ? { estado: 'publicado' } : {}),
    };
    const consulta = opciones.id
      ? supabase.from('planes').update(fila).eq('id', opciones.id).select('id')
      : supabase.from('planes').insert({ ...fila, local_id: localId }).select('id');
    const { data, error } = await consulta;
    if (error) return { ok: false, error: tipoDeError(error) };
    if (data.length !== 1) return { ok: false, error: 'sin-permiso' };
    return { ok: true, valor: data[0].id as string };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// «Se repite»: convierte un plan ya guardado en la primera fecha de una serie. Si está publicado,
// la base de datos crea ya las fechas de las próximas 4 semanas (y luego cada día, sola).
export async function repetirPlan(planId: string, cadaSemanas: 1 | 2, hasta: string | null): Promise<Resultado> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  try {
    const { error } = await supabase.rpc('crear_serie', { p_plan: planId, p_cada_semanas: cadaSemanas, p_hasta: hasta });
    return error ? { ok: false, error: tipoDeError(error) } : { ok: true, valor: undefined };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// «Esta y las siguientes»: después de guardar esta fecha, copia sus datos a las siguientes.
// La base de datos devuelve las fotos que ya no usa ninguna fecha: se borran de Storage.
export async function actualizarSerieDesde(planId: string): Promise<Resultado> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  try {
    const { data, error } = await supabase.rpc('actualizar_serie_desde', { p_plan: planId });
    if (error) return { ok: false, error: tipoDeError(error) };
    const sueltas = (data as string[] | null) ?? [];
    if (sueltas.length > 0) await supabase.storage.from('planes').remove(sueltas); // si falla, solo queda un archivo sin usar
    return { ok: true, valor: undefined };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// «Cancelar esta y las siguientes»: también para la serie.
export async function cancelarSerieDesde(planId: string, motivo: string): Promise<Resultado> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  try {
    const { error } = await supabase.rpc('cancelar_serie_desde', { p_plan: planId, p_motivo: motivo.trim() || null });
    return error ? { ok: false, error: tipoDeError(error) } : { ok: true, valor: undefined };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// «Dejar de repetir»: no se crean más fechas. Las ya publicadas se quedan.
export async function dejarDeRepetir(serieId: string): Promise<Resultado> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  try {
    const { data, error } = await supabase.from('series_plan').update({ activa: false }).eq('id', serieId).select('id');
    if (error) return { ok: false, error: tipoDeError(error) };
    return data.length === 1 ? { ok: true, valor: undefined } : { ok: false, error: 'sin-permiso' };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// Cancelar un plan publicado: sigue saliendo en la app, marcado como cancelado, para avisar a
// quien lo había guardado. No se puede volver a publicar (regla de la base de datos).
export async function cancelarPlan(id: string, motivo: string): Promise<Resultado> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  try {
    const { data, error } = await supabase.from('planes').update({ estado: 'cancelado', motivo_cancelacion: motivo.trim() || null }).eq('id', id).select('id');
    if (error) return { ok: false, error: tipoDeError(error) };
    return data.length === 1 ? { ok: true, valor: undefined } : { ok: false, error: 'sin-permiso' };
  } catch {
    return { ok: false, error: 'red' };
  }
}

// Borrar un borrador (los planes publicados no se borran: se cancelan).
export async function borrarBorrador(id: string): Promise<Resultado> {
  if (!supabase) return { ok: false, error: 'sin-servicio' };
  try {
    const { data, error } = await supabase.from('planes').delete().eq('id', id).eq('estado', 'borrador').select('id');
    if (error) return { ok: false, error: tipoDeError(error) };
    return data.length === 1 ? { ok: true, valor: undefined } : { ok: false, error: 'sin-permiso' };
  } catch {
    return { ok: false, error: 'red' };
  }
}
