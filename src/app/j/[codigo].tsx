import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Cargando } from '@/components/Cargando';
import { EstadoVacio } from '@/components/EstadoVacio';
import { PedirNombre } from '@/components/PedirNombre';
import { guardarDestino, olvidarDestino } from '@/lib/destino';
import { unirseAJam, verJamPublica, type ErrorJam, type JamPublica } from '@/lib/jam';
import { useMiNombre } from '@/lib/nombre';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { useCarga } from '@/lib/usePlanes';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

// Invitación a una jam: rotllo.app/j/<codigo> (docs/jam.md). Funciona también en la web.
// Sin sesión solo se ve el título, el plan y cuánta gente hay. Para votar hay que entrar, y
// al terminar se vuelve aquí. Con sesión, «Entrar en la jam» te une y te lleva dentro.
export default function InvitacionScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const { codigo: param } = useLocalSearchParams<{ codigo: string }>();
  const codigo = typeof param === 'string' ? param : '';
  const sesion = useSesion();
  const paso = siguientePaso(sesion);
  const nombre = useMiNombre();
  const cargar = useCallback(() => verJamPublica(codigo), [codigo]);
  // Se vuelve a pedir al cambiar la sesión: con sesión sabe si ya eres miembro.
  const userId = sesion.estado === 'con-sesion' ? sesion.userId : null;
  const { datos: jam, cargando, error, recargar } = useCarga<JamPublica | null>(cargar, null);
  useEffect(recargar, [userId, recargar]);

  const [uniendo, setUniendo] = useState(false);
  const [fallo, setFallo] = useState<ErrorJam | null>(null);

  // Si se llegó aquí después de entrar, ya no hace falta recordarlo.
  useEffect(() => {
    if (paso === 'listo') olvidarDestino();
  }, [paso]);

  const unirse = useCallback(async () => {
    setFallo(null);
    setUniendo(true);
    const r = await unirseAJam(codigo);
    setUniendo(false);
    if (r.ok) router.replace({ pathname: '/jam/[id]', params: { id: r.valor } });
    else setFallo(r.error);
  }, [codigo]);

  // Quien ya es miembro va directo dentro.
  useEffect(() => {
    if (!jam?.soyMiembro || paso !== 'listo') return;
    let vigente = true;
    unirseAJam(codigo).then((r) => {
      if (!vigente) return;
      if (r.ok) router.replace({ pathname: '/jam/[id]', params: { id: r.valor } });
      else setFallo(r.error);
    });
    return () => {
      vigente = false;
    };
  }, [jam?.soyMiembro, paso, codigo]);

  const entrar = () => {
    guardarDestino(`/j/${codigo}`);
    router.push(paso === 'fecha-nacimiento' ? '/entrar/edad' : '/entrar');
  };

  const noFunciona = !cargando && !error && jam === null;

  return (
    <ScrollView style={s.pantalla} contentContainerStyle={s.contenido}>
      <Stack.Screen options={{ title: t('jam.titulo') }} />
      {cargando || paso === 'esperar' ? (
        <Cargando etiqueta={t('comun.cargando')} soloFilas />
      ) : error ? (
        <EstadoVacio titulo={t('comun.error.titulo')} texto={t('jam.invitacion.error')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
      ) : noFunciona || fallo === 'enlace' ? (
        <EstadoVacio
          titulo={t('jam.invitacion.noFunciona')}
          texto={t('jam.invitacion.noFuncionaTexto')}
          boton={{ titulo: t('jam.invitacion.verPlanes'), onPress: () => router.replace('/') }}
        />
      ) : jam ? (
        <>
          <View style={s.cartel}>
            <Text style={s.rotulo}>{t('jam.invitacion.rotulo')}</Text>
            <Text style={s.titulo} accessibilityRole="header">
              {jam.titulo}
            </Text>
            {jam.planTitulo ? <Text style={s.dato}>{t('jam.conPlan', { titulo: jam.planTitulo })}</Text> : null}
            <Text style={s.dato}>{t('jam.deMax', { count: jam.miembros, max: jam.maxMiembros })}</Text>
          </View>

          {fallo ? (
            <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {fallo === 'expulsado' ? t('jam.invitacion.expulsado') : fallo === 'llena' ? t('jam.invitacion.llena') : t('jam.invitacion.error')}
            </Text>
          ) : null}

          {paso !== 'listo' ? (
            <View style={s.bloque}>
              <Boton titulo={t('jam.invitacion.entrarParaVotar')} onPress={entrar} />
              <Text style={s.ayuda}>{t('jam.invitacion.entrarAyuda')}</Text>
            </View>
          ) : nombre === 'cargando' ? null : nombre === null ? (
            <PedirNombre />
          ) : fallo === 'expulsado' || fallo === 'llena' ? null : (
            <Boton titulo={t('jam.invitacion.entrar')} cargando={uniendo} onPress={unirse} />
          )}
          {jam.planId ? (
            <Boton titulo={t('jam.verPlan')} variante="superficie" onPress={() => router.push({ pathname: '/p/[id]', params: { id: jam.planId as string } })} />
          ) : null}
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
  bloque: { gap: espacio[3] },
  ayuda: { ...texto.s, color: c.textoSuave, textAlign: 'center' },
  error: { ...texto.m, color: c.error },
}));
