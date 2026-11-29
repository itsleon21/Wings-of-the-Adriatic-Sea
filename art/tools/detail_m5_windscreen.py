"""Fit the M5 windscreen hardware to the two curved edges of its exported glazing."""
from airframe_mesh import Surface, oval, tube
from refine_airframes import Asset, ROOT


def build():
    path = ROOT / 'm5.glb'
    asset = Asset(path)
    doc = asset.doc
    name = 'M5 windscreen surround'
    if any(node.get('name') == name for node in doc['nodes']):
        return
    body = next(node for node in doc['nodes'] if node['name'] == 'AircraftBody')
    materials = {mat['name']: i for i, mat in enumerate(doc['materials'])}
    glass = next(p for p in doc['meshes'][body['mesh']]['primitives']
                 if p['material'] == materials['M5 windscreen glass'])
    vertices = set(asset.read(glass['attributes']['POSITION']))
    sill = [min(v for v in vertices if v[0] == x) for x in sorted({v[0] for v in vertices})]
    rim = sorted(vertices - set(sill))
    frame = Surface()
    brass = materials['M5 brass fittings']
    alloy = materials['M5 brushed alloy']
    tube(frame, sill, .011, brass)
    tube(frame, rim, .007, alloy)
    for i in (0, len(sill)-1):
        tube(frame, [sill[i], rim[i]], .009, brass)
    for x, y, z in sill[::4]:
        oval(frame, (x,y,z-.006), (.014,.014,.009), alloy, 12, 6)
    mesh = len(doc['meshes'])
    doc['meshes'].append(dict(name=name, primitives=frame.pack(asset)))
    body.setdefault('children', []).append(len(doc['nodes']))
    doc['nodes'].append(dict(name=name, mesh=mesh))
    asset.save(path)


if __name__ == '__main__':
    build()
