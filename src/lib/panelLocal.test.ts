import { describe, expect, test } from '@jest/globals';
import type { TFunction } from 'i18next';

import { instanteValencia } from './filtros';
import {
  agruparProximos,
  borradorPasado,
  diaParaElFinde,
  esEstaNoche,
  faltaElFinde,
  filtrosDePestana,
  ordenar,
  pestanaDe,
  proximoPublicado,
} from './panelLocal';
import { rotuloDelPanel } from './textosPlan';
import type { EstadoPlan, PlanLocal } from './planesLocal';

// Jueves 17 de diciembre de 2026, 18:00 en Valencia: el dueño mira el panel antes de abrir.
const ahora = instanteValencia(2026, 12, 17, 18);

function plan(id: string, estado: EstadoPlan, empieza: Date, termina: Date | null = null): PlanLocal {
  return {
    id,
    titulo: id,
    descripcion: '',
    categoria: 'directo',
    empiezaEn: empieza.toISOString(),
    terminaEn: termina ? termina.toISOString() : null,
    esGratis: true,
    precioDesdeCentimos: null,
    edadMinima: 18,
    modoEntradas: 'ninguna',
    urlTicketera: null,
    cartel: null,
    fotoUrl: null,
    fotoRuta: null,
    serie: null,
    estado,
    motivoCancelacion: null,
    clics: 0,
  };
}

describe('pestanaDe', () => {
  test('un publicado que aún no ha empezado va en Próximos', () => {
    expect(pestanaDe(plan('a', 'publicado', instanteValencia(2026, 12, 17, 22)), ahora)).toBe('proximos');
  });

  test('un publicado que está pasando ahora sigue en Próximos', () => {
    const enCurso = plan('a', 'publicado', instanteValencia(2026, 12, 17, 17), instanteValencia(2026, 12, 17, 20));
    expect(pestanaDe(enCurso, ahora)).toBe('proximos');
  });

  test('sin hora de fin, un publicado dura 6 horas', () => {
    expect(pestanaDe(plan('a', 'publicado', instanteValencia(2026, 12, 17, 12, 30)), ahora)).toBe('proximos');
    expect(pestanaDe(plan('a', 'publicado', instanteValencia(2026, 12, 17, 11, 30)), ahora)).toBe('anteriores');
  });

  test('un publicado que ya ha terminado va en Anteriores', () => {
    const terminado = plan('a', 'publicado', instanteValencia(2026, 12, 16, 22), instanteValencia(2026, 12, 17, 1));
    expect(pestanaDe(terminado, ahora)).toBe('anteriores');
  });

  test('un borrador con la fecha pasada sigue en Próximos', () => {
    const viejo = plan('a', 'borrador', instanteValencia(2026, 12, 10, 21));
    expect(pestanaDe(viejo, ahora)).toBe('proximos');
    expect(borradorPasado(viejo, ahora)).toBe(true);
    expect(borradorPasado(plan('b', 'borrador', instanteValencia(2026, 12, 19, 21)), ahora)).toBe(false);
  });

  test('un cancelado va en Anteriores aunque fuera para el sábado', () => {
    expect(pestanaDe(plan('a', 'cancelado', instanteValencia(2026, 12, 19, 22)), ahora)).toBe('anteriores');
    expect(pestanaDe(plan('b', 'finalizado', instanteValencia(2026, 12, 12, 22)), ahora)).toBe('anteriores');
  });
});

describe('filtrosDePestana', () => {
  test('usa la misma frontera que pestanaDe y cita las fechas', () => {
    const f = filtrosDePestana(ahora);
    expect(f.proximos).toContain(`termina_en.gt."${ahora.toISOString()}"`);
    expect(f.anteriores).toContain(`termina_en.lte."${ahora.toISOString()}"`);
    const hace6h = new Date(ahora.getTime() - 6 * 3600 * 1000).toISOString();
    expect(f.proximos).toContain(`empieza_en.gt."${hace6h}"`);
    expect(f.anteriores).toContain(`empieza_en.lte."${hace6h}"`);
    expect(f.proximos.startsWith('estado.eq.borrador,')).toBe(true);
    expect(f.anteriores.startsWith('estado.in.(cancelado,finalizado),')).toBe(true);
  });
});

describe('orden y próximo plan', () => {
  const lunes = plan('lunes', 'publicado', instanteValencia(2026, 12, 21, 20));
  const hoy = plan('hoy', 'publicado', instanteValencia(2026, 12, 17, 22));
  const borrador = plan('borrador', 'borrador', instanteValencia(2026, 12, 18, 20));

  test('Próximos de lo más cercano a lo más lejano; Anteriores al revés', () => {
    expect(ordenar([lunes, hoy, borrador], 'proximos').map((p) => p.id)).toEqual(['hoy', 'borrador', 'lunes']);
    expect(ordenar([hoy, lunes, borrador], 'anteriores').map((p) => p.id)).toEqual(['lunes', 'borrador', 'hoy']);
  });

  test('el próximo plan es el primer publicado, nunca un borrador', () => {
    const antes = plan('borradorAntes', 'borrador', instanteValencia(2026, 12, 17, 19));
    expect(proximoPublicado([lunes, antes, hoy], ahora)?.id).toBe('hoy');
    expect(proximoPublicado([antes], ahora)).toBeNull();
  });

  test('si hay uno pasando ahora, ese va primero', () => {
    const enCurso = plan('enCurso', 'publicado', instanteValencia(2026, 12, 17, 17), instanteValencia(2026, 12, 17, 23));
    expect(proximoPublicado([hoy, enCurso], ahora)?.id).toBe('enCurso');
  });
});

