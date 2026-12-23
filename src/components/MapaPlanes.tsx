import { Camera, GeoJSONSource, Layer, Map, UserLocation, type CameraRef, type PressEventWithFeatures } from '@maplibre/maplibre-react-native';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View, type NativeSyntheticEvent } from 'react-native';

import { agruparPorSitio, CENTRO_VALENCIA, estiloDelMapa, pasesDelSitio, ZOOM_BARRIO, ZOOM_CIUDAD, type Sitio } from '@/lib/estiloMapa';
import type { Plan } from '@/lib/tipos';
import { alternarCerca, puntoDe, type Ubicacion } from '@/lib/ubicacion';
import { espacio, fuentes, pop, radio } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

import { AvisoUbicacion } from './AvisoUbicacion';
import { Boton } from './Boton';
import { BotonRedondo } from './BotonRedondo';
import { FilaPlan } from './FilaPlan';

// Mapa de planes con MapLibre y los mapas de OpenFreeMap (docs/adr/007-maplibre-y-rutas.md).
// En la web se usa MapaPlanes.web.tsx (una lista).
//
//   · Una chincheta por local; al tocarla, abajo salen sus planes y «Cómo llegar». Con lector de
//     pantalla, la pestaña Mapa también tiene los planes en lista (Planes y Buscar).
//   · El botón de abajo a la derecha pone «Cerca de mí»: pide la ubicación (solo entonces), enseña
//     el punto de dónde está la persona y acerca el mapa a esa zona.
export function MapaPlanes({ planes, ubicacion }: { planes: Plan[]; ubicacion: Ubicacion }) {
  const { t } = useTranslation();
  const { modo } = useTema();
  const s = useEstilos();
  const camara = useRef<CameraRef>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const cerca = puntoDe(ubicacion);
  const lat = cerca?.lat ?? null;
  const lng = cerca?.lng ?? null;
  const sitios = agruparPorSitio(planes);
  const sitio = sitios.find((x) => x.clave === elegido) ?? null;

  const tocarChincheta = (e: NativeSyntheticEvent<PressEventWithFeatures>) => {
    e.stopPropagation(); // que el mapa no lo tome como un toque fuera (que cierra la tarjeta)
    const clave = e.nativeEvent.features[0]?.properties?.clave;
    if (typeof clave === 'string') setElegido(clave);
  };

  // Al saber dónde está la persona, el mapa se mueve hasta allí.
  useEffect(() => {
    if (lat === null || lng === null) return;
    camara.current?.flyTo({ center: [lng, lat], zoom: ZOOM_BARRIO, duration: 600 });
  }, [lat, lng]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Map style={StyleSheet.absoluteFill} mapStyle={estiloDelMapa(modo)} onPress={() => setElegido(null)} compass={false} logo={false} attribution>
        <Camera ref={camara} initialViewState={{ center: CENTRO_VALENCIA, zoom: ZOOM_CIUDAD }} />
        {cerca ? <UserLocation /> : null}
        {/* Las chinchetas son una capa del mapa: así es el mapa quien detecta el toque (en
            Android, las vistas dentro de un Marker no recibían los toques, 0.9.1). */}
        <GeoJSONSource id="sitios" data={capaDeSitios(sitios, elegido)} onPress={tocarChincheta} hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}>
          <Layer
            id="sitios-circulo"
            type="circle"
            paint={{
              'circle-radius': ['case', ['get', 'activa'], 17, 13],
              'circle-color': ['case', ['get', 'activa'], pop.azul, pop.rosa],
              'circle-stroke-width': 3,
              'circle-stroke-color': pop.papel,
            }}
          />
          <Layer id="sitios-punto" type="circle" paint={{ 'circle-radius': 4, 'circle-color': pop.papel }} />
        </GeoJSONSource>
      </Map>
      {ubicacion.estado === 'denegada' || ubicacion.estado === 'fallo' ? (
        <View style={s.aviso}>
          <AvisoUbicacion ubicacion={ubicacion} />
        </View>
      ) : null}
      <View style={[s.boton, sitio && s.botonConTarjeta]}>
        <BotonRedondo icono={cerca ? 'navigate' : 'navigate-outline'} etiqueta={t(cerca ? 'feed.filtro.cerca' : 'cerca.centrar')} onPress={alternarCerca} />
      </View>
      {sitio ? <TarjetaSitio sitio={sitio} desde={cerca} alCerrar={() => setElegido(null)} /> : null}
    </View>
  );
}

// Los sitios como puntos GeoJSON, con la clave para saber cuál se ha tocado.
function capaDeSitios(sitios: Sitio[], elegido: string | null): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: sitios.map((x) => ({
      type: 'Feature',
      id: x.clave,
      geometry: { type: 'Point', coordinates: [x.lng, x.lat] },
      properties: { clave: x.clave, activa: x.clave === elegido },
    })),
  };
}

function TarjetaSitio({ sitio, desde, alCerrar }: { sitio: Sitio; desde: { lat: number; lng: number } | null; alCerrar: () => void }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const primero = sitio.planes[0];
  return (
    <View style={s.tarjeta}>
      <View style={s.tarjetaCerrar}>
        <BotonRedondo icono="close" etiqueta={t('comun.cerrar')} variante="plano" onPress={alCerrar} />
      </View>
      <ScrollView style={s.tarjetaLista} contentContainerStyle={s.tarjetaListaDentro}>
        {pasesDelSitio(sitio.planes)
          .slice(0, 3)
          .map(({ plan, mas }) => (
            <View key={plan.id} style={s.pase}>
              <FilaPlan plan={plan} conDia desde={desde} />
              {mas > 0 ? <Text style={s.masFechas}>{t('mapa.masFechas', { count: mas })}</Text> : null}
            </View>
          ))}
      </ScrollView>
      <Boton
        titulo={t('plan.comoLlegar')}
        ayuda={t('plan.comoLlegarAyuda')}
        icono="navigate-outline"
        onPress={() => router.push({ pathname: '/ruta/[id]', params: { id: primero.id } })}
      />
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  aviso: { position: 'absolute', top: espacio[2], left: 0, right: 0 },
  boton: { position: 'absolute', right: espacio[4], bottom: espacio[6] },
  botonConTarjeta: { bottom: 330 },
  tarjeta: {
    position: 'absolute',
    left: espacio[3],
    right: espacio[3],
    bottom: espacio[3],
    maxHeight: 310,
    padding: espacio[4],
    gap: espacio[3],
    borderRadius: radio.l,
    backgroundColor: c.superficie,
  },
  tarjetaCerrar: { position: 'absolute', top: espacio[1], right: espacio[1], zIndex: 1 },
  tarjetaLista: { flexGrow: 0 },
  tarjetaListaDentro: { gap: espacio[3], paddingRight: 40 },
  pase: { gap: espacio[1] },
  masFechas: { fontFamily: fuentes.media, fontSize: 13, lineHeight: 17, color: c.textoSuave },
}));
