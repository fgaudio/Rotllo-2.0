import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BotonRedondo } from '@/components/BotonRedondo';
import { Cargando } from '@/components/Cargando';
import { Chip } from '@/components/Chip';
import { EstadoVacio } from '@/components/EstadoVacio';
import { EtiquetaEstado } from '@/components/EtiquetaEstado';
import { PlanesDelLocal } from '@/components/PlanesDelLocal';
import { QrDelLocal } from '@/components/QrDelLocal';
import { obtenerMisLocales, type EstadoLocal, type Local } from '@/lib/locales';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { useCarga } from '@/lib/usePlanes';
import { espacio, pop, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

const SIN_LOCALES: Local[] = [];
const TONO_ESTADO: Record<EstadoLocal, 'bien' | 'espera' | 'mal'> = { verificado: 'bien', pendiente: 'espera', rechazado: 'mal', suspendido: 'mal' };

// Mi local (docs/panel-local.md, ronda 6): el nombre, el estado si aún no está verificado y sus
// planes. La dirección y el mapa están en «Datos del local» (botón de arriba a la derecha).
export default function MiLocalScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const paso = siguientePaso(useSesion());
  const { datos: locales, cargando, error, recargar } = useCarga(obtenerMisLocales, SIN_LOCALES);
  const [elegido, setElegido] = useState<string | null>(null); // quien tiene varios locales elige cuál ver
  // Cada vez que se vuelve a esta pantalla (por ejemplo, tras guardar un plan) se recarga la lista.
  const [version, setVersion] = useState(0);
  useFocusEffect(useCallback(() => setVersion((n) => n + 1), []));

  if (paso === 'entrar' || paso === 'fecha-nacimiento') return <Redirect href="/local/nuevo" />;

  if (cargando || paso === 'esperar') {
    return (
      <View style={[s.pantalla, s.margen]}>
        <Cargando etiqueta={t('comun.cargando')} soloFilas />
      </View>
    );
  }
  if (error) {
    return (
      <View style={s.pantalla}>
        <EstadoVacio titulo={t('comun.error.titulo')} texto={t('local.alta.errores.red')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
      </View>
    );
  }
  const local = locales.find((l) => l.id === elegido) ?? locales[0];
  if (!local) {
    return (
      <View style={s.pantalla}>
        <EstadoVacio titulo={t('local.tengo.titulo')} texto={t('local.tengo.texto')} boton={{ titulo: t('local.tengo.boton'), onPress: () => router.replace('/local/nuevo') }} />
      </View>
    );
  }
  const verificado = local.estado === 'verificado';

  return (
    <SafeAreaView style={s.pantalla} edges={['bottom']}>
      <ScrollView contentContainerStyle={s.cuerpo}>
        {locales.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.locales} accessibilityLabel={t('panel.elegirLocal')}>
            {locales.map((l) => (
              <Chip key={l.id} etiqueta={l.nombre} activo={l.id === local.id} onPress={() => setElegido(l.id)} />
            ))}
          </ScrollView>
        ) : null}

        <View style={s.cabecera}>
          <View style={s.nombreYAjustes}>
            <View style={s.textos}>
              <Text style={s.rotulo}>{t('local.miLocal')}</Text>
              <View style={s.nombreFila}>
                <Text style={s.titulo} accessibilityRole="header">
                  {local.nombre}
                </Text>
                {verificado ? (
                  <View style={s.tilde} accessible accessibilityRole="image" accessibilityLabel={t('panel.verificado')}>
                    <Ionicons name="checkmark" size={17} color={pop.tinta} />
                  </View>
                ) : null}
              </View>
            </View>
            <BotonRedondo icono="options-outline" etiqueta={t('panel.datos')} onPress={() => router.push({ pathname: '/local/datos', params: { local: local.id } })} />
          </View>

          {/* La tarjeta grande de estado, solo mientras el local no está verificado. */}
          {!verificado ? (
            <View style={s.tarjeta}>
              <EtiquetaEstado texto={t(`local.estado.${local.estado}`)} tono={TONO_ESTADO[local.estado]} />
              <Text style={s.texto}>{t(`local.estadoTexto.${local.estado}`)}</Text>
              {local.estado === 'rechazado' && local.motivoRechazo ? <Text style={s.texto}>{t('local.motivo', { motivo: local.motivoRechazo })}</Text> : null}
            </View>
          ) : null}
        </View>

        {local.estado === 'pendiente' || verificado ? <PlanesDelLocal key={local.id} localId={local.id} estado={local.estado} version={version} /> : null}

        {verificado && local.rol !== 'portero' ? <QrDelLocal key={`qr-${local.id}`} localId={local.id} nombre={local.nombre} propietario={local.rol === 'propietario'} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  margen: { padding: espacio[4] },
  cuerpo: { paddingHorizontal: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[10], width: '100%', maxWidth: 560, alignSelf: 'center' },
  locales: { gap: espacio[2], paddingBottom: espacio[4] },
  cabecera: { gap: espacio[4] },
  nombreYAjustes: { flexDirection: 'row', alignItems: 'flex-start', gap: espacio[3] },
  textos: { flex: 1, gap: espacio[1] },
  rotulo: { ...texto.rotulo, color: c.rotulo },
  nombreFila: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espacio[2] },
  titulo: { ...texto.titulo, color: c.texto, flexShrink: 1 },
  // El tilde: círculo turquesa con la marca en tinta (7:1 de contraste con el círculo).
  tilde: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.gratis, alignItems: 'center', justifyContent: 'center' },
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[5], gap: espacio[3] },
  texto: { ...texto.m, color: c.texto },
}));
