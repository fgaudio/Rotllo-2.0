import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { CampoTexto } from '@/components/CampoTexto';
import { Cargando } from '@/components/Cargando';
import { PedirNombre } from '@/components/PedirNombre';
import { crearJam, MAX_TITULO_JAM } from '@/lib/jam';
import { useMiNombre } from '@/lib/nombre';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { usePlan } from '@/lib/usePlanes';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

// Nueva jam (docs/jam.md). Desde la pestaña Jam o desde «Montar jam» en un plan (?plan=<id>).
export default function NuevaJamScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const { plan: planParam } = useLocalSearchParams<{ plan?: string }>();
  const paso = siguientePaso(useSesion());
  const nombre = useMiNombre();

  return (
    <KeyboardAvoidingView style={s.pantalla} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: t('jam.crear.titulo') }} />
      <ScrollView contentContainerStyle={s.contenido} keyboardShouldPersistTaps="handled">
        <Text style={s.titulo} accessibilityRole="header">
          {t('jam.crear.titulo')}
        </Text>
        {paso === 'esperar' || (paso === 'listo' && nombre === 'cargando') ? (
          <Cargando etiqueta={t('comun.cargando')} soloFilas />
        ) : paso !== 'listo' ? (
          <View style={s.tarjeta}>
            <Text style={s.texto}>{t('jam.entrar.texto')}</Text>
            <Boton titulo={t('jam.entrar.boton')} onPress={() => router.push(paso === 'fecha-nacimiento' ? '/entrar/edad' : '/entrar')} />
          </View>
        ) : nombre === null ? (
          <PedirNombre />
        ) : (
          <Formulario planId={typeof planParam === 'string' && planParam ? planParam : null} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Formulario({ planId: planInicial }: { planId: string | null }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const [planId, setPlanId] = useState(planInicial);
  const { datos: plan } = usePlan(planInicial ?? '');
  const [titulo, setTitulo] = useState<string | null>(null); // null = aún sin tocar: se usa el del plan
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const valor = titulo ?? (planId && plan ? plan.titulo.slice(0, MAX_TITULO_JAM) : '');

  const crear = async () => {
    if (!valor.trim()) return setError(t('jam.crear.falta'));
    setError(null);
    setCreando(true);
    const r = await crearJam(valor, planId && plan ? planId : null);
    setCreando(false);
    if (!r.ok) return setError(r.error === 'demasiadas' ? t('jam.crear.demasiadas') : t('jam.crear.error'));
    router.replace({ pathname: '/jam/[id]', params: { id: r.valor } });
  };

  return (
    <View style={s.formulario}>
      <CampoTexto
        etiqueta={t('jam.crear.nombre')}
        valor={valor}
        onCambio={setTitulo}
        placeholder={t('jam.crear.placeholder')}
        maxLength={MAX_TITULO_JAM}
        error={error}
        returnKeyType="done"
        onSubmitEditing={crear}
      />
      {planId && plan ? (
        <View style={s.tarjeta}>
          <Text style={s.rotulo}>{t('jam.crear.conPlan')}</Text>
          <Text style={s.planTitulo}>{plan.titulo}</Text>
          <Boton titulo={t('jam.crear.quitarPlan')} variante="texto" compacto onPress={() => setPlanId(null)} />
        </View>
      ) : null}
      <Boton titulo={t('jam.crear.boton')} cargando={creando} onPress={crear} />
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  contenido: { paddingHorizontal: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[10], gap: espacio[5], width: '100%', maxWidth: 560, alignSelf: 'center' },
  titulo: { ...texto.titulo, color: c.texto },
  formulario: { gap: espacio[5] },
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4], gap: espacio[2] },
  rotulo: { ...texto.rotulo, color: c.textoSuave },
  planTitulo: { ...texto.l, color: c.texto },
  texto: { ...texto.m, color: c.textoSuave },
}));
