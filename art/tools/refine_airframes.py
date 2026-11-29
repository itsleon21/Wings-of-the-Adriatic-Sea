"""Bake close-up geometry from the three shipped airframes. Run after exporting new GLBs."""
import json
import math
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "public/models"
TYPES = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def unit(v):
    length = math.hypot(*v)
    return tuple(x / max(length, 1e-12) for x in v)


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def sub(a, b):
    return tuple(x-y for x, y in zip(a, b))


def cross(a, b):
    return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])


class Asset:
    def __init__(self, path):
        raw = path.read_bytes()
        size = struct.unpack_from("<I", raw, 12)[0]
        self.doc = json.loads(raw[20:20+size])
        self.data = bytearray(raw[28+size:])

    def read(self, index):
        a = self.doc["accessors"][index]
        view = self.doc["bufferViews"][a["bufferView"]]
        fmt = struct.Struct("<"+TYPES[a["componentType"]]*WIDTH[a["type"]])
        start = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = view.get("byteStride", fmt.size)
        return [fmt.unpack_from(self.data, start+i*stride) for i in range(a["count"])]

    def append(self, values, kind, component=5126, normalized=False):
        self.data.extend(bytes(-len(self.data) % 4))
        indexed = kind == "SCALAR"
        offset = len(self.data)
        fmt = struct.Struct("<"+TYPES[component]*WIDTH[kind])
        for row in values:
            self.data.extend(fmt.pack(*row))
        views = self.doc["bufferViews"]
        views.append(dict(buffer=0, byteOffset=offset, byteLength=len(self.data)-offset,
                          target=34963 if indexed else 34962))
        a = dict(bufferView=len(views)-1, componentType=component, type=kind, count=len(values))
        if kind == "VEC3":
            a.update(min=list(map(min, zip(*values))), max=list(map(max, zip(*values))))
        if normalized:
            a["normalized"] = True
        self.doc["accessors"].append(a)
        return len(self.doc["accessors"])-1

    def save(self, path):
        self.doc["buffers"][0]["byteLength"] = len(self.data)
        self.data.extend(bytes(-len(self.data) % 4))
        meta = json.dumps(self.doc, separators=(",", ":")).encode()
        meta += b" " * (-len(meta) % 4)
        path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28+len(meta)+len(self.data), len(meta), 0x4e4f534a)
                         + meta + struct.pack("<II", len(self.data), 0x004e4942) + self.data)


def refine_blade(asset, prim):
    attrs = {k: asset.read(i) for k, i in prim["attributes"].items()}
    positions, normals = attrs["POSITION"], attrs["NORMAL"]
    # Protect split hard edges; smooth edges use the tangent planes at both ends.
    by_position, creases = {}, set()
    for p, n in zip(positions, normals):
        if dot(by_position.setdefault(p, n), n) < .98:
            creases.add(p)
    edges, faces = {}, []

    def midpoint(i, j):
        key = tuple(sorted((i, j)))
        if key in edges:
            return edges[key]
        edge = sub(positions[j], positions[i])
        ni, nj = normals[i], normals[j]
        index = len(positions)
        for name, values in attrs.items():
            row = tuple((a+b)*.5 for a, b in zip(values[i], values[j]))
            if name == "POSITION" and positions[i] not in creases and positions[j] not in creases and dot(ni, nj) > .45:
                # Cubic Hermite edge midpoint, limited to preserve the thin trailing edge.
                correction = tuple((dot(edge, nj)*b-dot(edge, ni)*a)/8 for a, b in zip(ni, nj))
                scale = min(1, .002 / max(1e-12, math.hypot(*correction)))
                row = tuple(x+d*scale for x, d in zip(row, correction))
            elif name == "NORMAL":
                row = unit(row)
            elif name == "TANGENT":
                row = (*unit(row[:3]), values[i][3])
            if asset.doc["accessors"][prim["attributes"][name]]["componentType"] != 5126:
                row = tuple(map(round, row))
            values.append(row)
        edges[key] = index
        return index

    indices = [r[0] for r in asset.read(prim["indices"])]
    for i, j, k in zip(indices[::3], indices[1::3], indices[2::3]):
        a, b, c = midpoint(i, j), midpoint(j, k), midpoint(k, i)
        faces.extend([i, a, c, a, j, b, c, b, k, a, b, c])
    for name, values in attrs.items():
        old = asset.doc["accessors"][prim["attributes"][name]]
        prim["attributes"][name] = asset.append(values, old["type"], old["componentType"], old.get("normalized", False))
    prim["indices"] = asset.append([(i,) for i in faces], "SCALAR", 5123)


