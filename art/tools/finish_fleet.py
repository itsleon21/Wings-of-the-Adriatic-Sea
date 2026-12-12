"""Fit exterior details to the shipped skins and bake metre-scale ambient visibility.

Run after the individual aircraft exporters, with Blender's bundled NumPy/BVH:
    blender -b --factory-startup --python-exit-code 1 --python art/tools/finish_fleet.py
Uses glTF coordinates throughout (Y up, nose at -Z). No Blender scene export,
retriangulation of the source models, or changes to animation pivots.
"""
import math
import sys
from pathlib import Path

import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from airframe_mesh import Surface, normalize, oval, tube
from rebuild_mc72 import compact
from refine_airframes import Asset, ROOT

DETAIL = 'Fitted airframe surfaces'
HARDWARE = 'Deck eyes and hinge straps'
RACERS = {
    # Wing datum, chordwise length over which the root joins the body, upper skin.
    'mc72': (-.30, (-2.17, -.77), 'MC72 Italian racing lacquer', 'MC72 brass surface radiators'),
    's6': (-.034, (-1.46, .12), 'Brushed duralumin alloy', 'N247 aluminium cooling skin'),
    'gloster6': (-.034, (-1.47, -.38), 'Gloster golden metallic skin', 'N249 brass cooling skin'),
    'm67': (-.26, (-1.57, -.16), 'm67 enamel', 'Burnished copper brass radiator.002'),
}


def parts(asset):
    """The real assembled pose, including scaled blades and articulated children."""
    doc = asset.doc
    def walk(i, parent, path):
        node = doc['nodes'][i]
        quat = node.get('rotation', (0,0,0,1))
        local = Matrix.LocRotScale(Vector(node.get('translation', (0,0,0))),
            Quaternion((quat[3], *quat[:3])), Vector(node.get('scale', (1,1,1))))
        world = parent @ local
        path = path + (node.get('name',''),)
        if 'mesh' in node:
            m = np.array(world)
            for primitive in doc['meshes'][node['mesh']]['primitives']:
                a = primitive['attributes']
                vertices = np.array(asset.read(a['POSITION'])) @ m[:3,:3].T + m[:3,3]
                normals = normalize(np.array(asset.read(a['NORMAL'])) @ np.linalg.inv(m[:3,:3]))
                indices = asset.read(primitive['indices']) if 'indices' in primitive else np.arange(len(vertices))
                triangles = np.asarray(indices).reshape(-1,3)
                yield path, primitive, vertices, normals, triangles
        for child in node.get('children', []):
            yield from walk(child, world, path)
    for i in doc['scenes'][doc.get('scene',0)]['nodes']:
        yield from walk(i, Matrix.Identity(4), ())


def tree(patches):
    vertices, faces = [], []
    for _,_,points,_,triangles in patches:
        faces.extend((triangles+len(vertices)).tolist())
        vertices.extend(points.tolist())
    if not faces:
        raise ValueError('Empty surface selected for fitting')
    return BVHTree.FromPolygons(vertices,faces,all_triangles=True)


def hit(surface, origin, direction):
    point = surface.ray_cast(origin,direction)[0]
    return None if point is None else np.array(point)


def strip(surface, foil, x, start_y, front, rear, width, lift, material):
    """Feathered strip following both the camber and taper of the actual foil."""
    rows=[]
    for t in np.linspace(0,1,16):
        z=front+(rear-front)*t
        row=[]
        for u in (-1,-.68,0,.68,1):
            point=hit(foil,(x+width*u,start_y,z),(0,-1,0))
            if point is None:
                return
            # Set the perimeter into the substrate; the crown clears the skin.
            point[1]+=-.002+lift*(1-u*u)*min(1,t*14,(1-t)*14)
            row.append(point)
        rows.append(row)
    surface.grid(rows, material)


def chord_range(foil,x,top,min_y,lo,hi):
    zs=[]
    for z in np.linspace(lo,hi,122):
        point=hit(foil,(x,top,z),(0,-1,0))
        if point is not None and point[1]>min_y:
            zs.append(z)
    if len(zs)<8:return None
    return zs[0]+.02,zs[-1]-.02


