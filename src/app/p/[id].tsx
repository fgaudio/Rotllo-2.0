import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotonRedondo } from '@/components/BotonRedondo';
import { Cargando } from '@/components/Cargando';
import { EstadoVacio } from '@/components/EstadoVacio';
import { FichaPlan, volver } from '@/components/FichaPlan';
import { usePlan } from '@/lib/usePlanes';
import { espacio } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

// Ficha del plan (docs/diseno.md). Es la pantalla que abre el deep link rotllo.app/p/<id> (ADR-001).
export default function FichaPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const s = useEstilos();
  const margenes = useSafeAreaInsets();
  const { datos: plan, cargando, error, recargar } = usePlan(id);

  if (cargando || error || !plan) {
    return (
      <View style={[s.pantalla, { paddingTop: margenes.top + espacio[1] }]}>
        <View style={s.soloVolver}>
          <BotonRedondo icono="chevron-back" etiqueta={t('comun.volver')} onPress={volver} />
        </View>
        {cargando ? (
          <View style={s.margen}>
            <Cargando etiqueta={t('comun.cargando')} />
          </View>
        ) : error ? (
          <EstadoVacio titulo={t('comun.error.titulo')} texto={t('comun.error.texto')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
        ) : (
          <EstadoVacio
            titulo={t('plan.noExiste.titulo')}
            texto={t('plan.noExiste.texto')}
            boton={{ titulo: t('plan.noExiste.boton'), onPress: () => router.replace('/') }}
          />
        )}
      </View>
    );
  }
  return <FichaPlan plan={plan} />;
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  soloVolver: { paddingHorizontal: espacio[3] },
  margen: { paddingHorizontal: espacio[4], paddingTop: espacio[4] },
}));
