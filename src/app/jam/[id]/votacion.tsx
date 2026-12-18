import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { BotonRedondo } from '@/components/BotonRedondo';
import { CampoTexto } from '@/components/CampoTexto';
import { Chip } from '@/components/Chip';
import { crearVotacion, MAX_OPCION, MAX_OPCIONES, MAX_PREGUNTA, obtenerJam, validarVotacion, type Jam, type OpcionNueva } from '@/lib/jam';
import { useCarga } from '@/lib/usePlanes';
import { usePlanesGuardados } from '@/lib/usePlanesGuardados';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

const CIERRES = [
  { clave: 'sinCierre', horas: null },
  { clave: 'h1', horas: 1 },
  { clave: 'h3', horas: 3 },
  { clave: 'd1', horas: 24 },
  { clave: 'd3', horas: 72 },
] as const;
type Cierre = (typeof CIERRES)[number]['clave'];

// Nueva votación de una jam: pregunta, de 2 a 6 opciones (texto o un plan) y cuándo se cierra.
export default function NuevaVotacionScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const { id: param } = useLocalSearchParams<{ id: string }>();
  const id = typeof param === 'string' ? param : '';
  const cargarJam = useCallback(() => obtenerJam(id), [id]);
  const { datos: jam } = useCarga<Jam | null>(cargarJam, null);
  const { planes: guardados } = usePlanesGuardados();

  const [pregunta, setPregunta] = useState('');
  const [opciones, setOpciones] = useState<OpcionNueva[]>([
    { tipo: 'texto', texto: '' },
    { tipo: 'texto', texto: '' },
  ]);
  const [cierre, setCierre] = useState<Cierre>('sinCierre');
  const [eligiendoPlan, setEligiendoPlan] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  // Los planes que se pueden votar: el de la jam y tus guardados (sin repetir).
  const planes = [...(jam?.planId && jam.planTitulo ? [{ id: jam.planId, titulo: jam.planTitulo }] : []), ...guardados.map((p) => ({ id: p.id, titulo: p.titulo }))].filter(
    (p, i, todos) => todos.findIndex((otro) => otro.id === p.id) === i && !opciones.some((o) => o.tipo === 'plan' && o.planId === p.id),
  );
  const caben = opciones.length < MAX_OPCIONES;

  const cambiarTexto = (i: number, valor: string) => setOpciones((antes) => antes.map((o, j) => (j === i ? { tipo: 'texto', texto: valor } : o)));
  const quitar = (i: number) => setOpciones((antes) => antes.filter((_, j) => j !== i));
  const anadirPlan = (plan: { id: string; titulo: string }) => {
    // Si hay una opción de texto vacía, el plan ocupa su sitio.
    setOpciones((antes) => {
      const vacia = antes.findIndex((o) => o.tipo === 'texto' && !o.texto.trim());
      const nueva: OpcionNueva = { tipo: 'plan', planId: plan.id, titulo: plan.titulo };
      return vacia >= 0 ? antes.map((o, j) => (j === vacia ? nueva : o)) : [...antes, nueva];
    });
    setEligiendoPlan(false);
  };

  const crear = async () => {
    const horas = CIERRES.find((c) => c.clave === cierre)?.horas ?? null;
    const cierraEn = horas === null ? null : new Date(Date.now() + horas * 3600 * 1000);
    const fallo = validarVotacion(pregunta, opciones, cierraEn);
    if (fallo) return setError(t(`jam.nuevaVotacion.errores.${fallo}`));
    setError(null);
    setCreando(true);
    const r = await crearVotacion(id, pregunta, opciones, cierraEn);
    setCreando(false);
    if (!r.ok) return setError(t('jam.nuevaVotacion.error'));
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/jam/[id]', params: { id } });
  };

  return (
    <KeyboardAvoidingView style={s.pantalla} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: t('jam.nuevaVotacion.titulo') }} />
      <ScrollView contentContainerStyle={s.contenido} keyboardShouldPersistTaps="handled">
        <Text style={s.titulo} accessibilityRole="header">
          {t('jam.nuevaVotacion.titulo')}
        </Text>
        <CampoTexto
          etiqueta={t('jam.nuevaVotacion.pregunta')}
          valor={pregunta}
          onCambio={setPregunta}
          placeholder={t('jam.nuevaVotacion.placeholder')}
          maxLength={MAX_PREGUNTA}
        />

        <View style={s.bloque}>
          <Text style={s.rotulo}>{t('jam.nuevaVotacion.opciones')}</Text>
          {opciones.map((o, i) => (
            <View key={i} style={s.opcion}>
              <View style={s.opcionCampo}>
                {o.tipo === 'texto' ? (
                  <CampoTexto etiqueta={t('jam.nuevaVotacion.opcion', { n: i + 1 })} valor={o.texto} onCambio={(v) => cambiarTexto(i, v)} maxLength={MAX_OPCION} />
                ) : (
                  <View style={s.opcionPlan}>
                    <Text style={s.etiqueta}>{t('jam.nuevaVotacion.opcion', { n: i + 1 })}</Text>
                    <Text style={s.planTitulo} numberOfLines={2}>
                      {o.titulo}
                    </Text>
                  </View>
                )}
              </View>
              {opciones.length > 2 ? <BotonRedondo icono="close" etiqueta={t('jam.nuevaVotacion.quitar', { n: i + 1 })} onPress={() => quitar(i)} /> : null}
            </View>
          ))}
          {caben ? (
            <View style={s.botones}>
              <Boton titulo={t('jam.nuevaVotacion.anadir')} icono="add" variante="superficie" compacto onPress={() => setOpciones((antes) => [...antes, { tipo: 'texto', texto: '' }])} />
              <Boton titulo={t('jam.nuevaVotacion.anadirPlan')} icono="sparkles-outline" variante="superficie" compacto onPress={() => setEligiendoPlan((v) => !v)} />
            </View>
          ) : null}
          {eligiendoPlan && caben ? (
            <View style={s.elegir}>
              <Text style={s.rotulo}>{t('jam.nuevaVotacion.elegirPlan')}</Text>
              {planes.length === 0 ? (
                <Text style={s.texto}>{t('jam.nuevaVotacion.sinPlanes')}</Text>
              ) : (
                <View style={s.chips}>
                  {planes.map((p) => (
                    <Chip key={p.id} etiqueta={p.titulo} activo={false} icono="add" onPress={() => anadirPlan(p)} />
                  ))}
                </View>
              )}
            </View>
          ) : null}
        </View>

        <View style={s.bloque}>
          <Text style={s.rotulo}>{t('jam.nuevaVotacion.cierre')}</Text>
          <View style={s.chips}>
            {CIERRES.map((c) => (
              <Chip key={c.clave} etiqueta={t(`jam.nuevaVotacion.${c.clave}`)} activo={cierre === c.clave} onPress={() => setCierre(c.clave)} />
            ))}
          </View>
        </View>

        {error ? (
          <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Boton titulo={t('jam.nuevaVotacion.crear')} cargando={creando} onPress={crear} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  contenido: { paddingHorizontal: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[10], gap: espacio[6], width: '100%', maxWidth: 560, alignSelf: 'center' },
  titulo: { ...texto.titulo, color: c.texto },
  bloque: { gap: espacio[3] },
  rotulo: { ...texto.rotulo, color: c.textoSuave },
  texto: { ...texto.m, color: c.textoSuave },
  opcion: { flexDirection: 'row', alignItems: 'flex-end', gap: espacio[2] },
  opcionCampo: { flex: 1 },
  opcionPlan: { gap: espacio[2], backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4] },
  etiqueta: { ...texto.xs, color: c.textoSuave },
  planTitulo: { ...texto.m, color: c.texto },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio[2] },
  elegir: { gap: espacio[3], backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio[2] },
  error: { ...texto.m, color: c.error },
}));