def hatch(mesh,deck,x,z,start_y,rx,rz,skin,fastener):
    """Conforming lipped panels with a centre face and four countersunk heads."""
    layers=[(1.,-.004),(.98,.009),(.91,.015),(.85,.015),(.81,.008),(.52,.010),(.01,.010),(0,.010)]
    rows=[]
    for radius,lift in layers:
        row=[]
        for angle in np.linspace(0,math.tau,25):
            # Rounded rectangular inspection plate.
            c,s=math.cos(angle),math.sin(angle)
            xx=x+rx*radius*math.copysign(abs(c)**.74,c)
            zz=z+rz*radius*math.copysign(abs(s)**.74,s)
            p=hit(deck,(xx,start_y,zz),(0,-1,0))
            if p is None:return
            row.append((xx,p[1]+lift,zz))
        rows.append(row)
    mesh.grid(rows,skin,closed=True)
    for u,v in ((-.66,-.64),(-.66,.64),(.66,-.64),(.66,.64)):
        p=hit(deck,(x+rx*u,start_y,z+rz*v),(0,-1,0))
        oval(mesh,p+[0,.012,0],(.012,.005,.012),fastener,10,5)


def spray_rails(mesh,hull,length,material):
    """Rolled, tapering gunwale spray rails following the sides of the hull."""
    for sign in (-1,1):
        rows=[]
        for t in np.linspace(0,1,66):
            z=-.44*length+.72*length*t
            # Pick a line in the lower topsides using the measured section height.
            top=hit(hull,(0,2,z),(0,-1,0)); bottom=hit(hull,(0,-2,z),(0,1,0))
            if top is None or bottom is None:continue
            y=bottom[1]+(.62+.10*math.cos(t*math.pi))*(top[1]-bottom[1])
            taper=min(1,.11+9*t,.11+10*(1-t))
            row=[]
            for dy,out in ((-.025,-.005),(-.009,.024),(.006,.030),(.021,.009),(.026,-.006)):
                p=hit(hull,(sign*1.2,y+dy*taper,z),(-sign,0,0))
                if p is None:break
                row.append(p+[sign*out*taper,0,0])
            if len(row)==5:rows.append(row)
        if len(rows)>1:mesh.grid(rows,material,flip=sign>0)


def tailplane_roots(mesh, fixed, elevator, material):
    """Dress the junction of the fixed stabilizer and aft body ahead of the hinge."""
    _, datum, hinge = elevator
    for side in (-1, 1):
        stations = []
        for z in np.linspace(hinge - 1.12, hinge - .075, 46):
            deck = hit(fixed, (side * .34, datum + .22, z), (0,-1,0))
            if deck is None or abs(deck[1] - datum) > .15:
                continue
            shoulder = hit(fixed, (side * .47, deck[1] + .095, z), (-side,0,0))
            if shoulder is not None and abs(shoulder[0]) < .30:
                stations.append((z, deck[1]))
        if len(stations) < 5:
            raise ValueError('No fixed stabilizer junction at elevator datum')
        rows = []
        for i, (z, y) in enumerate(stations):
            flare = math.sin(math.pi * i / (len(stations)-1))
            height = .014 + .081 * flare
            shoulder = hit(fixed, (side * .47, y + height, z), (-side,0,0))
            if shoulder is None:
                continue
            inner = abs(shoulder[0]) - .004
            width = .025 + .14 * flare
            row = []
            for u in np.linspace(0,1,7):
                x = inner + width * u
                foot = hit(fixed, (side * max(.31,x), datum + .22, z), (0,-1,0))
                if foot is None:
                    break
                row.append((side*x, foot[1] - .003 + height*(1-u)**2.2, z))
            if len(row)==7:
                rows.append(row)
        if len(rows)>1:
            mesh.grid(rows,material,flip=side<0)


