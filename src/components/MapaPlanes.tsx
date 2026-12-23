import { Camera, Map, Marker, UserLocation, type CameraRef } from '@maplibre/maplibre-react-native';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { agruparPorSitio, CENTRO_VALENCIA, estiloDelMapa, ZOOM_BARRIO, ZOOM_CIUDAD, type Sitio } from '@/lib/estiloMapa';
import type { Plan } from '@/lib/tipos';
import { alternarCerca, puntoDe, type Ubicacion } from '@/lib/ubicacion';
import { espacio, pop, radio } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

import { AvisoUbicacion } from './AvisoUbicacion';
import { Boton } from './Boton';
import { BotonRedondo } from './BotonRedondo';
import { FilaPlan } from './FilaPlan';

// Mapa de planes con MapLibre y los mapas de OpenFreeMap (docs/adr/007-maplibre-y-rutas.md).
// En la web se usa MapaPlanes.web.tsx (una lista).
//
//   · Una chincheta por local; al tocarla, abajo salen sus planes y «Cómo llegar».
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
        {sitios.map((x) => (
          <Marker key={x.clave} id={x.clave} lngLat={[x.lng, x.lat]} anchor="bottom" onPress={() => setElegido(x.clave)}>
            <Chincheta sitio={x} activa={x.clave === elegido} alTocar={() => setElegido(x.clave)} />
          </Marker>
        ))}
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

// La chincheta: un punto rosa (azul si está elegida).
// El toque se recoge aquí y también en el Marker: según el móvil, llega a uno o a otro.
function Chincheta({ sitio, activa, alTocar }: { sitio: Sitio; activa: boolean; alTocar: () => void }) {
  const s = useEstilos();
  const { t } = useTranslation();
  const primero = sitio.planes[0];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('mapa.chincheta', { local: primero.local, count: sitio.planes.length })} hitSlop={10} onPress={alTocar}>
      <View style={[s.chincheta, activa && s.chinchetaActiva]}>
        <View style={s.chinchetaPunto} />
      </View>
    </Pressable>
  );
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
        {sitio.planes.slice(0, 3).map((plan) => (
          <FilaPlan key={plan.id} plan={plan} conDia desde={desde} />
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
  chincheta: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: pop.rosa,
    borderWidth: 3,
    borderColor: pop.papel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chinchetaActiva: { width: 38, height: 38, borderRadius: 19, backgroundColor: pop.azul },
  chinchetaPunto: { width: 8, height: 8, borderRadius: 4, backgroundColor: pop.papel },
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
}));
