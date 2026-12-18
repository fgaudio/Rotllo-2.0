// Enlaces públicos (deep links, ADR-001): abren la app si está instalada y, si no, la web con la
// misma ruta. La dirección está en dominio.ts.
import { URL_PUBLICA } from './dominio';

export function enlacePlan(id: string): string {
  return `${URL_PUBLICA}/p/${encodeURIComponent(id)}`;
}

// La invitación a una jam: rotllo.app/j/<codigo>.
export function enlaceJam(codigo: string): string {
  return `${URL_PUBLICA}/j/${encodeURIComponent(codigo)}`;
}

// Tu enlace para que te añadan como amigo: rotllo.app/a/<codigo>.
export function enlaceAmistad(codigo: string): string {
  return `${URL_PUBLICA}/a/${encodeURIComponent(codigo)}`;
}

// Abre WhatsApp con el texto ya escrito (en el móvil, la app; en el ordenador, WhatsApp Web).
// El texto va entero codificado: los saltos de línea, «¿», «&» o «#» no rompen el enlace.
export function enlaceWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}
