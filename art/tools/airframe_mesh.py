"""Metric Y-up surface patches and shared glTF vertex framing for aircraft assets."""
import math
from collections import defaultdict

import numpy as np


def normalize(v):
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def spaced(stations, max_gap):
    values = sorted(set(stations))
    return [v for a,b in zip(values, values[1:]) for v in np.linspace(a,b,math.ceil((b-a)/max_gap),endpoint=False)] + [values[-1]]


class Surface:
    """Indexed patches, with a single shade frame across material boundaries."""
    def __init__(self):
        self.positions, self.uv, self.light, self.seams = [], [], [], []
        self.faces = defaultdict(list)

    def grid(self, rows, material, *, flip=False, uv=None, shade=None, closed=False):
        start = len(self.positions)
        nr, nc = len(rows), len(rows[0])
        for i,row in enumerate(rows):
            for j,p in enumerate(row):
                self.positions.append(p)
                self.uv.append(uv(i,j) if uv else (i/(nr-1),j/(nc-1)))
                self.light.append(shade(i,j) if shade else 1.)
                if i and j:
                    a = start+(i-1)*nc+j-1
                    b,c,d = a+nc, a+nc+1, a+1
                    target = material(i-1,j-1) if callable(material) else material
                    self.faces[target].extend(((a,c,b),(a,d,c)) if flip else ((a,b,c),(a,c,d)))
            if closed and np.allclose(row[0],row[-1],rtol=0,atol=1e-8):
                self.seams.append((start+i*nc,start+(i+1)*nc-1))

    def pack(self, asset, origin=(0,0,0)):
        positions = np.array(self.positions,dtype=float)-origin
        uvs = np.array(self.uv,dtype=float)
        normal = np.zeros_like(positions)
        tangent = np.zeros_like(positions)
        bitangent = np.zeros_like(positions)
        triangles = np.array([tri for group in self.faces.values() for tri in group])
        ia,ib,ic = triangles.T
        ab,ac = positions[ib]-positions[ia],positions[ic]-positions[ia]
        tuv1,tuv2 = uvs[ib]-uvs[ia],uvs[ic]-uvs[ia]
        den = tuv1[:,0]*tuv2[:,1]-tuv1[:,1]*tuv2[:,0]
        inv = np.divide(1.,den,out=np.zeros_like(den),where=np.abs(den)>1e-9)[:,None]
        fn = np.cross(ab,ac)
        ft = (ab*tuv2[:,1,None]-ac*tuv1[:,1,None])*inv
        fb = (ac*tuv1[:,0,None]-ab*tuv2[:,0,None])*inv
        for indices in (ia,ib,ic):
            for attr,values in ((normal,fn),(tangent,ft),(bitangent,fb)):
                np.add.at(attr,indices,values)
        for a,b in self.seams:
            for attr in (normal,tangent,bitangent):
                attr[a] = attr[b] = attr[a]+attr[b]
        normal = normalize(normal)
        normal[np.linalg.norm(normal,axis=1)<.5] = [0,1,0]
        tangent -= normal*(tangent*normal).sum(axis=1)[:,None]
        bad = np.linalg.norm(tangent,axis=1)<1e-8
        tangent[bad] = np.cross(normal[bad],np.where(np.abs(normal[bad,0,None])<.8,[1,0,0],[0,1,0]))
        tangent = normalize(tangent)
        hand = np.where((np.cross(normal,tangent)*bitangent).sum(axis=1)<0,-1,1)
        frames = np.column_stack((tangent,hand))
        level = np.rint(np.array(self.light)*65535).astype(int)
        colors = np.column_stack((level,level,level,np.full(len(level),65535)))
        result = []
        for mat,faces in self.faces.items():
            used,idx = np.unique(np.array(faces).ravel(),return_inverse=True)
            attrs = {key:asset.append(source[used],kind) for key,source,kind in (
                ('POSITION',positions,'VEC3'),('NORMAL',normal,'VEC3'),
                ('TEXCOORD_0',uvs,'VEC2'),('TANGENT',frames,'VEC4'))}
            attrs['COLOR_0'] = asset.append(colors[used],'VEC4',5123,True)
            result.append(dict(material=mat,attributes=attrs,indices=asset.append(idx.reshape(-1,1),'SCALAR',5123)))
        return result


def tube(mesh,path,radius,mat,n=8):
    path = np.array(path)
    tangents = normalize(np.gradient(path,axis=0))
    # Parallel transport keeps rolled rims continuous through tight bends.
    u = np.array([1.,0.,0.]) if abs(tangents[0,0])<.85 else np.array([0.,1.,0.])
    rows = []
    for i,(p,t) in enumerate(zip(path,tangents)):
        u = normalize(u-t*np.dot(t,u))
        v = np.cross(t,u)
        r = radius[i] if isinstance(radius,list) else radius
        rows.append([p+r*(u*math.cos(a)+v*math.sin(a)) for a in np.linspace(0,math.tau,n+1)])
    mesh.grid(rows,mat,flip=True,closed=True)


def oval(mesh, center, radii, mat, n=20, bands=10):
    rows = []
    for lat in np.linspace(-math.pi/2,math.pi/2,bands+1):
        rows.append([np.array(center)+radii*np.array([math.cos(lat)*math.sin(a),math.sin(lat),math.cos(lat)*math.cos(a)])
                     for a in np.linspace(0,math.tau,n+1)])
    mesh.grid(rows,mat,flip=True,closed=True)
