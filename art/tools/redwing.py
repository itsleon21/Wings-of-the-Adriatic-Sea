"""Author Redwing No.1 in place. python3 art/tools/redwing.py (NumPy, Pillow).
All dimensions in metres. Keep the original joint hierarchy and AO bakes.
"""
import io
import math
import numpy as np
from PIL import Image
from airframe_mesh import Surface, normalize, tube, oval
from refine_airframes import ROOT, Asset
from rebuild_mc72 import compact

PATH = ROOT / 'aircraft.glb'
W, H = 4096, 1152
SPAN, DEPTH = 12.2, 3.43
DARK, NICKEL, GOLD = 14, 7, 6


def wing_maps():
    # The wing and both movable ailerons share a single datum in neutral pose.
    # Letter strokes are paths, so rebaking requires no external typeface.
    rng = np.random.default_rng(172)
    u = ((np.arange(W,dtype='f')+.5)/W-.5)*SPAN
    v = ((np.arange(H,dtype='f')+.5)/H)*DEPTH-2.24
    x,z = np.meshgrid(u,v)
    s = abs(x)
    def field(nx,ny):
        return np.asarray(Image.fromarray(rng.standard_normal((ny,nx),dtype='f')).resize((W,H),Image.Resampling.BICUBIC))
    def bell(d, width):
        return np.exp(-np.square(d/width))
    def dist(a,period):
        return abs((a+period*.5)%period-period*.5)
    def stroke(X,Y,path):
        d=10.
        for (a,b),(c,e) in zip(path,path[1:]):
            t=np.clip(((X-a)*(c-a)+(Y-b)*(e-b))/((c-a)**2+(e-b)**2),0,1)
            d=np.minimum(d,np.hypot(X-a-t*(c-a),Y-b-t*(e-b)))
        return d
    # Swept nose skin, detachable outboard panels, lap joints & flush fasteners.
    sweep=.175*s-.12*np.minimum(s,1.5)
    chord=z-sweep
    rib=dist(s-1.62,.356)
    joint=np.minimum(dist(s-1.62,1.424),abs(s-.64))
    spar=np.minimum(abs(chord+1.41),abs(chord+.52))
    seam=np.minimum(joint,spar)
    row=np.minimum(np.hypot(abs(joint-.028),dist(chord,.074)),
                   np.hypot(abs(spar-.023),dist(s,.069)))
    rivet=bell(row,.008)
    # Maintenance cap and quarter-turn screws, echoed in the bump and gloss.
    cap=np.hypot(s-2.51,(chord+1.03)*.89)
    seam=np.minimum(seam,abs(cap-.129))
    for angle in np.arange(6)*math.pi/3:
        rivet+=bell(np.hypot(s-2.51-.107*math.cos(angle),(chord+1.03)*.89-.107*math.sin(angle)),.009)
    age=field(42,14)*.48+field(145,43)*.31+field(760,155)*.17
    fine=field(2048,576)
    panels=bell(seam,.006)
    tape=bell(rib,.018)
    lip=bell(seam-.009,.006)
    shade=1+.023*age+.006*fine-.28*panels+.047*lip-.042*tape-.055*bell(seam,.041)+.15*rivet
    shade-=.11*bell(s,.67)*bell(z+.14,.66) # mild exhaust discolouration
    pigment=np.empty((H,W,3),dtype='f')
    pigment[:]=[185,26,24]
    cream=[251,230,185]
    brass=[226,160,73]
    wine=[96,15,18]
    ink=[34,43,46]
    # Arched ivory bands and fine coachlines. Keep the centre field vermilion.
    tip=s-.165*(z+.25)
    pigment[tip>5.065]=wine
    pigment[tip>5.09]=cream
    pigment[tip>5.35]=[151,18,19]
    pigment[abs(tip-5.45)<.023]=brass
    pigment[abs(tip-4.99)<.016]=brass
    pigment[abs(chord+1.692)<.014]=brass
    badge=np.hypot(x+3.69,z+.679)
    for r,col in [(.706,wine),(.679,brass),(.658,wine),(.616,cream)]:
        pigment[badge<r]=col
    pigment[stroke(x+3.69,z+.679,[(-.197,-.228),(.022,-.352),(.022,.297)])<.087]=ink
    pigment[(abs(x+3.67)<.221)&(abs(z+.332)<.049)]=ink
    letters=[[[(-.14,-.36),(.14,-.36)],[(0,-.36),(0,.36)],[(-.14,.36),(.14,.36)]],
             [[(-.126,0),(.126,0)]],
             [[(-.18,.36),(-.028,-.36),(.028,-.36),(.18,.36)],[(-.12,.11),(.12,.11)]],
             [[(-.13,-.36),(-.13,.36),(.15,.36)]],
             [[(-.15,.36),(-.15,-.36),(.09,-.36),(.164,-.29),(.164,-.07),(.08,0),(-.15,0)],
              [(.08,0),(.172,.08),(.172,.286),(.09,.36),(-.15,.36)]]]
    for i,glyph in enumerate([0,1,2,3,4,2]):
        cx=2.064+i*.482
        sub=abs(u-cx)<.25
        for path in letters[glyph]:
            d=stroke(x[:,sub]-cx,chord[:,sub]+1.025,path)
            pigment[:,sub]=np.where((d<.046)[...,None],cream,pigment[:,sub])
    # Artwork is painted on the upper skin only. The shared UV of both faces
    # packs the unprinted substrate into the two spare channels of the
    # dielectric roughness map. The baked ambient occlusion is per vertex.
    print_area=(badge<.725)|((abs(x-3.27)<1.49)&(abs(chord+1.025)<.476))
    white=(pigment[:,:,1]>170)
    # Sub-millimetre pressed edges, wider rib undulation and fine lacquer peel.
    relief=.00010*age+.000036*fine-.00074*panels+.00038*lip+.0007*rivet
    relief+=.00084*tape-.0023*np.sin(rib*math.pi/.356)**2+.00013*(white&~print_area)
    dz,dx=np.gradient(relief,DEPTH/H,SPAN/W)
    normal=normalize(np.stack((-dx,dz,np.ones_like(dx)),axis=-1))
    rough=.368+.028*age+.013*fine+.093*(white&~print_area)+.17*panels+.049*tape-.107*rivet
    orm=np.stack((shade*.65,rough,print_area),axis=-1)
    return (normal+1)*127.5,pigment*shade[...,None],orm*255