describe('agruparProximos', () => {
  test('borradores pasados primero, y después hoy, esta semana, el finde y más adelante', () => {
    const grupos = agruparProximos(
      [
        plan('despues', 'publicado', instanteValencia(2026, 12, 22, 20)),
        plan('finde', 'publicado', instanteValencia(2026, 12, 19, 13)),
        plan('madrugada', 'publicado', instanteValencia(2026, 12, 18, 1)), // la noche del jueves
        plan('arreglar', 'borrador', instanteValencia(2026, 12, 16, 21)),
        plan('hoy', 'publicado', instanteValencia(2026, 12, 17, 22)),
        plan('domingo', 'borrador', instanteValencia(2026, 12, 21, 3)), // noche del domingo
      ],
      ahora,
    );
    expect(grupos.map((g) => [g.grupo, g.planes.map((p) => p.id)])).toEqual([
      ['arreglar', ['arreglar']],
      ['hoy', ['hoy', 'madrugada']],
      ['finde', ['finde', 'domingo']],
      ['despues', ['despues']],
    ]);
  });

  test('un miércoles, el jueves cae en «Esta semana»', () => {
    const miercoles = instanteValencia(2026, 12, 16, 18);
    const grupos = agruparProximos([plan('jueves', 'publicado', instanteValencia(2026, 12, 17, 22))], miercoles);
    expect(grupos[0]?.grupo).toBe('semana');
  });
});

describe('faltaElFinde', () => {
  test('sin nada publicado de viernes a domingo, falta', () => {
    expect(faltaElFinde([plan('lunes', 'publicado', instanteValencia(2026, 12, 22, 20))], ahora)).toBe(true);
  });

  test('un borrador o un cancelado para el sábado no cuentan', () => {
    const planes = [plan('b', 'borrador', instanteValencia(2026, 12, 19, 22)), plan('c', 'cancelado', instanteValencia(2026, 12, 19, 22))];
    expect(faltaElFinde(planes, ahora)).toBe(true);
  });

  test('con un publicado el sábado, no falta', () => {
    expect(faltaElFinde([plan('s', 'publicado', instanteValencia(2026, 12, 19, 22))], ahora)).toBe(false);
  });

  test('el domingo por la noche cuentan los domingos de madrugada (hasta el lunes a las 06:00)', () => {
    const domingo = instanteValencia(2026, 12, 20, 22);
    expect(faltaElFinde([plan('d', 'publicado', instanteValencia(2026, 12, 21, 1))], domingo)).toBe(false);
  });

  test('el domingo, un plan del sábado ya terminado no evita el aviso', () => {
    const domingo = instanteValencia(2026, 12, 20, 18);
    const sabado = plan('s', 'publicado', instanteValencia(2026, 12, 19, 22), instanteValencia(2026, 12, 20, 2));
    expect(faltaElFinde([sabado], domingo)).toBe(true);
  });
});

describe('diaParaElFinde', () => {
  test('entre semana propone el viernes', () => {
    expect(diaParaElFinde(ahora)).toBe('2026-12-18');
  });

  test('en pleno finde propone hoy', () => {
    expect(diaParaElFinde(instanteValencia(2026, 12, 19, 12))).toBe('2026-12-19');
  });

  test('el sábado de madrugada sigue siendo la noche del viernes', () => {
    expect(diaParaElFinde(instanteValencia(2026, 12, 19, 3))).toBe('2026-12-18');
  });
});

describe('esEstaNoche', () => {
  test('hoy desde las 18:00, y la madrugada de hoy, es «Esta noche»', () => {
    expect(esEstaNoche(plan('a', 'publicado', instanteValencia(2026, 12, 17, 22)), ahora)).toBe(true);
    expect(esEstaNoche(plan('b', 'publicado', instanteValencia(2026, 12, 18, 1)), ahora)).toBe(true);
  });
  test('hoy por la mañana o mañana no', () => {
    const mediodia = instanteValencia(2026, 12, 17, 9);
    expect(esEstaNoche(plan('a', 'publicado', instanteValencia(2026, 12, 17, 13)), mediodia)).toBe(false);
    expect(esEstaNoche(plan('b', 'publicado', instanteValencia(2026, 12, 18, 22)), ahora)).toBe(false);
  });
});

describe('rotuloDelPanel', () => {
  const t = ((clave: string) => ({ 'cuando.hoy': 'Hoy', 'cuando.manana': 'Mañana' })[clave] ?? clave) as unknown as TFunction;
  const ahoraJueves = instanteValencia(2026, 12, 17, 18);
  test('dice Hoy y Mañana con la regla de 06:00 a 06:00', () => {
    expect(rotuloDelPanel({ empiezaEn: instanteValencia(2026, 12, 17, 22).toISOString() }, t, 'es', ahoraJueves)).toBe('Hoy · 22:00');
    expect(rotuloDelPanel({ empiezaEn: instanteValencia(2026, 12, 18, 2).toISOString() }, t, 'es', ahoraJueves)).toBe('Hoy · 02:00');
    expect(rotuloDelPanel({ empiezaEn: instanteValencia(2026, 12, 18, 20, 30).toISOString() }, t, 'es', ahoraJueves)).toBe('Mañana · 20:30');
  });
  test('un plan pasado no sale como de hoy, y lleva su fecha', () => {
    expect(rotuloDelPanel({ empiezaEn: instanteValencia(2026, 12, 12, 22).toISOString() }, t, 'es', ahoraJueves)).toBe('sáb 12 dic · 22:00');
  });
  test('un plan de dentro de semanas también lleva la fecha', () => {
    expect(rotuloDelPanel({ empiezaEn: instanteValencia(2026, 12, 31, 23).toISOString() }, t, 'es', ahoraJueves)).toBe('jue 31 dic · 23:00');
  });
});