def fit_rigging(asset, body, root):
    doc = asset.doc
    prim = next(p for p in body["primitives"] if any(s in doc["materials"][p["material"]]["name"].lower()
                for s in ("steel rigging", "fine tension wire", "dark steel bracing")))
    vertices = asset.read(prim["attributes"]["POSITION"])
    corners = [tuple(round(v, 5) for v in vertices[i]) for i, in asset.read(prim["indices"])]
    neighbors = {}
    for i in range(0, len(corners), 3):
        tri = corners[i:i+3]
        for v in tri:
            neighbors.setdefault(v, set()).update(tri)
    positions, normals, faces, visibility = [], [], [], []
    while neighbors:
        pending, component = [next(iter(neighbors))], set()
        while pending:
            p = pending.pop()
            if p not in component:
                component.add(p)
                pending.extend(neighbors.pop(p))
        p = min(component)
        far = max(component, key=lambda q: math.dist(p, q))
        axis = unit(sub(far, p))
        ordered = sorted(component, key=lambda q: dot(q, axis))
        if math.dist(ordered[0], ordered[-1]) < 1:
            continue
        # Exported stays consist of two end rings. Derive actual centres and radii.
        half = len(ordered)//2
        rings = (ordered[:half], ordered[half:])
        ends = [tuple(sum(c)/len(c) for c in zip(*ring)) for ring in rings]
        for end, other, ring in zip(ends, reversed(ends), rings):
            axis = unit(sub(other, end))
            u = unit(cross(axis, (0, 1, 0) if abs(axis[1]) < .9 else (1, 0, 0)))
            v = cross(axis, u)
            radius = max(math.dist(end, pt) for pt in ring)
            # Tapered swage and retaining collar immediately inside the attachment point.
            profile = [(.014, 1), (.024, 1.85), (.044, 1.85), (.048, 1.48), (.115, 1.48), (.15, 1)]
            for (h0, r0), (h1, r1) in zip(profile, profile[1:]):
                base = len(positions)
                for h, r in [(h0, r0), (h1, r1)]:
                    for j in range(10):
                        t = j*math.tau/10
                        radial = tuple(a*math.cos(t)+b*math.sin(t) for a, b in zip(u, v))
                        # The pressed collar shades the adjacent neck and ferrule shoulder.
                        shade = round(65535*(.82 if h < .024 or h == .048 else .97))
                        visibility.append((shade, shade, shade, 65535))
                        positions.append(tuple(e+h*a+radius*r*b for e, a, b in zip(end, axis, radial)))
                        normals.append(unit(tuple(b-(r1-r0)*radius/(h1-h0)*a for a, b in zip(axis, radial))))
                for j in range(10):
                    a, b = base+j, base+(j+1)%10
                    faces.extend([a, b, b+10, a, b+10, a+10])
    material = dict(name="Rigging sockets", pbrMetallicRoughness=dict(baseColorFactor=[.27,.24,.19,1],metallicFactor=.68,roughnessFactor=.46))
    doc["materials"].append(material)
    primitive = dict(attributes=dict(POSITION=asset.append(positions,"VEC3"), NORMAL=asset.append(normals,"VEC3"),
                                     COLOR_0=asset.append(visibility,"VEC4",5123,True)),
                     indices=asset.append([(i,) for i in faces],"SCALAR",5123),material=len(doc["materials"])-1)
    doc["meshes"].append(dict(primitives=[primitive]))
    doc["nodes"].append(dict(name="RiggingSockets",mesh=len(doc["meshes"])-1))
    root["children"].append(len(doc["nodes"])-1)



