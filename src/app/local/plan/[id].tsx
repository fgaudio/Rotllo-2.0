import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Boton } from '@/components/Boton';
import { CampoTexto } from '@/components/CampoTexto';
import { Cargando } from '@/components/Cargando';
import { Cartel } from '@/components/Cartel';
import { Chip } from '@/components/Chip';
import { EstadoVacio } from '@/components/EstadoVacio';
import { EtiquetaEstado } from '@/components/EtiquetaEstado';
import { SelectorColorCartel } from '@/components/SelectorColorCartel';
import { VistaPreviaPlan } from '@/components/VistaPreviaPlan';
import { es } from '@/i18n/es';
import { ESTILOS_CARTEL, TEXTO_CARTEL_MAX } from '@/lib/cartel';
import { formatearDia } from '@/lib/formatos';
import { copiarFotoDePlan, elegirFoto, quitarFotoDePlan, subirFotoDePlan, type FotoElegida } from '@/lib/fotos';
import { obtenerMisLocales, type Local } from '@/lib/locales';
import {
  actualizarSerieDesde,
  aFormulario,
  borrarBorrador,
  cancelarPlan,
  cancelarSerieDesde,
  dejarDeRepetir,
  duplicarDatos,
  MESES_HASTA,
  proximasFechas,
  repetirPlan,
  REPETICIONES,
  sumarMeses,
  cartelDe,
  DESCRIPCION_MAX,
  diasParaElegir,
  EDADES,
  guardarPlan,
  nocheALaQuePertenece,
  obtenerPlanDeLocal,
  PLAN_VACIO,
  planParaVistaPrevia,
  situacionDe,
  TITULO_MAX,
  validarPlan,
  type CampoPlan,
  type DatosPlan,
  type PlanLocal,
} from '@/lib/planesLocal';
import { useCarga } from '@/lib/usePlanes';
import { espacio, radio, texto } from '@/theme/tokens';
import { crearEstilos } from '@/theme/useTema';

const CATEGORIAS = Object.keys(es.categorias) as (keyof typeof es.categorias)[];
// `original`: el plan que se duplica (solo al crear uno nuevo con ?duplicar=<id>).
type Cargado = { locales: Local[]; plan: PlanLocal | null; original: PlanLocal | null };
const SIN_CARGAR: Cargado = { locales: [], plan: null, original: null };
const NOMBRE_REPETICION = { 0: 'no', 1: 'semanal', 2: 'quincenal' } as const;