def fitted_details(asset, ident, records):
    doc=asset.doc
    material_names=[m['name'] for m in doc['materials']]
    def mat(name):
        return material_names.index(name)
    def target(nodes,materials):
        return tree(p for p in records if p[0][-1] in nodes and
                    (not materials or material_names[p[1]['material']] in materials))
    def plain(name, rgb, roughness, metalness=0):
        if name not in material_names:
            material_names.append(name)
            doc['materials'].append(dict(name=name,pbrMetallicRoughness=dict(
                baseColorFactor=[*rgb,1],roughnessFactor=roughness,metallicFactor=metalness)))
        return mat(name)

    mesh=Surface()
    if ident in ('aircraft','m5'):
        m5=ident=='m5'
        hull=target(['AircraftBody'],['M5 mahogany and white hull' if m5 else 'Hull lacquer'])
        wing=target(['AircraftBody'],['M5 light grey fabric' if m5 else 'Wing lacquer'])
        rail=mat('M5 varnished ash struts' if m5 else 'Vermilion structural enamel')
        alloy=mat('M5 brass fittings' if m5 else 'Machined engine alloy')
        tail_material=rail
        spray_rails(mesh,hull,8.87 if m5 else 8.5,rail)
        if m5:
            tape=plain('M5 doped linen rib tapes',(.335,.356,.346),.77)
            for top,bottom,reach in [(2.9,2.05,5.65),(1.05,.29,4.05)]:
                for x in np.arange(.66,reach,.33):
                    for sign in (-1,1):
                        chord=chord_range(wing,sign*x,top,bottom,-1.32,1.10)
                        if chord:
                            strip(mesh,wing,sign*x,top,*chord,.018,.006,tape)
            for sign in (-1,1):
                hatch(mesh,hull,sign*.245,.98,1,.098,.174,rail,alloy)
        else:
            floats=target(['AircraftBody'],['Float lacquer'])
            for sign in (-1,1):
                chord=chord_range(wing,sign*1.62,1.8,1,-2.2,1.1)
                strip(mesh,wing,sign*1.62,1.8,*chord,.034,.011,rail)
                hatch(mesh,wing,sign*1.16,-.45,1.8,.195,.27,rail,alloy)
                hatch(mesh,floats,sign*4.12,-.40,1,.093,.14,alloy,rail)
    else:
        datum,(fore,aft),wing_name,cooling_name=RACERS[ident]
        foil=target(['AircraftBody'],[wing_name,cooling_name])
        cooling=target(['AircraftBody'],[cooling_name])
        if ident=='mc72':
            hull=target(['MC72 Fuselage Shell'],['MC72 Italian racing lacquer'])
        else:
            hull_name='S6 mixed manufactured skin' if ident=='s6' else wing_name
            hull=target(['AircraftBody'],[hull_name])
        fairing=mat(wing_name)
        if ident in ('mc72','m67'):
            fairing=plain('MC72 root fairing lacquer' if ident=='mc72' else 'Pressed red fairing lacquer',
                          (.503,.014,.008),.40)
        tail_material=fairing
        alloy=mat(next(n for n in material_names if 'brushed duralumin' in n.lower())
                  if ident!='mc72' else 'MC72 float deck fittings')
        for side in (-1,1):
            # Concave wing-root fairing. Both margins terminate inside the
            # sampled skins; every station flares a little farther aft.
            rows=[]
            for t in np.linspace(0,1,42):
                z=fore+(aft-fore)*t
                wing=hit(foil,(side*.80,datum+.30,z),(0,-1,0))
                if wing is None:continue
                blend=math.sin(math.pi*t)**.7
                height=.012+.104*blend
                shoulder=hit(hull,(side*.79,wing[1]+height,z),(-side,0,0))
                if shoulder is None or abs(shoulder[0])>.68:continue
                x0=abs(shoulder[0])-.006
                width=.034+(.14+.12*t)*blend
                row=[]
                for u in np.linspace(0,1,9):
                    x=side*(x0+width*u)
                    base=hit(foil,(side*max(.72,abs(x)),datum+.30,z),(0,-1,0))
                    if base is None:break
                    row.append((x,base[1]-.003+height*(1-u)**2.5,z))
                if len(row)==9:rows.append(row)
            if len(rows)<8:raise ValueError(f'{ident}: no continuous wing root')
            mesh.grid(rows,fairing,flip=side<0)
            # Low transverse joints between sections of cooling skin. Their
            # width and camber survive minification better than rivet textures.
            header_positions={'s6':(1.35,2.44,3.56),'gloster6':(1.12,2.19,3.58),
                              'mc72':(1.45,2.55,3.49),'m67':(1.51,2.73,3.82)}
            for x in header_positions[ident]:
                span=chord_range(cooling,side*x,datum+.33,datum-.16,-2.7,.47)
                if span:
                    strip(mesh,cooling,side*x,datum+.33,*span,.023,.011,alloy)
            float_node=next(n['name'] for n in doc['nodes'] if ('Port' if side<0 else 'Starboard') in n['name'] and 'float' in n['name'])
            deck=target([float_node],[])
            float_x={'s6':1.32,'gloster6':1.16,'mc72':1.26358,'m67':1.40}[ident]
            hatch(mesh,deck,side*float_x,1.16,-.55,.105,.165,alloy,fairing)
    # This saddle belongs to the two fixed surfaces. Animated elevator and
    # rudder meshes stay clear; use the pivot in assembled coordinates.
    tail_skin=tree(p for p in records if p[0][-1] in ('AircraftBody','MC72 Fuselage Shell')
                   and p[2][:,2].max()>2.2 and doc['materials'][p[1]['material']].get('alphaMode','OPAQUE')=='OPAQUE')
    elevator=next(n['translation'] for n in doc['nodes'] if n.get('name')=='Elevator')
    tailplane_roots(mesh,tail_skin,elevator,tail_material)
    primitives=mesh.pack(asset)
    detail_node=next((n for n in doc['nodes'] if n.get('name')==DETAIL),None)
    if detail_node is None:
        detail_node=dict(name=DETAIL,mesh=len(doc['meshes']))
        root=doc['nodes'][doc['scenes'][doc.get('scene',0)]['nodes'][0]]
        root.setdefault('children',[]).append(len(doc['nodes']))
        doc['nodes'].append(detail_node)
        doc['meshes'].append({})
    doc['meshes'][detail_node['mesh']]=dict(name=DETAIL,primitives=primitives)


