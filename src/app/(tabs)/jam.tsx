import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Boton } from '@/components/Boton';
import { Cargando } from '@/components/Cargando';
import { EstadoVacio } from '@/components/EstadoVacio';
import { EtiquetaEstado } from '@/components/EtiquetaEstado';
import { obtenerMisJams, type ResumenJam } from '@/lib/jam';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { useCarga } from '@/lib/usePlanes';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

// Jam (docs/jam.md): tus jams y «Nueva jam». Hace falta cuenta.
export default function JamScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const sesion = useSesion();
  const paso = siguientePaso(sesion);

  return (
    <SafeAreaView style={s.pantalla} edges={['top']}>
      {paso === 'listo' && sesion.estado === 'con-sesion' ? (
        <MisJams yo={sesion.userId} />
      ) : (
        <View style={s.lista}>
          <Cabecera />
          {paso === 'esperar' ? (
            <Cargando etiqueta={t('comun.cargando')} soloFilas />
          ) : paso === 'fecha-nacimiento' ? (
            <View style={s.tarjeta}>
              <Text style={s.tarjetaTitulo} accessibilityRole="header">
                {t('jam.completar.titulo')}
              </Text>
              <Text style={s.tarjetaTexto}>{t('jam.completar.texto')}</Text>
              <Boton titulo={t('jam.completar.boton')} onPress={() => router.push('/entrar/edad')} />
            </View>
          ) : (
            <View style={s.tarjeta}>
              <Text style={s.tarjetaTitulo} accessibilityRole="header">
                {t('jam.entrar.titulo')}
              </Text>
              <Text style={s.tarjetaTexto}>{t('jam.entrar.texto')}</Text>
              <Boton titulo={t('jam.entrar.boton')} onPress={() => router.push('/entrar')} />
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

function Cabecera({ conBoton }: { conBoton?: boolean }) {
  const { t } = useTranslation();
  const s = useEstilos();
  return (
    <View style={s.cabecera}>
      <Text style={s.titulo} accessibilityRole="header">
        {t('jam.titulo')}
      </Text>
      <Text style={s.intro}>{t('jam.intro')}</Text>
      {conBoton ? <Boton titulo={t('jam.nueva')} icono="add" onPress={() => router.push('/jam/nueva')} /> : null}
    </View>
  );
}

function MisJams({ yo }: { yo: string }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const cargar = useCallback(() => obtenerMisJams(yo), [yo]);
  const { datos, cargando, error, recargar } = useCarga<ResumenJam[]>(cargar, []);
  // Al volver a la pestaña (por ejemplo, después de crear una jam), se recarga.
  useFocusEffect(recargar);

  return (
    <FlatList
      data={datos}
      keyExtractor={(jam) => jam.id}
      contentContainerStyle={s.lista}
      renderItem={({ item }) => <FilaJam jam={item} />}
      ListHeaderComponent={<Cabecera conBoton />}
      ListEmptyComponent={
        cargando ? (
          <Cargando etiqueta={t('comun.cargando')} soloFilas />
        ) : error ? (
          <EstadoVacio titulo={t('comun.error.titulo')} texto={t('jam.errorCargar')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
        ) : (
          <EstadoVacio titulo={t('jam.vacio.titulo')} texto={t('jam.vacio.texto')} />
        )
      }
    />
  );
}

function FilaJam({ jam }: { jam: ResumenJam }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const { c } = useTema();
  const personas = t('jam.personas', { count: jam.miembros });
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/jam/[id]', params: { id: jam.id } })}
      style={({ pressed }) => [s.fila, pressed && s.pulsado]}
      accessibilityRole="link"
      accessibilityLabel={[jam.titulo, jam.planTitulo ? t('jam.conPlan', { titulo: jam.planTitulo }) : null, personas, jam.estado === 'archivada' ? t('jam.archivada') : null]
        .filter(Boolean)
        .join(', ')}>
      <View style={s.filaTextos}>
        <Text style={s.filaTitulo} numberOfLines={2}>
          {jam.titulo}
        </Text>
        {jam.planTitulo ? (
          <Text style={s.filaDato} numberOfLines={1}>
            {t('jam.conPlan', { titulo: jam.planTitulo })}
          </Text>
        ) : null}
        <Text style={s.filaDato}>{personas}</Text>
        {jam.estado === 'archivada' ? <EtiquetaEstado texto={t('jam.archivada')} tono="neutro" /> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={c.textoTenue} />
    </Pressable>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  lista: { paddingHorizontal: espacio[4], paddingTop: espacio[4], paddingBottom: espacio[10], gap: espacio[4], width: '100%', maxWidth: 560, alignSelf: 'center' },
  cabecera: { gap: espacio[3], marginBottom: espacio[2] },
  titulo: { ...texto.titulo, color: c.texto },
  intro: { ...texto.m, color: c.textoSuave },
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[5], gap: espacio[3] },
  tarjetaTitulo: { ...texto.seccion, color: c.texto },
  tarjetaTexto: { ...texto.m, color: c.textoSuave, marginBottom: espacio[2] },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio[3], backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4] },
  pulsado: { opacity: 0.8 },
  filaTextos: { flex: 1, gap: espacio[1] },
  filaTitulo: { ...texto.l, color: c.texto },
  filaDato: { ...texto.s, color: c.textoSuave },
}));
