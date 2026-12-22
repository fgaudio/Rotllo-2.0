import { describe, expect, test } from '@jest/globals';

import { hayMapaNativo } from './mapaNativo';

describe('hayMapaNativo', () => {
  test('en iPhone siempre hay mapa', () => {
    expect(hayMapaNativo('ios', undefined)).toBe(true);
  });
  test('en Android solo si la compilación lleva la clave de Google Maps', () => {
    expect(hayMapaNativo('android', { mapaAndroid: true })).toBe(true);
    expect(hayMapaNativo('android', { mapaAndroid: false })).toBe(false);
    expect(hayMapaNativo('android', undefined)).toBe(false);
  });
});
