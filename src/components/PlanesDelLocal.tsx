import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { EstadoLocal } from '@/lib/locales';
import {
  agruparProximos,
  ANTERIORES_POR_PAGINA,
  borradorPasado,
  diaParaElFinde,
  esEstaNoche,
  faltaElFinde,
  ordenar,
  proximoPublicado,
  type Pestana,
} from '@/lib/panelLocal';
import { obtenerPlanesDeLocal, situacionDe, type PlanLocal, type Situacion } from '@/lib/planesLocal';
import { rotuloDelPanel, textosDeFecha } from '@/lib/textosPlan';
import { useCarga } from '@/lib/usePlanes';
import { espacio, fuentes, pop, radio, texto } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

import { Boton } from './Boton';
import { BotonRedondo } from './BotonRedondo';
import { Cargando } from './Cargando';
import { Cartel } from './Cartel';
import { Chip } from './Chip';
import { EtiquetaEstado } from './EtiquetaEstado';
import { PastillaLinea, useTextoPrecio } from './Pastilla';
import { RotuloVivo } from './RotuloVivo';

type Cargado = { ahora: Date; proximos: PlanLocal[]; anteriores: PlanLocal[] };
const SIN_CARGAR: Cargado = { ahora: new Date(0), proximos: [], anteriores: [] };
const TONO: Record<Situacion, 'bien' | 'espera' | 'mal' | 'neutro'> = { publicado: 'bien', borrador: 'espera', cancelado: 'mal', finalizado: 'neutro', terminado: 'neutro' };

const irAlPlan = (id: string) => router.push({ pathname: '/local/plan/[id]', params: { id } });
const crearPlan = (local: string, dia?: string) => router.push({ pathname: '/local/plan/[id]', params: dia ? { id: 'nuevo', local, dia } : { id: 'nuevo', local } });

// Los planes en el panel del local (docs/panel-local.md, ronda 6): arriba el próximo plan
// publicado, el aviso si no hay nada este finde y «Crear plan»; debajo, «Próximos» y «Anteriores».
// `version` cambia cada vez que se vuelve a la pantalla, para recargar.
export function PlanesDelLocal({ localId, estado, version }: { localId: string; estado: EstadoLocal; version: number }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const verificado = estado === 'verificado';
  const [pestana, setPestana] = useState<Pestana>('proximos');
  const [mas, setMas] = useState<{ planes: PlanLocal[]; cargando: boolean; fin: boolean }>({ planes: [], cargando: false, fin: false });

  const cargar = useCallback(async (): Promise<Cargado> => {
    void version; // está para volver a cargar al regresar a la pantalla
    const ahora = new Date();
    const [proximos, anteriores] = await Promise.all([obtenerPlanesDeLocal(localId, 'proximos', ahora), obtenerPlanesDeLocal(localId, 'anteriores', ahora)]);
    setMas({ planes: [], cargando: false, fin: anteriores.length < ANTERIORES_POR_PAGINA });
    return { ahora, proximos, anteriores };
  }, [localId, version]);
  const { datos, cargando, error, recargar } = useCarga(cargar, SIN_CARGAR);
  const { ahora, proximos } = datos;
  const anteriores = [...datos.anteriores, ...mas.planes];

  const verMas = async () => {
    setMas((m) => ({ ...m, cargando: true }));
    try {
      const otros = await obtenerPlanesDeLocal(localId, 'anteriores', ahora, anteriores.length);
      setMas((m) => ({ planes: [...m.planes, ...otros], cargando: false, fin: otros.length < ANTERIORES_POR_PAGINA }));
    } catch {
      setMas((m) => ({ ...m, cargando: false }));
    }
  };

  if (cargando) return <Cargando etiqueta={t('comun.cargando')} soloFilas />;
  if (error) return <Boton titulo={t('comun.error.boton')} variante="superficie" onPress={recargar} />;

  const proximo = proximoPublicado(proximos, ahora);
  const avisoFinde = verificado && faltaElFinde([...proximos, ...datos.anteriores], ahora);

  return (
    <View style={s.bloque}>
      {proximo ? <ProximoPlan plan={proximo} ahora={ahora} /> : null}
      {avisoFinde ? <AvisoFinde onPress={() => crearPlan(localId, diaParaElFinde(ahora))} /> : null}
      <Boton titulo={t('misPlanes.crear')} icono="add" onPress={() => crearPlan(localId)} />
      {!verificado ? <Text style={s.nota}>{t('panel.pendienteBorrador')}</Text> : null}

      <View style={s.pestanas} accessibilityRole="tablist">
        <Chip etiqueta={t('panel.proximos')} activo={pestana === 'proximos'} onPress={() => setPestana('proximos')} />
        <Chip etiqueta={t('panel.anteriores')} activo={pestana === 'anteriores'} onPress={() => setPestana('anteriores')} />
      </View>

      {pestana === 'proximos' ? (
        proximos.length === 0 ? (
          <Text style={s.vacio}>{t('panel.vacioProximos')}</Text>
        ) : (
          agruparProximos(proximos, ahora).map(({ grupo, planes }) => (
            <View key={grupo} style={s.grupo}>
              <View style={s.dia}>
                <Text style={s.diaTexto} accessibilityRole="header">
                  {t(`panel.grupos.${grupo}`)}
                </Text>
                <View style={s.diaLinea} />
              </View>
              {planes.map((plan) => (
                <FilaDelPanel key={plan.id} plan={plan} localId={localId} ahora={ahora} />
              ))}
            </View>
          ))
        )
      ) : anteriores.length === 0 ? (
        <Text style={s.vacio}>{t('panel.vacioAnteriores')}</Text>
      ) : (
        <View style={s.grupo}>
          {ordenar(anteriores, 'anteriores').map((plan) => (
            <FilaDelPanel key={plan.id} plan={plan} localId={localId} ahora={ahora} />
          ))}
          {!mas.fin ? <Boton titulo={t('panel.verMas')} variante="linea" cargando={mas.cargando} onPress={verMas} /> : null}
        </View>
      )}
    </View>
  );
}

