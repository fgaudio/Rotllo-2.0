import { describe, expect, jest, test } from '@jest/globals';

import { codigoDeQr, enlaceCheckin, leerCheckin, leerErrorCheckin } from './checkin';

jest.mock('./supabase', () => ({ supabase: null }));

describe('codigoDeQr', () => {
  test('lee el enlace del QR', () => {
    expect(codigoDeQr('https://rotllo.app/c/66b6730ada327828')).toBe('66b6730ada327828');
    expect(codigoDeQr('https://rotllo.app/c/66B6730ADA327828/')).toBe('66b6730ada327828');
    expect(codigoDeQr('https://rotllo-boceto.vercel.app/c/66b6730ada327828?x=1')).toBe('66b6730ada327828');
    expect(codigoDeQr('rotllo://c/66b6730ada327828')).toBe('66b6730ada327828');
  });
  test('y el código suelto', () => {
    expect(codigoDeQr('  66b6730ada327828 ')).toBe('66b6730ada327828');
  });
  test('lo demás no vale', () => {
    expect(codigoDeQr('')).toBeNull();
    expect(codigoDeQr(null)).toBeNull();
    expect(codigoDeQr('https://rotllo.app/p/66b6730ada327828')).toBeNull();
    expect(codigoDeQr('https://otra.web/hola')).toBeNull();
    expect(codigoDeQr('corto')).toBeNull();
    expect(codigoDeQr('con-guiones-1234')).toBeNull();
  });
  test('el enlace que se imprime se vuelve a leer igual', () => {
    expect(codigoDeQr(enlaceCheckin('abcd1234abcd1234'))).toBe('abcd1234abcd1234');
  });
});

describe('leerErrorCheckin', () => {
  test('cada código de la base de datos tiene su error', () => {
    expect(leerErrorCheckin('RT010')).toBe('codigo');
    expect(leerErrorCheckin('RT011')).toBe('lejos');
    expect(leerErrorCheckin('RT012')).toBe('muchos');
    expect(leerErrorCheckin('RT013')).toBe('perfil');
    expect(leerErrorCheckin('42501')).toBe('sesion');
    expect(leerErrorCheckin(undefined)).toBe('red');
  });
});

describe('leerCheckin', () => {
  test('lee lo que devuelve hacer_checkin', () => {
    expect(
      leerCheckin({ nuevo: true, ya_hecho: false, local: { id: 'l1', nombre: 'Taberna', barrio: 'Benimaclet' }, plan_id: null, sellos: { total: 3, disponibles: 3 } }),
    ).toEqual({ nuevo: true, local: { id: 'l1', nombre: 'Taberna', barrio: 'Benimaclet' }, sellos: { total: 3, disponibles: 3 } });
  });
  test('si falta algo, null', () => {
    expect(leerCheckin(null)).toBeNull();
    expect(leerCheckin({ nuevo: true })).toBeNull();
  });
});
