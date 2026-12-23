import { describe, expect, test } from '@jest/globals';

import { agruparPorSitio, estiloDelMapa, pasesDelSitio } from './estiloMapa';
import type { Plan } from './tipos';

const plan = (id: string, lat: number, lng: number) => ({ id, lat, lng }) as Plan;

describe('estiloDelMapa', () => {
  test('claro de día y oscuro de noche, de OpenFreeMap', () => {
    expect(estiloDelMapa('claro')).toBe('https://tiles.openfreemap.org/styles/positron');
    expect(estiloDelMapa('oscuro')).toBe('https://tiles.openfreemap.org/styles/dark');
  });
});

describe('agruparPorSitio', () => {
  test('los planes del mismo local van en la misma chincheta, en su orden', () => {
    const sitios = agruparPorSitio([plan('a', 39.4616, -0.3755), plan('b', 39.4766, -0.3798), plan('c', 39.4616, -0.3755)]);
    expect(sitios).toHaveLength(2);
    expect(sitios[0].planes.map((p) => p.id)).toEqual(['a', 'c']);
  });
  test('un plan sin punto válido no sale en el mapa', () => {
    expect(agruparPorSitio([plan('a', Number.NaN, -0.37)])).toHaveLength(0);
  });
});

describe('pasesDelSitio', () => {
  const conTitulo = (id: string, titulo: string) => ({ id, titulo }) as Plan;
  test('un plan semanal sale una vez, con el próximo pase y las fechas que le quedan', () => {
    const pases = pasesDelSitio([conTitulo('a', 'Vermut y vinilos'), conTitulo('b', 'Catan'), conTitulo('c', 'vermut y vinilos '), conTitulo('d', 'Vermut y vinilos')]);
    expect(pases.map((x) => [x.plan.id, x.mas])).toEqual([
      ['a', 2],
      ['b', 0],
    ]);
  });
});
