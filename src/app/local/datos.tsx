import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Boton } from '@/components/Boton';
import { Cargando } from '@/components/Cargando';
import { ElegirMapa } from '@/components/ElegirMapa';
import { EstadoVacio } from '@/components/EstadoVacio';
import { EMAIL_EQUIPO } from '@/lib/dominio';
import { obtenerMisLocales, type Local } from '@/lib/locales';
import { useCarga } from '@/lib/usePlanes';
import { espacio, fuentes, radio, texto } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

const SIN_LOCALES: Local[] = [];

// Datos del local (docs/panel-local.md, ronda 6): nombre, dirección, barrio y «Ver en el mapa».
// En un local verificado, el nombre y la dirección solo los cambia el equipo de Rotllo
// (regla locales_proteger_identidad de la base de datos).
export default function DatosDelLocalScreen() {
  const { local: localParam } = useLocalSearchParams<{ local?: string }>();
  const { t } = useTranslation();
  const s = useEstilos();
  const { datos: locales, cargando, error, recargar } = useCarga(obtenerMisLocales, SIN_LOCALES);
  const [enMapa, setEnMapa] = useState(false);

  if (cargando) {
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
  const local = locales.find((l) => l.id === localParam) ?? locales[0];
  if (!local) {
    return (
      <View style={s.pantalla}>
        <EstadoVacio titulo={t('local.tengo.titulo')} texto={t('local.tengo.texto')} />
      </View>
    );
  }
  const fijos = local.estado === 'verificado';

  return (
    <SafeAreaView style={s.pantalla} edges={['bottom']}>
      <ScrollView contentContainerStyle={s.cuerpo}>
        <Text style={s.titulo} accessibilityRole="header">
          {t('panel.datos')}
        </Text>
        <Dato etiqueta={t('panel.datosLocal.nombre')} valor={local.nombre} bloqueado={fijos} />
        <Dato etiqueta={t('panel.datosLocal.tipo')} valor={t(`local.tipo.${local.tipo}`)} />
        <Dato etiqueta={t('panel.datosLocal.direccion')} valor={local.direccion} bloqueado={fijos} />
        {fijos ? (
          <View style={s.explica}>
            <Text style={s.explicaTexto}>{t('panel.datosLocal.fijos')}</Text>
            <Text style={[s.explicaTexto, s.explicaFuerte]}>{t('panel.datosLocal.comoCambiar', { email: EMAIL_EQUIPO })}</Text>
          </View>
        ) : null}
        <View style={s.enMapa}>
          <Boton titulo={t('mapas.verEnMapa')} ayuda={t('plan.comoLlegarAyuda')} icono="navigate-outline" variante="superficie" compacto onPress={() => setEnMapa(true)} />
        </View>
        <Dato etiqueta={t('panel.datosLocal.barrio')} valor={local.barrio || t('panel.datosLocal.sinBarrio')} />
      </ScrollView>
      <ElegirMapa
        visible={enMapa}
        destino={{ lat: local.punto?.lat ?? NaN, lng: local.punto?.lng ?? NaN, direccion: local.direccion }}
        alCerrar={() => setEnMapa(false)}
      />
    </SafeAreaView>
  );
}

// Un dato en una caja como la de los campos. Con candado si no se puede cambiar.
function Dato({ etiqueta, valor, bloqueado }: { etiqueta: string; valor: string; bloqueado?: boolean }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const { c } = useTema();
  return (
    <View style={s.dato} accessible accessibilityLabel={`${etiqueta}: ${valor}${bloqueado ? `. ${t('panel.datosLocal.bloqueado')}` : ''}`}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <View style={s.caja}>
        <Text style={s.valor}>{valor}</Text>
        {bloqueado ? <Ionicons name="lock-closed-outline" size={20} color={c.textoTenue} /> : null}
      </View>
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  margen: { padding: espacio[4] },
  cuerpo: { paddingHorizontal: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[10], gap: espacio[5], width: '100%', maxWidth: 560, alignSelf: 'center' },
  titulo: { ...texto.titulo, color: c.texto },
  dato: { gap: espacio[2] },
  etiqueta: { ...texto.xs, fontFamily: fuentes.media, color: c.textoSuave },
  caja: { minHeight: 56, borderRadius: radio.m, backgroundColor: c.superficie, paddingHorizontal: espacio[4], flexDirection: 'row', alignItems: 'center', gap: espacio[3] },
  valor: { ...texto.m, color: c.texto, flex: 1, paddingVertical: espacio[3] },
  explica: { backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4], gap: espacio[2] },
  explicaTexto: { ...texto.s, color: c.textoSuave },
  explicaFuerte: { fontFamily: fuentes.media, color: c.texto },
  enMapa: { alignSelf: 'flex-start' },
}));
