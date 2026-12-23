import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import { StyleSheet, View } from 'react-native';

import { estiloDelMapa, ZOOM_BARRIO } from '@/lib/estiloMapa';
import { pop, radio } from '@/theme/tokens';
import { useTema } from '@/theme/useTema';

// Mapa pequeño y quieto de la ficha: solo enseña dónde cae el sitio. Para la ruta está "Cómo llegar".
// En la web se usa MapaMini.web.tsx (no dibuja nada).
export function MapaMini({ lat, lng, etiqueta }: { lat: number; lng: number; etiqueta: string }) {
  const { modo } = useTema();
  return (
    <View style={estilos.caja} accessible accessibilityRole="image" accessibilityLabel={etiqueta} pointerEvents="none">
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={estiloDelMapa(modo)}
        dragPan={false}
        touchZoom={false}
        doubleTapZoom={false}
        doubleTapHoldZoom={false}
        touchRotate={false}
        touchPitch={false}
        compass={false}
        logo={false}
        attribution={false}>
        <Camera initialViewState={{ center: [lng, lat], zoom: ZOOM_BARRIO + 1 }} />
        <Marker id="sitio" lngLat={[lng, lat]} anchor="center">
          <View style={estilos.punto} />
        </Marker>
      </Map>
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: { height: 150, borderRadius: radio.m, overflow: 'hidden' },
  punto: { width: 22, height: 22, borderRadius: 11, backgroundColor: pop.rosa, borderWidth: 3, borderColor: pop.papel },
});
