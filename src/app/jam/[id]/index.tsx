import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, Text, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Cargando } from '@/components/Cargando';
import { EstadoVacio } from '@/components/EstadoVacio';
import { EtiquetaEstado } from '@/components/EtiquetaEstado';
import { VotacionJam } from '@/components/VotacionJam';
import { InvitarAmigos } from '@/components/ElegirAmigos';
import { compartirEnlace } from '@/lib/compartir';
import { enlaceJam, enlaceWhatsApp } from '@/lib/enlaces';
import {
  cerrarVotacion,
  escucharJam,
  expulsarDeJam,
  MAX_MIEMBROS,
  nuevoEnlaceJam,
  obtenerJam,
  salirDeJam,
  votacionAbierta,
  votar,
  type Jam,
  type Miembro,
} from '@/lib/jam';
import { useSesion } from '@/lib/sesion';
import { useCarga } from '@/lib/usePlanes';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

type Confirmar = { tipo: 'expulsar'; miembro: Miembro } | { tipo: 'enlace' } | { tipo: 'salir' } | null;

// Una jam por dentro (docs/jam.md): compartir el enlace, las votaciones con los resultados en
// directo y quién está. Solo la ven sus miembros.
export default function JamScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const { id: param } = useLocalSearchParams<{ id: string }>();
  const id = typeof param === 'string' ? param : '';
  const sesion = useSesion();
  const yo = sesion.estado === 'con-sesion' ? sesion.userId : null;

  const cargar = useCallback(() => obtenerJam(id), [id]);
  const { datos: jam, cargando, error, recargar } = useCarga<Jam | null>(cargar, null);
  useFocusEffect(recargar); // al volver de «Nueva votación»

  // Resultados en directo: cualquier voto o votación nueva vuelve a cargar la jam (agrupando
  // los avisos que llegan seguidos).
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!yo) return;
    const dejar = escucharJam(id, () => {
      if (espera.current) clearTimeout(espera.current);
      espera.current = setTimeout(recargar, 300);
    });
    return () => {
      if (espera.current) clearTimeout(espera.current);
      dejar();
    };
  }, [id, yo, recargar]);

  const [votando, setVotando] = useState<{ votacion: string; opcion: string } | null>(null);
  const [errorVoto, setErrorVoto] = useState<{ votacion: string; texto: string } | null>(null);
  const [confirmar, setConfirmar] = useState<Confirmar>(null);
  const [haciendo, setHaciendo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!jam) {
    return (
      <View style={s.pantalla}>
        <Stack.Screen options={{ title: t('jam.titulo') }} />
        <View style={s.contenido}>
          {cargando ? (
            <Cargando etiqueta={t('comun.cargando')} soloFilas />
          ) : error ? (
            <EstadoVacio titulo={t('comun.error.titulo')} texto={t('jam.errorCargar')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
          ) : (
            <EstadoVacio titulo={t('jam.noMiembro.titulo')} texto={t('jam.noMiembro.texto')} boton={{ titulo: t('jam.invitacion.verPlanes'), onPress: () => router.replace('/jam') }} />
          )}
        </View>
      </View>
    );
  }

  const activa = jam.estado === 'activa';
  const soyCreador = jam.miembros.some((m) => m.userId === yo && m.rol === 'creador');
  const url = enlaceJam(jam.codigo);
  const abierta = jam.votaciones.find((v) => votacionAbierta(v));
  const mensaje = abierta
    ? t('jam.compartir.mensajeVotacion', { pregunta: abierta.pregunta, titulo: jam.titulo, url })
    : t('jam.compartir.mensaje', { titulo: jam.titulo, url });

  const alVotar = async (votacion: string, opcion: string) => {
    setErrorVoto(null);
    setVotando({ votacion, opcion });
    const r = await votar(opcion);
    setVotando(null);
    if (!r.ok) setErrorVoto({ votacion, texto: r.error === 'cerrada' ? t('jam.votaciones.yaCerrada') : t('jam.votaciones.errorVotar') });
    recargar();
  };

  const alCerrar = async (votacion: string) => {
    const r = await cerrarVotacion(votacion);
    if (!r.ok) setErrorVoto({ votacion, texto: t('jam.ajustes.error') });
    recargar();
  };

  const hacer = async () => {
    if (!confirmar) return;
    setHaciendo(true);
    setAviso(null);
    const r =
      confirmar.tipo === 'expulsar' ? await expulsarDeJam(jam.id, confirmar.miembro.userId) : confirmar.tipo === 'enlace' ? await nuevoEnlaceJam(jam.id) : await salirDeJam(jam.id);
    setHaciendo(false);
    if (!r.ok) return setAviso(t('jam.ajustes.error'));
    if (confirmar.tipo === 'salir') return router.replace('/jam');
    if (confirmar.tipo === 'enlace') setAviso(t('jam.ajustes.enlaceCambiado'));
    setConfirmar(null);
    recargar();
  };

  const compartirOtro = async () => {
    if ((await compartirEnlace(jam.titulo, url, mensaje)) === 'copiado') setAviso(t('jam.compartir.copiado'));
  };

  const tarjetaConfirmar = (titulo: string, textoConfirmar: string, si: string) => (
    <View style={s.confirmar}>
      <Text style={s.confirmarTitulo} accessibilityRole="header">
        {titulo}
      </Text>
      <Text style={s.texto}>{textoConfirmar}</Text>
      <Boton titulo={t('jam.miembros.no')} variante="superficie" compacto desactivado={haciendo} onPress={() => setConfirmar(null)} />
      <Boton titulo={si} variante="peligro" compacto cargando={haciendo} onPress={hacer} />
    </View>
  );

  return (
    <ScrollView style={s.pantalla} contentContainerStyle={s.contenido}>
      <Stack.Screen options={{ title: jam.titulo }} />

      <View style={s.cabecera}>
        <Text style={s.rotulo}>{t('jam.titulo')}</Text>
        <Text style={s.titulo} accessibilityRole="header">
          {jam.titulo}
        </Text>
        <Text style={s.texto}>{t('jam.deMax', { count: jam.miembros.length, max: MAX_MIEMBROS })}</Text>
        {jam.planId && jam.planTitulo ? (
          <Boton
            titulo={t('jam.conPlan', { titulo: jam.planTitulo })}
            icono="sparkles-outline"
            variante="superficie"
            compacto
            onPress={() => router.push({ pathname: '/p/[id]', params: { id: jam.planId as string } })}
          />
        ) : null}
        {!activa ? (
          <View style={s.archivada}>
            <EtiquetaEstado texto={t('jam.archivada')} tono="neutro" />
            <Text style={s.texto}>{t('jam.archivadaTexto')}</Text>
          </View>
        ) : null}
      </View>

      {aviso ? (
        <Text style={s.aviso} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {aviso}
        </Text>
      ) : null}

      {activa ? (
        <View style={s.bloque}>
          <Text style={s.rotulo}>{t('jam.compartir.rotulo')}</Text>
          <Boton titulo={t('jam.compartir.whatsapp')} icono="logo-whatsapp" onPress={() => Linking.openURL(enlaceWhatsApp(mensaje))} />
          <Boton titulo={t('jam.compartir.otro')} icono="share-outline" variante="superficie" onPress={compartirOtro} />
          <InvitarAmigos jamId={jam.id} excluir={jam.miembros.map((m) => m.userId)} />
        </View>
      ) : null}

      <View style={s.bloque}>
        <View style={s.filaTitulo}>
          <Text style={s.seccion} accessibilityRole="header">
            {t('jam.votaciones.titulo')}
          </Text>
        </View>
        {activa ? (
          <Boton titulo={t('jam.votaciones.nueva')} icono="add" variante="superficie" onPress={() => router.push({ pathname: '/jam/[id]/votacion', params: { id: jam.id } })} />
        ) : null}
        {jam.votaciones.length === 0 ? <Text style={s.texto}>{t('jam.votaciones.vacio')}</Text> : null}
        {jam.votaciones.map((v) => (
          <VotacionJam
            key={v.id}
            votacion={v}
            votos={jam.votos}
            yo={yo}
            jamActiva={activa}
            puedeCerrar={soyCreador || v.creadaPor === yo}
            votando={votando?.votacion === v.id ? votando.opcion : null}
            error={errorVoto?.votacion === v.id ? errorVoto.texto : null}
            onVotar={(opcion) => alVotar(v.id, opcion)}
            onCerrar={() => alCerrar(v.id)}
          />
        ))}
      </View>

      <View style={s.bloque}>
        <Text style={s.seccion} accessibilityRole="header">
          {t('jam.miembros.titulo')}
        </Text>
        <View style={s.lista}>
          {jam.miembros.map((m) => (
            <View key={m.userId}>
              <View style={s.miembro}>
                <View style={s.inicial}>
                  <Text style={s.inicialTexto}>{m.nombre.slice(0, 1).toLocaleUpperCase()}</Text>
                </View>
                <View style={s.miembroTextos}>
                  <Text style={s.miembroNombre}>{m.userId === yo ? `${m.nombre} (${t('jam.miembros.tu')})` : m.nombre}</Text>
                  {m.rol === 'creador' ? <Text style={s.miembroRol}>{t('jam.miembros.creador')}</Text> : null}
                </View>
                {soyCreador && activa && m.userId !== yo ? (
                  <Boton
                    titulo={t('jam.miembros.expulsarBoton')}
                    ayuda={t('jam.miembros.expulsar', { nombre: m.nombre })}
                    variante="texto"
                    compacto
                    onPress={() => setConfirmar({ tipo: 'expulsar', miembro: m })}
                  />
                ) : null}
              </View>
              {confirmar?.tipo === 'expulsar' && confirmar.miembro.userId === m.userId
                ? tarjetaConfirmar(t('jam.miembros.expulsarTitulo', { nombre: m.nombre }), t('jam.miembros.expulsarTexto'), t('jam.miembros.expulsarSi'))
                : null}
            </View>
          ))}
        </View>
      </View>

      <View style={s.bloque}>
        {soyCreador && activa ? (
          confirmar?.tipo === 'enlace' ? (
            tarjetaConfirmar(t('jam.ajustes.nuevoEnlace'), t('jam.ajustes.nuevoEnlaceTexto'), t('jam.ajustes.nuevoEnlaceSi'))
          ) : (
            <Boton titulo={t('jam.ajustes.nuevoEnlace')} icono="refresh" variante="superficie" onPress={() => setConfirmar({ tipo: 'enlace' })} />
          )
        ) : null}
        {confirmar?.tipo === 'salir' ? (
          tarjetaConfirmar(t('jam.ajustes.salir'), t('jam.ajustes.salirTexto'), t('jam.ajustes.salirSi'))
        ) : (
          <Boton titulo={t('jam.ajustes.salir')} icono="exit-outline" variante="texto" onPress={() => setConfirmar({ tipo: 'salir' })} />
        )}
      </View>
    </ScrollView>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  contenido: { paddingHorizontal: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[10], gap: espacio[8], width: '100%', maxWidth: 560, alignSelf: 'center' },
  cabecera: { gap: espacio[3] },
  rotulo: { ...texto.rotulo, color: c.rotulo },
  titulo: { ...texto.titulo, color: c.texto },
  seccion: { ...texto.seccion, color: c.texto },
  texto: { ...texto.m, color: c.textoSuave },
  aviso: { ...texto.m, color: c.texto, backgroundColor: c.superficie2, borderRadius: radio.m, padding: espacio[3] },
  archivada: { gap: espacio[2], backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4] },
  bloque: { gap: espacio[3] },
  filaTitulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lista: { gap: espacio[2] },
  miembro: { flexDirection: 'row', alignItems: 'center', gap: espacio[3], minHeight: 48 },
  inicial: { width: 40, height: 40, borderRadius: radio.pildora, backgroundColor: c.superficie2, alignItems: 'center', justifyContent: 'center' },
  inicialTexto: { ...texto.l, color: c.texto },
  miembroTextos: { flex: 1 },
  miembroNombre: { ...texto.m, color: c.texto },
  miembroRol: { ...texto.xs, color: c.textoSuave },
  confirmar: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[5], gap: espacio[3], marginTop: espacio[2] },
  confirmarTitulo: { ...texto.l, color: c.texto },
}));
