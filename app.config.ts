import type { ExpoConfig } from 'expo/config';

// Configuración de la app. Es un archivo .ts (y no app.json) para poder leer
// claves desde variables de entorno (.env) sin escribirlas en el código.
// Los identificadores "app.rotllo" son provisionales: hay que confirmarlos antes de
// publicar en las tiendas, porque después no se pueden cambiar.

// Con la extensión .ts: así Expo puede leer el archivo al cargar esta configuración.
import { DOMINIO } from './src/lib/dominio.ts'; // dominio de los deep links (ADR-001), en un solo sitio

const config: ExpoConfig = {
  name: 'Rotllo',
  slug: 'rotllo',
  owner: 'rotllo', // cuenta de Expo (EAS Build)
  version: '0.10.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png', // PROVISIONAL: icono de la plantilla de Expo
  scheme: 'rotllo',
  userInterfaceStyle: 'automatic', // Sigue el modo del móvil: claro u oscuro (docs/diseno.md)
  ios: {
    bundleIdentifier: 'app.rotllo',
    icon: './assets/expo.icon',
    associatedDomains: [`applinks:${DOMINIO}`],
    supportsTablet: false,
  },
  android: {
    package: 'app.rotllo',
    adaptiveIcon: {
      backgroundColor: '#F4F1EA',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          { scheme: 'https', host: DOMINIO, pathPrefix: '/p' }, // ficha de un plan
          { scheme: 'https', host: DOMINIO, pathPrefix: '/j' }, // invitación a una jam
          { scheme: 'https', host: DOMINIO, pathPrefix: '/a' }, // enlace para añadir a un amigo
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    predictiveBackGestureEnabled: false,
  },
  web: {
    // 'single': la web se dibuja solo en el navegador. Más simple y sin errores de
    // "hidratación" (servidor en inglés/UTC vs. navegador en español/Madrid).
    // Para que los enlaces muestren vista previa al compartirlos (Instagram, WhatsApp),
    // habrá que pasar a 'server' y fijar el idioma y la hora en el servidor.
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          // WorkManager (lo traen algunas librerías) guarda sus tareas en una base de datos Room.
          // Al encoger la APK, R8 quitaba la clase que la crea y la app se cerraba al abrirse (0.7.0).
          // Se deja por si otra librería lo vuelve a traer: no molesta.
          extraProguardRules: [
            '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
            '-keep class androidx.work.impl.WorkDatabase_Impl { *; }',
          ].join('\n'),
        },
      },
    ],
    'expo-router',
    'expo-localization',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#F4F1EA',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
        dark: { backgroundColor: '#0D0D0F' },
      },
    ],
    [
      'expo-image-picker',
      {
        // Texto que enseña el iPhone al pedir permiso para ver las fotos. Solo se usa la
        // galería (para el cartel de un plan). La cámara NO se quita aquí: con `false`, este
        // plugin borra el permiso de cámara de Android y el lector de QR del check-in no podría
        // pedirlo (pasó en la 0.9.0). El texto de la cámara es el mismo que el de expo-camera.
        photosPermission: 'Rotllo usa tus fotos para que elijas el cartel de tu plan.',
        cameraPermission: 'Rotllo usa la cámara solo para leer el QR del local al hacer check-in. No hace fotos.',
        microphonePermission: false,
      },
    ],
    [
      'expo-location',
      {
        // Texto que enseña el iPhone al pedir permiso de ubicación. Solo se pide al tocar
        // «Cerca de mí» y con la app abierta: nunca de fondo, ni el movimiento del móvil.
        locationWhenInUsePermission: 'Rotllo usa tu ubicación para enseñarte los planes que tienes cerca. No se guarda.',
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        motionUsagePermission: false,
        locationFullAccuracyPermission: false,
      },
    ],
    [
      'expo-camera',
      {
        // Texto que enseña el iPhone al pedir la cámara. Solo se usa para leer el QR del check-in.
        cameraPermission: 'Rotllo usa la cámara solo para leer el QR del local al hacer check-in. No hace fotos.',
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ],
    // Mapa con MapLibre y los mapas de OpenFreeMap: no necesita clave (docs/adr/007-maplibre-y-rutas.md).
    '@maplibre/maplibre-react-native',
  ],
  extra: {
    eas: { projectId: 'c32ab999-8264-4b09-9b58-bcb17615a827' }, // proyecto @rotllo/rotllo en EAS
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
