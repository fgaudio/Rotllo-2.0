import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { codigoDeMiLocal, enlaceCheckin } from '@/lib/checkin';
import { supabase } from '@/lib/supabase';
import { useCarga } from '@/lib/usePlanes';
import { espacio, pop, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

import { Boton } from './Boton';
import { Cargando } from './Cargando';

// «Tu QR de check-in» en Mi local (docs/checkin.md). El local lo imprime y lo pone en la barra;
// quien lo escanea estando allí apunta su visita. Solo lo ven el propietario y los editores (RLS).
// El propietario puede cambiar el código si el QR se ha filtrado: el viejo deja de valer.
export function QrDelLocal({ localId, nombre, propietario }: { localId: string; nombre: string; propietario: boolean }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const cargar = useCallback(() => codigoDeMiLocal(localId), [localId]);
  const { datos: codigo, cargando, recargar } = useCarga<string | null>(cargar, null);
  const [cambiando, setCambiando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const compartir = () => {
    if (!codigo) return;
    void Share.share({ message: t('checkin.qr.compartirTexto', { local: nombre, enlace: enlaceCheckin(codigo) }) }).catch(() => undefined);
  };

  const cambiar = async () => {
    if (!supabase) return;
    setCambiando(true);
    await supabase.rpc('regenerar_codigo_checkin', { p_local: localId });
    setCambiando(false);
    setConfirmar(false);
    recargar();
  };

  return (
    <View style={s.tarjeta}>
      <Text style={s.rotulo}>{t('checkin.qr.rotulo')}</Text>
      <Text style={s.texto}>{t('checkin.qr.texto')}</Text>
      {cargando ? (
        <Cargando etiqueta={t('comun.cargando')} soloFilas />
      ) : codigo ? (
        <>
          <View style={s.qr} accessible accessibilityRole="image" accessibilityLabel={t('checkin.qr.etiqueta', { local: nombre })}>
            <QRCode value={enlaceCheckin(codigo)} size={196} color={pop.tinta} backgroundColor={pop.papel} ecl="M" />
          </View>
          <Boton titulo={t('checkin.qr.compartir')} icono="share-outline" variante="superficie" onPress={compartir} />
          {propietario ? (
            confirmar ? (
              <View style={s.confirmar}>
                <Text style={s.texto}>{t('checkin.qr.cambiarAviso')}</Text>
                <Boton titulo={t('checkin.qr.cambiarSi')} variante="peligro" cargando={cambiando} onPress={cambiar} />
                <Boton titulo={t('checkin.qr.cambiarNo')} variante="texto" onPress={() => setConfirmar(false)} />
              </View>
            ) : (
              <Boton titulo={t('checkin.qr.cambiar')} variante="texto" onPress={() => setConfirmar(true)} />
            )
          ) : null}
        </>
      ) : (
        <Text style={s.texto}>{t('checkin.qr.sinCodigo')}</Text>
      )}
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[5], gap: espacio[3], marginTop: espacio[5] },
  rotulo: { ...texto.rotulo, color: c.rotulo },
  texto: { ...texto.s, color: c.textoSuave },
  qr: { alignSelf: 'center', padding: espacio[3], borderRadius: radio.m, backgroundColor: pop.papel },
  confirmar: { gap: espacio[2] },
}));
