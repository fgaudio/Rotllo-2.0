import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Punto } from '@/lib/distancia';
import { estiloDelMapa } from '@/lib/estiloMapa';
import { limitesDeRuta, type Ruta } from '@/lib/ruta';
import { pop } from '@/theme/tokens';
import { useTema } from '@/theme/useTema';

// El mapa de la ruta: la línea desde donde estás hasta el plan, y los dos puntos.
// En la web se usa MapaRuta.web.tsx (sin mapa).
export function MapaRuta({ desde, hasta, ruta, etiqueta }: { desde: Punto | null; hasta: Punto; ruta: Ruta | null; etiqueta: string }) {
  const { modo } = useTema();
  const camara = useRef<CameraRef>(null);

  // Cuando llega la ruta (o tu posición), el mapa se ajusta para que se vea entera.
  useEffect(() => {
    if (!desde) return;
    camara.current?.fitBounds(limitesDeRuta(desde, hasta, ruta), { padding: { top: 60, right: 50, bottom: 60, left: 50 }, duration: 500 });
  }, [desde, hasta, ruta]);

  return (
    <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={etiqueta}>
      <Map style={StyleSheet.absoluteFill} mapStyle={estiloDelMapa(modo)} compass={false} logo={false} attribution>
        <Camera ref={camara} initialViewState={{ center: [hasta.lng, hasta.lat], zoom: 14.5 }} />
        {ruta ? (
          <GeoJSONSource id="ruta" data={ruta.geojson}>
            <Layer id="ruta-borde" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': pop.papel, 'line-width': 9 }} />
            <Layer
              id="ruta-linea"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{ 'line-color': pop.azul, 'line-width': 5, ...(ruta.isApproximated ? { 'line-dasharray': [1.5, 1.5] } : {}) }}
            />
          </GeoJSONSource>
        ) : null}
        {desde ? (
          <Marker id="desde" lngLat={[desde.lng, desde.lat]} anchor="center">
            <View style={estilos.yo} />
          </Marker>
        ) : null}
        <Marker id="hasta" lngLat={[hasta.lng, hasta.lat]} anchor="center">
          <View style={estilos.destino} />
        </Marker>
      </Map>
    </View>
  );
}

const estilos = StyleSheet.create({
  yo: { width: 20, height: 20, borderRadius: 10, backgroundColor: pop.azul, borderWidth: 3, borderColor: pop.papel },
  destino: { width: 28, height: 28, borderRadius: 14, backgroundColor: pop.rosa, borderWidth: 4, borderColor: pop.papel },
});
