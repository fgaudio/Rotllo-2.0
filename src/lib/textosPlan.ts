// Los textos de fecha de un plan, ya traducidos: "Hoy · 23:00", "Empieza en 2 h"...
// Los usan todas las tarjetas y la ficha, para que el mismo plan diga lo mismo en todas partes.
import type { TFunction } from 'i18next';

import { diaDe, inminencia } from './agenda';
import { diaNocturno } from './filtros';
import { distanciaEnMetros, distanciaRedonda, type Punto } from './distancia';
import { formatearDia, formatearHora } from './formatos';
import type { Plan } from './tipos';

export type TextosFecha = {
  dia: string; // "Hoy", "Mañana" o "vie"
  hora: string; // "23:00"
  rotulo: string; // "Hoy · 23:00"
  aviso: string | null; // "Empieza en 2 h", "Ya ha empezado" o nada
  completa: string; // "miércoles 11 de noviembre"
};

export function textosDeFecha(plan: Pick<Plan, 'empiezaEn' | 'terminaEn'>, t: TFunction, idioma: string, ahora = new Date()): TextosFecha {
  const { dia, cuando } = diaDe(plan, ahora);
  const hora = formatearHora(plan.empiezaEn, idioma);
  const nombreDia = cuando === 'hoy' ? t('cuando.hoy') : cuando === 'manana' ? t('cuando.manana') : formatearDia(dia, idioma, 'corto');
  const pronto = inminencia(plan, ahora);
  let aviso: string | null = null;
  if (pronto?.estado === 'en-curso') aviso = t('cuando.enCurso');
  if (pronto?.estado === 'pronto') {
    const { horas: h, minutos: m } = pronto;
    const tiempo = h === 0 ? t('cuando.minutos', { m }) : m === 0 ? t('cuando.horas', { h }) : t('cuando.horasMinutos', { h, m });
    aviso = t('cuando.empiezaEn', { tiempo });
  }
  return { dia: nombreDia, hora, rotulo: `${nombreDia} · ${hora}`, aviso, completa: formatearDia(dia, idioma, 'largo') };
}

// El rótulo de una fila del panel del local: "Hoy · 22:00", "Mañana · 20:30" y, si no, el día con
// su fecha ("sáb 12 dic · 22:00"), porque ahí salen planes ya pasados y otros de dentro de semanas.
// A diferencia del feed, un plan pasado no se cuenta como de hoy.
export function rotuloDelPanel(plan: Pick<Plan, 'empiezaEn'>, t: TFunction, idioma: string, ahora = new Date()): string {
  const dia = diaNocturno(new Date(plan.empiezaEn));
  const faltan = Math.round((dia.getTime() - diaNocturno(ahora).getTime()) / 86_400_000);
  const nombre = faltan === 0 ? t('cuando.hoy') : faltan === 1 ? t('cuando.manana') : formatearDia(dia, idioma, 'fecha');
  return `${nombre} · ${formatearHora(plan.empiezaEn, idioma)}`;
}

// "a 600 m" o "a 1,2 km": lo lejos que queda un plan de la persona. Sin posición, nada.
export function textoDeDistancia(plan: Pick<Plan, 'lat' | 'lng'>, desde: Punto | null, t: TFunction, idioma: string): string | null {
  if (!desde) return null;
  const { unidad, valor } = distanciaRedonda(distanciaEnMetros(desde, plan));
  return t(unidad === 'm' ? 'cerca.aM' : 'cerca.aKm', { valor: new Intl.NumberFormat(idioma, { maximumFractionDigits: 1 }).format(valor) });
}
