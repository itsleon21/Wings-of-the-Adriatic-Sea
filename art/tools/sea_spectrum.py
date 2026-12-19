"""Bake periodic travelling waves in metres. Requires Python 3 + NumPy.
Run from any directory. The game only needs the resulting RGBA8 array.
"""
from pathlib import Path
import numpy as np

N, STEPS, PERIOD, PATCH = 128, 64, 6.4, 16
rng = np.random.default_rng(718321)
k = 2 * np.pi * np.fft.fftfreq(N, PATCH / N)
kx, kz = np.meshgrid(k, k)
mag = np.maximum(np.hypot(kx, kz), 1.e-8)
# Directional short-wave energy. The longer swells live in OceanWaves.ts.
wind = np.maximum(0, (kx*.56 + kz*np.sqrt(1-.56**2))/mag)
power = (.055 + wind**3) * np.exp(-(2.15/mag)**4 - (mag/14.5)**4) / mag**4
h0 = (rng.normal(size=mag.shape) + 1j*rng.normal(size=mag.shape))*np.sqrt(power)
h0 *= .115 * N**2 / np.sqrt(.5 * np.sum(abs(h0*mag)**2))
# Quantise only the angular frequencies. No cross-fade or repeat at the seam.
harmonics = np.rint(np.sqrt(9.81 * mag) * PERIOD / (2*np.pi))
z, x = np.indices((N,N))
def focus(dx, dz):
    # Refract a uniform photon grid into a horizontal plane. Periodic bilinear
    # splatting conserves the light budget even when crests focus multiple rays.
    u, v = np.mod(x + dx*4*.25*N/PATCH, N), np.mod(z + dz*4*.25*N/PATCH, N)
    i, j = u.astype(int), v.astype(int)
    fx, fz = u-i, v-j
    light = np.zeros_like(u)
    for a, wx in enumerate((1-fx, fx)):
        for b, wz in enumerate((1-fz, fz)):
            np.add.at(light, ((j+b)%N,(i+a)%N),wx*wz)
    return np.log2(1+light)/3

def frame(t):
    f = h0*np.exp(-2j*np.pi*harmonics*t/STEPS)
    dx, dz, h = np.fft.ifft2([1j*kx*f, 1j*kz*f, f]).real
    pixels = np.stack((.5+dx/.66, .5+dz/.66, .5+h/.22, focus(dx,dz)), axis=-1)
    return np.rint(np.clip(pixels,0.,1.)*255).astype(np.uint8)

if __name__ == '__main__':
    assert np.array_equal(frame(0),frame(STEPS))
    out = Path(__file__).resolve().parents[2]/'public/textures/sea-spectrum-v1.rgba'
    with out.open('wb') as stream:
        for n in range(STEPS):
            stream.write(frame(n).tobytes())
    print(out, out.stat().st_size)
