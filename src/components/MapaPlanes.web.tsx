import { useTranslation } from 'react-i18next';

import type { Plan } from '@/lib/tipos';
import type { Ubicacion } from '@/lib/ubicacion';

import { ListaDelMapa } from './ListaDelMapa';

// Versión web del mapa: el mapa de la app (MapLibre nativo) no funciona en navegador, así que en la web
// de respaldo enseñamos los planes en lista.
export function MapaPlanes({ planes, ubicacion }: { planes: Plan[]; ubicacion: Ubicacion }) {
  const { t } = useTranslation();
  return <ListaDelMapa planes={planes} ubicacion={ubicacion} aviso={t('mapa.soloEnApp')} />;
}
