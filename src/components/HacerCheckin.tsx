import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { hacerCheckin, type ResultadoCheckin } from '@/lib/checkin';
import { guardarDestino, olvidarDestino } from '@/lib/destino';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { abrirAjustes, posicionParaRuta, sePuedenAbrirAjustes, type Ubicacion } from '@/lib/ubicacion';
import { espacio, pop, radio, texto } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

import { Boton } from './Boton';
import { Cargando } from './Cargando';

type Props = {
  codigo: string;
  volverA: string; // a dónde volver si hay que entrar antes (la pantalla que lo enseña)
  otraVez?: () => void; // «Escanear otro» (solo desde el lector)
};

// El check-in con un código ya leído (docs/checkin.md): pide cuenta y fecha de nacimiento si
// faltan, busca la posición de ahora (no se guarda) y llama a hacer_checkin.
export function HacerCheckin({ codigo, volverA, otraVez }: Props) {
  const { t } = useTranslation();
  const s = useEstilos();
  const sesion = useSesion();
  const paso = siguientePaso(sesion);
  const [intento, setIntento] = useState(0);
  const [hecho, setHecho] = useState<{ intento: number; u: Ubicacion; r: ResultadoCheckin | null } | null>(null);

  useEffect(() => {
    if (paso === 'listo') olvidarDestino();
  }, [paso]);

  // Con la cuenta lista: posición y check-in (una vez por intento).
  useEffect(() => {
    if (paso !== 'listo') return;
    let vigente = true;
    (async () => {
      const u = await posicionParaRuta();
      const r = u.estado === 'lista' ? await hacerCheckin(codigo, u.punto.lat, u.punto.lng) : null;
      if (vigente) setHecho({ intento, u, r });
    })();
    return () => {
      vigente = false;
    };
  }, [paso, codigo, intento]);

  if (paso === 'esperar') return <Cargando etiqueta={t('comun.cargando')} soloFilas />;
  if (paso === 'entrar' || paso === 'fecha-nacimiento') {
    const entrar = paso === 'entrar';
    return (
      <Tarjeta icono="person-circle-outline" titulo={t(entrar ? 'checkin.entrar.titulo' : 'checkin.completar.titulo')} texto={t(entrar ? 'checkin.entrar.texto' : 'checkin.completar.texto')}>
        <Boton
          titulo={t(entrar ? 'checkin.entrar.boton' : 'checkin.completar.boton')}
          onPress={() => {
            guardarDestino(volverA); // al terminar de entrar, se vuelve aquí
            router.push(entrar ? '/entrar' : '/entrar/edad');
          }}
        />
      </Tarjeta>
    );
  }

  const actual = hecho?.intento === intento ? hecho : null;
  const reintentar = () => setIntento((n) => n + 1);
  if (!actual) return <Cargando etiqueta={t('checkin.comprobando')} soloFilas />;

  if (actual.u.estado !== 'lista') {
    const denegada = actual.u.estado === 'denegada';
    return (
      <Tarjeta icono="navigate-circle-outline" titulo={t(denegada ? 'cerca.denegada.titulo' : 'cerca.fallo.titulo')} texto={t('checkin.sinUbicacion')}>
        {denegada && sePuedenAbrirAjustes ? <Boton titulo={t('cerca.denegada.ajustes')} variante="linea" onPress={abrirAjustes} /> : null}
        <Boton titulo={t('cerca.reintentar')} onPress={reintentar} />
      </Tarjeta>
    );
  }

  const r = actual.r;
  if (!r || !r.ok) {
    const error = r && !r.ok ? r.error : 'red';
    return (
      <Tarjeta icono="alert-circle-outline" titulo={t(`checkin.error.${error}.titulo`)} texto={t(`checkin.error.${error}.texto`)}>
        {error === 'perfil' ? (
          <Boton
            titulo={t('checkin.completar.boton')}
            onPress={() => {
              guardarDestino(volverA);
              router.push('/entrar/edad');
            }}
          />
        ) : error === 'lejos' || error === 'red' ? (
          <Boton titulo={t('cerca.reintentar')} onPress={reintentar} />
        ) : null}
        {otraVez ? <Boton titulo={t('checkin.otro')} variante="linea" onPress={otraVez} /> : null}
      </Tarjeta>
    );
  }

  const { checkin } = r;
  return (
    <View style={s.exito} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <View style={s.sello}>
        <Ionicons name="checkmark" size={44} color={pop.tinta} />
      </View>
      <Text style={s.exitoRotulo}>{t(checkin.nuevo ? 'checkin.hecho.rotulo' : 'checkin.yaHecho.rotulo')}</Text>
      <Text style={s.exitoTitulo} accessibilityRole="header">
        {checkin.local.nombre}
      </Text>
      <Text style={s.exitoTexto}>
        {t(checkin.nuevo ? 'checkin.hecho.texto' : 'checkin.yaHecho.texto')} {t('checkin.sellos', { count: checkin.sellos.total })}
      </Text>
      <View style={s.botones}>
        <Boton titulo={t('checkin.verPlanes')} onPress={() => router.replace('/')} />
        {otraVez ? <Boton titulo={t('checkin.otro')} variante="linea" onPress={otraVez} /> : null}
      </View>
    </View>
  );
}

function Tarjeta({ icono, titulo, texto: cuerpo, children }: { icono: 'alert-circle-outline' | 'person-circle-outline' | 'navigate-circle-outline'; titulo: string; texto: string; children?: React.ReactNode }) {
  const s = useEstilos();
  const { c } = useTema();
  return (
    <View style={s.tarjeta} accessibilityRole="alert">
      <Ionicons name={icono} size={30} color={c.texto} />
      <Text style={s.tarjetaTitulo} accessibilityRole="header">
        {titulo}
      </Text>
      <Text style={s.tarjetaTexto}>{cuerpo}</Text>
      <View style={s.botones}>{children}</View>
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  tarjeta: { gap: espacio[3], padding: espacio[5], borderRadius: radio.l, backgroundColor: c.superficie },
  tarjetaTitulo: { ...texto.seccion, color: c.texto },
  tarjetaTexto: { ...texto.m, color: c.textoSuave },
  botones: { gap: espacio[2], marginTop: espacio[2] },
  exito: { alignItems: 'center', gap: espacio[3], padding: espacio[5], borderRadius: radio.l, backgroundColor: c.superficie },
  sello: { width: 84, height: 84, borderRadius: 42, backgroundColor: pop.amarillo, alignItems: 'center', justifyContent: 'center', marginBottom: espacio[2] },
  exitoRotulo: { ...texto.rotulo, color: c.textoSuave },
  exitoTitulo: { ...texto.titulo, color: c.texto, textAlign: 'center' },
  exitoTexto: { ...texto.m, color: c.textoSuave, textAlign: 'center' },
}));
