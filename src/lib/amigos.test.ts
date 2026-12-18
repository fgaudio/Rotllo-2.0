import { describe, expect, jest, test } from '@jest/globals';

import { leerErrorAmigos, repartirAmistades } from './amigos';
import { destinoValido } from './destino';
import { enlaceAmistad, enlaceWhatsApp } from './enlaces';
import { limpiarUsuario } from './nombre';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));

describe('el @usuario', () => {
  test('se limpia: sin @, sin espacios y en minúsculas', () => {
    expect(limpiarUsuario('  @Marta.VLC ')).toBe('marta.vlc');
    expect(limpiarUsuario('ana_23')).toBe('ana_23');
  });

  test('de 3 a 20 letras sin tildes, números, «_» o «.»', () => {
    expect(limpiarUsuario('ab')).toBeNull();
    expect(limpiarUsuario('a'.repeat(21))).toBeNull();
    expect(limpiarUsuario('a'.repeat(20))).toBe('a'.repeat(20));
    expect(limpiarUsuario('josé')).toBeNull();
    expect(limpiarUsuario('ana garcía')).toBeNull();
    expect(limpiarUsuario('ana-g')).toBeNull();
    expect(limpiarUsuario('@')).toBeNull();
  });
});

describe('el enlace de amistad', () => {
  test('va a /a/<codigo> en el dominio de Rotllo', () => {
    expect(enlaceAmistad('k3X9abcDEF23')).toBe('https://rotllo.app/a/k3X9abcDEF23');
  });

  test('se comparte por WhatsApp bien codificado', () => {
    const texto = 'Añádeme en Rotllo y montamos planes juntos: https://rotllo.app/a/k3X9abcDEF23';
    expect(new URL(enlaceWhatsApp(texto)).searchParams.get('text')).toBe(texto);
  });

  test('después de entrar se vuelve a él', () => {
    expect(destinoValido('/a/k3X9abcDEF23')).toBe(true);
    expect(destinoValido('/a/../perfil')).toBe(false);
    expect(destinoValido('/amigos')).toBe(false);
  });
});

describe('los errores de la base de datos', () => {
  test('«no existe» y «te ha bloqueado» son el mismo error', () => {
    expect(leerErrorAmigos('RT010')).toBe('no-existe');
  });

  test('cada código tiene su error, y lo desconocido es de red', () => {
    expect(leerErrorAmigos('RT002')).toBe('sin-nombre');
    expect(leerErrorAmigos('RT003')).toBe('enlace');
    expect(leerErrorAmigos('RT004')).toBe('expulsado');
    expect(leerErrorAmigos('RT005')).toBe('llena');
    expect(leerErrorAmigos('RT011')).toBe('la-bloqueaste');
    expect(leerErrorAmigos('RT012')).toBe('demasiadas');
    expect(leerErrorAmigos('23514')).toBe('eres-tu');
    expect(leerErrorAmigos(undefined)).toBe('red');
  });
});

describe('las listas de amigos', () => {
  const fila = (user_id: string, relacion: 'amigo' | 'recibida' | 'enviada', nombre: string | null, username: string | null = null) => ({
    user_id,
    nombre,
    username,
    relacion,
    desde: '2027-03-12T18:00:00Z',
  });

  test('se reparten en amigos, recibidas y enviadas', () => {
    const r = repartirAmistades([fila('1', 'amigo', 'Ana'), fila('2', 'recibida', 'Bea'), fila('3', 'enviada', 'Ciro'), fila('4', 'amigo', 'Dani')], [
      { user_id: '5', nombre: 'Eva', username: 'eva' },
    ]);
    expect(r.amigos.map((a) => a.nombre)).toEqual(['Ana', 'Dani']);
    expect(r.recibidas.map((a) => a.nombre)).toEqual(['Bea']);
    expect(r.enviadas.map((a) => a.nombre)).toEqual(['Ciro']);
    expect(r.bloqueados).toEqual([{ userId: '5', nombre: 'Eva', usuario: 'eva' }]);
  });

  test('sin nombre se muestra su @usuario', () => {
    const r = repartirAmistades([fila('1', 'amigo', '  ', 'marta'), fila('2', 'amigo', null)], []);
    expect(r.amigos.map((a) => a.nombre)).toEqual(['@marta', '?']);
  });
});
