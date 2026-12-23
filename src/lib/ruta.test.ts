import { describe, expect, jest, test } from '@jest/globals';

import { duracionRuta, errorDeRuta, limitesDeRuta, type Ruta } from './ruta';

jest.mock('./supabase', () => ({ supabase: null }));

const desde = { lat: 39.47, lng: -0.38 };
const hasta = { lat: 39.46, lng: -0.37 };

describe('errorDeRuta', () => {
  test('cada código de la función tiene su error', () => {
    expect(errorDeRuta('invalid_input')).toBe('lejos');
    expect(errorDeRuta('route_not_found')).toBe('sin-ruta');
    expect(errorDeRuta('quota_exceeded')).toBe('limite');
    expect(errorDeRuta('upstream_error')).toBe('red');
    expect(errorDeRuta('timeout')).toBe('red');
  });
  test('sin código, se mira el estado HTTP', () => {
    expect(errorDeRuta(null, 400)).toBe('lejos');
    expect(errorDeRuta(null, 404)).toBe('sin-ruta');
    expect(errorDeRuta(undefined, 429)).toBe('limite');
    expect(errorDeRuta(null, 500)).toBe('red');
    expect(errorDeRuta(null)).toBe('red');
  });
});

describe('limitesDeRuta', () => {
  test('sin ruta, el recuadro va de un extremo al otro', () => {
    expect(limitesDeRuta(desde, hasta)).toEqual([-0.38, 39.46, -0.37, 39.47]);
  });
  test('si la ruta da un rodeo, el recuadro lo incluye', () => {
    const ruta = {
      geojson: {
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', geometry: { type: 'LineString', coordinates: [[-0.38, 39.47], [-0.39, 39.45], [-0.37, 39.46]] }, properties: { mode: 'walk', isApproximated: false } },
          { type: 'Feature', geometry: { type: 'MultiLineString', coordinates: [[[-0.36, 39.48]]] }, properties: { mode: 'walk', isApproximated: false } },
        ],
      },
    } as unknown as Ruta;
    expect(limitesDeRuta(desde, hasta, ruta)).toEqual([-0.39, 39.45, -0.36, 39.48]);
  });
});

describe('duracionRuta', () => {
  test('en minutos, nunca menos de 1', () => {
    expect(duracionRuta(10)).toEqual({ horas: 0, minutos: 1 });
    expect(duracionRuta(14 * 60 + 20)).toEqual({ horas: 0, minutos: 14 });
  });
  test('con horas a partir de 60 minutos', () => {
    expect(duracionRuta(65 * 60)).toEqual({ horas: 1, minutos: 5 });
  });
});
