import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Plan } from '@/lib/tipos';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

import { BotonRedondo } from './BotonRedondo';
import { Chip } from './Chip';
import { FichaPlan } from './FichaPlan';
import { TarjetaDestacada } from './TarjetaDestacada';

type Props = {
  visible: boolean;
  alCerrar: () => void;
  plan: Plan; // el plan tal como está escrito en el formulario (planParaVistaPrevia)
  fechaProvisional: boolean;
  sinMapa: boolean;
};

type Forma = 'feed' | 'ficha';
const ANCHO_TARJETA = 560; // como la columna de la ficha en pantallas anchas

// La vista previa del panel del local (docs/panel-local.md, ronda 4): enseña el plan como lo verá
// la gente, en el feed y en su ficha, con lo que hay escrito y sin guardar nada. Va en un Modal
// encima del formulario, así que al cerrarla el formulario sigue igual (foto sin subir incluida).
export function VistaPreviaPlan(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.alCerrar} statusBarTranslucent>
      {/* En Android el Modal es una ventana aparte: necesita sus propios márgenes seguros. */}
      <SafeAreaProvider>
        <Contenido {...props} />
      </SafeAreaProvider>
    </Modal>
  );
}

function Contenido({ alCerrar, plan, fechaProvisional, sinMapa }: Props) {
  const { t } = useTranslation();
  const s = useEstilos();
  const margenes = useSafeAreaInsets();
  const [forma, setForma] = useState<Forma>('feed');
  const [aviso, setAviso] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Al cerrar la vista previa, que no quede un aviso pendiente.
  useEffect(() => () => clearTimeout(temporizador.current ?? undefined), []);

  // Lo que en la vista previa no hace nada (guardar, compartir, entradas...) avisa un momento.
  const noFunciona = () => {
    setAviso(true);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setAviso(false), 2000);
  };

  return (
    <View style={s.pantalla}>
      <View style={[s.cabecera, { paddingTop: margenes.top + espacio[1] }]}>
        <View style={s.fila}>
          <BotonRedondo icono="close" etiqueta={t('misPlanes.vistaPrevia.cerrar')} variante="plano" onPress={alCerrar} />
          <Text style={s.titulo} accessibilityRole="header" numberOfLines={1}>
            {t('misPlanes.vistaPrevia.titulo')}
          </Text>
        </View>
        <View style={s.chips}>
          <Chip etiqueta={t('misPlanes.vistaPrevia.enFeed')} activo={forma === 'feed'} onPress={() => setForma('feed')} />
          <Chip etiqueta={t('misPlanes.vistaPrevia.ficha')} activo={forma === 'ficha'} onPress={() => setForma('ficha')} />
        </View>
        {/* Cuelga justo debajo de la cabecera, por encima del plan. */}
        {aviso ? (
          <View style={s.aviso} pointerEvents="none" accessibilityLiveRegion="polite">
            <Text style={s.avisoTexto}>{t('misPlanes.vistaPrevia.noFunciona')}</Text>
          </View>
        ) : null}
      </View>

      {forma === 'feed' ? (
        <ScrollView contentContainerStyle={[s.feed, { paddingBottom: margenes.bottom + espacio[5] }]}>
          <View style={s.columna}>
            {fechaProvisional ? <Text style={s.nota}>{t('misPlanes.vistaPrevia.fechaDeMuestra')}</Text> : null}
            <TarjetaDestacada plan={plan} vistaPrevia={{ noFunciona }} />
          </View>
        </ScrollView>
      ) : (
        // La ficha deja hueco arriba para su barra; aquí ya lo ocupa la cabecera de la vista previa.
        <SafeAreaInsetsContext.Provider value={{ ...margenes, top: 0 }}>
          <View style={s.pantalla}>
            <FichaPlan plan={plan} vistaPrevia={{ noFunciona, fechaProvisional, sinMapa }} />
          </View>
        </SafeAreaInsetsContext.Provider>
      )}
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  cabecera: { paddingHorizontal: espacio[3], paddingBottom: espacio[3], gap: espacio[2], backgroundColor: c.fondo, zIndex: 1 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio[2] },
  titulo: { ...texto.seccion, color: c.texto, flex: 1 },
  chips: { flexDirection: 'row', gap: espacio[2], paddingHorizontal: espacio[1] },
  feed: { padding: espacio[4] },
  columna: { width: '100%', maxWidth: ANCHO_TARJETA, alignSelf: 'center', gap: espacio[3] },
  nota: { ...texto.s, color: c.textoSuave },
  aviso: {
    position: 'absolute',
    top: '100%',
    alignSelf: 'center',
    marginTop: espacio[2],
    paddingHorizontal: espacio[4],
    paddingVertical: espacio[2],
    borderRadius: radio.pildora,
    backgroundColor: c.texto,
  },
  avisoTexto: { ...texto.s, color: c.fondo },
}));