// El próximo plan publicado, arriba del todo: cuándo es, el cartel y accesos a editar y compartir.
function ProximoPlan({ plan, ahora }: { plan: PlanLocal; ahora: Date }) {
  const { t, i18n } = useTranslation();
  const s = useEstilos();
  const fecha = textosDeFecha(plan, t, i18n.language, ahora);
  const cuando = esEstaNoche(plan, ahora) ? `${t('panel.estaNoche')} · ${fecha.hora}` : rotuloDelPanel(plan, t, i18n.language, ahora);
  const precio = useTextoPrecio(plan);
  const detalle = [precio, plan.serie?.activa ? t('misPlanes.repetir.etiqueta') : null].filter(Boolean).join(' · ');
  return (
    <View style={s.proximo}>
      <Pressable style={s.proximoArriba} accessibilityRole="link" accessibilityLabel={`${cuando}. ${plan.titulo}`} onPress={() => irAlPlan(plan.id)}>
        <Cartel plan={plan} descripcion={t('plan.cartel', { titulo: plan.titulo })} ancho={104} alto={130} />
        <View style={s.textos}>
          <RotuloVivo texto={fecha.aviso ?? cuando} />
          {fecha.aviso ? <Text style={s.meta}>{cuando}</Text> : null}
          <Text style={s.proximoTitulo} numberOfLines={3}>
            {plan.titulo}
          </Text>
          {detalle ? <Text style={s.meta}>{detalle}</Text> : null}
        </View>
      </Pressable>
      <View style={s.acciones}>
        <View style={s.accion}>
          <Boton titulo={t('panel.editar')} icono="create-outline" variante="superficie" compacto onPress={() => irAlPlan(plan.id)} />
        </View>
        <View style={s.accion}>
          <Boton titulo={t('panel.compartir')} icono="share-outline" variante="superficie" compacto onPress={() => router.push({ pathname: '/compartir/[id]', params: { id: plan.id } })} />
        </View>
      </View>
    </View>
  );
}

