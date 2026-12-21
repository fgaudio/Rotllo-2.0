import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { copiarFotoDePlan } from './fotos';

// jest.mock se aplica antes de los imports aunque esté escrito debajo.
// Un Supabase de mentira: guarda qué se copia, qué se apunta en fotos_plan y qué se borra.
const mockLlamadas: { copiar: [string, string][]; apuntar: unknown[]; borrar: string[][] } = { copiar: [], apuntar: [], borrar: [] };
let mockFalla: 'copiar' | 'apuntar' | null = null;

jest.mock('./supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        copy: async (de: string, a: string) => {
          mockLlamadas.copiar.push([de, a]);
          return { error: mockFalla === 'copiar' ? { message: 'no' } : null };
        },
        remove: async (rutas: string[]) => {
          mockLlamadas.borrar.push(rutas);
          return { error: null };
        },
      }),
    },
    from: () => ({
      upsert: async (fila: unknown) => {
        mockLlamadas.apuntar.push(fila);
        return { error: mockFalla === 'apuntar' ? { message: 'no' } : null };
      },
    }),
  },
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: { manipulate: jest.fn() }, SaveFormat: { JPEG: 'jpeg' } }));

const ORIGINAL = 'a0000000-0000-4000-8000-000000000001/lx2.jpg';
const NUEVO = 'b0000000-0000-4000-8000-000000000002';

beforeEach(() => {
  mockLlamadas.copiar = [];
  mockLlamadas.apuntar = [];
  mockLlamadas.borrar = [];
  mockFalla = null;
});

describe('copiarFotoDePlan (duplicar un plan con foto)', () => {
  test('copia el archivo a la carpeta del plan nuevo y lo deja como su cartel', async () => {
    const r = await copiarFotoDePlan(NUEVO, ORIGINAL);
    expect(r.ok).toBe(true);
    const [de, a] = mockLlamadas.copiar[0]!;
    expect(de).toBe(ORIGINAL);
    expect(a.startsWith(`${NUEVO}/`)).toBe(true);
    expect(a).not.toBe(ORIGINAL);
    expect(mockLlamadas.apuntar).toEqual([{ plan_id: NUEVO, storage_path: a, orden: 0 }]);
    expect(r.ok && r.valor).toBe(a);
    expect(mockLlamadas.borrar).toEqual([]); // el original no se toca nunca
  });

  test('si no se puede copiar, no apunta nada', async () => {
    mockFalla = 'copiar';
    expect(await copiarFotoDePlan(NUEVO, ORIGINAL)).toEqual({ ok: false, error: 'red' });
    expect(mockLlamadas.apuntar).toEqual([]);
  });

  test('si no se puede apuntar, borra la copia (nunca el original)', async () => {
    mockFalla = 'apuntar';
    expect(await copiarFotoDePlan(NUEVO, ORIGINAL)).toEqual({ ok: false, error: 'red' });
    expect(mockLlamadas.borrar).toHaveLength(1);
    expect(mockLlamadas.borrar[0]![0]!.startsWith(`${NUEVO}/`)).toBe(true);
  });
});
