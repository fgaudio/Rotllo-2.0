// ¿Se puede dibujar el mapa nativo? En iPhone siempre (Apple Maps). En Android hace falta la clave
// de Google Maps: sin ella, crear un mapa cierra la app. app.config.ts dice si la compilación la
// lleva (extra.mapaAndroid), sin exponer la clave.
import Constants from 'expo-constants';
import { Platform } from 'react-native';

export function hayMapaNativo(so: string = Platform.OS, extra: Record<string, unknown> | undefined = Constants.expoConfig?.extra): boolean {
  if (so !== 'android') return true;
  return extra?.mapaAndroid === true;
}
