// Abre el menú de compartir del móvil (WhatsApp, Instagram, copiar enlace...).
// En un navegador sin ese menú (un ordenador), copia el enlace y devuelve 'copiado' para avisar.
import { Platform, Share } from 'react-native';

export async function compartirEnlace(titulo: string, url: string, mensaje: string): Promise<'compartido' | 'copiado' | 'nada'> {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.share) {
      await navigator.clipboard.writeText(url);
      return 'copiado';
    }
    // En iPhone el enlace va aparte (así sale la vista previa); en Android va dentro del mensaje.
    await Share.share(Platform.OS === 'ios' ? { message: titulo, url } : { title: titulo, message: mensaje });
    return 'compartido';
  } catch {
    return 'nada'; // la persona cerró el menú
  }
}
