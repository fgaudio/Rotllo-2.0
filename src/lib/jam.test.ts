import { describe, expect, jest, test } from '@jest/globals';

import { enlaceJam, enlacePlan, enlaceWhatsApp } from './enlaces';
import { codigoValido, leerErrorJam, opcionesParaEnviar, porcentaje, recuento, validarVotacion, votacionAbierta, type OpcionNueva, type Voto } from './jam';
import { destinoValido } from './destino';
import { limpiarNombre } from './nombre';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));

const ahora = new Date('2027-03-12T18:00:00Z');

describe('los enlaces', () => {
  test('el de la jam va a /j/<codigo> en el dominio de Rotllo', () => {
    expect(enlaceJam('k3X9abcDEF23')).toBe('https://rotllo.app/j/k3X9abcDEF23');
    expect(enlacePlan('123')).toBe('https://rotllo.app/p/123');
  });

  test('el de WhatsApp lleva el texto entero codificado', () => {
    const texto = '¿Dónde cenamos? Vota aquí & ya:\nhttps://rotllo.app/j/k3X9abcDEF23 #salsa';
    const url = enlaceWhatsApp(texto);
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(url.slice('https://wa.me/?text='.length)).not.toMatch(/[\s&#?¿\n]/);
    expect(decodeURIComponent(url.slice('https://wa.me/?text='.length))).toBe(texto);
    expect(new URL(url).searchParams.get('text')).toBe(texto);
  });
});

describe('el código de invitación', () => {
  test('son 12 letras y números', () => {
    expect(codigoValido('k3X9abcDEF23')).toBe(true);
    expect(codigoValido('k3X9abcDEF2')).toBe(false);
    expect(codigoValido('k3X9abcDEF2-')).toBe(false);
    expect(codigoValido('../../perfil')).toBe(false);
  });
});

describe('los errores de la base de datos', () => {
  test('cada código tiene su mensaje', () => {
    expect(leerErrorJam('RT002')).toBe('sin-nombre');
    expect(leerErrorJam('RT003')).toBe('enlace');
    expect(leerErrorJam('RT004')).toBe('expulsado');
    expect(leerErrorJam('RT005')).toBe('llena');
    expect(leerErrorJam('RT007')).toBe('cerrada');
    expect(leerErrorJam('42501')).toBe('permiso');
    expect(leerErrorJam(undefined)).toBe('red');
  });
});

describe('las votaciones', () => {
  const votacion = {
    id: 'v1',
    opciones: [
      { id: 'a', texto: 'Bar Ricardo', planId: null, orden: 0 },
      { id: 'b', texto: 'Noche de salsa', planId: 'p1', orden: 1 },
      { id: 'c', texto: 'Casa de Marta', planId: null, orden: 2 },
    ],
  };
  const votos: Voto[] = [
    { votacionId: 'v1', userId: 'ana', opcionId: 'a' },
    { votacionId: 'v1', userId: 'bea', opcionId: 'b' },
    { votacionId: 'v1', userId: 'ciro', opcionId: 'a' },
    { votacionId: 'otra', userId: 'ana', opcionId: 'x' },
  ];

  test('cuenta los votos de cada opción y sabe cuál es el tuyo', () => {
    const r = recuento(votacion, votos, 'bea');
    expect(r.total).toBe(3);
    expect(r.porOpcion).toEqual({ a: 2, b: 1, c: 0 });
    expect(r.miVoto).toBe('b');
    expect(r.ganadoras).toEqual(['a']);
  });

  test('sin votos no gana nadie; con empate, ganan varias', () => {
    expect(recuento(votacion, [], 'ana').ganadoras).toEqual([]);
    expect(recuento(votacion, votos.slice(0, 2), null).ganadoras).toEqual(['a', 'b']);
    expect(recuento(votacion, votos, null).miVoto).toBeNull();
  });

  test('el porcentaje no divide entre cero', () => {
    expect(porcentaje(0, 0)).toBe(0);
    expect(porcentaje(2, 3)).toBe(67);
  });

  test('se cierra a mano o al llegar su hora', () => {
    expect(votacionAbierta({ estado: 'abierta', cierraEn: null }, ahora)).toBe(true);
    expect(votacionAbierta({ estado: 'abierta', cierraEn: '2027-03-12T19:00:00Z' }, ahora)).toBe(true);
    expect(votacionAbierta({ estado: 'abierta', cierraEn: '2027-03-12T17:59:00Z' }, ahora)).toBe(false);
    expect(votacionAbierta({ estado: 'cerrada', cierraEn: null }, ahora)).toBe(false);
  });

  const texto = (t: string): OpcionNueva => ({ tipo: 'texto', texto: t });
  const plan: OpcionNueva = { tipo: 'plan', planId: 'p1', titulo: 'Noche de salsa' };

  test('una votación necesita pregunta y de 2 a 6 opciones', () => {
    expect(validarVotacion('¿Dónde?', [texto('Bar'), plan], null, ahora)).toBeNull();
    expect(validarVotacion('   ', [texto('Bar'), plan], null, ahora)).toBe('pregunta');
    expect(validarVotacion('¿Dónde?', [texto('Bar')], null, ahora)).toBe('pocas');
    expect(validarVotacion('¿Dónde?', ['1', '2', '3', '4', '5', '6', '7'].map(texto), null, ahora)).toBe('muchas');
    expect(validarVotacion('¿Dónde?', [texto('Bar'), texto('  ')], null, ahora)).toBe('vacia');
  });

  test('sin opciones repetidas ni cierres en el pasado', () => {
    expect(validarVotacion('¿Dónde?', [texto('Bar'), texto(' bar ')], null, ahora)).toBe('repetida');
    expect(validarVotacion('¿Dónde?', [plan, plan], null, ahora)).toBe('repetida');
    expect(validarVotacion('¿Dónde?', [texto('Bar'), plan], new Date('2027-03-12T17:00:00Z'), ahora)).toBe('cierre');
    expect(validarVotacion('¿Dónde?', [texto('Bar'), plan], new Date('2027-05-12T17:00:00Z'), ahora)).toBe('cierre');
    expect(validarVotacion('¿Dónde?', [texto('Bar'), plan], new Date('2027-03-13T17:00:00Z'), ahora)).toBeNull();
  });

  test('se envía el texto limpio o el id del plan', () => {
    expect(opcionesParaEnviar([texto('  Bar Ricardo '), plan])).toEqual([{ texto: 'Bar Ricardo' }, { plan_id: 'p1' }]);
  });
});

describe('volver a la jam después de entrar', () => {
  test('solo se recuerdan rutas de jams', () => {
    expect(destinoValido('/j/k3X9abcDEF23')).toBe(true);
    expect(destinoValido('/jam/5e000001-0000-4000-8000-000000000001')).toBe(true);
    expect(destinoValido('https://malo.com/j/abc')).toBe(false);
    expect(destinoValido('//malo.com')).toBe(false);
    expect(destinoValido('/jam')).toBe(true); // la pestaña Jam
    expect(destinoValido('/jams')).toBe(false);
    expect(destinoValido('/escanear')).toBe(true); // el check-in con QR también vuelve tras entrar
    expect(destinoValido('/c/66b6730ada327828')).toBe(true);
    expect(destinoValido('/perfil')).toBe(false);
    expect(destinoValido(null)).toBe(false);
  });
});

describe('el nombre', () => {
  test('sin espacios de más y de 1 a 50 letras', () => {
    expect(limpiarNombre('  Marta   G. ')).toBe('Marta G.');
    expect(limpiarNombre('   ')).toBeNull();
    expect(limpiarNombre('a'.repeat(51))).toBeNull();
  });
});
