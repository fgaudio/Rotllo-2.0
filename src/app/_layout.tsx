import '@/i18n';

import { Anton_400Regular } from '@expo-google-fonts/anton';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BotonRedondo } from '@/components/BotonRedondo';
import { EstadoVacio } from '@/components/EstadoVacio';
import { useTema } from '@/theme/useTema';

// La pantalla de inicio se queda puesta hasta que cargan las fuentes (Anton + Inter).
SplashScreen.preventAutoHideAsync();

// Si una pantalla falla al dibujarse, en vez de cerrarse la app se ve qué ha pasado y «Reintentar».
// El mensaje del error sirve para que nos lo puedan mandar en una captura.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();
  const { c } = useTema();
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.fondo }}>
      <EstadoVacio titulo={t('comun.fallo.titulo')} texto={t('comun.fallo.texto', { mensaje: error.message })} boton={{ titulo: t('comun.error.boton'), onPress: retry }} />
    </View>
  );
}

// Raíz de la app: pestañas, ficha del plan (rotllo.app/p/<id>), búsqueda, entrar, el panel
// del local, la revisión de locales (equipo de Rotllo) y la jam (invitación rotllo.app/j/<codigo>).
// Se abre directamente en los planes, sin bienvenida ni registro. Sigue el modo del móvil.
export default function RootLayout() {
  const { t } = useTranslation();
  const { modo, c } = useTema();
  const [fuentesListas, errorFuentes] = useFonts({ Anton_400Regular, Inter_400Regular, Inter_600SemiBold, Inter_700Bold });

  useEffect(() => {
    if (fuentesListas || errorFuentes) SplashScreen.hideAsync();
  }, [fuentesListas, errorFuentes]);

  if (!fuentesListas && !errorFuentes) return null;

  return (
    <>
      <StatusBar style={modo === 'oscuro' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: c.fondo },
          headerStyle: { backgroundColor: c.fondo },
          headerShadowVisible: false,
          headerTitle: '',
          // La misma flecha redonda en iPhone, Android y web (44 px y con nombre para el lector de pantalla).
          headerLeft: ({ canGoBack }) =>
            canGoBack ? <BotonRedondo icono="chevron-back" etiqueta={t('comun.volver')} onPress={() => router.back()} /> : null,
          headerBackVisible: false,
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="p/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="ruta/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="buscar" options={{ headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="compartir/[id]" />
        <Stack.Screen name="entrar/index" options={{ headerShown: false }} />
        <Stack.Screen name="entrar/email" />
        <Stack.Screen name="entrar/enlace" options={{ headerShown: false }} />
        <Stack.Screen name="entrar/edad" />
        <Stack.Screen name="local/index" />
        <Stack.Screen name="local/nuevo" />
        <Stack.Screen name="local/datos" />
        <Stack.Screen name="local/plan/[id]" />
        <Stack.Screen name="admin/locales" />
        <Stack.Screen name="jam/nueva" />
        <Stack.Screen name="jam/[id]/index" />
        <Stack.Screen name="jam/[id]/votacion" />
        <Stack.Screen name="j/[codigo]" />
        <Stack.Screen name="amigos" />
        <Stack.Screen name="a/[codigo]" />
        <Stack.Screen name="escanear" />
        <Stack.Screen name="c/[codigo]" />
      </Stack>
    </>
  );
}