def deck_and_wing_fittings(asset, ident, touring):
    """Seat each bracket on the actual skin. Parent it to the close-detail LOD."""
    doc=asset.doc
    records=[p for p in parts(asset) if HARDWARE not in p[0]]
    names=[m['name'] for m in doc['materials']]
    metal=next(i for i,name in enumerate(names) if any(term in name.lower() for term in
        ('machined engine alloy','m5 brass fittings','mc72 float deck fittings','brushed duralumin','satin metal fittings')))
    mesh=Surface()
    if ident in RACERS:
        decks=[[p for p in records if hand in p[0][-1] and 'float' in p[0][-1]]
               for hand in ('Port','Starboard')]
    else:
        hull_name='Varnished topsides' if touring else 'M5 mahogany and white hull' if ident=='m5' else 'Hull lacquer'
        decks=[[p for p in records if p[0][-1]==('AirframeNear' if touring else 'AircraftBody')
                and names[p[1]['material']]==hull_name]]
    for deck_parts in decks:
        pts=np.vstack([p[2] for p in deck_parts]);low,high=pts.min(axis=0),pts.max(axis=0)
        x=(low[0]+high[0])*.5
        deck=tree(deck_parts)
        for station in ((.095,.92) if ident in RACERS else (.09,) if touring else (.16,)):
            z=low[2]+(high[2]-low[2])*station
            width=.070 if ident in RACERS else .10
            feet=[hit(deck,(x,high[1]+.1,z+direction*width),(0,-1,0)) for direction in (-1,1)]
            if any(p is None for p in feet):
                raise ValueError(f'{ident}: missing mooring eye support at {z}')
            path=[]
            for angle in np.linspace(0,math.pi,13):
                t=.5-.5*math.cos(angle)
                p=feet[0]*(1-t)+feet[1]*t
                p[1]+=.70*width*math.sin(angle)-.001
                path.append(p)
            tube(mesh,path,.012 if ident in RACERS else .016,metal,10)
            for p in feet:
                oval(mesh,p,(width*.35,.008,width*.37),metal,12,5)
    if not touring:
        fixed=tree(p for p in records if p[0][-1]=='AircraftBody')
        for hand in ('LeftAileron','RightAileron'):
            moving=[p for p in records if hand in p[0]]
            points=np.vstack([p[2] for p in moving]);lo,hi=points.min(axis=0),points.max(axis=0)
            flap=tree(moving)
            for fraction in (.24,.77):
                x=lo[0]+(hi[0]-lo[0])*fraction
                span=chord_range(flap,x,hi[1]+.17,lo[1]-.02,lo[2]-.02,hi[2]+.03)
                if not span:continue
                # Fit the leaves up to the last fixed foil station before the hinge gap.
                for z in np.arange(span[0],span[0]-.30,-.008):
                    foot=hit(fixed,(x,hi[1]+.17,z),(0,-1,0))
                    if foot is not None and lo[1]-.04<=foot[1]<=hi[1]+.15:break
                else:continue
                strip(mesh,fixed,x,hi[1]+.17,z-.14,z-.008,.028,.009,metal)
                for zz in (z-.033,z-.11):
                    p=hit(fixed,(x,hi[1]+.17,zz),(0,-1,0))
                    if p is not None:oval(mesh,p+[0,.009,0],(.010,.004,.010),metal,10,5)
    node=next((n for n in doc['nodes'] if n.get('name')==HARDWARE),None)
    if node is None:
        parent=next(n for n in doc['nodes'] if n.get('name')==('CloseFittings' if touring else DETAIL))
        parent.setdefault('children',[]).append(len(doc['nodes']))
        node=dict(name=HARDWARE,mesh=len(doc['meshes']))
        doc['nodes'].append(node);doc['meshes'].append({})
    doc['meshes'][node['mesh']]=dict(name=HARDWARE,primitives=mesh.pack(asset))


