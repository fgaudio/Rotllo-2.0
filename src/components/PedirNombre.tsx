import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { guardarNombre, limpiarNombre, MAX_NOMBRE } from '@/lib/nombre';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

import { Boton } from './Boton';
import { CampoTexto } from './CampoTexto';

// «¿Cómo te llamamos?»: sale antes de crear una jam o entrar en una si aún no tienes nombre.
// Al guardarlo, la pantalla sigue sola (useMiNombre se actualiza).
export function PedirNombre() {
  const { t } = useTranslation();
  const s = useEstilos();
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    if (!limpiarNombre(nombre)) return setError(t('jam.nombre.error'));
    setError(null);
    setGuardando(true);
    const ok = await guardarNombre(nombre);
    setGuardando(false);
    if (!ok) setError(t('jam.nombre.errorGuardar'));
  };

  return (
    <View style={s.tarjeta}>
      <Text style={s.titulo} accessibilityRole="header">
        {t('jam.nombre.titulo')}
      </Text>
      <Text style={s.texto}>{t('jam.nombre.texto')}</Text>
      <CampoTexto
        etiqueta={t('jam.nombre.etiqueta')}
        valor={nombre}
        onCambio={setNombre}
        error={error}
        maxLength={MAX_NOMBRE}
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="done"
        onSubmitEditing={guardar}
      />
      <Boton titulo={t('jam.nombre.boton')} cargando={guardando} onPress={guardar} />
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[5], gap: espacio[3] },
  titulo: { ...texto.seccion, color: c.texto },
  texto: { ...texto.m, color: c.textoSuave },
}));
