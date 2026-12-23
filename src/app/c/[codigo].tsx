import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { EstadoVacio } from '@/components/EstadoVacio';
import { HacerCheckin } from '@/components/HacerCheckin';
import { codigoDeQr } from '@/lib/checkin';
import { espacio } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

// Check-in desde el enlace del QR: rotllo.app/c/<codigo> (docs/checkin.md). Es lo que abre la
// cámara normal del móvil al escanear el QR de la barra, si la app está instalada.
export default function CheckinEnlaceScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const { codigo: param } = useLocalSearchParams<{ codigo: string }>();
  const codigo = codigoDeQr(typeof param === 'string' ? param : '');
  return (
    <ScrollView style={s.pantalla} contentContainerStyle={s.contenido}>
      <Stack.Screen options={{ title: t('checkin.titulo') }} />
      {codigo ? (
        <HacerCheckin codigo={codigo} volverA={`/c/${codigo}`} />
      ) : (
        <EstadoVacio titulo={t('checkin.error.codigo.titulo')} texto={t('checkin.error.codigo.texto')} />
      )}
    </ScrollView>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  contenido: { padding: espacio[4], gap: espacio[4] },
}));
