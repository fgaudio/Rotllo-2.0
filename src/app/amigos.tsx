import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { CampoTexto } from '@/components/CampoTexto';
import { Cargando } from '@/components/Cargando';
import { EstadoVacio } from '@/components/EstadoVacio';
import { PedirNombre } from '@/components/PedirNombre';
import {
  bloquear,
  desbloquear,
  miEnlaceAmistad,
  nuevoEnlaceAmistad,
  obtenerAmigos,
  pedirAmistad,
  quitarAmistad,
  responderAmistad,
  type Amigos,
  type ErrorAmigos,
  type Persona,
} from '@/lib/amigos';
import { compartirEnlace } from '@/lib/compartir';
import { enlaceAmistad, enlaceWhatsApp } from '@/lib/enlaces';
import { limpiarUsuario, MAX_USUARIO, useMiNombre } from '@/lib/nombre';
import { siguientePaso, useSesion } from '@/lib/sesion';
import { useCarga } from '@/lib/usePlanes';
import { espacio, radio, texto, zonaTactilMinima } from '@/theme/tokens';
import { crearEstilos, useTema } from '@/theme/useTema';

// Amigos (docs/amigos.md): añadir con tu enlace o su @usuario, solicitudes, tu lista y bloqueados.
// Sin contactos ni buscador. Solo tú ves tu lista.
export default function AmigosScreen() {
  const { t } = useTranslation();
  const s = useEstilos();
  const paso = siguientePaso(useSesion());
  const nombre = useMiNombre();

  return (
    <KeyboardAvoidingView style={s.pantalla} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: t('amigos.titulo') }} />
      <ScrollView contentContainerStyle={s.contenido} keyboardShouldPersistTaps="handled">
        <View style={s.cabecera}>
          <Text style={s.titulo} accessibilityRole="header">
            {t('amigos.titulo')}
          </Text>
          <Text style={s.intro}>{t('amigos.intro')}</Text>
        </View>
        {paso === 'esperar' || (paso === 'listo' && nombre === 'cargando') ? (
          <Cargando etiqueta={t('comun.cargando')} soloFilas />
        ) : paso !== 'listo' ? (
          <View style={s.tarjeta}>
            <Text style={s.texto}>{t('perfil.entrar.texto')}</Text>
            <Boton titulo={t('perfil.entrar.boton')} onPress={() => router.push(paso === 'fecha-nacimiento' ? '/entrar/edad' : '/entrar')} />
          </View>
        ) : nombre === null ? (
          <PedirNombre />
        ) : (
          <Contenido />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const SIN_AMIGOS: Amigos = { amigos: [], recibidas: [], enviadas: [], bloqueados: [] };
const cargarAmigos = async () => {
  const amigos = await obtenerAmigos();
  if (!amigos) throw new Error('sin conexión');
  return amigos;
};

type Confirmar = { tipo: 'quitar' | 'bloquear'; persona: Persona } | null;

function Contenido() {
  const { t } = useTranslation();
  const s = useEstilos();
  const { datos, cargando, error, recargar } = useCarga(cargarAmigos, SIN_AMIGOS);
  useFocusEffect(recargar);
  const [abierto, setAbierto] = useState<string | null>(null); // amigo con las opciones abiertas
  const [confirmar, setConfirmar] = useState<Confirmar>(null);
  const [haciendo, setHaciendo] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);

  const hacer = async (clave: string, accion: () => Promise<{ ok: boolean }>) => {
    setFallo(null);
    setHaciendo(clave);
    const r = await accion();
    setHaciendo(null);
    if (!r.ok) return setFallo(t('amigos.errores.red'));
    setConfirmar(null);
    setAbierto(null);
    recargar();
  };

  return (
    <>
      <Anadir alCambiar={recargar} />

      {fallo ? (
        <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {fallo}
        </Text>
      ) : null}

      {cargando && datos === SIN_AMIGOS ? (
        <Cargando etiqueta={t('comun.cargando')} soloFilas />
      ) : error ? (
        <EstadoVacio titulo={t('comun.error.titulo')} texto={t('amigos.errorCargar')} boton={{ titulo: t('comun.error.boton'), onPress: recargar }} />
      ) : (
        <>
          {datos.recibidas.length > 0 ? (
            <Seccion titulo={t('amigos.recibidas.rotulo')}>
              {datos.recibidas.map((p) => (
                <Fila key={p.userId} persona={p}>
                  <View style={s.acciones}>
                    <Boton
                      titulo={t('amigos.recibidas.aceptar')}
                      compacto
                      cargando={haciendo === `aceptar-${p.userId}`}
                      onPress={() => hacer(`aceptar-${p.userId}`, () => responderAmistad(p.userId, true))}
                    />
                    <Boton
                      titulo={t('amigos.recibidas.rechazar')}
                      variante="texto"
                      compacto
                      cargando={haciendo === `rechazar-${p.userId}`}
                      onPress={() => hacer(`rechazar-${p.userId}`, () => responderAmistad(p.userId, false))}
                    />
                  </View>
                </Fila>
              ))}
            </Seccion>
          ) : null}

          <Seccion titulo={t('amigos.lista.rotulo')}>
            {datos.amigos.length === 0 ? <Text style={s.texto}>{t('amigos.lista.vacio')}</Text> : null}
            {datos.amigos.map((p) => {
              const confirmando = confirmar?.persona.userId === p.userId ? confirmar.tipo : null;
              return (
                <Fila key={p.userId} persona={p} opciones={{ abierto: abierto === p.userId, alternar: () => setAbierto(abierto === p.userId ? null : p.userId) }}>
                  {confirmando ? (
                    <View style={s.confirmar}>
                      <Text style={s.confirmarTitulo}>{t(`amigos.lista.${confirmando}Titulo`, { nombre: p.nombre })}</Text>
                      <Text style={s.texto}>{t(`amigos.lista.${confirmando}Texto`)}</Text>
                      <Boton
                        titulo={t(`amigos.lista.${confirmando}Si`)}
                        variante="peligro"
                        compacto
                        cargando={haciendo === p.userId}
                        onPress={() => hacer(p.userId, () => (confirmando === 'quitar' ? quitarAmistad(p.userId) : bloquear(p.userId)))}
                      />
                      <Boton titulo={t('amigos.lista.no')} variante="texto" compacto desactivado={haciendo === p.userId} onPress={() => setConfirmar(null)} />
                    </View>
                  ) : abierto === p.userId ? (
                    <View style={s.acciones}>
                      <Boton titulo={t('amigos.lista.quitar')} variante="superficie" compacto onPress={() => setConfirmar({ tipo: 'quitar', persona: p })} />
                      <Boton titulo={t('amigos.lista.bloquear')} variante="texto" compacto onPress={() => setConfirmar({ tipo: 'bloquear', persona: p })} />
                    </View>
                  ) : null}
                </Fila>
              );
            })}
          </Seccion>

          {datos.enviadas.length > 0 ? (
            <Seccion titulo={t('amigos.enviadas.rotulo')}>
              {datos.enviadas.map((p) => (
                <Fila key={p.userId} persona={p}>
                  <Boton
                    titulo={t('amigos.enviadas.cancelar')}
                    variante="texto"
                    compacto
                    cargando={haciendo === `cancelar-${p.userId}`}
                    onPress={() => hacer(`cancelar-${p.userId}`, () => quitarAmistad(p.userId))}
                  />
                </Fila>
              ))}
            </Seccion>
          ) : null}

          {datos.bloqueados.length > 0 ? (
            <Seccion titulo={t('amigos.bloqueados.rotulo')}>
              {datos.bloqueados.map((p) => (
                <Fila key={p.userId} persona={p}>
                  <Boton
                    titulo={t('amigos.bloqueados.desbloquear')}
                    variante="superficie"
                    compacto
                    cargando={haciendo === `desbloquear-${p.userId}`}
                    onPress={() => hacer(`desbloquear-${p.userId}`, () => desbloquear(p.userId))}
                  />
                </Fila>
              ))}
            </Seccion>
          ) : null}
        </>
      )}
    </>
  );
}

// Añadir: tu enlace (WhatsApp o el menú de compartir), pedir por @usuario y cambiar tu enlace.
function Anadir({ alCambiar }: { alCambiar: () => void }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const [usuario, setUsuario] = useState('');
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [confirmarEnlace, setConfirmarEnlace] = useState(false);
  const [cambiando, setCambiando] = useState(false);

  const mensajeError = (e: ErrorAmigos) =>
    e === 'no-existe'
      ? t('amigos.errores.noExiste')
      : e === 'la-bloqueaste'
        ? t('amigos.errores.laBloqueaste')
        : e === 'demasiadas'
          ? t('amigos.errores.demasiadas')
          : e === 'eres-tu'
            ? t('amigos.errores.eresTu')
            : t('amigos.errores.red');

  const conEnlace = async (usar: (url: string) => Promise<void> | void) => {
    setAviso(null);
    const r = await miEnlaceAmistad();
    if (!r.ok) return setAviso({ texto: t('amigos.errores.red'), error: true });
    await usar(enlaceAmistad(r.valor));
  };

  const pedir = async () => {
    const limpio = limpiarUsuario(usuario);
    if (!limpio) return setAviso({ texto: t('amigos.errores.usuario'), error: true });
    setAviso(null);
    setPidiendo(true);
    const r = await pedirAmistad(limpio);
    setPidiendo(false);
    if (!r.ok) return setAviso({ texto: mensajeError(r.error), error: true });
    setUsuario('');
    setAviso({ texto: r.valor === 'aceptada' ? t('amigos.anadir.yaAmigos') : t('amigos.anadir.enviada'), error: false });
    alCambiar();
  };

  const cambiarEnlace = async () => {
    setCambiando(true);
    const r = await nuevoEnlaceAmistad();
    setCambiando(false);
    setConfirmarEnlace(false);
    setAviso(r.ok ? { texto: t('amigos.anadir.enlaceCambiado'), error: false } : { texto: t('amigos.errores.red'), error: true });
  };

  return (
    <Seccion titulo={t('amigos.anadir.rotulo')}>
      <Boton
        titulo={t('amigos.anadir.whatsapp')}
        icono="logo-whatsapp"
        onPress={() => conEnlace((url) => Linking.openURL(enlaceWhatsApp(t('amigos.anadir.mensaje', { url }))).then(() => undefined))}
      />
      <Boton
        titulo={t('amigos.anadir.otro')}
        icono="share-outline"
        variante="superficie"
        onPress={() =>
          conEnlace(async (url) => {
            const mensaje = t('amigos.anadir.mensaje', { url });
            if ((await compartirEnlace(t('amigos.titulo'), url, mensaje)) === 'copiado') setAviso({ texto: t('amigos.anadir.copiado'), error: false });
          })
        }
      />
      <View style={s.tarjeta}>
        <CampoTexto
          etiqueta={t('amigos.anadir.usuario')}
          valor={usuario}
          onCambio={setUsuario}
          placeholder={t('amigos.anadir.placeholder')}
          maxLength={MAX_USUARIO + 1}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="send"
          onSubmitEditing={pedir}
        />
        <Boton titulo={t('amigos.anadir.pedir')} icono="person-add-outline" variante="superficie" compacto cargando={pidiendo} onPress={pedir} />
      </View>
      {aviso ? (
        <Text style={aviso.error ? s.error : s.aviso} accessibilityRole={aviso.error ? 'alert' : undefined} accessibilityLiveRegion="polite">
          {aviso.texto}
        </Text>
      ) : null}
      {confirmarEnlace ? (
        <View style={s.confirmar}>
          <Text style={s.texto}>{t('amigos.anadir.nuevoEnlaceTexto')}</Text>
          <Boton titulo={t('amigos.anadir.nuevoEnlaceSi')} variante="superficie" compacto cargando={cambiando} onPress={cambiarEnlace} />
          <Boton titulo={t('amigos.lista.no')} variante="texto" compacto desactivado={cambiando} onPress={() => setConfirmarEnlace(false)} />
        </View>
      ) : (
        <Boton titulo={t('amigos.anadir.nuevoEnlace')} variante="texto" compacto onPress={() => setConfirmarEnlace(true)} />
      )}
    </Seccion>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  const s = useEstilos();
  return (
    <View style={s.seccion}>
      <Text style={s.rotulo} accessibilityRole="header">
        {titulo}
      </Text>
      {children}
    </View>
  );
}

// Una persona: nombre y @usuario. Con `opciones`, un botón «···» para abrir quitar y bloquear.
function Fila({ persona, opciones, children }: { persona: Persona; opciones?: { abierto: boolean; alternar: () => void }; children?: ReactNode }) {
  const { t } = useTranslation();
  const s = useEstilos();
  const { c } = useTema();
  return (
    <View style={s.fila}>
      <View style={s.filaArriba}>
        <View style={s.filaTextos}>
          <Text style={s.filaNombre} numberOfLines={1}>
            {persona.nombre}
          </Text>
          {persona.usuario ? (
            <Text style={s.filaUsuario} numberOfLines={1}>
              @{persona.usuario}
            </Text>
          ) : null}
        </View>
        {opciones ? (
          <Pressable
            onPress={opciones.alternar}
            style={({ pressed }) => [s.masOpciones, pressed && s.pulsado]}
            accessibilityRole="button"
            accessibilityLabel={t('amigos.lista.opciones', { nombre: persona.nombre })}
            accessibilityState={{ expanded: opciones.abierto }}>
            <Ionicons name="ellipsis-horizontal" size={20} color={c.textoSuave} />
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const useEstilos = crearEstilos((c) => ({
  pantalla: { flex: 1, backgroundColor: c.fondo },
  contenido: { paddingHorizontal: espacio[4], paddingTop: espacio[2], paddingBottom: espacio[10], gap: espacio[6], width: '100%', maxWidth: 560, alignSelf: 'center' },
  cabecera: { gap: espacio[2] },
  titulo: { ...texto.titulo, color: c.texto },
  intro: { ...texto.m, color: c.textoSuave },
  seccion: { gap: espacio[3] },
  rotulo: { ...texto.rotulo, color: c.rotulo },
  tarjeta: { backgroundColor: c.superficie, borderRadius: radio.l, padding: espacio[4], gap: espacio[3] },
  texto: { ...texto.m, color: c.textoSuave },
  aviso: { ...texto.m, color: c.texto },
  error: { ...texto.m, color: c.error },
  fila: { backgroundColor: c.superficie, borderRadius: radio.m, padding: espacio[4], gap: espacio[3] },
  filaArriba: { flexDirection: 'row', alignItems: 'center', gap: espacio[3] },
  filaTextos: { flex: 1, gap: espacio[1] },
  filaNombre: { ...texto.l, color: c.texto },
  filaUsuario: { ...texto.s, color: c.textoSuave },
  masOpciones: { width: zonaTactilMinima, height: zonaTactilMinima, borderRadius: radio.pildora, alignItems: 'center', justifyContent: 'center' },
  pulsado: { opacity: 0.7 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio[2] },
  confirmar: { gap: espacio[2] },
  confirmarTitulo: { ...texto.l, color: c.texto },
}));
