import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Boton } from '@/components/Boton';
import { BotonRedondo } from '@/components/BotonRedondo';
import { Cargando } from '@/components/Cargando';
import { Chip } from '@/components/Chip';
import { ElegirMapa } from '@/components/ElegirMapa';
import { EstadoVacio } from '@/components/EstadoVacio';
import { volver } from '@/components/FichaPlan';
import { MapaRuta } from '@/components/MapaRuta';
import { distanciaRedonda, type Punto } from '@/lib/distancia';
import { duracionRuta, MODOS_RUTA, pedirRuta, type ErrorRuta, type ModoRuta, type ResultadoRuta, type Ruta } from '@/lib/ruta';
import { abrirAjustes, posicionParaRuta, sePuedenAbrirAjustes, type Ubicacion } from '@/lib/ubicacion';
import { usePlan } from '@/lib/usePlanes';
import { espacio, fuentes, radio, texto } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

type Estado =
  | { paso: 'buscandote' }
  | { paso: 'sin-ubicacion'; denegada: boolean }
  | { paso: 'calculando'; desde: Punto }
  | { paso: 'lista'; desde: Punto; ruta: Ruta }
  | { paso: 'fallo'; desde: Punto; error: ErrorRuta };

const ICONOS: Record<ModoRuta, 'walk' | 'bicycle' | 'car' | 'bus'> = { walk: 'walk', bicycle: 'bicycle', drive: 'car', transit: 'bus' };

// «Cómo llegar» (docs/adr/007-maplibre-y-rutas.md): la ruta desde donde estás hasta el plan, con el
// tiempo, la distancia y los pasos, y el botón para seguirla en Google Maps o Apple Maps.
// Tu posición se pide al abrir esta pantalla (porque has tocado «Cómo llegar»), se usa para
// calcular la ruta y no se guarda.
export default function RutaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const s = useEstilos();
  const margenes = useSafeAreaInsets();
  const { datos: plan, cargando, error, recargar } = usePlan(id);
  const [modo, setModo] = useState<ModoRuta>('walk');
  const [eligiendoMapa, setEligiendoMapa] = useState(false);
  const [intento, setIntento] = useState(0);
  // Dónde estás (null mientras se busca) y la última ruta pedida, con la clave de lo que se pidió.
  const [posicion, setPosicion] = useState<{ intento: number; u: Ubicacion } | null>(null);
  const [respuesta, setRespuesta] = useState<{ clave: string; r: ResultadoRuta } | null>(null);
  const hasta = plan ? { lat: plan.lat, lng: plan.lng } : null;
  const latDestino = hasta?.lat;
  const lngDestino = hasta?.lng;

  // 1. Dónde estás: una vez al abrir y otra cada vez que se toca «Probar otra vez».
  useEffect(() => {
    let vigente = true;
    posicionParaRuta().then((u) => {
      if (vigente) setPosicion({ intento, u });
    });
    return () => {
      vigente = false;
    };
  }, [intento]);
  const u = posicion?.intento === intento ? posicion.u : null;
  const desde = u?.estado === 'lista' ? u.punto : null;

  // 2. La ruta, cada vez que cambia el modo o tu posición.
  const latOrigen = desde?.lat;
  const lngOrigen = desde?.lng;
  const clave = `${latOrigen},${lngOrigen},${latDestino},${lngDestino},${modo}`;
  useEffect(() => {
    if (latOrigen === undefined || lngOrigen === undefined || latDestino === undefined || lngDestino === undefined) return;
    let vigente = true;
    pedirRuta({ lat: latOrigen, lng: lngOrigen }, { lat: latDestino, lng: lngDestino }, modo).then((r) => {
      if (vigente) setRespuesta({ clave, r });
    });
    return () => {
      vigente = false;
    };
  }, [clave, latOrigen, lngOrigen, latDestino, lngDestino, modo]);

  const r = respuesta?.clave === clave ? respuesta.r : null;
  const estado: Estado = !u
    ? { paso: 'buscandote' }
    : !desde
      ? { paso: 'sin-ubicacion', denegada: u.estado === 'denegada' }
      : !r
        ? { paso: 'calculando', desde }
        : r.ok
          ? { paso: 'lista', desde, ruta: r.ruta }
          : { paso: 'fallo', desde, error: r.error };

  if (cargando || error || !plan || !hasta) {
    return (
      <View style={[s.pantalla, { paddingTop: margenes.top + espacio[1] }]}>
        <View style={s.margen}>
          <BotonRedondo icono="chevron-back" etiqueta={t('comun.volver')} onPress={volver} />
        </View>
        {cargando ? (
          <View style={s.margen}>
            <Cargando etiqueta={t('comun.cargando')} />
          </View>
        ) : error ? (
          <EstadoVacio titulo={t('comun.error.titulo')} texto={t('comun.error.texto')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
        ) : (
          <EstadoVacio titulo={t('plan.noExiste.titulo')} texto={t('plan.noExiste.texto')} />
        )}
      </View>
    );
  }

  const ruta = estado.paso === 'lista' ? estado.ruta : null;
  return (
    <View style={s.pantalla}>
      <View style={s.mapa}>
        <MapaRuta desde={desde} hasta={hasta} ruta={ruta} etiqueta={t('ruta.mapa', { local: plan.local })} />
        <View style={[s.volver, { top: margenes.top + espacio[1] }]}>
          <BotonRedondo icono="chevron-back" etiqueta={t('comun.volver')} onPress={volver} />
        </View>
      </View>
      <ScrollView style={s.panel} contentContainerStyle={[s.panelDentro, { paddingBottom: margenes.bottom + espacio[4] }]}>
        <View style={s.cabecera}>
          <Text style={s.rotulo}>{t('ruta.rotulo')}</Text>
          <Text style={s.titulo} accessibilityRole="header" numberOfLines={2}>
            {plan.local}
          </Text>
          <Text style={s.direccion} numberOfLines={2}>
            {plan.direccion}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.modos}>
          {MODOS_RUTA.map((m) => (
            <Chip key={m} icono={ICONOS[m]} etiqueta={t(`ruta.modo.${m}`)} activo={m === modo} onPress={() => setModo(m)} />
          ))}
        </ScrollView>

        <Resumen estado={estado} alReintentar={() => setIntento((n) => n + 1)} />

        <Boton titulo={t('ruta.abrirFuera')} icono="open-outline" variante="superficie" onPress={() => setEligiendoMapa(true)} />
        {ruta && ruta.steps.length > 0 ? <Pasos ruta={ruta} /> : null}
      </ScrollView>
      <ElegirMapa visible={eligiendoMapa} destino={{ lat: plan.lat, lng: plan.lng, direccion: plan.direccion }} alCerrar={() => setEligiendoMapa(false)} />
    </View>
  );
}

