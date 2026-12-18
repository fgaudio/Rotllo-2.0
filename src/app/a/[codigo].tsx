import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Cargando } from '@/components/Cargando';
import { EstadoVacio } from '@/components/EstadoVacio';
import { PedirNombre } from '@/components/PedirNombre';
import { pedirAmistadPorEnlace, verEnlaceAmistad, type EnlaceAmistad, type ErrorAmigos } from '@/lib/amigos';
import { guardarDestino, olvidarDestino } from '@/lib/destino';
import { useMiNombre } from '@/lib/nombre';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { useCarga } from '@/lib/usePlanes';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

// El enlace de amistad de alguien: rotllo.app/a/<codigo> (docs/amigos.md). Funciona en la web.
// Solo enseña su nombre. «Enviar solicitud» se la manda, y esa persona tiene que aceptarla.
// Sin sesión hay que entrar, y al terminar se vuelve aquí.
export default function EnlaceAmistadScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const { codigo: param } = useLocalSearchParams<{ codigo: string }>();
  const codigo = typeof param === 'string' ? param : '';
  const sesion = useSesion();
  const paso = siguientePaso(sesion);
  const nombre = useMiNombre();
  const userId = sesion.estado === 'con-sesion' ? sesion.userId : null;
  const cargar = useCallback(() => verEnlaceAmistad(codigo), [codigo]);
  const { datos: enlace, cargando, error, recargar } = useCarga<EnlaceAmistad | null>(cargar, null);
  // Con sesión, el enlace sabe si ya sois amigos o si ya hay una solicitud.
  useEffect(recargar, [userId, recargar]);

  const [pidiendo, setPidiendo] = useState(false);
  const [fallo, setFallo] = useState<ErrorAmigos | null>(null);
  const [hecho, setHecho] = useState<'pendiente' | 'aceptada' | null>(null);

  useEffect(() => {
    if (paso === 'listo') olvidarDestino();
  }, [paso]);

  const pedir = async () => {
    setFallo(null);
    setPidiendo(true);
    const r = await pedirAmistadPorEnlace(codigo);
    setPidiendo(false);
    if (r.ok) setHecho(r.valor);
    else setFallo(r.error);
  };

  const entrar = () => {
    guardarDestino(`/a/${codigo}`);
    router.push(paso === 'fecha-nacimiento' ? '/entrar/edad' : '/entrar');
  };

  const estado = hecho ?? enlace?.estado ?? null;
  const noFunciona = (!cargando && !error && enlace === null) || fallo === 'enlace';

  return (
    <ScrollView style={s.pantalla} contentContainerStyle={s.contenido}>
      <Stack.Screen options={{ title: t('amigos.titulo') }} />
      {cargando || paso === 'esperar' ? (
        <Cargando etiqueta={t('comun.cargando')} soloFilas />
      ) : error ? (
        <EstadoVacio titulo={t('comun.error.titulo')} texto={t('amigos.errores.red')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
      ) : noFunciona ? (
        <EstadoVacio
          titulo={t('amigos.enlace.noFunciona')}
          texto={t('amigos.enlace.noFuncionaTexto')}
          boton={{ titulo: t('amigos.enlace.verPlanes'), onPress: () => router.replace('/') }}
        />
      ) : enlace ? (
        <>
          <View style={s.cartel}>
            <Text style={s.rotulo}>{t('amigos.enlace.rotulo')}</Text>
            <Text style={s.titulo} accessibilityRole="header">
              {enlace.nombre}
            </Text>
            {enlace.usuario ? <Text style={s.dato}>@{enlace.usuario}</Text> : null}
          </View>

          {fallo ? (
            <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {fallo === 'la-bloqueaste' ? t('amigos.errores.laBloqueaste') : fallo === 'demasiadas' ? t('amigos.errores.demasiadas') : t('amigos.errores.red')}
            </Text>
          ) : null}

          {paso !== 'listo' ? (
            <View style={s.bloque}>
              <Boton titulo={t('amigos.enlace.entrar')} onPress={entrar} />
              <Text style={s.ayuda}>{t('amigos.enlace.entrarAyuda')}</Text>
            </View>
          ) : enlace.esYo ? (
            <Text style={s.texto}>{t('amigos.enlace.esTuyo')}</Text>
          ) : nombre === 'cargando' ? null : nombre === null ? (
            <PedirNombre />
          ) : estado ? (
            <Text style={s.texto} accessibilityLiveRegion="polite">
              {t(estado === 'aceptada' ? 'amigos.enlace.aceptada' : estado === 'recibida' ? 'amigos.enlace.recibida' : 'amigos.enlace.enviada')}
            </Text>
          ) : (
            <Boton titulo={t('amigos.enlace.pedir')} icono="person-add-outline" cargando={pidiendo} onPress={pedir} />
          )}

          {paso === 'listo' ? <Boton titulo={t('amigos.enlace.verAmigos')} variante="superficie" onPress={() => router.push('/amigos')} /> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  contenido: { paddingHorizontal: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[10], gap: espacio[5], width: '100%', maxWidth: 560, alignSelf: 'center' },
  cartel: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[6], gap: espacio[2] },
  rotulo: { ...texto.rotulo, color: c.rotulo },
  titulo: { ...texto.titulo, color: c.texto },
  dato: { ...texto.m, color: c.textoSuave },
  texto: { ...texto.m, color: c.texto },
  bloque: { gap: espacio[3] },
  ayuda: { ...texto.s, color: c.textoSuave, textAlign: 'center' },
  error: { ...texto.m, color: c.error },
}));