def refine_float_decks(asset):
    # Work from the exported deck stations, retaining both chines and the step.
    doc = asset.doc
    fittings = len(doc["materials"])
    doc["materials"].append(dict(name="MC72 float deck fittings", pbrMetallicRoughness=dict(
        baseColorFactor=[.27, .22, .15, 1], metallicFactor=.65, roughnessFactor=.43)))
    for node in doc["nodes"]:
        if "stepped racing float" not in node["name"]:
            continue
        mesh = doc["meshes"][node["mesh"]]
        panel = next(p for p in mesh["primitives"] if "surface radiators" in doc["materials"][p["material"]]["name"])
        deck = asset.read(panel["attributes"]["POSITION"])
        stations = {}
        for x, y, z in deck:
            stations.setdefault(z, {})[x] = y
        rows = []
        for z, section in sorted(stations.items()):
            left, center, right = sorted(section)
            rows.append((z, center, right-center, section[center], section[right]))

        # Three flush banks of pressed longitudinal channels. Rolled edges fade
        # into smooth transverse header strips at the ends of each bank.
        lo, hi = rows[0][0], rows[-1][0]
        headers = [lo, -1.90, -.88, hi]
        zs = sorted({r[0] for r in rows} | {z+d for z in headers for d in (-.04,-.018,0,.018,.04) if lo <= z+d <= hi})
        positions, normals, faces, uvs, shades = [], [], [], [], []
        cols = 97
        for row, z in enumerate(zs):
            lower, upper = next((a,b) for a,b in zip(rows,rows[1:]) if a[0] <= z <= b[0])
            t = (z-lower[0])/(upper[0]-lower[0])
            cx, width, crown, edge = [a+(b-a)*t for a,b in zip(lower[1:],upper[1:])]
            strength = max(0, min(1, (min(abs(z-h) for h in headers)-.018)/.022))
            for col in range(cols):
                u = col/(cols-1)
                rib = (1-math.cos(u*math.tau*16))*.5
                y = crown + (edge-crown)*abs(2*u-1) + .0045*rib*strength
                positions.append((cx+(2*u-1)*width, y, z))
                uvs.append(((z+4.10)/6.85,u))
                shade = round(65535*(.86+.14*rib*strength))
                shades.append((shade,shade,shade,65535))
                if row and col:
                    i = len(positions)-1
                    faces.extend((i-cols-1,i-1,i, i-cols-1,i,i-cols))
        for i in range(len(positions)):
            row,col = divmod(i,cols)
            across = sub(positions[row*cols+min(cols-1,col+1)],positions[row*cols+max(0,col-1)])
            along = sub(positions[min(len(zs)-1,row+1)*cols+col],positions[max(0,row-1)*cols+col])
            normals.append(unit(cross(along,across)))
        panel.update(attributes=dict(POSITION=asset.append(positions,"VEC3"),NORMAL=asset.append(normals,"VEC3"),
                     TEXCOORD_0=asset.append(uvs,"VEC2"),COLOR_0=asset.append(shades,"VEC4",5123,True)),
                     indices=asset.append([(i,) for i in faces],"SCALAR",5123))

        # Seat the flared strut shoes and the flush aft inspection cover in
        # the float deck. All fittings on one hull share a single primitive.
        positions, normals, faces = [], [], []
        def fitting(x, z, rx, rz, profile, sides):
            for (r0,y0),(r1,y1) in zip(profile,profile[1:]):
                base = len(positions)
                for j in range(sides):
                    theta = j*math.tau/sides
                    c,s = math.cos(theta),math.sin(theta)
                    normal = unit(((y1-y0)*c/rx,r0-r1,(y1-y0)*s/rz))
                    for r,y in ((r0,y0),(r1,y1)):
                        positions.append((x+rx*r*c,-1.14+y,z+rz*r*s))
                        normals.append(normal)
                for j in range(sides):
                    a,b = base+j*2,base+(j+1)%sides*2
                    faces.extend((a,a+1,b, b,a+1,b+1))
        cx = rows[0][1]
        for z in (-1.92,.64):
            fitting(cx,z,.103,.245,[(1,-.012),(.98,.012),(.55,.043),(.33,.048),(0,.048)],24)
        fitting(cx,1.57,.125,.154,[(1,-.004),(1,.008),(.93,.015),(.84,.015),(.82,.009),(0,.009)],32)
        for j in range(6):
            theta = j*math.tau/6
            fitting(cx+.111*math.cos(theta),1.57+.136*math.sin(theta),.009,.009,
                    [(1,.014),(.88,.019),(.60,.021),(0,.021)],8)
        mesh["primitives"].append(dict(material=fittings,
            attributes=dict(POSITION=asset.append(positions,"VEC3"),NORMAL=asset.append(normals,"VEC3")),
            indices=asset.append([(i,) for i in faces],"SCALAR",5123)))


