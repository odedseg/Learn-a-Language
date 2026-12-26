"""Draws the app icon (a nesting doll on cobalt) with the standard library only."""
import struct, zlib, pathlib
BLUE, RED, DARK, WHITE = (29, 63, 187), (224, 49, 43), (196, 35, 31), (255, 255, 255)
SKIN, HAIR, INK, CHEEK = (251, 227, 207), (107, 58, 30), (27, 35, 71), (240, 140, 124)
def el(x, y, cx, cy, rx, ry): return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
def color(x, y):  # unit square; the doll stays inside the central safe zone of a maskable icon
    if any(el(x, y, cx, .40, .011, .013) for cx in (.465, .535)): return INK
    if any(el(x, y, cx, .432, .018, .018) for cx in (.435, .565)): return CHEEK
    if el(x, y, .5, .39, .098, .1):
        return HAIR if y < .375 - abs(x - .5) * -.0 and not el(x, y, .5, .44, .085, .1) else SKIN
    if el(x, y, .5, .66, .035, .035): return RED
    if any(el(x, y, .5 + dx, .66 + dy, .034, .034) for dx, dy in ((.06, 0), (-.06, 0), (.03, .052), (-.03, .052), (.03, -.052), (-.03, -.052))): return BLUE
    if el(x, y, .5, .665, .135, .14): return WHITE
    if el(x, y, .5, .37, .155, .185): return RED
    if el(x, y, .5, .66, .215, .2) and y < .83: return DARK
    return BLUE
def png(n, path, k=4):
    rows = b''
    for j in range(n):
        row = bytearray([0])
        for i in range(n):
            px = [color((i + (a + .5) / k) / n, (j + (b + .5) / k) / n) for a in range(k) for b in range(k)]
            row += bytes(sum(p[c] for p in px) // len(px) for c in range(3))
        rows += bytes(row)
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))
out = pathlib.Path(__file__).parent.parent / 'icons'
out.mkdir(exist_ok=True)
png(192, out / 'icon-192.png'); png(512, out / 'icon-512.png', 3)