def bake_wing(asset):
    doc=asset.doc
    for tex,data in zip((3,4,5),wing_maps()):
        stream=io.BytesIO()
        Image.fromarray(np.clip(data,0,255).astype('uint8')).save(stream,'JPEG',quality=94,subsampling=0,optimize=True)
        chunk=stream.getvalue()
        asset.data.extend(bytes(-len(asset.data)%4))
        image=doc['images'][doc['textures'][tex]['source']]
        image.update(bufferView=len(doc['bufferViews']),mimeType='image/jpeg')
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(asset.data),byteLength=len(chunk)))
        asset.data.extend(chunk)
    for index,node in enumerate(doc['nodes']):
        if 'mesh' not in node:continue
        for p in doc['meshes'][node['mesh']]['primitives']:
            if p['material']!=9:continue
            parent=next(n for n in doc['nodes'] if index in n.get('children',[]))
            attrs=p['attributes']
            xyz=np.array(asset.read(attrs['POSITION']))+parent.get('translation',[0,0,0])
            uv=np.column_stack((xyz[:,0]/SPAN+.5,(xyz[:,2]+2.24)/DEPTH))
            n=np.array(asset.read(attrs['NORMAL']))
            t=normalize([1.,0.,0.]-n*n[:,:1])
            degenerate=np.linalg.norm(t,axis=1)<.5
            t[degenerate]=[0.,1.,0.]
            # glTF v increases towards the trailing edge.
            w=np.where(np.cross(n,t)[:,2]>=0,1,-1)
            attrs['TEXCOORD_0']=asset.append(uv,'VEC2')
            attrs['TANGENT']=asset.append(np.column_stack((t,w)),'VEC4')
    doc['materials'][9]['normalTexture']['scale']=1.

def shell(asset, name, material, axis):
    """Sample the outer skin with parallel rays. Hardware sits on the actual mesh."""
    node=next(n for n in asset.doc['nodes'] if n['name']==name)
    p=next(p for p in asset.doc['meshes'][node['mesh']]['primitives'] if p['material']==material)
    tri=np.array(asset.read(p['attributes']['POSITION']))[np.array(asset.read(p['indices'])).reshape(-1,3)]
    projected=np.delete(tri,axis,axis=2)
    a,b,c=projected.transpose(1,0,2)
    d,e=b-a,c-a
    det=d[:,0]*e[:,1]-d[:,1]*e[:,0]
    valid=abs(det)>1e-10
    lo,hi=projected.min(1),projected.max(1)
    def outer(i,j):
        sel=np.flatnonzero(valid&(lo[:,0]<=i)&(hi[:,0]>=i)&(lo[:,1]<=j)&(hi[:,1]>=j))
        x,y=i-a[sel,0],j-a[sel,1]
        u=(x*e[sel,1]-y*e[sel,0])/det[sel]
        v=(y*d[sel,0]-x*d[sel,1])/det[sel]
        t=tri[sel,:,axis]
        return ((1-u-v)*t[:,0]+u*t[:,1]+v*t[:,2])[(u>=-1e-6)&(v>=-1e-6)&(u+v<=1.000001)].max(initial=-9.)
    return outer


