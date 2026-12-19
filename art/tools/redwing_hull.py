"""Fit the lacquered Redwing GLB after redwing.py. Coordinates are metres, +Z aft.
Usage: python3 art/tools/redwing_hull.py [path/to/pre-refit/aircraft.glb]
"""
import argparse
from pathlib import Path
import numpy as np
from refine_airframes import Asset, ROOT
from rebuild_mc72 import compact


def fade(a,b,v):
    t=np.clip((v-a)/(b-a),0,1)
    return t*t*(3-2*t)


def shape(vertices):
    x,y,z=vertices.T
    # Leave the parasol, its upper attachment points and the cockpit tub fixed.
    fore=1-fade(-2.75,.38,z)
    crown=fade(-.51,.23,y)*(1-fade(.38,1.22,y))
    fullness=fade(-4.26,-3.12,z)
    beam=1+.15*fore+.045*fade(-3.95,-3.3,z)*(1-fade(-1.75,.18,z))
    beam=1+(beam-1)*(1-fade(.31,1.15,y))
    # Carry the chin back into the planing surface. The bow cap and deck
    # inspection hatches share this deformation, down to the last rivet.
    bow=fore*(crown*(.067+.14*fullness)-.076*(1-fade(-4.25,-3.47,z)))
    stem=np.clip((-3.27-z)/.98,0,1)
    bow+=.188*stem**3*(1-fade(-.32,.15,y))
    bow+=.066*fade(-3.6,-1.7,z)*(1-fade(-1.25,.18,z))*crown
    # Pronounced break underneath the pilot, with a raked transom behind.
    bottom=1-fade(-.46,-.10,y)
    stretch=fade(-3.85,-.12,z)*(1-fade(-.06,2.58,z))
    aft=fade(-.099,-.081,z)
    keel=bottom*(aft*(.142-.08*fade(.1,1.68,z))-.034*(1-aft)*fade(-2.25,-.10,z))
    # Cambered turtledeck and a pinched stern under the rudder.
    spine=fade(1.24,1.88,z)*(1-fade(1.87,3.96,z))
    tail=fade(1.58,4.25,z)
    rise=.156*tail*(1-fade(-.10,.24,y))
    cap=fade(3.86,4.28,z)
    dy=bow+keel+rise+.264*spine*fade(-.05,.26,y)-cap*(y+rise-.122)*.72
    return np.column_stack((x*beam*(1-.47*cap), y+dy, z+.71*bottom*stretch))


def unit(v):
    return v/np.maximum(1.e-10,np.linalg.norm(v,axis=1,keepdims=True))


def reshape(asset,p):
    attrs=p['attributes']
    v=np.array(asset.read(attrs['POSITION']))
    # Include the lower part of the cabane legs and the metal fittings.
    use=(np.abs(v[:,0])<1)&(v[:,1]<1.22)
    if not use.any():return
    u=v[use]
    # Transport normals and the UV tangent basis through the same local map.
    eps=1.e-5
    j=np.stack([(shape(u+d)-shape(u-d))/(2*eps) for d in np.eye(3)*eps],axis=-1)
    assert np.linalg.det(j).min()>0,u[np.linalg.det(j).argmin()]
    v[use]=shape(u)
    def save(name,values):
        attrs[name]=asset.append(values.tolist(),'VEC'+str(values.shape[1]))
    save('POSITION',v)
    for name in ['NORMAL','TANGENT']:
        if name not in attrs:continue
        a=np.array(asset.read(attrs[name]))
        matrix=j if name=='TANGENT' else np.linalg.inv(j).transpose(0,2,1)
        a[use,:3]=unit((matrix@a[use,:3,None])[:,:,0])
        save(name,a)


def fair_bow(asset,p):
    """Subdivide only the rounded prow, sharing new samples along all split edges."""
    attr=p['attributes']
    data={k:asset.read(a) for k,a in attr.items()}
    points=data['POSITION']
    normals=data['NORMAL']
    edges={}
    def mid(i,j):
        a,b=points[i],points[j]
        if max(a[2],b[2])>-3.8 or abs(a[2]-b[2])<.04:return None
        key=min(i,j),max(i,j)
        if key in edges:return edges[key]
        edges[key]=len(points)
        d=np.subtract(b,a)
        n,m=np.array(normals[i]),np.array(normals[j])
        normal=n+m
        normal/=np.linalg.norm(normal)
        for name,arr in data.items():
            row=(np.array(arr[i])+arr[j])*.5
            if name=='POSITION':
                row+=(np.dot(d,m)*m-np.dot(d,n)*n)/8
            if name=='TANGENT':row[:3]-=normal*np.dot(normal,row[:3])
            if name in ('NORMAL','TANGENT'):
                row[:3]/=max(1.e-7,np.linalg.norm(row[:3]))
                if name=='TANGENT':row[3]=arr[i][3]
            if asset.doc['accessors'][attr[name]]['componentType']!=5126:
                row=row.round().astype(int)
            arr.append(row.tolist())
        return edges[key]
    faces=[]
    for i,j,k in np.array(asset.read(p['indices'])).reshape(-1,3):
        a,b,c=mid(i,j),mid(j,k),mid(k,i)
        if a is None and b is None and c is None:
            faces.extend([i,j,k])
            continue
        # Each original strip triangle has two longitudinal edges.
        if a is None:i,j,k,a,b,c=j,k,i,b,c,a
        elif b is None:i,j,k,a,b,c=k,i,j,c,a,b
        assert a is not None and b is not None and c is None
        faces.extend([i,a,b,i,b,k,a,j,b])
    for name,rows in data.items():
        old=asset.doc['accessors'][attr[name]]
        attr[name]=asset.append(rows,old['type'],old['componentType'],old.get('normalized',False))
    p['indices']=asset.append([(i,) for i in faces],'SCALAR',5123)


def fit(src,dest):
    asset=Asset(src)
    doc=asset.doc
    info=doc['asset'].setdefault('extras',{})
    if info.get('redwingHull'):
        raise ValueError('Choose the pre-refit GLB to avoid double deformation')
    for node in doc['nodes']:
        if node['name'] not in ('AircraftBody','Fitted airframe surfaces','Deck eyes and hinge straps','Redwing nickel fittings','RiggingSockets'):continue
        for p in doc['meshes'][node['mesh']]['primitives']:
            label=doc['materials'][p['material']]['name']
            if label not in ('Wing lacquer','Float lacquer','Tailplane lacquer','Tail fin lacquer'):
                reshape(asset,p)
                if label=='Hull lacquer':fair_bow(asset,p)
    info['redwingHull']='stepped-01'
    compact(asset)
    asset.save(dest)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path,nargs='?',default=Path(__file__).resolve().parents[1]/'sources/redwing-before-hull.glb')
    parser.add_argument('--out',type=Path,default=ROOT/'aircraft.glb')
    opt=parser.parse_args()
    fit(opt.source,opt.out)
