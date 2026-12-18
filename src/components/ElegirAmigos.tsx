import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { invitarAJam, obtenerAmigos, type Amigos } from '@/lib/amigos';
import { useCarga } from '@/lib/usePlanes';
import { espacio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

import { Boton } from './Boton';
import { Chip } from './Chip';

type Props = {
  elegidos: string[];
  onCambio: (elegidos: string[]) => void;
  excluir?: string[]; // quien ya está en la jam
};

const SIN_AMIGOS: Amigos = { amigos: [], recibidas: [], enviadas: [], bloqueados: [] };
const cargarAmigos = async () => (await obtenerAmigos()) ?? SIN_AMIGOS;

// Tus amigos como chips, para invitarlos a una jam de un toque (docs/amigos.md).
// Si aún no tienes, un enlace a la pantalla Amigos. Si no carga, no sale nada: no es imprescindible.
export function ElegirAmigos({ elegidos, onCambio, excluir = [] }: Props) {
  const { t } = useTranslation();
  const s = useEstilos();
  const { datos, cargando, error } = useCarga(cargarAmigos, SIN_AMIGOS);
  if (cargando || error) return null;
  const amigos = datos.amigos.filter((a) => !excluir.includes(a.userId));

  const alternar = (id: string) => onCambio(elegidos.includes(id) ? elegidos.filter((e) => e !== id) : [...elegidos, id]);

  return (
    <View style={s.bloque}>
      <Text style={s.rotulo}>{t('jam.invitar.rotulo')}</Text>
      {amigos.length === 0 && excluir.length === 0 ? (
        <>
          <Text style={s.texto}>{t('jam.invitar.sinAmigos')}</Text>
          <Boton titulo={t('jam.invitar.anadir')} icono="person-add-outline" variante="superficie" compacto onPress={() => router.push('/amigos')} />
        </>
      ) : amigos.length === 0 ? null : (
        <>
          <View style={s.chips}>
            {amigos.map((a) => (
              <Chip key={a.userId} etiqueta={a.nombre} activo={elegidos.includes(a.userId)} onPress={() => alternar(a.userId)} />
            ))}
          </View>
          <Text style={s.ayuda}>{t('jam.invitar.ayuda')}</Text>
        </>
      )}
    </View>
  );
}

// Dentro de una jam: «Invitar amigos» abre los chips y el botón «Invitar a N».
export function InvitarAmigos({ jamId, excluir }: { jamId: string; excluir: string[] }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const [abierto, setAbierto] = useState(false);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);

  const invitar = async () => {
    setEnviando(true);
    setAviso(null);
    const r = await invitarAJam(jamId, elegidos);
    setEnviando(false);
    if (!r.ok) return setAviso({ texto: t('jam.invitar.error'), error: true });
    setAviso({ texto: r.valor > 0 ? t('jam.invitar.enviadas', { count: r.valor }) : t('jam.invitar.ninguna'), error: false });
    setElegidos([]);
    setAbierto(false);
  };

  return (
    <View style={s.bloque}>
      {abierto ? (
        <>
          <ElegirAmigos elegidos={elegidos} onCambio={setElegidos} excluir={excluir} />
          {elegidos.length > 0 ? (
            <Boton titulo={t('jam.invitar.botonN', { count: elegidos.length })} icono="paper-plane-outline" cargando={enviando} onPress={invitar} />
          ) : null}
        </>
      ) : (
        <Boton titulo={t('jam.invitar.boton')} icono="people-outline" variante="superficie" onPress={() => setAbierto(true)} />
      )}
      {aviso ? (
        <Text style={aviso.error ? s.error : s.texto} accessibilityRole={aviso.error ? 'alert' : undefined} accessibilityLiveRegion="polite">
          {aviso.texto}
        </Text>
      ) : null}
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  bloque: { gap: espacio[3] },
  rotulo: { ...texto.rotulo, color: c.textoSuave },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio[2] },
  texto: { ...texto.m, color: c.textoSuave },
  ayuda: { ...texto.s, color: c.textoTenue },
  error: { ...texto.m, color: c.error },
}));