// Crear o editar un plan (docs/panel-local.md). La ruta es /local/plan/nuevo?local=<id> para
// uno nuevo y /local/plan/<id> para editar. El cartel se ve cambiar mientras se elige.
export default function PlanDelLocalScreen() {
  const {
    id,
    local: localParam,
    duplicar,
    dia: diaParam,
  } = useLocalSearchParams<{
    id: string;
    local?: string;
    duplicar?: string;
    dia?: string; // un plan nuevo que ya empieza con ese día elegido («Crear plan para el finde»)
  }>();
  const { t } = useTranslation();
  const s = useEstilos();
  const esNuevo = id === 'nuevo';

  const cargar = useCallback(async (): Promise<Cargado> => {
    const [locales, plan, original] = await Promise.all([
      obtenerMisLocales(),
      esNuevo ? null : obtenerPlanDeLocal(id),
      esNuevo && duplicar ? obtenerPlanDeLocal(duplicar) : null,
    ]);
    return { locales, plan, original };
  }, [id, esNuevo, duplicar]);
  const { datos: cargado, cargando, error, recargar } = useCarga(cargar, SIN_CARGAR);

  if (cargando) {
    return (
      <View style={[s.pantalla, s.margen]}>
        <Cargando etiqueta={t('comun.cargando')} soloFilas />
      </View>
    );
  }
  if (error) {
    return (
      <View style={s.pantalla}>
        <EstadoVacio titulo={t('comun.error.titulo')} texto={t('misPlanes.errores.red')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
      </View>
    );
  }
  // Para un plan nuevo hace falta un local propio; para editar, que el plan exista y se pueda ver.
  const local = cargado.locales.find((l) => l.id === localParam) ?? cargado.locales[0];
  if (!local || (!esNuevo && !cargado.plan)) {
    return (
      <View style={s.pantalla}>
        <EstadoVacio
          titulo={t('plan.noExiste.titulo')}
          texto={t('misPlanes.noExiste')}
          boton={{
            titulo: t('local.ver'),
            onPress: () => router.replace('/local'),
          }}
        />
      </View>
    );
  }
  return <Formulario key={cargado.plan?.id ?? 'nuevo'} local={local} plan={cargado.plan} original={cargado.original} diaInicial={esNuevo ? (diaParam ?? null) : null} />;
}

type Confirmacion = 'cancelar' | 'borrar' | null;
type Alcance = 'solo' | 'siguientes'; // en un plan que se repite: «Solo esta fecha» o «Esta y las siguientes»

function Formulario({ local, plan, original, diaInicial }: { local: Local; plan: PlanLocal | null; original: PlanLocal | null; diaInicial: string | null }) {
  const { t, i18n } = useTranslation();
  const s = useEstilos();
  const ahora = new Date();
  const situacion = plan ? situacionDe(plan, ahora) : 'borrador';
  const editable = situacion === 'borrador' || situacion === 'publicado';
  const verificado = local.estado === 'verificado';

  const [datos, setDatos] = useState<DatosPlan>(() => {
    if (plan) return aFormulario(plan);
    const base = original ? duplicarDatos(original) : PLAN_VACIO;
    // Solo un día que se pueda elegir en el formulario (de hoy en adelante).
    return diaInicial && diasParaElegir(ahora).includes(diaInicial) ? { ...base, dia: diaInicial } : base;
  });
  // «Se repite» en un plan nuevo: hasta dentro de cuántos meses (null = sin fin).
  const [mesesHasta, setMesesHasta] = useState<number | null>(null);
  const serie = plan?.serie ?? null;
  const [serieParada, setSerieParada] = useState(false);
  const [parando, setParando] = useState(false);
  // Al guardar cambios en una fecha de una serie, primero se pregunta a qué fechas se aplican.
  const [pidiendoAlcance, setPidiendoAlcance] = useState(false);
  const [mal, setMal] = useState<CampoPlan[]>([]);
  const [guardando, setGuardando] = useState<'borrador' | 'publicar' | 'cambios' | null>(null);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<Confirmacion>(null);
  // La foto: una recién elegida (aún sin subir), la que ya tenía el plan, o ninguna.
  const [fotoNueva, setFotoNueva] = useState<FotoElegida | null>(null);
  const [fotoQuitada, setFotoQuitada] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  // Un plan nuevo recibe su id al guardarse; se recuerda para no crearlo dos veces si la foto falla.
  const [idGuardado, setIdGuardado] = useState(plan?.id);
  // Un plan duplicado usa la foto del original mientras no se elija otra.
  const fotoHeredada = !plan && original?.fotoRuta ? { ruta: original.fotoRuta, url: original.fotoUrl } : null;
  const fotoVisible = fotoNueva?.uri ?? (fotoQuitada ? null : (plan?.fotoUrl ?? fotoHeredada?.url ?? null));
  const [motivo, setMotivo] = useState('');
  const [viendoPrevia, setViendoPrevia] = useState(false);
  const [actuando, setActuando] = useState(false);

  const cambiar = (cambios: Partial<DatosPlan>, ...campos: CampoPlan[]) => {
    setDatos((antes) => ({ ...antes, ...cambios }));
    if (campos.length > 0) setMal((antes) => antes.filter((campo) => !campos.includes(campo)));
    setErrorGuardar(null);
  };
  const fallo = (campo: CampoPlan) => (mal.includes(campo) ? t(`misPlanes.errores.${campo}`) : null);

  // Lo que se guarda: en un plan nuevo que se repite, «hasta» sale del día elegido y los meses.
  const repetirHasta = serie ? datos.repetirHasta : datos.repetir && mesesHasta && datos.dia ? sumarMeses(datos.dia, mesesHasta) : null;
  const datosFinales: DatosPlan = { ...datos, repetirHasta };

  const guardar = async (modo: 'borrador' | 'publicar' | 'cambios', alcance?: Alcance) => {
    if (guardando) return;
    // Al editar un plan ya publicado no se vuelve a exigir que la fecha sea futura si no se ha tocado.
    const errores = validarPlan(datosFinales, plan && modo === 'cambios' && aFormulario(plan).dia === datos.dia && aFormulario(plan).hora === datos.hora ? new Date(0) : ahora);
    setMal(errores);
    if (errores.length > 0) return setErrorGuardar(t('misPlanes.errores.revisa'));
    // Una fecha de una serie activa: primero, ¿solo esta o también las siguientes?
    if (serie && serie.activa && !serieParada && modo === 'cambios' && !alcance) return setPidiendoAlcance(true);
    setPidiendoAlcance(false);
    setErrorGuardar(null);
    setGuardando(modo);
    const resultado = await guardarPlan(local.id, datosFinales, {
      id: idGuardado,
      publicar: modo === 'publicar',
    });
    if (!resultado.ok) {
      setGuardando(null);
      const clave = {
        'sin-verificar': 'sinVerificar',
        'sin-permiso': 'errores.sinPermiso',
        'no-editable': 'yaNoEditable',
        'sin-servicio': 'errores.red',
        red: 'errores.red',
      } as const;
      return setErrorGuardar(t(`misPlanes.${clave[resultado.error]}`));
    }
    // El plan ya está guardado. Ahora la foto: subir la nueva o quitar la que había.
    setIdGuardado(resultado.valor);
    if (fotoNueva) {
      const subida = await subirFotoDePlan(resultado.valor, fotoNueva);
      if (!subida.ok) {
        setGuardando(null);
        return setErrorGuardar(t(subida.error === 'formato' ? 'misPlanes.foto.formato' : subida.error === 'grande' ? 'misPlanes.foto.grande' : 'misPlanes.foto.errorSubir'));
      }
    } else if (fotoQuitada && plan?.fotoUrl) {
      await quitarFotoDePlan(resultado.valor);
    } else if (fotoHeredada && !fotoQuitada) {
      const copiada = await copiarFotoDePlan(resultado.valor, fotoHeredada.ruta);
      if (!copiada.ok) {
        setGuardando(null);
        return setErrorGuardar(t('misPlanes.foto.errorSubir'));
      }
    }
    // Y la repetición: va al final porque la serie copia la foto que ya tiene el plan.
    if (!serie && datos.repetir) {
      const repetido = await repetirPlan(resultado.valor, datos.repetir, repetirHasta);
      if (!repetido.ok) {
        setGuardando(null);
        return setErrorGuardar(t('misPlanes.repetir.error'));
      }
    } else if (serie && alcance === 'siguientes') {
      const actualizado = await actualizarSerieDesde(resultado.valor);
      if (!actualizado.ok) {
        setGuardando(null);
        return setErrorGuardar(t('misPlanes.errores.red'));
      }
    }
    setGuardando(null);
    router.back();
  };

  const pararSerie = async () => {
    if (!serie || parando) return;
    setParando(true);
    const resultado = await dejarDeRepetir(serie.id);
    setParando(false);
    if (!resultado.ok) return setErrorGuardar(t(resultado.error === 'sin-permiso' ? 'misPlanes.errores.sinPermiso' : 'misPlanes.errores.red'));
    setSerieParada(true);
  };

  const elegir = async () => {
    setErrorFoto(null);
    const eleccion = await elegirFoto();
    if (!eleccion.ok) return setErrorFoto(t(eleccion.error === 'permiso' ? 'misPlanes.foto.permiso' : 'misPlanes.foto.formato'));
    if (!eleccion.valor) return; // cerró la galería sin elegir
    setFotoNueva(eleccion.valor);
    setFotoQuitada(false);
    setErrorGuardar(null);
  };
  const quitarFoto = () => {
    setFotoNueva(null);
    setFotoQuitada(true);
    setErrorFoto(null);
  };

  const confirmar = async (alcance: Alcance = 'solo') => {
    if (!plan || actuando) return;
    setActuando(true);
    const resultado =
      confirmando === 'cancelar'
        ? alcance === 'siguientes'
          ? await cancelarSerieDesde(plan.id, motivo)
          : await cancelarPlan(plan.id, motivo)
        : await borrarBorrador(plan.id);
    setActuando(false);
    if (!resultado.ok) return setErrorGuardar(t(resultado.error === 'sin-permiso' ? 'misPlanes.errores.sinPermiso' : 'misPlanes.errores.red'));
    router.back();
  };

  const dias = diasParaElegir(ahora);
  const nombreDia = (clave: string, i: number) =>
    i === 0 ? t('cuando.hoy') : i === 1 ? t('cuando.manana') : formatearDia(new Date(`${clave}T00:00:00Z`), i18n.language, 'agenda').replace(/^(\p{L}{3})\p{L}*/u, '$1');
  // Si el plan que se edita es de un día que ya no está en la lista (pasado o muy lejano), se añade.
  const diasConElegido = datos.dia && !dias.includes(datos.dia) ? [datos.dia, ...dias] : dias;
  const noche = datos.dia ? nocheALaQuePertenece(datos.dia, datos.hora) : null;
  const diaCorto = (clave: string) => formatearDia(new Date(`${clave}T00:00:00Z`), i18n.language, 'agenda').replace(/^(\p{L}{3})\p{L}*/u, '$1');
  const repite = serie ? t(serie.cadaSemanas === 2 ? 'misPlanes.repetir.serieQuincenal' : 'misPlanes.repetir.serieSemanal') : '';
  const textoSerie = serie?.hasta ? t('misPlanes.repetir.serieHasta', { repite, dia: formatearDia(new Date(`${serie.hasta}T00:00:00Z`), i18n.language, 'largo') }) : repite;

  const vistaPrevia = {
    id: plan?.id ?? `nuevo-${local.id}`,
    titulo: datos.titulo.trim() || t('misPlanes.tituloPlaceholder'),
    categoria: datos.categoria ?? '',
    fotoUrl: fotoVisible,
    cartel: cartelDe(datos),
  };

  return (
    <SafeAreaView style={s.pantalla} edges={['bottom']}>
      <KeyboardAvoidingView style={s.pantalla} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.cuerpo} keyboardShouldPersistTaps="handled">
          <View style={s.cabecera}>
            <Text style={s.titulo} accessibilityRole="header">
              {plan ? t('misPlanes.editar') : t('misPlanes.nuevo')}
            </Text>
            <Text style={s.local}>{local.nombre}</Text>
            {plan ? (
              <EtiquetaEstado
                texto={t(`misPlanes.situacion.${situacion}`)}
                tono={situacion === 'publicado' ? 'bien' : situacion === 'borrador' ? 'espera' : situacion === 'cancelado' ? 'mal' : 'neutro'}
              />
            ) : null}
            {!editable ? <Text style={s.aviso}>{t('misPlanes.yaNoEditable')}</Text> : null}
            {editable && !verificado ? <Text style={s.aviso}>{t('misPlanes.sinVerificar')}</Text> : null}
            {original ? <Text style={s.aviso}>{t('misPlanes.duplicado')}</Text> : null}
            {editable ? (
              <Boton
                titulo={t('misPlanes.vistaPrevia.boton')}
                ayuda={t('misPlanes.vistaPrevia.ayuda')}
                icono="eye-outline"
                variante="superficie"
                compacto
                onPress={() => setViendoPrevia(true)}
              />
            ) : null}
          </View>

          <Seccion titulo={t('misPlanes.basico')}>
            <CampoTexto
              etiqueta={t('misPlanes.tituloCampo')}
              valor={datos.titulo}
              onCambio={(titulo) => cambiar({ titulo }, 'titulo')}
              placeholder={t('misPlanes.tituloPlaceholder')}
              maxLength={TITULO_MAX}
              editable={editable}
              error={fallo('titulo')}
            />
            <Grupo etiqueta={t('misPlanes.categoria')} error={fallo('categoria')}>
              {CATEGORIAS.map((slug) => (
                <Chip key={slug} etiqueta={t(`categorias.${slug}`)} activo={datos.categoria === slug} onPress={() => editable && cambiar({ categoria: slug }, 'categoria')} />
              ))}
            </Grupo>
            <CampoTexto
              etiqueta={t('misPlanes.descripcion')}
              valor={datos.descripcion}
              onCambio={(descripcion) => cambiar({ descripcion })}
              placeholder={t('misPlanes.descripcionPlaceholder')}
              maxLength={DESCRIPCION_MAX}
              multiline
              numberOfLines={4}
              editable={editable}
            />
          </Seccion>

          <Seccion titulo={t('misPlanes.cuando')}>
            <View style={s.grupo}>
              <Text style={s.etiqueta}>{t('misPlanes.dia')}</Text>
              {/* A sangre (sin margen) para que se vea que la fila sigue hacia la derecha. */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.sangre} contentContainerStyle={s.dias} accessibilityRole="radiogroup">
                {diasConElegido.map((clave) => (
                  <Chip key={clave} etiqueta={nombreDia(clave, dias.indexOf(clave))} activo={datos.dia === clave} onPress={() => editable && cambiar({ dia: clave }, 'dia', 'hora')} />
                ))}
              </ScrollView>
              {fallo('dia') ? (
                <Text style={s.error} accessibilityRole="alert">
                  {fallo('dia')}
                </Text>
              ) : null}
            </View>
            <View style={s.dosColumnas}>
              <View style={s.columna}>
                <CampoTexto
                  etiqueta={t('misPlanes.hora')}
                  valor={datos.hora}
                  onCambio={(hora) => cambiar({ hora }, 'hora')}
                  placeholder={t('misPlanes.horaPlaceholder')}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  editable={editable}
                  conError={mal.includes('hora')}
                />
              </View>
              <View style={s.columna}>
                <CampoTexto
                  etiqueta={t('misPlanes.horaFin')}
                  valor={datos.horaFin}
                  onCambio={(horaFin) => cambiar({ horaFin }, 'horaFin')}
                  placeholder={t('misPlanes.horaFinPlaceholder')}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  editable={editable}
                  conError={mal.includes('horaFin')}
                />
              </View>
            </View>
            {(fallo('hora') ?? fallo('horaFin')) ? (
              <Text style={s.error} accessibilityRole="alert">
                {fallo('hora') ?? fallo('horaFin')}
              </Text>
            ) : noche ? (
              <Text style={s.nota}>
                {t('misPlanes.madrugada', {
                  dia: formatearDia(noche, i18n.language, 'agenda'),
                })}
              </Text>
            ) : null}

            {/* Se repite (docs/panel-local.md, ronda 5) */}
            {serie ? (
              <View style={s.grupo}>
                <Text style={s.etiqueta}>{t('misPlanes.repetir.titulo')}</Text>
                {serie.activa && !serieParada ? (
                  <>
                    <Text style={s.ayuda}>{textoSerie}</Text>
                    {editable ? (
                      <Boton titulo={t('misPlanes.repetir.dejar')} ayuda={t('misPlanes.repetir.dejarAyuda')} icono="stop-circle-outline" variante="superficie" compacto cargando={parando} onPress={pararSerie} />
                    ) : null}
                  </>
                ) : (
                  <Text style={s.ayuda} accessibilityLiveRegion="polite">
                    {serieParada ? `${t('misPlanes.repetir.dejarHecho')} ` : ''}
                    {t('misPlanes.repetir.parada')}
                  </Text>
                )}
              </View>
            ) : editable ? (
              <View style={s.grupo}>
                <Text style={s.etiqueta}>{t('misPlanes.repetir.titulo')}</Text>
                <View style={s.chips} accessibilityRole="radiogroup">
                  {REPETICIONES.map((cada) => (
                    <Chip key={cada} etiqueta={t(`misPlanes.repetir.${NOMBRE_REPETICION[cada]}`)} activo={datos.repetir === cada} onPress={() => cambiar({ repetir: cada }, 'repetirHasta')} />
                  ))}
                </View>
                {datos.repetir ? (
                  <>
                    <Text style={s.etiqueta}>{t('misPlanes.repetir.hasta')}</Text>
                    <View style={s.chips} accessibilityRole="radiogroup">
                      {MESES_HASTA.map((meses) => (
                        <Chip
                          key={meses ?? 'sin-fin'}
                          etiqueta={meses ? t('misPlanes.repetir.meses', { count: meses }) : t('misPlanes.repetir.sinFin')}
                          activo={mesesHasta === meses}
                          onPress={() => {
                            setMesesHasta(meses);
                            cambiar({}, 'repetirHasta');
                          }}
                        />
                      ))}
                    </View>
                    {datos.dia ? (
                      <Text style={s.ayuda}>
                        {t('misPlanes.repetir.proximas', { fechas: proximasFechas(datos.dia, datos.repetir, repetirHasta).map(diaCorto).join(', ') })}
                      </Text>
                    ) : null}
                    <Text style={s.ayuda}>{t('misPlanes.repetir.ayuda')}</Text>
                    {fallo('repetirHasta') ? (
                      <Text style={s.error} accessibilityRole="alert">
                        {fallo('repetirHasta')}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </View>
            ) : null}
          </Seccion>

          <Seccion titulo={t('misPlanes.precioTitulo')}>
            <View style={s.chips} accessibilityRole="radiogroup">
              <Chip etiqueta={t('misPlanes.gratis')} activo={datos.gratis} onPress={() => editable && cambiar({ gratis: true }, 'precio')} />
              <Chip etiqueta={t('misPlanes.dePago')} activo={!datos.gratis} onPress={() => editable && cambiar({ gratis: false })} />
            </View>
            {datos.gratis ? null : (
              <CampoTexto
                etiqueta={t('misPlanes.precio')}
                valor={datos.precio}
                onCambio={(precio) => cambiar({ precio }, 'precio')}
                placeholder={t('misPlanes.precioPlaceholder')}
                keyboardType="decimal-pad"
                maxLength={7}
                editable={editable}
                error={fallo('precio')}
              />
            )}
            <Grupo etiqueta={t('misPlanes.entrada')}>
              <Chip etiqueta={t('misPlanes.sinTicketera')} activo={!datos.conTicketera} onPress={() => editable && cambiar({ conTicketera: false }, 'urlTicketera')} />
              <Chip etiqueta={t('misPlanes.conTicketera')} activo={datos.conTicketera} onPress={() => editable && cambiar({ conTicketera: true })} />
            </Grupo>
            {datos.conTicketera ? (
              <CampoTexto
                etiqueta={t('misPlanes.url')}
                valor={datos.urlTicketera}
                onCambio={(urlTicketera) => cambiar({ urlTicketera }, 'urlTicketera')}
                placeholder={t('misPlanes.urlPlaceholder')}
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
                editable={editable}
                error={fallo('urlTicketera')}
              />
            ) : null}
            <Grupo etiqueta={t('misPlanes.edad')}>
              {EDADES.map((edad) => (
                <Chip key={edad} etiqueta={t('plan.edadMinima', { edad })} activo={datos.edadMinima === edad} onPress={() => editable && cambiar({ edadMinima: edad })} />
              ))}
            </Grupo>
          </Seccion>

          <Seccion titulo={t('misPlanes.cartel')}>
            <Text style={s.ayuda}>{t('misPlanes.cartelAyuda')}</Text>
            <View style={s.vistaPrevia}>
              <Cartel plan={vistaPrevia} descripcion={t('plan.cartel', { titulo: vistaPrevia.titulo })} ancho={240} alto={300} />
              {fotoVisible ? <Text style={s.pie}>{t('misPlanes.foto.enFicha')}</Text> : null}
            </View>
            {fotoVisible ? (
              <>
                {/* Con foto se enseña también el recorte apaisado del feed, para que no haya sorpresas. */}
                <View style={s.vistaPrevia}>
                  <Cartel plan={vistaPrevia} descripcion="" ancho={240} alto={158} />
                  <Text style={s.pie}>{t('misPlanes.foto.enFeed')}</Text>
                </View>
                <Text style={s.ayuda}>{t('misPlanes.foto.conFoto')}</Text>
              </>
            ) : null}
            {editable ? (
              <View style={s.grupo}>
                <Boton titulo={fotoVisible ? t('misPlanes.foto.cambiar') : t('misPlanes.foto.subir')} icono="image-outline" variante="superficie" onPress={elegir} />
                {fotoVisible ? <Boton titulo={t('misPlanes.foto.quitar')} variante="texto" onPress={quitarFoto} /> : <Text style={s.ayuda}>{t('misPlanes.foto.ayuda')}</Text>}
                {errorFoto ? (
                  <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                    {errorFoto}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {fotoVisible ? null : (
              <>
                <Grupo etiqueta={t('misPlanes.estilo')}>
                  <Chip etiqueta={t('misPlanes.automatico')} activo={datos.cartelEstilo === null} onPress={() => editable && cambiar({ cartelEstilo: null })} />
                  {ESTILOS_CARTEL.map((estilo) => (
                    <Chip key={estilo} etiqueta={t(`misPlanes.estilos.${estilo}`)} activo={datos.cartelEstilo === estilo} onPress={() => editable && cambiar({ cartelEstilo: estilo })} />
                  ))}
                </Grupo>
                <View style={s.grupo}>
                  <Text style={s.etiqueta}>{t('misPlanes.color')}</Text>
                  <SelectorColorCartel valor={datos.cartelColor} onCambio={(cartelColor) => editable && cambiar({ cartelColor })} />
                </View>
                <CampoTexto
                  etiqueta={t('misPlanes.textoCartel')}
                  valor={datos.cartelTexto}
                  onCambio={(cartelTexto) => cambiar({ cartelTexto }, 'cartelTexto')}
                  placeholder={t('misPlanes.textoCartelPlaceholder')}
                  maxLength={TEXTO_CARTEL_MAX}
                  editable={editable}
                  error={fallo('cartelTexto')}
                />
              </>
            )}
          </Seccion>

          {plan && situacion === 'publicado' ? (
            <View style={s.grupo}>
              <Boton titulo={t('compartir.paraStories')} icono="logo-instagram" variante="superficie" onPress={() => router.push({ pathname: '/compartir/[id]', params: { id: plan.id } })} />
            </View>
          ) : null}

          {/* Cancelar o borrar piden confirmación aquí mismo (un diálogo del sistema no funciona en la web). */}
          {plan && editable ? (
            confirmando ? (
              <View style={s.confirmacion}>
                <Text style={s.confirmacionTitulo} accessibilityRole="header">
                  {confirmando === 'cancelar' ? t('misPlanes.cancelarTitulo') : t('misPlanes.borrar')}
                </Text>
                {confirmando === 'cancelar' ? (
                  <>
                    <Text style={s.ayuda}>{t('misPlanes.cancelarTexto')}</Text>
                    <CampoTexto etiqueta={t('misPlanes.motivo')} valor={motivo} onCambio={setMotivo} maxLength={200} />
                  </>
                ) : null}
                <Boton titulo={confirmando === 'cancelar' ? t('misPlanes.cancelarNo') : t('misPlanes.borrarNo')} variante="superficie" desactivado={actuando} onPress={() => setConfirmando(null)} />
                {confirmando === 'cancelar' && serie && serie.activa && !serieParada ? (
                  <>
                    <Boton titulo={t('misPlanes.repetir.cancelarSolo')} variante="peligro" cargando={actuando} onPress={() => confirmar('solo')} />
                    <Boton titulo={t('misPlanes.repetir.cancelarSiguientes')} variante="peligro" desactivado={actuando} onPress={() => confirmar('siguientes')} />
                  </>
                ) : (
                  <Boton titulo={confirmando === 'cancelar' ? t('misPlanes.cancelarSi') : t('misPlanes.borrarSi')} variante="peligro" cargando={actuando} onPress={() => confirmar()} />
                )}
              </View>
            ) : (
              <Boton
                titulo={situacion === 'publicado' ? t('misPlanes.cancelarPlan') : t('misPlanes.borrar')}
                variante="texto"
                onPress={() => setConfirmando(situacion === 'publicado' ? 'cancelar' : 'borrar')}
              />
            )
          ) : null}
        </ScrollView>

        {editable ? (
          <View style={s.abajo}>
            {errorGuardar ? (
              <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                {errorGuardar}
              </Text>
            ) : null}
            {pidiendoAlcance ? (
              <View style={s.grupo}>
                <Text style={s.etiqueta} accessibilityRole="header">
                  {t('misPlanes.repetir.alcance')}
                </Text>
                <Boton titulo={t('misPlanes.repetir.siguientes')} onPress={() => guardar('cambios', 'siguientes')} />
                <Boton titulo={t('misPlanes.repetir.soloEsta')} variante="superficie" onPress={() => guardar('cambios', 'solo')} />
                <Boton titulo={t('comun.volver')} variante="texto" onPress={() => setPidiendoAlcance(false)} />
              </View>
            ) : situacion === 'publicado' ? (
              <Boton titulo={t('misPlanes.guardarCambios')} cargando={guardando === 'cambios'} onPress={() => guardar('cambios')} />
            ) : (
              <View style={s.dosColumnas}>
                <View style={s.columna}>
                  <Boton titulo={t('misPlanes.guardarBorrador')} variante="superficie" cargando={guardando === 'borrador'} desactivado={guardando === 'publicar'} onPress={() => guardar('borrador')} />
                </View>
                <View style={s.columna}>
                  <Boton titulo={t('misPlanes.publicar')} cargando={guardando === 'publicar'} desactivado={!verificado || guardando === 'borrador'} onPress={() => guardar('publicar')} />
                </View>
              </View>
            )}
          </View>
        ) : null}
      </KeyboardAvoidingView>
      {/* Solo se monta al abrirla: así usa lo que hay escrito en ese momento. */}
      {viendoPrevia ? <VistaPrevia datos={datos} local={local} plan={plan} fotoUrl={fotoVisible} alCerrar={() => setViendoPrevia(false)} /> : null}
    </SafeAreaView>
  );
}

// Convierte lo escrito en un plan para enseñarlo. No guarda ni sube nada.
function VistaPrevia({ datos, local, plan, fotoUrl, alCerrar }: { datos: DatosPlan; local: Local; plan: PlanLocal | null; fotoUrl: string | null; alCerrar: () => void }) {
  const { t } = useTranslation();
  const previa = planParaVistaPrevia(datos, local, {
    id: plan?.id,
    fotoUrl,
    ahora: new Date(),
    rellenos: { titulo: t('misPlanes.vistaPrevia.tituloRelleno'), descripcion: t('misPlanes.vistaPrevia.descripcionRelleno') },
  });
  return <VistaPreviaPlan visible alCerrar={alCerrar} plan={previa.plan} fechaProvisional={previa.fechaProvisional} sinMapa={previa.sinMapa} />;
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  const s = useEstilos();
  return (
    <View style={s.seccion}>
      <Text style={s.seccionTitulo} accessibilityRole="header">
        {titulo}
      </Text>
      {children}
    </View>
  );
}

// Una etiqueta con sus opciones (chips) debajo y, si hay, el error.
function Grupo({ etiqueta, error, children }: { etiqueta: string; error?: string | null; children: ReactNode }) {
  const s = useEstilos();
  return (
    <View style={s.grupo}>
      <Text style={s.etiqueta}>{etiqueta}</Text>
      <View style={s.chips} accessibilityRole="radiogroup">
        {children}
      </View>
      {error ? (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  margen: { padding: espacio[4] },
  cuerpo: {
    paddingHorizontal: espacio[4],
    paddingTop: espacio[2],
    paddingBottom: espacio[8],
    gap: espacio[8],
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  cabecera: { gap: espacio[2] },
  titulo: { ...texto.titulo, color: c.texto },
  local: { ...texto.m, color: c.textoSuave },
  aviso: {
    ...texto.s,
    color: c.texto,
    backgroundColor: c.superficie,
    borderRadius: radio.m,
    padding: espacio[3],
    marginTop: espacio[2],
  },
  seccion: { gap: espacio[5] },
  seccionTitulo: { ...texto.seccion, color: c.texto },
  grupo: { gap: espacio[3] },
  etiqueta: {
    ...texto.xs,
    fontFamily: texto.l.fontFamily,
    color: c.textoSuave,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio[2] },
  sangre: { marginHorizontal: -espacio[4] },
  dias: { gap: espacio[2], paddingHorizontal: espacio[4] },
  dosColumnas: { flexDirection: 'row', gap: espacio[3] },
  columna: { flex: 1 },
  ayuda: { ...texto.s, color: c.textoSuave },
  nota: { ...texto.s, color: c.textoSuave, marginTop: -espacio[2] },
  vistaPrevia: { alignItems: 'center', gap: espacio[2] },
  pie: { ...texto.xs, color: c.textoTenue },
  confirmacion: {
    backgroundColor: c.superficie,
    borderRadius: radio.l,
    padding: espacio[5],
    gap: espacio[3],
  },
  confirmacionTitulo: { ...texto.seccion, color: c.texto },
  error: { ...texto.s, color: c.error },
  abajo: {
    paddingHorizontal: espacio[4],
    paddingTop: espacio[3],
    paddingBottom: espacio[3],
    gap: espacio[2],
    borderTopWidth: 1,
    borderTopColor: c.linea,
    backgroundColor: c.fondo,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
}));