// «Nada publicado este finde»: amarillo con tinta en los dos modos, como los momentos de marca.
function AvisoFinde({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const s = useEstilos();
  return (
    <View style={s.aviso} accessibilityRole="summary">
      <Text style={s.avisoTitulo} accessibilityRole="header">
        {t('panel.finde.titulo')}
      </Text>
      <Text style={s.avisoTexto}>{t('panel.finde.texto')}</Text>
      <View style={s.avisoBoton}>
        <Boton titulo={t('panel.finde.boton')} icono="add" variante="tinta" compacto onPress={onPress} />
      </View>
    </View>
  );
}

function FilaDelPanel({ plan, localId, ahora }: { plan: PlanLocal; localId: string; ahora: Date }) {
  const { t, i18n } = useTranslation();
  const s = useEstilos();
  const { c } = useTema();
  const situacion = situacionDe(plan, ahora);
  const rotulo = rotuloDelPanel(plan, t, i18n.language, ahora);
  const pasado = borradorPasado(plan, ahora);
  return (
    <View style={s.filaConAcciones}>
      {/* El ancho va en una View: en la web, Link asChild no reenvía el estilo del Pressable. */}
      <View style={s.enlace}>
        <Link href={{ pathname: '/local/plan/[id]', params: { id: plan.id } }} asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={[plan.titulo, t(`misPlanes.situacion.${situacion}`), rotulo, pasado ? t('panel.fechaPasada') : null].filter(Boolean).join('. ')}>
            <View style={s.fila}>
              <Cartel plan={plan} descripcion={t('plan.cartel', { titulo: plan.titulo })} ancho={72} alto={72} />
              <View style={s.textos}>
                <Text style={s.rotulo}>{rotulo}</Text>
                <Text style={s.nombre} numberOfLines={2}>
                  {plan.titulo}
                </Text>
                <View style={s.abajo}>
                  <EtiquetaEstado texto={t(`misPlanes.situacion.${situacion}`)} tono={TONO[situacion]} />
                  {plan.serie?.activa ? <PastillaLinea texto={t('misPlanes.repetir.etiqueta')} /> : null}
                  {plan.modoEntradas === 'enlace_externo' ? <Text style={s.meta}>{t('misPlanes.clics', { count: plan.clics })}</Text> : null}
                </View>
                {pasado ? (
                  <View style={s.avisoFila}>
                    <Ionicons name="alert-circle-outline" size={16} color={c.error} />
                    <Text style={s.avisoFilaTexto}>{t('panel.fechaPasada')}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </Pressable>
        </Link>
      </View>
      <BotonRedondo
        icono="copy-outline"
        etiqueta={`${t('misPlanes.duplicar')}: ${plan.titulo}`}
        variante="superficie"
        onPress={() => router.push({ pathname: '/local/plan/[id]', params: { id: 'nuevo', local: localId, duplicar: plan.id } })}
      />
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  bloque: { gap: espacio[4], marginTop: espacio[4] },
  nota: { ...texto.xs, color: c.textoSuave },
  vacio: { ...texto.m, color: c.textoSuave },
  pestanas: { flexDirection: 'row', gap: espacio[2], marginTop: espacio[4] },
  grupo: { gap: espacio[3] },
  dia: { flexDirection: 'row', alignItems: 'center', gap: espacio[3], marginTop: espacio[2] },
  diaTexto: { ...texto.dia, color: c.textoSuave },
  diaLinea: { flex: 1, height: 1, backgroundColor: c.linea },
  // Próximo plan
  proximo: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[4], gap: espacio[4] },
  proximoArriba: { flexDirection: 'row', gap: espacio[4] },
  proximoTitulo: { ...texto.seccion, color: c.texto },
  acciones: { flexDirection: 'row', gap: espacio[2] },
  accion: { flex: 1 },
  // Aviso del finde
  aviso: { backgroundColor: pop.amarillo, borderRadius: radio.l, padding: espacio[5], gap: espacio[2] },
  avisoTitulo: { ...texto.seccion, color: pop.tinta },
  avisoTexto: { ...texto.s, fontFamily: fuentes.media, color: pop.tinta },
  avisoBoton: { alignSelf: 'flex-start', marginTop: espacio[2] },
  // Filas
  filaConAcciones: { flexDirection: 'row', alignItems: 'center', gap: espacio[2] },
  enlace: { flex: 1 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio[3] },
  textos: { flex: 1, gap: espacio[1] },
  rotulo: { ...texto.rotulo, color: c.rotulo },
  nombre: { fontFamily: fuentes.negrita, fontSize: 17, lineHeight: 21, color: c.texto },
  meta: { ...texto.xs, color: c.textoSuave },
  abajo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio[2], marginTop: espacio[1] },
  avisoFila: { flexDirection: 'row', alignItems: 'center', gap: espacio[1], marginTop: espacio[1] },
  avisoFilaTexto: { ...texto.xs, fontFamily: fuentes.negrita, color: c.error, flex: 1 },
}));