function Resumen({ estado, alReintentar }: { estado: Estado; alReintentar: () => void }) {
  const { t, i18n } = useTranslation();
  const s = useEstilos();
  if (estado.paso === 'buscandote') return <Cargando etiqueta={t('ruta.buscandote')} soloFilas />;
  if (estado.paso === 'calculando') return <Cargando etiqueta={t('ruta.calculando')} soloFilas />;
  if (estado.paso === 'sin-ubicacion') {
    return (
      <View style={s.aviso} accessibilityRole="alert">
        <Text style={s.avisoTitulo}>{t(estado.denegada ? 'cerca.denegada.titulo' : 'cerca.fallo.titulo')}</Text>
        <Text style={s.avisoTexto}>{t('ruta.sinUbicacion')}</Text>
        <View style={s.avisoBotones}>
          {estado.denegada && sePuedenAbrirAjustes ? <Boton titulo={t('cerca.denegada.ajustes')} variante="linea" compacto onPress={abrirAjustes} /> : null}
          <Boton titulo={t('cerca.reintentar')} variante="linea" compacto onPress={alReintentar} />
        </View>
      </View>
    );
  }
  if (estado.paso === 'fallo') {
    return (
      <View style={s.aviso} accessibilityRole="alert">
        <Text style={s.avisoTexto}>{t(`ruta.error.${estado.error}`)}</Text>
        {estado.error === 'red' || estado.error === 'limite' ? <Boton titulo={t('cerca.reintentar')} variante="linea" compacto onPress={alReintentar} /> : null}
      </View>
    );
  }
  const { horas, minutos } = duracionRuta(estado.ruta.durationSeconds);
  const tiempo = horas > 0 ? t('ruta.horas', { horas, minutos: String(minutos).padStart(2, '0') }) : t('ruta.minutos', { minutos });
  const { unidad, valor } = distanciaRedonda(estado.ruta.distanceMeters);
  const distancia = `${new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(valor)} ${unidad}`;
  return (
    <View style={s.resumen} accessibilityLiveRegion="polite">
      <Text style={s.tiempo}>{tiempo}</Text>
      <Text style={s.distancia}>{distancia}</Text>
      {estado.ruta.isApproximated ? <Text style={s.nota}>{t('ruta.aproximada')}</Text> : null}
    </View>
  );
}

function Pasos({ ruta }: { ruta: Ruta }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const { c } = useTema();
  return (
    <View style={s.pasos}>
      <Text style={s.rotulo}>{t('ruta.pasos')}</Text>
      {ruta.steps.slice(0, 30).map((paso, i) => (
        <View key={i} style={s.paso}>
          <Ionicons name={i === ruta.steps.length - 1 ? 'flag' : 'arrow-forward'} size={16} color={c.textoSuave} />
          <Text style={s.pasoTexto}>{paso.instruction}</Text>
        </View>
      ))}
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  margen: { paddingHorizontal: espacio[4] },
  mapa: { height: '48%', backgroundColor: c.superficie2 },
  volver: { position: 'absolute', left: espacio[4] },
  panel: { flex: 1 },
  panelDentro: { padding: espacio[4], gap: espacio[4] },
  cabecera: { gap: espacio[1] },
  rotulo: { ...texto.rotulo, color: c.textoSuave },
  titulo: { ...texto.seccion, color: c.texto },
  direccion: { ...texto.s, color: c.textoSuave },
  modos: { gap: espacio[2] },
  resumen: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: espacio[3] },
  tiempo: { ...texto.seccion, color: c.texto },
  distancia: { ...texto.m, color: c.textoSuave },
  nota: { ...texto.xs, color: c.textoSuave, width: '100%' },
  aviso: { gap: espacio[2], padding: espacio[4], borderRadius: radio.m, backgroundColor: c.superficie },
  avisoTitulo: { fontFamily: fuentes.negrita, fontSize: 16, color: c.texto },
  avisoTexto: { ...texto.s, color: c.textoSuave },
  avisoBotones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio[2] },
  pasos: { gap: espacio[3] },
  paso: { flexDirection: 'row', gap: espacio[3], alignItems: 'flex-start' },
  pasoTexto: { ...texto.s, color: c.texto, flex: 1 },
}));
