"""Apply after the baked fleet pass. Preserve pivots, AO and trim on the three racing GLBs."""
import math
import numpy as np
from refine_airframes import Asset, ROOT
from airframe_mesh import Surface, tube, oval
from rebuild_mc72 import compact, shell_ring, z, y, cross_section_width
from rebuild_british_racers import GL, interp


def british(assets, s6):
    doc=assets.doc
    nodes={n['name']:n for n in doc['nodes']}
    def parts(n):return doc['meshes'][n['mesh']]['primitives']
    if not s6:
        # Silver alloy continues down the chines. Only the aircraft's wires stay dark.
        for name in ['Port','Starboard']:
            for p in parts(nodes[name+' hard-chine stepped float']):p['material']=1
        parts(nodes['Spinner ogive and rear plate'])[0]['material']=0
        doc['materials'][12]['pbrMetallicRoughness']['baseColorFactor']=[.35,.185,.062,1]
        doc['materials'][1]['pbrMetallicRoughness']['baseColorFactor']=[.59,.60,.59,1]
        # The stock exporter assigns silver to the narrow side louvers.
        # Split those tubes away from the strut shoes and polished fittings.
        body=parts(nodes['AircraftBody'])
        bright=next(p for p in body if p['material']==1)
        positions=np.array(assets.read(bright['attributes']['POSITION']))
        ids=np.array(assets.read(bright['indices'])).reshape(-1,3)
        x,h,station=positions[ids].mean(axis=1).T
        louver=(abs(x)>.32)&(h>.19)&(h<.45)&(station>=-1.92)&(station<-.49)
        body.append(dict(bright,material=0,indices=assets.append(ids[louver].reshape(-1,1),'SCALAR',5123)))
        bright['indices']=assets.append(ids[~louver].reshape(-1,1),'SCALAR',5123)
        # N249: red / white / blue from leading edge to trailing edge.
        for p in parts(nodes['Rudder']):
            p['material']={7:9,9:7}.get(p['material'],p['material'])
    done={}
    for name,n in nodes.items():
        if 'mesh' not in n or not (name in ('AircraftBody','Fitted airframe surfaces','Deck eyes and hinge straps','Rudder') or 'stepped float' in name):continue
        for p in parts(n):
            attrs=p['attributes'];key=attrs['POSITION']
            if key not in done:
                pos=np.array(assets.read(key))
                x,h,station=pos.T
                if s6:
                    # Splay the two pylons and all cable sockets together down to the shoes.
                    x+=np.sign(x)*.08*np.clip((-.01-h)/1.04,0,1)
                else:
                    # Taller arched fin with a swept leading edge, including its moving serial.
                    top=h+(.8 if name=='Rudder' else 0)
                    mask=(station+(3.625 if name=='Rudder' else 0)>2.08)
                    h+=mask*np.maximum(0,top-.79)*.18
                done[key]=assets.append(pos,'VEC3')
            attrs['POSITION']=done[key]
    trim=Surface()
    beam=1.40 if s6 else 1.16
    for sign in (-1,1):
        # Stainless tension ties between the two inner float shoulders.
        for station in ([-2.03,.24] if s6 else [-1.91,.13]):
            tube(trim,[(0,-1.236,station),(sign*beam,-1.236,station)],.008,6,6)
        if s6:
            # Second set of upper flight wires meets the forward cowling and outer spar.
            tube(trim,[(sign*.38,.695,-1.86),(sign*3.45,.008,-.87)],.007,6,6)
            continue
        # Warm ribbed exchanger aft of the coaming. Follow the changing oval section.
        def cheek(station,a):
            top,keel,w=interp(GL,station)
            return np.array([sign*(w+.006)*math.sin(a),(top+keel)/2+((top-keel)/2+.006)*math.cos(a),station])
        band=[[cheek(station,a) for a in np.linspace(.93,2.44,36)] for station in np.linspace(.56,1.32,14)]
        trim.grid(band,12,flip=sign<0,uv=lambda i,j:(j/12,i/13))
        for row in [band[0],band[-1]]:tube(trim,row,.011,0,6)
        # Four oval exhaust mouths at the lower break of the detachable fairing.
        for station in [-2.38,-2.14,-1.90,-1.66]:
            top,keel,w=interp(GL,station)
            phase=(station+3.05)/2.02
            flare=.125*math.sin(math.pi*phase)**.8
            a=1.64
            width=(w+flare*math.exp(-((a-1.39)/.30)**2))*math.sin(a)
            lip=(sign*(width+.028),(top+keel)*.5-.035,station)
            oval(trim,lip,(.032,.024,.084),6,16,6)
        # Rolled lips around the upper induction ports.
        center=np.array([sign*.31,.858,-1.37])
        outward=np.array([sign*.75,.66,0])
        across=np.array([sign*.66,-.75,0])
        loop=[center+across*.052*math.sin(a)+[0,0,.091*math.cos(a)] for a in np.linspace(0,math.tau,21)]
        tube(trim,loop,.012,0,7)
        trim.grid([loop,[q-.10*outward for q in loop]],0,flip=sign<0)
        trim.grid([loop,[center+.003*outward]*len(loop)],3,flip=sign>0)
        # Cooling patch follows the deck camber between the float struts.
        rows=[]
        for t in np.linspace(.325,.651,23):
            w,top,keel=interp([(.22,.315,-1.091,-1.73),(.40,.357,-1.089,-1.817),(.525,.353,-1.087,-1.82),(.526,.347,-1.087,-1.72),(.70,.29,-1.091,-1.61)],t)
            rows.append([(sign*beam+w*u,top+.005+(top-keel)*(.049-.038*abs(u)),-4.115+6.16*t) for u in [-.49,0,.49]])
        trim.grid(rows,12,uv=lambda i,j:(j*.70,i/11))
        for j in (0,2):tube(trim,[r[j] for r in rows],.007,0,6)
        # Upper wing stays from the removable bonnet to the spar.
        tube(trim,[(sign*.391,.80,-1.31),(sign*3.397,.01,-.87)],.006,6,6)
    parts(nodes['AircraftBody']).extend(trim.pack(assets))