def bake_visibility(asset, only_node=None):
    """Cosine-weighted local visibility. Evaluate the two touring LODs separately."""
    records=list(parts(asset))
    groups=([p for p in records if not any(name.endswith('Far') for name in p[0])],
            [p for p in records if any(name.endswith('Far') for name in p[0])])
    count=32
    samples=[]
    for i in range(count):
        r=math.sqrt((i+.5)/count);angle=i*math.pi*(3-math.sqrt(5))
        samples.append((r*math.cos(angle),r*math.sin(angle),math.sqrt(1-r*r)))
    for group in groups:
        if not group:continue
        # Moving blades would bake their parked pose into the wing and cowl.
        # Alpha decals are paint on the surface and glass transmits skylight.
        opaque=[p for p in group if not any('Propeller' in name for name in p[0])
                and asset.doc['materials'][p[1]['material']].get('alphaMode','OPAQUE')=='OPAQUE']
        occluders=tree(opaque)
        for path,prim,vertices,normals,_ in group:
            if only_node and only_node not in path:continue
            values=np.full((len(vertices),4),255,dtype=np.uint8)
            # UV seams can have duplicate position/normal pairs.
            frames,which=np.unique(np.round(np.column_stack((vertices,normals)),5),axis=0,return_inverse=True)
            visibility=[]
            for frame in frames:
                n=Vector(frame[3:]).normalized()
                u=n.cross(Vector((1,0,0) if abs(n.x)<.8 else (0,0,1))).normalized()
                v=n.cross(u)
                origin=Vector(frame[:3])+n*.008
                covered=0.
                for a,b,c in samples:
                    distance=occluders.ray_cast(origin,u*a+v*b+n*c,1.55)[3]
                    if distance is not None:
                        covered+=(1-distance/1.55)**1.35
                visibility.append(round(255*(1-.73*covered/count)))
            values[:,:3]=np.array(visibility,dtype=np.uint8)[which,None]
            prim['attributes']['COLOR_0']=asset.append(values,'VEC4',5121,True)


def finish(path, hardware_only=False):
    asset=Asset(path)
    touring=path.parent.name=='traffic'
    if not touring and not hardware_only:
        fitted_details(asset,path.stem,[p for p in parts(asset) if DETAIL not in p[0]])
    deck_and_wing_fittings(asset,path.stem,touring)
    bake_visibility(asset,HARDWARE if hardware_only else None)
    compact(asset)
    tmp=path.with_suffix('.staging')
    asset.save(tmp)
    tmp.replace(path)
    print('Finished',path.name,flush=True)


if __name__=='__main__':
    for relative in ('aircraft.glb','m5.glb','mc72.glb','race/s6.glb','race/gloster6.glb','race/m67.glb',
                     'traffic/s56.glb','traffic/fba17.glb','traffic/parasol.glb'):
        finish(ROOT/relative,'--hardware-only' in sys.argv)
