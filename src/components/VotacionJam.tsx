import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { formatearFecha } from '@/lib/formatos';
import { porcentaje, recuento, votacionAbierta, type Votacion, type Voto } from '@/lib/jam';
import { espacio, radio, texto, zonaTactilMinima } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

import { Boton } from './Boton';

type Props = {
  votacion: Votacion;
  votos: Voto[];
  yo: string | null;
  jamActiva: boolean;
  puedeCerrar: boolean;
  votando: string | null; // la opción que se está enviando
  error: string | null;
  onVotar: (opcionId: string) => void;
  onCerrar: () => void;
};

// Una votación de la jam: cada opción es un botón con su barra de resultados. Tu voto va
// marcado y se puede cambiar mientras esté abierta. Al cerrarse, se marca la que gana.
export function VotacionJam({ votacion, votos, yo, jamActiva, puedeCerrar, votando, error, onVotar, onCerrar }: Props) {
  const { t, i18n } = useTranslation();
  const s = useEstilos();
  const { c } = useTema();
  const abierta = jamActiva && votacionAbierta(votacion);
  const r = recuento(votacion, votos, yo);
  const estado = abierta
    ? votacion.cierraEn
      ? t('jam.votaciones.cierra', { cuando: formatearFecha(votacion.cierraEn, i18n.language) })
      : null
    : t('jam.votaciones.cerrada');

  return (
    <View style={s.tarjeta}>
      <Text style={s.pregunta} accessibilityRole="header">
        {votacion.pregunta}
      </Text>
      <Text style={s.estado}>{[estado, t('jam.votaciones.votos', { count: r.total })].filter(Boolean).join(' · ')}</Text>

      <View style={s.opciones} accessibilityRole="radiogroup">
        {votacion.opciones.map((o) => {
          const mia = r.miVoto === o.id;
          const gana = !abierta && r.ganadoras.includes(o.id);
          const n = r.porOpcion[o.id] ?? 0;
          const pct = porcentaje(n, r.total);
          return (
            <View key={o.id} style={s.filaOpcion}>
              <Pressable
                onPress={() => onVotar(o.id)}
                disabled={!abierta || votando !== null}
                style={({ pressed }) => [s.opcion, mia && s.opcionMia, pressed && s.pulsado]}
                accessibilityRole="radio"
                accessibilityState={{ checked: mia, disabled: !abierta, busy: votando === o.id }}
                accessibilityLabel={[o.texto, t('jam.votaciones.votos', { count: n }), `${pct} %`, mia ? t('jam.votaciones.tuVoto') : null, gana ? t('jam.votaciones.gana') : null]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityHint={abierta && !mia ? t('jam.votaciones.votar', { opcion: o.texto }) : undefined}>
                <View style={s.opcionArriba}>
                  {o.planId ? <Ionicons name="sparkles-outline" size={16} color={c.textoSuave} /> : null}
                  <Text style={[s.opcionTexto, mia && s.opcionTextoMia]} numberOfLines={2}>
                    {o.texto}
                  </Text>
                  {votando === o.id ? <ActivityIndicator size="small" color={c.texto} /> : null}
                  {gana ? <Text style={s.gana}>{t('jam.votaciones.gana')}</Text> : null}
                  {mia ? <Ionicons name="checkmark-circle" size={20} color={c.texto} /> : null}
                  <Text style={s.cuenta}>{n}</Text>
                </View>
                <View style={s.pista}>
                  <View style={[s.relleno, { width: `${pct}%` }, mia || gana ? s.rellenoFuerte : null]} />
                </View>
              </Pressable>
              {o.planId ? (
                <Pressable
                  onPress={() => router.push({ pathname: '/p/[id]', params: { id: o.planId as string } })}
                  style={({ pressed }) => [s.verPlan, pressed && s.pulsado]}
                  accessibilityRole="link"
                  accessibilityLabel={`${t('jam.verPlan')}: ${o.texto}`}>
                  <Ionicons name="open-outline" size={18} color={c.textoSuave} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>

      {error ? (
        <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      {abierta && puedeCerrar ? <Boton titulo={t('jam.votaciones.cerrar')} variante="texto" compacto onPress={onCerrar} /> : null}
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[5], gap: espacio[3] },
  pregunta: { ...texto.l, color: c.texto },
  estado: { ...texto.xs, color: c.textoSuave },
  opciones: { gap: espacio[2] },
  filaOpcion: { flexDirection: 'row', alignItems: 'center', gap: espacio[2] },
  opcion: { flex: 1, minHeight: zonaTactilMinima, borderRadius: radio.m, borderWidth: 1.5, borderColor: c.linea, paddingHorizontal: espacio[4], paddingVertical: espacio[3], gap: espacio[2] },
  opcionMia: { borderColor: c.texto },
  pulsado: { opacity: 0.8 },
  opcionArriba: { flexDirection: 'row', alignItems: 'center', gap: espacio[2] },
  opcionTexto: { ...texto.m, color: c.texto, flex: 1 },
  opcionTextoMia: { fontFamily: texto.l.fontFamily },
  gana: { ...texto.rotulo, color: c.rotulo },
  cuenta: { ...texto.s, color: c.textoSuave, minWidth: 18, textAlign: 'right' },
  pista: { height: 6, borderRadius: radio.pildora, backgroundColor: c.superficie2, overflow: 'hidden' },
  relleno: { height: 6, borderRadius: radio.pildora, backgroundColor: c.textoTenue },
  rellenoFuerte: { backgroundColor: c.rotulo },
  verPlan: { width: zonaTactilMinima, height: zonaTactilMinima, borderRadius: radio.pildora, alignItems: 'center', justifyContent: 'center', backgroundColor: c.superficie2 },
  error: { ...texto.s, color: c.error },
}));