def seat_struts(asset):
    # Forward legs originally terminated 9 cm ahead of the swept leading edge.
    # Move the upper ring only, leaving the original foot inside the pontoon.
    doc=asset.doc
    node=next(n for n in doc['nodes'] if n['name']=='AircraftBody')
    p=next(p for p in doc['meshes'][node['mesh']]['primitives'] if p['material']==2)
    attr=p['attributes']
    v=np.array(asset.read(attr['POSITION']))
    n=np.array(asset.read(attr['NORMAL']))
    move=(abs(v[:,0])>4)&(v[:,2]<-1.55)
    if not np.any(move&(v[:,1]>1.2)):return
    slope=.29/1.30
    v[move,2]+=slope*(v[move,1]+.04)
    n[move,1]-=slope*n[move,2]
    attr['POSITION']=asset.append(v,'VEC3')
    attr['NORMAL']=asset.append(normalize(n),'VEC3')


def rigging(asset, fittings):
    # The old cylinders shared normals with their end caps. Give the cables
    # radial normals all the way to the eyelets for continuous line coverage.
    doc=asset.doc
    for name,cables in [
        ('AircraftBody', [((.35,.18,-1.),(3.70,1.26,-.12),.007),
                          ((.48,.08,-.30),(4.12,-.05,-1.50),.006)]),
        ('EngineAssembly', [((.42,1.31,-.568),(-.28,1.58,-1.758),.0137)])]:
        wire=Surface()
        for a,b,r in cables:
            for side in (-1,1):
                start,end=np.array([a,b])*[side,1,1]
                tube(wire,[start,end],r,3,12)
                if name=='AircraftBody':
                    axis=normalize(end-start)
                    # Short tensioner bodies with lock nuts on both sides.
                    line=[start+t*axis for t in [.22,.245,.25,.275,.28,.41,.415,.435,.44,.46]]
                    tube(fittings,line,[.009,.012,.019,.019,.015,.015,.019,.019,.012,.009],NICKEL,10)
                    for k in [2,6]:tube(fittings,line[k:k+2],.022,GOLD,6)
        node=next(n for n in doc['nodes'] if n['name']==name)
        group=doc['meshes'][node['mesh']]['primitives']
        slot=next(i for i,p in enumerate(group) if p['material']==3)
        group[slot]=wire.pack(asset)[0]