def soften_float_shoulders(asset):
    for node in asset.doc["nodes"]:
        if "stepped racing float" not in node["name"]:
            continue
        skin = asset.doc["meshes"][node["mesh"]]["primitives"][0]
        attrs = skin["attributes"]
        positions = asset.read(attrs["POSITION"])
        normals = asset.read(attrs["NORMAL"])
        shared = {}
        for point, normal in zip(positions, normals):
            shared.setdefault(point, set()).add(normal)
        blended = []
        for point, normal in zip(positions, normals):
            # Blend panel facets on the curved bow, retaining the hard chine.
            neighbors = [n for n in shared[point] if dot(n, normal) > .68]
            blended.append(unit(tuple(map(sum, zip(*neighbors)))) if point[2] < -.65 and neighbors else normal)
        attrs["NORMAL"] = asset.append(blended, "VEC3")
        node.setdefault("extras", {})["fairedBow"] = True


def align_float_tangents(asset):
    changed = False
    for node in asset.doc["nodes"]:
        if "stepped racing float" not in node["name"]:
            continue
        attrs = asset.doc["meshes"][node["mesh"]]["primitives"][0]["attributes"]
        normals = asset.read(attrs["NORMAL"])
        tangents = asset.read(attrs["TANGENT"])
        if all(abs(dot(n, t[:3])) < 1e-5 for n, t in zip(normals, tangents)):
            continue
        frames = []
        for n, t in zip(normals, tangents):
            projection = dot(n, t[:3])
            direction = unit(tuple(a-projection*b for a, b in zip(t[:3], n)))
            frames.append((*direction, t[3]))
        attrs["TANGENT"] = asset.append(frames, "VEC4")
        changed = True
    return changed


if __name__ == "__main__":
    for model in ("aircraft", "m5", "mc72"):
        path = ROOT / (model + ".glb")
        asset = Asset(path)
        nodes = asset.doc["nodes"]
        changed = False
        if not any(n["name"] == "RiggingSockets" for n in nodes):
            blade_meshes = {n["mesh"] for n in nodes if any(s in n["name"].lower() for s in ("wooden blade","wooden propeller","propeller blade"))}
            for i in blade_meshes:
                for p in asset.doc["meshes"][i]["primitives"]:
                    refine_blade(asset, p)
            body = next(n for n in nodes if n["name"] == "AircraftBody")
            fit_rigging(asset, asset.doc["meshes"][body["mesh"]], next(n for n in nodes if n["name"] == "AircraftRoot"))
            changed = True
        if model == "mc72" and not any(m["name"] == "MC72 float deck fittings" for m in asset.doc["materials"]):
            refine_float_decks(asset)
            changed = True
        if model == "mc72" and any("stepped racing float" in n["name"] and not n.get("extras", {}).get("fairedBow") for n in nodes):
            soften_float_shoulders(asset)
            changed = True
        if model == "mc72" and align_float_tangents(asset):
            changed = True
        if changed:
            asset.save(path)
