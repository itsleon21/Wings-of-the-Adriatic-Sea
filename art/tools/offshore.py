"""Independent moving wind sea and swell, concatenated as RGBA8 layers."""
from pathlib import Path
import numpy as np

def cascade(length, period, peak, direction, spread, seed):
    n=128
    rng=np.random.default_rng(seed)
    k=2*np.pi*np.fft.fftfreq(n,length/n)
    x,z=np.meshgrid(k,k)
    r=np.maximum(1e-8,np.hypot(x,z))
    angle=np.arctan2(z,x)-direction
    # Directional gravity waves. Suppress energy above temporal Nyquist.
    harmonic=np.rint(np.sqrt(9.81*r)*period/(2*np.pi))
    energy=np.exp(-1.25*(2*np.pi/(peak*r))**4-(r*length/(49*2*np.pi))**4)
    energy*=np.exp((np.cos(angle)-1)*spread)/r**4
    energy[(harmonic>=16)|(harmonic<1)]=0
    f=(rng.normal(size=r.shape)+1j*rng.normal(size=r.shape))*np.sqrt(energy)
    def field(i):
        phase=f*np.exp(-2j*np.pi*harmonic*i/32)
        dx,dz,h=np.fft.ifft2([1j*x*phase,1j*z*phase,phase]).real
        return np.stack([dx,dz,h],axis=-1)
    assert np.allclose(field(0),field(32))
    waves=np.stack([field(i) for i in range(32)])
    gain=.16/np.std(waves,axis=(0,1,2))
    gain[:2]=min(gain[:2])
    rgba=np.zeros((32,n,n,4),dtype=np.uint8)
    rgba[:,:,:,:3]=np.rint(np.clip(.5+waves*gain,0,1)*255)
    return rgba.tobytes()

if __name__=='__main__':
    out=Path(__file__).resolve().parents[2]/'public/textures/offshore-v1.rgba'
    out.write_bytes(cascade(197,15,21,1.23,4.1,807)+cascade(487,28,81,.65,8.5,1922))