def hardware(asset):
    mesh=Surface()
    engine=shell(asset,'EngineAssembly',15,0)
    deck=shell(asset,'AircraftBody',10,1)
    wing=shell(asset,'AircraftBody',9,1)
    hull=shell(asset,'AircraftBody',0,0)
    seat_struts(asset)
    rigging(asset,mesh)
    # Rubber seal and a bright folded edge along the base of the windshield.
    for y,r,m in [(.268,.016,DARK),(.280,.009,NICKEL)]:
        frame=[(.36*math.sin(a),y,.11-.18*math.cos(a)) for a in np.linspace(-math.pi/2,math.pi/2,33)]
        tube(mesh,frame,r,m,10)
        if m==NICKEL:
            for x,h,z in frame[2::4]:oval(mesh,(x,h+.004,z),(.011,.010,.010),GOLD,10,6)
    # Bearing collar bridges the spinner to the nose; leave the moving pivot intact.
    tube(mesh,[(0,2.10,z) for z in [-2.427,-2.394,-2.377,-2.356,-2.334,-2.28]],
         [.103,.105,.127,.134,.17,.184],DARK,32)
    tube(mesh,[(0,2.10,z) for z in [-2.39,-2.382,-2.37,-2.363]],[.106,.128,.135,.133],NICKEL,32)
    for side in [-1,1]:
        # Streamlined navigation light bases, aligned with each wing edge.
        oval(mesh,(side*5.971,1.315,-.518),(.057,.049,.157),NICKEL,20,8)
        oval(mesh,(side*5.997,1.315,-.542),(.043,.047,.119),DARK,16,8)
        # Rolled inlet lips and stamped louvres on the two banks.
        for i in range(12):
            z=-1.806+.108*i
            path=[]
            for y,dz in [(2.192,.029),(2.199,-.033),(2.305,-.033),(2.313,.032)]:
                w=engine(y,z+dz)
                path.append([side*(w+.008),y,z+dz])
            tube(mesh,path,.0085,NICKEL)
            tube(mesh,[[p[0]+side*.006,p[1],p[2]] for p in path[1:3]],.012,DARK)
        # Rolled rims follow the walls of the lower recessed cooling holes.
        for z in [-1.715,-1.299,-.882]:
            path=[]
            for t in np.linspace(0,math.tau,33):
                y=1.915+.071*math.cos(t)
                dz=.067*math.sin(t)
                width=engine(y,z+dz)
                if width>.2:path.append((side*(width+.002),y,z+dz))
            if len(path)==33:tube(mesh,path,.007,NICKEL)
        # Split retaining straps around the exhaust shroud, rolled hollow outlet.
        for z in [-1.81,-1.34,-.84,-.49]:
            t=(z+1.936)/1.54
            x=side*(.43+.04*math.sin(math.pi*t))
            y=2.4+.044*math.sin(math.pi*t)
            tube(mesh,[(x,y,z+d) for d in [-.018,-.013,.013,.018]],[.062,.07,.07,.062],NICKEL,20)
            oval(mesh,(x+side*.071,y,z),(.007,.013,.012),GOLD,8,4)
        path=[(side*(.43-t*.095),2.4-t*.087,-.396+t) for t in [0,.094,.1,.104]]
        tube(mesh,path,[.063,.063,.069,.056],16,24)
        tube(mesh,[path[-1],path[0]],[.055,.049],DARK,24)
        oval(mesh,path[1],(.055,.056,.003),DARK,20,4)
        # Follow the compound cowl rather than drawing a cylindrical strap through it.
        for z in [-1.903,-.544]:
            path=[]
            for y in np.linspace(1.73,2.345,50):
                x=engine(y,z)
                if x>.1:path.append((side*(x+.002),y,z))
            tube(mesh,path,.009,NICKEL)
            for y in [1.796,2.041,2.167,2.292]:
                x=engine(y,z)
                if x>.1:oval(mesh,(side*(x+.01),y,z),(.012,.018,.018),GOLD,10,5)
        # Tapered ferrules on the two float legs and through-bolted pads.
        for z in [-1.6,-.35]:
            y=deck(4.12,z)
            assert -.19<y<.07
            oval(mesh,(side*4.12,y,z),(.081,.026,.108),NICKEL,16,6)
            rake=.29/1.30 if z<-1 else 0
            assert wing(4.08,z+1.30*rake)>1.29
            for height in [y,1.258]:
                direction=1 if height==y else -1
                path=[(side*(4.12-.04*(height+d)/1.3),height+d,z+rake*(height+d+.04)) for d in direction*np.array([-.012,.024,.068,.081,.09])]
                tube(mesh,path,[.054,.054,.037,.039,.026],DARK,14)
                tube(mesh,path[2:4],.041,GOLD,14)
            for dx in [-.045,.045]:
                oval(mesh,(side*(4.12+dx),y+.02,z),(.011,.009,.011),GOLD,8,4)
        # Flush wing inspection caps, reinforced teardrop feet at the nacelle.
        for z in [-1.72,-.65]:
            y=wing(.365,z)
            oval(mesh,(side*.365,y,z),(.089,.038,.161),DARK,20,6)
            for dz in [-.112,.112]:
                oval(mesh,(side*.365,y+.025,z+dz),(.016,.009,.016),NICKEL,10,4)
        # Hand-grip and non-slip tread on each side of the pilot's coaming.
        path=[]
        for z in np.linspace(.25,1.43,28):
            y=.045-.05*(z-.25)
            x=hull(y,z)
            assert x>.2
            path.append((side*(x+.011),y,z))
        tube(mesh,path,.016,NICKEL)
        for j in [0,9,18,27]:
            oval(mesh,path[j],(.026,.034,.041),GOLD,12,6)
        for y in [-.155,-.135,-.115]:
            path=[(side*(hull(y,z)+.009),y,z) for z in np.linspace(.46,.96,11)]
            tube(mesh,path,.012,DARK)
    doc=asset.doc
    name='Redwing nickel fittings'
    obj=next((n for n in doc['nodes'] if n['name']==name),None)
    if obj is None:
        obj=dict(name=name,mesh=len(doc['meshes']))
        next(n for n in doc['nodes'] if n['name']=='AircraftRoot')['children'].append(len(doc['nodes']))
        doc['nodes'].append(obj)
        doc['meshes'].append({})
    assert np.max(np.abs(np.array(mesh.positions)[:,0]))<6.05
    doc['meshes'][obj['mesh']]=dict(name=name,primitives=mesh.pack(asset))


if __name__=='__main__':
    source=Asset(PATH)
    hardware(source)
    bake_wing(source)
    compact(source)
    staging=PATH.with_suffix('.staging')
    source.save(staging)
    assert staging.stat().st_size < 12*1024*1024
    staging.replace(PATH)
