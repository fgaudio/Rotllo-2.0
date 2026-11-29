# Limpia y amplía el logo pop: quita los puntos del fondo, amplía 4 veces y deja bordes suaves.
# uso: python3 -I limpiar-logo.py <original.png> <carpeta de salida>
# Se usó con la imagen del logo pop (1080 px, fondo de lunares) que pasó Fran el 29 nov 2026.
import sys
import numpy as np
from PIL import Image, ImageFilter

ORIG, OUT = sys.argv[1], sys.argv[2]
ESCALA = 4
ROSA, PUNTO, AMARILLO, TINTA, BLANCO = (0xFF, 0x2E, 0x88), (0xE5, 0x13, 0x6F), (0xFF, 0xE2, 0x3D), (0x1A, 0x0B, 0x2E), (0xFF, 0xFF, 0xFF)
PALETA = np.array([ROSA, PUNTO, AMARILLO, TINTA, BLANCO], dtype=np.float32)

def clasificar(rgb):
    # El color de la paleta más cercano a cada píxel (0 rosa, 1 punto, 2 amarillo, 3 tinta, 4 blanco).
    d = ((rgb[:, :, None, :] - PALETA[None, None, :, :]) ** 2).sum(-1)
    return d.argmin(-1)

im = np.asarray(Image.open(ORIG).convert('RGB')).astype(np.float32)
H, W = im.shape[:2]

# 1. Fuera los puntos: lo que es rosa o punto (y sus bordes) pasa a rosa liso.
clase = clasificar(im)
limpia = im.copy()
limpia[(clase == 0) | (clase == 1)] = ROSA

# 2. Ampliar con interpolación suave y volver a asignar cada píxel a su color.
grande = np.asarray(Image.fromarray(limpia.astype(np.uint8)).resize((W * ESCALA, H * ESCALA), Image.BICUBIC)).astype(np.float32)
clase = np.empty(grande.shape[:2], dtype=np.uint8)
for y in range(0, grande.shape[0], 540):  # por franjas, para no gastar mucha memoria
    clase[y:y + 540] = clasificar(grande[y:y + 540])
clase[clase == 1] = 0

# 3. Capas, de abajo arriba. La tinta va también debajo del amarillo para que no queden rayas rosas entre los dos.
def capa(mascara, radio=1.8, cerrar=0):
    m = Image.fromarray((mascara * 255).astype(np.uint8))
    if cerrar:  # rellena huecos finos (los puntitos rosas que quedan en el borde entre amarillo y tinta)
        m = m.filter(ImageFilter.MaxFilter(cerrar)).filter(ImageFilter.MinFilter(cerrar))
    # Suavizar, volver a cortar por la mitad y suavizar poco: el borde queda recto y limpio, sin dientes.
    m = m.filter(ImageFilter.GaussianBlur(7)).point(lambda v: 255 if v > 127 else 0)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(radio))).astype(np.float32)[:, :, None] / 255.0

a_tinta = capa((clase == 3) | (clase == 2), cerrar=9)
a_amarillo = capa(clase == 2)
a_blanco = capa(clase == 4)

def pintar(fondo, color, alfa):
    return fondo * (1 - alfa) + np.array(color, dtype=np.float32) * alfa

def guardar(rgb, nombre, alfa=None):
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    if alfa is None:
        Image.fromarray(rgb, 'RGB').save(f'{OUT}/{nombre}.png', optimize=True)
    else:
        Image.fromarray(np.dstack([rgb, np.clip(alfa[:, :, 0] * 255, 0, 255).astype(np.uint8)]), 'RGBA').save(f'{OUT}/{nombre}.png', optimize=True)

# a) La imagen completa con el fondo rosa liso y los destellos
lienzo = np.ones(grande.shape, dtype=np.float32) * np.array(ROSA, dtype=np.float32)
lienzo = pintar(pintar(pintar(lienzo, TINTA, a_tinta), AMARILLO, a_amarillo), BLANCO, a_blanco)
guardar(lienzo, 'rotllo-pop')

# b) Solo las letras, con fondo transparente (para ponerlas encima de cualquier cosa)
letras = np.zeros(grande.shape, dtype=np.float32) + np.array(TINTA, dtype=np.float32)
letras = pintar(letras, AMARILLO, a_amarillo / np.maximum(a_tinta, 1e-6) * (a_tinta > 0))
ys, xs = np.nonzero(a_tinta[:, :, 0] > 0.01)
m = 40 * ESCALA // 4
y0, y1, x0, x1 = max(ys.min() - m, 0), ys.max() + m, max(xs.min() - m, 0), xs.max() + m
guardar(letras[y0:y1, x0:x1], 'rotllo-pop-letras-transparente', a_tinta[y0:y1, x0:x1])
print('hecho', lienzo.shape[1], 'x', lienzo.shape[0], '| letras', x1 - x0, 'x', y1 - y0)