def macchi(asset):
    d=asset.doc
    body=next(n for n in d['nodes'] if n['name']=='AircraftBody')
    detail=Surface()
    # Recessed dorsal cooler grille shown in the plan view. Sample the original
    # cross-sections so the rails remain seated as the engine crown rises.
    rows=[]
    for s in np.linspace(390,688,66):
        section=shell_ring(s,96)
        rows.append([np.array(section[k])+[0,.005,0] for k in range(-3,4)])
    detail.grid(rows,1)
    for j in [0,6]:tube(detail,[r[j] for r in rows],.009,4,6)
    for row in rows[1:-1:3]:tube(detail,row,.005,9,5)
    # Cowl fasteners and small circular service hatch above the wing.
    for side in (-1,1):
        for station in (215,397,643):
            for pt in shell_ring(station,96)[3:22:3]:
                oval(detail,(side*pt[0],pt[1],pt[2]),(.008,.008,.008),4,6,4)
        center=y(232)
        def panel(r):
            path=[]
            for a in np.linspace(0,math.tau,36):
                s=727+math.cos(a)*r
                level=center+.006*math.sin(a)*r
                path.append((side*(cross_section_width(s,level)+.004),level,z(s)))
            return path
        tube(detail,panel(19),.007,4,6)
        tube(detail,panel(16),.004,13,6)
    d['meshes'][body['mesh']]['primitives'].extend(detail.pack(asset))


if __name__=='__main__':
    for name in ('race/gloster6','race/s6','mc72'):
        path=ROOT/(name+'.glb')
        asset=Asset(path)
        meta=asset.doc.setdefault('extras',{})
        if meta.get('racerReferencePass'):continue
        if name=='mc72':macchi(asset)
        else:british(asset,name=='race/s6')
        meta['racerReferencePass']=1
        compact(asset)
        asset.save(path)
