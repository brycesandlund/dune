"""Bake seamless rock relief and ambient occlusion (NumPy and SciPy).

Run python tools/strata.py from the repository root. The RGB channels are
two surface derivatives and a scalar response for grooves and mineral bands.
The browser can build a mip chain directly from these linear values.
"""
import struct
import zlib
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates


def png(path, rgb):
    # Encode raw, linear 8-bit channels without a display colour profile.
    def chunk(tag, data):
        return (struct.pack('>I', len(data)) + tag + data
                + struct.pack('>I', zlib.crc32(tag + data)))
    h, w, _ = rgb.shape
    header = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    delta = rgb - np.roll(rgb, 1, axis=1)
    delta[:, 0] = rgb[:, 0]
    rows = b''.join(b'\x01' + row.tobytes() for row in delta)
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
                     + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))


def rock(size):
    random = np.random.default_rng(34959)
    y, x = np.mgrid[:size, :size] / size

    def field(c, r, a=x, b=y):
        values = random.uniform(-1, 1, (r, c))
        return map_coordinates(values, [b * r, a * c], order=3, mode='grid-wrap')

    def blur(a, radius):
        return gaussian_filter(a, radius, mode='wrap')

    # Narrow strata accumulated at an angle to the large blocks. Bend
    # the contacts and undercut the weaker bands in the stack.
    xx = x + .015 * field(5, 4) + .004 * field(24, 13) + .0012 * field(66, 84)
    yy = y + .018 * field(4, 4) + .006 * field(11, 9) + .0021 * field(39, 28)
    yy += .0012 * field(94, 90)
    face = field(7, 4, xx, yy)
    strata = field(3, 14, xx, yy)
    flutes = field(39, 5, xx, yy)
    fissures = field(14, 8, xx, yy) + .16 * field(28, 34, xx, yy)
    cracks = np.exp(-np.abs(fissures) * 21.) * np.clip(face + .46, 0, 1)
    lip = np.tanh(5.2 * (strata + .155 * face + .098 * flutes))
    shales = field(10, 49, xx, yy)
    thin = field(26, 136, xx, yy)
    small = field(147, 173, xx, yy)
    recess = 1. - np.abs(field(12, 8, xx, yy))
    relief = 7.6 * face + 2.7 * lip + 3.2 * recess - 1.62 * cracks
    relief += 1.48 * flutes + .68 * field(118, 29, xx, yy)
    relief += (1.24 * shales + .45 * thin) * (.737 - .54 * lip)
    relief += .42 * field(71, 72, xx, yy) + .29 * small
    relief += .118 * field(340, 320)
    relief = blur(relief, .54)
    hollow = .32 * (relief - blur(relief, 2.2)) + .077 * (relief - blur(relief, 13.))
    tone = .54 + .076 * strata + .10 * thin + .116 * flutes + .042 * small
    tone += .85 * np.minimum(.114, hollow) - .27 * cracks
    slope_x = .5 * (np.roll(relief, 1, axis=1) - np.roll(relief, -1, axis=1))
    slope_y = .5 * (np.roll(relief, 1, axis=0) - np.roll(relief, -1, axis=0))
    data = np.stack((.5 + .55 * slope_x, .5 + .55 * slope_y, tone), axis=2)
    return np.clip(255 * data + .5, 0, 255).astype('uint8')


if __name__ == '__main__':
    png(Path('public/strata.png'), rock(768))

