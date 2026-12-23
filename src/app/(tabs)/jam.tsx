import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Boton } from '@/components/Boton';
import { Cargando } from '@/components/Cargando';
import { EstadoVacio } from '@/components/EstadoVacio';
import { EtiquetaEstado } from '@/components/EtiquetaEstado';
import { obtenerInvitacionesJam, responderInvitacionJam, type ErrorAmigos, type InvitacionJam } from '@/lib/amigos';
import { guardarDestino, olvidarDestino } from '@/lib/destino';
import { obtenerMisJams, type ResumenJam } from '@/lib/jam';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { useCarga } from '@/lib/usePlanes';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

// Jam (docs/jam.md): tus jams y «Nueva jam». Hace falta cuenta.
export default function JamScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const sesion = useSesion();
  const paso = siguientePaso(sesion);

  return (
    <SafeAreaView style={s.pantalla} edges={['top']}>
      {paso === 'listo' && sesion.estado === 'con-sesion' ? (
        <MisJams yo={sesion.userId} />
      ) : (
        <View style={s.lista}>
          <Cabecera />
          {paso === 'esperar' ? (
            <Cargando etiqueta={t('comun.cargando')} soloFilas />
          ) : paso === 'fecha-nacimiento' ? (
            <View style={s.tarjeta}>
              <Text style={s.tarjetaTitulo} accessibilityRole="header">
                {t('jam.completar.titulo')}
              </Text>
              <Text style={s.tarjetaTexto}>{t('jam.completar.texto')}</Text>
              <Boton titulo={t('jam.completar.boton')} onPress={() => {
                  guardarDestino('/jam');
                  router.push('/entrar/edad');
                }} />
            </View>
          ) : (
            <View style={s.tarjeta}>
              <Text style={s.tarjetaTitulo} accessibilityRole="header">
                {t('jam.entrar.titulo')}
              </Text>
              <Text style={s.tarjetaTexto}>{t('jam.entrar.texto')}</Text>
              <Boton titulo={t('jam.entrar.boton')} onPress={() => {
                  guardarDestino('/jam'); // al terminar de entrar, se vuelve aquí y no a Perfil
                  router.push('/entrar');
                }} />
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

function Cabecera({ conBoton }: { conBoton?: boolean }) {
  const { t } = useTranslation();
  const s = useEstilos();
  return (
    <View style={s.cabecera}>
      <Text style={s.titulo} accessibilityRole="header">
        {t('jam.titulo')}
      </Text>
      <Text style={s.intro}>{t('jam.intro')}</Text>
      {conBoton ? <Boton titulo={t('jam.nueva')} icono="add" onPress={() => router.push('/jam/nueva')} /> : null}
    </View>
  );
}

function MisJams({ yo }: { yo: string }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const cargar = useCallback(() => obtenerMisJams(yo), [yo]);
  const { datos, cargando, error, recargar } = useCarga<ResumenJam[]>(cargar, []);
  const invitaciones = useCarga<InvitacionJam[]>(obtenerInvitacionesJam, []);
  // Ya se ha vuelto a la Jam después de entrar: se olvida el destino para no volver otra vez.
  useEffect(() => olvidarDestino(), []);
  const recargarInvitaciones = invitaciones.recargar;
  // Al volver a la pestaña (por ejemplo, después de crear una jam), se recarga.
  useFocusEffect(
    useCallback(() => {
      recargar();
      recargarInvitaciones();
    }, [recargar, recargarInvitaciones]),
  );

  return (
    <FlatList
      data={datos}
      keyExtractor={(jam) => jam.id}
      contentContainerStyle={s.lista}
      renderItem={({ item }) => <FilaJam jam={item} />}
      ListHeaderComponent={
        <>
          <Cabecera conBoton />
          {invitaciones.datos.length > 0 ? <Invitaciones invitaciones={invitaciones.datos} alResponder={recargarInvitaciones} /> : null}
        </>
      }
      ListEmptyComponent={
        cargando ? (
          <Cargando etiqueta={t('comun.cargando')} soloFilas />
        ) : error ? (
          <EstadoVacio titulo={t('comun.error.titulo')} texto={t('jam.errorCargar')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
        ) : (
          <EstadoVacio titulo={t('jam.vacio.titulo')} texto={t('jam.vacio.texto')} />
        )
      }
    />
  );
}

// Las jams a las que te ha invitado un amigo (docs/amigos.md). Sin push: salen aquí.
function Invitaciones({ invitaciones, alResponder }: { invitaciones: InvitacionJam[]; alResponder: () => void }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const [haciendo, setHaciendo] = useState<string | null>(null);
  const [fallo, setFallo] = useState<{ jamId: string; error: ErrorAmigos } | null>(null);

  const responder = async (jamId: string, aceptar: boolean) => {
    setFallo(null);
    setHaciendo(`${jamId}-${aceptar}`);
    const r = await responderInvitacionJam(jamId, aceptar);
    setHaciendo(null);
    if (!r.ok) {
      setFallo({ jamId, error: r.error });
      if (r.error === 'enlace' || r.error === 'expulsado') alResponder();
      return;
    }
    alResponder();
    if (aceptar) router.push({ pathname: '/jam/[id]', params: { id: jamId } });
  };

  return (
    <View style={s.invitaciones}>
      <Text style={s.rotulo} accessibilityRole="header">
        {t('jam.invitaciones.rotulo')}
      </Text>
      {invitaciones.map((inv) => (
        <View key={inv.jamId} style={s.invitacion}>
          <Text style={s.filaDato}>{t('jam.invitaciones.de', { nombre: inv.deNombre })}</Text>
          <Text style={s.filaTitulo} numberOfLines={2}>
            {inv.titulo}
          </Text>
          {inv.planTitulo ? <Text style={s.filaDato}>{t('jam.conPlan', { titulo: inv.planTitulo })}</Text> : null}
          <Text style={s.filaDato}>{t('jam.deMax', { count: inv.miembros, max: inv.maxMiembros })}</Text>
          {fallo?.jamId === inv.jamId ? (
            <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {fallo.error === 'expulsado' ? t('jam.invitacion.expulsado') : fallo.error === 'llena' ? t('jam.invitacion.llena') : t('jam.invitacion.error')}
            </Text>
          ) : null}
          <View style={s.acciones}>
            <Boton
              titulo={t('jam.invitaciones.unirme')}
              ayuda={t('jam.invitaciones.unirmeA', { titulo: inv.titulo })}
              compacto
              cargando={haciendo === `${inv.jamId}-true`}
              onPress={() => responder(inv.jamId, true)}
            />
            <Boton
              titulo={t('jam.invitaciones.no')}
              ayuda={t('jam.invitaciones.noA', { titulo: inv.titulo })}
              variante="texto"
              compacto
              cargando={haciendo === `${inv.jamId}-false`}
              onPress={() => responder(inv.jamId, false)}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function FilaJam({ jam }: { jam: ResumenJam }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const { c } = useTema();
  const personas = t('jam.personas', { count: jam.miembros });
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/jam/[id]', params: { id: jam.id } })}
      style={({ pressed }) => [s.fila, pressed && s.pulsado]}
      accessibilityRole="link"
      accessibilityLabel={[jam.titulo, jam.planTitulo ? t('jam.conPlan', { titulo: jam.planTitulo }) : null, personas, jam.estado === 'archivada' ? t('jam.archivada') : null]
        .filter(Boolean)
        .join(', ')}>
      <View style={s.filaTextos}>
        <Text style={s.filaTitulo} numberOfLines={2}>
          {jam.titulo}
        </Text>
        {jam.planTitulo ? (
          <Text style={s.filaDato} numberOfLines={1}>
            {t('jam.conPlan', { titulo: jam.planTitulo })}
          </Text>
        ) : null}
        <Text style={s.filaDato}>{personas}</Text>
        {jam.estado === 'archivada' ? <EtiquetaEstado texto={t('jam.archivada')} tono="neutro" /> : null}
      </View>
      <Ionicons name="chevron-forward" size={20} color={c.textoTenue} />
    </Pressable>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  lista: { paddingHorizontal: espacio[4], paddingTop: espacio[4], paddingBottom: espacio[10], gap: espacio[4], width: '100%', maxWidth: 560, alignSelf: 'center' },
  cabecera: { gap: espacio[3], marginBottom: espacio[2] },
  titulo: { ...texto.titulo, color: c.texto },
  intro: { ...texto.m, color: c.textoSuave },
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[5], gap: espacio[3] },
  tarjetaTitulo: { ...texto.seccion, color: c.texto },
  tarjetaTexto: { ...texto.m, color: c.textoSuave, marginBottom: espacio[2] },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio[3], backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4] },
  pulsado: { opacity: 0.8 },
  filaTextos: { flex: 1, gap: espacio[1] },
  filaTitulo: { ...texto.l, color: c.texto },
  filaDato: { ...texto.s, color: c.textoSuave },
  rotulo: { ...texto.rotulo, color: c.rotulo },
  invitaciones: { gap: espacio[3], marginBottom: espacio[4] },
  invitacion: { backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4], gap: espacio[1], borderWidth: 1.5, borderColor: c.rotulo },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio[2], marginTop: espacio[2] },
  error: { ...texto.s, color: c.error },
}));
