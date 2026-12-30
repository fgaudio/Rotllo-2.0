import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import * as WebBrowser from 'expo-web-browser';

import { entrarConEnlace, entrarConGoogle } from './auth';
import { supabase } from './supabase';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('expo-linking', () => ({ createURL: (ruta: string) => `rotllo://${ruta}` }));
jest.mock('./supabase', () => ({
  supabaseConfigurado: true,
  supabase: { auth: { signInWithOAuth: jest.fn(), exchangeCodeForSession: jest.fn(), getSession: jest.fn() } },
}));

const auth = supabase!.auth as unknown as Record<'signInWithOAuth' | 'exchangeCodeForSession' | 'getSession', jest.Mock<(...a: unknown[]) => Promise<unknown>>>;
const ventana = WebBrowser.openAuthSessionAsync as unknown as jest.Mock<() => Promise<unknown>>;
const vuelta = (codigo: string) => `rotllo:///entrar/enlace?code=${codigo}`;

beforeEach(() => {
  jest.resetAllMocks();
  auth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://proyecto.supabase.co/auth/v1/authorize' }, error: null });
  auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  auth.getSession.mockResolvedValue({ data: { session: {} } });
});

describe('entrar con Google en el móvil', () => {
  test('cambia el código que vuelve por la sesión', async () => {
    ventana.mockResolvedValue({ type: 'success', url: vuelta('codigo-bueno-1') });
    expect(await entrarConGoogle()).toEqual({ ok: true });
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('codigo-bueno-1', undefined);
  });
  test('cerrar la ventana no es un error', async () => {
    ventana.mockResolvedValue({ type: 'cancel' });
    expect(await entrarConGoogle()).toEqual({ ok: true });
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });
  test('si Google vuelve con un error, se explica como fallo de Google', async () => {
    ventana.mockResolvedValue({ type: 'success', url: 'rotllo:///entrar/enlace?error=access_denied' });
    expect(await entrarConGoogle()).toEqual({ ok: false, error: 'google' });
  });
  test('el mismo código, pedido a la vez y después, solo se cambia una vez', async () => {
    const url = vuelta('codigo-bueno-2');
    expect(await Promise.all([entrarConEnlace(url), entrarConEnlace(url)])).toEqual([{ ok: true }, { ok: true }]);
    expect(await entrarConEnlace(url)).toEqual({ ok: true });
    expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });
});
