// Las reglas del panel del local (docs/panel-local.md, ronda 6): qué plan va en cada pestaña,
// cuál es el próximo, cómo se agrupan y si falta algo para este finde. Sin red: se prueba con Jest.
import { diaNocturno, enValencia, ventanas } from './filtros';
import type { PlanLocal } from './planesLocal';

const HORA = 60 * 60 * 1000;
// Un plan sin hora de fin se da por terminado 6 h después de empezar (igual que en el feed).
export const DURACION_SIN_FIN = 6 * HORA;
// Cuántos planes anteriores se cargan cada vez («Ver más»).
export const ANTERIORES_POR_PAGINA = 30;

type ConFechas = Pick<PlanLocal, 'estado' | 'empiezaEn' | 'terminaEn'>;
export type Pestana = 'proximos' | 'anteriores';

export function finDe(plan: Pick<PlanLocal, 'empiezaEn' | 'terminaEn'>): number {
  return plan.terminaEn ? Date.parse(plan.terminaEn) : Date.parse(plan.empiezaEn) + DURACION_SIN_FIN;
}

// «Próximos»: los publicados que no han terminado y todos los borradores (aunque su fecha ya
// haya pasado: siguen ahí, con un aviso). «Anteriores»: los terminados y los cancelados.
export function pestanaDe(plan: ConFechas, ahora: Date): Pestana {
  if (plan.estado === 'borrador') return 'proximos';
  if (plan.estado === 'publicado' && finDe(plan) > ahora.getTime()) return 'proximos';
  return 'anteriores';
}

// Un borrador cuya fecha ya ha pasado: no se puede publicar tal cual.
export function borradorPasado(plan: ConFechas, ahora: Date): boolean {
  return plan.estado === 'borrador' && Date.parse(plan.empiezaEn) <= ahora.getTime();
}

// Los mismos criterios que pestanaDe, como filtro de Supabase (PostgREST), para que la consulta
// no deje fuera ningún plan próximo aunque el local tenga cientos de planes antiguos.
// Las fechas van entre comillas porque llevan "." y ":", que el filtro "or" usa como separadores.
export function filtrosDePestana(ahora: Date): Record<Pestana, string> {
  const ya = `"${ahora.toISOString()}"`;
  const sinFin = `"${new Date(ahora.getTime() - DURACION_SIN_FIN).toISOString()}"`;
  return {
    proximos: `estado.eq.borrador,and(estado.eq.publicado,termina_en.gt.${ya}),and(estado.eq.publicado,termina_en.is.null,empieza_en.gt.${sinFin})`,
    anteriores: `estado.in.(cancelado,finalizado),and(estado.eq.publicado,termina_en.lte.${ya}),and(estado.eq.publicado,termina_en.is.null,empieza_en.lte.${sinFin})`,
  };
}

const porFecha = (a: PlanLocal, b: PlanLocal) => Date.parse(a.empiezaEn) - Date.parse(b.empiezaEn) || a.id.localeCompare(b.id);

// Próximos: de lo más cercano a lo más lejano. Anteriores: de lo más reciente a lo más antiguo.
export function ordenar(planes: PlanLocal[], pestana: Pestana): PlanLocal[] {
  const lista = [...planes].sort(porFecha);
  return pestana === 'proximos' ? lista : lista.reverse();
}

// El plan que sale arriba del todo: el primer publicado que está pasando o está por llegar.
export function proximoPublicado(planes: PlanLocal[], ahora: Date): PlanLocal | null {
  return ordenar(planes, 'proximos').find((p) => p.estado === 'publicado' && pestanaDe(p, ahora) === 'proximos') ?? null;
}

// Grupos de «Próximos». "arreglar" va primero: son borradores con la fecha pasada.
export type Grupo = 'arreglar' | 'hoy' | 'semana' | 'finde' | 'despues';
const ORDEN_GRUPOS: Grupo[] = ['arreglar', 'hoy', 'semana', 'finde', 'despues'];

export function grupoDe(plan: PlanLocal, ahora: Date): Grupo {
  if (borradorPasado(plan, ahora)) return 'arreglar';
  const v = ventanas(ahora);
  const empieza = Date.parse(plan.empiezaEn);
  if (empieza < v.hoyFin.getTime()) return 'hoy';
  if (empieza < v.findeInicio.getTime()) return 'semana';
  if (empieza < v.findeFin.getTime()) return 'finde';
  return 'despues';
}

export function agruparProximos(planes: PlanLocal[], ahora: Date): { grupo: Grupo; planes: PlanLocal[] }[] {
  const lista = ordenar(planes, 'proximos');
  return ORDEN_GRUPOS.map((grupo) => ({ grupo, planes: lista.filter((p) => grupoDe(p, ahora) === grupo) })).filter((g) => g.planes.length > 0);
}

// ¿Tiene el local algo publicado que se pueda ver este finde (de viernes a las 06:00 a lunes a
// las 06:00)? Solo cuenta lo que aún no ha terminado: el domingo por la noche, un plan del sábado
// ya no ayuda a nadie. Recibe todos los planes cargados (próximos y anteriores).
export function faltaElFinde(planes: PlanLocal[], ahora: Date): boolean {
  const v = ventanas(ahora);
  const desde = Math.max(ahora.getTime(), v.findeInicio.getTime());
  return !planes.some((p) => p.estado === 'publicado' && Date.parse(p.empiezaEn) < v.findeFin.getTime() && finDe(p) > desde);
}

// El día que se propone al crear un plan «para el finde»: el viernes, o hoy si ya es finde.
export function diaParaElFinde(ahora: Date): string {
  const viernes = diaNocturno(ventanas(ahora).findeInicio);
  const hoy = diaNocturno(ahora);
  return new Date(Math.max(viernes.getTime(), hoy.getTime())).toISOString().slice(0, 10);
}

// «Esta noche» en vez de «Hoy» para un plan de hoy que empieza de 18:00 en adelante (o de
// madrugada, que sigue siendo la noche de hoy). Un vermut a las 13:00 es «Hoy».
export function esEstaNoche(plan: Pick<PlanLocal, 'empiezaEn'>, ahora: Date): boolean {
  if (diaNocturno(new Date(plan.empiezaEn)).getTime() > diaNocturno(ahora).getTime()) return false;
  if (Date.parse(plan.empiezaEn) < ventanas(ahora).hoyFin.getTime() - 24 * HORA) return false; // de otro día
  const { h } = enValencia(new Date(plan.empiezaEn));
  return h >= 18 || h < 6;
}
