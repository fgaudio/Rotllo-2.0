import { CameraView, useCameraPermissions } from 'expo-camera';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Cargando } from '@/components/Cargando';
import { HacerCheckin } from '@/components/HacerCheckin';
import { codigoDeQr } from '@/lib/checkin';
import { abrirAjustes, sePuedenAbrirAjustes } from '@/lib/ubicacion';
import { espacio, pop, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

// Escanear el QR de un local para hacer check-in (docs/checkin.md). La cámara solo se usa para
// leer el código: no se hace ni se guarda ninguna foto.
export default function EscanearScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const [permiso, pedirPermiso] = useCameraPermissions();
  const [codigo, setCodigo] = useState<string | null>(null);
  const [noVale, setNoVale] = useState(false);

  const leer = ({ data }: { data: string }) => {
    if (codigo) return;
    const c = codigoDeQr(data);
    if (c) {
      setNoVale(false);
      setCodigo(c);
    } else setNoVale(true);
  };

  return (
    <ScrollView style={s.pantalla} contentContainerStyle={s.contenido}>
      <Stack.Screen options={{ title: t('checkin.titulo') }} />
      {codigo ? (
        <HacerCheckin codigo={codigo} volverA="/escanear" otraVez={() => setCodigo(null)} />
      ) : !permiso ? (
        <Cargando etiqueta={t('comun.cargando')} soloFilas />
      ) : !permiso.granted ? (
        <View style={s.tarjeta}>
          <Text style={s.titulo} accessibilityRole="header">
            {t('checkin.camara.titulo')}
          </Text>
          <Text style={s.texto}>{t('checkin.camara.texto')}</Text>
          {permiso.canAskAgain ? (
            <Boton titulo={t('checkin.camara.boton')} icono="camera-outline" onPress={() => void pedirPermiso()} />
          ) : sePuedenAbrirAjustes ? (
            <Boton titulo={t('cerca.denegada.ajustes')} onPress={abrirAjustes} />
          ) : null}
        </View>
      ) : (
        <>
          <Text style={s.texto}>{t('checkin.apunta')}</Text>
          <View style={s.visor}>
            <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={codigo ? undefined : leer} />
            <View style={s.marco} pointerEvents="none" />
          </View>
          {noVale ? (
            <Text style={s.aviso} accessibilityRole="alert">
              {t('checkin.noVale')}
            </Text>
          ) : null}
          <Text style={s.nota}>{t('checkin.privacidad')}</Text>
        </>
      )}
    </ScrollView>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  contenido: { padding: espacio[4], gap: espacio[4] },
  tarjeta: { gap: espacio[3], padding: espacio[5], borderRadius: radio.l, backgroundColor: c.superficie },
  titulo: { ...texto.seccion, color: c.texto },
  texto: { ...texto.m, color: c.textoSuave },
  visor: { aspectRatio: 1, borderRadius: radio.l, overflow: 'hidden', backgroundColor: pop.tinta },
  marco: { position: 'absolute', top: '18%', left: '18%', right: '18%', bottom: '18%', borderWidth: 4, borderColor: pop.amarillo, borderRadius: radio.l },
  aviso: { ...texto.s, color: c.texto, padding: espacio[3], borderRadius: radio.m, backgroundColor: c.superficie },
  nota: { ...texto.xs, color: c.textoTenue },
}));
