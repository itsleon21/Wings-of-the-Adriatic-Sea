"""Rebuild the MC.72 shell and its mating surfaces in the shipped GLB.

Run with python3 art/tools/rebuild_mc72.py (requires NumPy). Reuses the original
embedded PBR textures and rotating blades. All geometry below is
in the game's Y-up, nose-forward -Z coordinates. Both projections use the same
longitudinal datum; vertical and span datums are the shaft/deck and wing tips.
"""
import json
import math
from pathlib import Path

import numpy as np

from airframe_mesh import Surface, normalize, oval, spaced, tube
from refine_airframes import Asset

PROJECT = Path(__file__).resolve().parents[2]
PROFILE = json.loads((PROJECT / 'src/aircraft/mc72-outline.json').read_text())
STATIONS = np.array(PROFILE['stations'])
D = PROFILE['datum']
PAINT, DARK, LEATHER, ALLOY, STEEL, GLASS, BRASS, IVORY = range(8)


def z(station):
    return D['cowlZ'] + (station-D['cowlStation'])*(D['tailZ']-D['cowlZ'])/(D['tailStation']-D['cowlStation'])


def y(line):
    return D['shaftY']+(D['shaftLine']-line)*D['heightScale']


def width(px):
    return px*D['breadthScale']


def section(s):
    return [np.interp(s,STATIONS[:,0],v) for v in STATIONS.T[1:]]


def shell_ring(s, n=64):
    crown,keel,breadth,shoulder,spine,opening,sill = section(s)
    # A broad, almost level cam-cover roof over upright engine cheeks; the
    # smaller timber tail has a rounded shoulder and a narrow dorsal fairing.
    front = float(np.clip((825-s)/165,0,1))
    power = 1-.26*front
    angle = math.asin((opening/breadth)**(1/power)) if opening else 0
    def upper(t):
        c = max(0.,math.cos(t))
        return y(shoulder)+(y(crown+spine)-y(shoulder))*c**(.93-.27*front)+spine*D['heightScale']*c**10
    # The cockpit edge is the upper edge of the skin itself. Each partial ring
    # ends on the traced coaming, including the rapid rise at the headrest.
    correction = y(sill)-upper(angle) if opening else 0
    def height(t):
        cs=math.cos(t)
        return upper(t)+correction*max(0,cs/max(.001,math.cos(angle)))**3 if cs>=0 else y(shoulder)-(y(shoulder)-y(keel))*(-cs)**1.04

    # Two extra longitudinal creases bound the real oil-cooler panels. Use
    # those skin vertices for both the red paint and the flush ribbed metal.
    half_angles=np.linspace(angle,math.pi,n//2+1)
    if s>=824:
        target=y(np.interp(s,[829,1104],[253,217]))
        top=np.interp(target, [height(t) for t in half_angles[::-1]], half_angles[::-1])
        half_angles=np.interp(np.linspace(0,32,n//2+1),[0,16,28,32],[angle,top,2.76,math.pi])
    angles=np.r_[half_angles, math.tau-half_angles[-2::-1]]
    points = []
    for j,t in enumerate(angles):
        sn,cs = math.sin(t), math.cos(t)
        xx = width(breadth)*math.copysign(abs(sn)**power,sn)
        jj=min(j,n-j)*64/n
        if 854<s<1077 and 16<jj<28 and jj%2==0:
            xx+=math.copysign(.0017,xx)
        yy=height(t)
        points.append((xx,yy,z(s)))
    return points


def cross_section_width(s, height):
    points = shell_ring(s,96)
    for a,b in zip(points[:48],points[1:49]):
        if a[1]>=height>=b[1]:
            return a[0]+(b[0]-a[0])*(a[1]-height)/max(1e-9,a[1]-b[1])
    raise ValueError(f'No skin at station {s}, height {height}')


def belly_height(s, x):
    _,keel,breadth,shoulder,*_=section(s)
    power=1-.26*float(np.clip((825-s)/165,0,1))
    sine=min(1,(abs(x)/width(breadth))**(1/power))
    return y(shoulder)-(y(shoulder)-y(keel))*(1-sine*sine)**.52


def fuselage(mesh, stations, radiator):
    def skin(i,j):
        jj=min(j,63-j)
        return radiator if 854<=(stations[i]+stations[i+1])/2<=1077 and 16<=jj<28 else PAINT
    mesh.grid([shell_ring(s) for s in stations],skin,closed=True,
              uv=lambda i,j:((stations[i]-178)/1129,.5+j/64))
    # Blunt cowl face and the narrow tail-post end are closed independently
    # so their normals do not flatten the first/last longitudinal section.
    for s,flip in ((stations[0],True),(stations[-1],False)):
        ring = shell_ring(s)
        centre = np.mean(ring[:-1],axis=0)
        mesh.grid([ring,[centre]*len(ring)],PAINT,flip=flip)


def cockpit(mesh):
    samples = spaced([v for v in STATIONS[:,0] if 710<=v<=824],5)
    rim = np.array([shell_ring(s)[0] for s in samples])
    perimeter = np.vstack((rim,rim[-2:0:-1]*[-1,1,1],rim[:1]))
    centre = np.array([0,.02,z(779)])
    levels = []
    for factor,drop in [(1.,0),(.97,.028),(.83,.135),(.68,.32),(.04,.325)]:
        row = centre+(perimeter-centre)*[factor,1,factor]
        row[:,1] = perimeter[:,1]-drop if factor>.7 else centre[1]
        levels.append(row)
    mesh.grid(levels,DARK,closed=True,shade=lambda i,j:[.84,.77,.66,.56,.54][i])
    tube(mesh,perimeter,.009,LEATHER)
    oval(mesh,(0,.10,z(787)),(.17,.05,.13),LEATHER)
    # Back pad is recessed into the forward face of the head fairing.
    oval(mesh,(0,.318,z(810)),(.145,.115,.033),LEATHER)
    dashboard_z = z(748)
    mesh.grid([[(-.176,.37,dashboard_z),(.176,.37,dashboard_z)],
               [(-.16,.495,dashboard_z),(.16,.495,dashboard_z)]],DARK,flip=True)
    for x,r in ((-.082,.035),(0,.042),(.082,.035)):
        ring=[(x+r*math.cos(t),.439+r*math.sin(t),dashboard_z+.006) for t in np.linspace(0,math.tau,21)]
        tube(mesh,ring,.0035,ALLOY,6)
    # The front pane narrows toward the nose. The side panes taper down to the
    # coaming instead of leaving an upright rectangular plate across the deck.
    corners = []
    for side in (-1,1):
        points = np.array([(side*width(21),y(165),z(710)),(side*width(31),y(144),z(765)),
                           (side*width(42),y(184),z(773))])
        corners.append(points)
        mesh.grid([[points[0],points[1]],[points[0],points[2]]],GLASS,flip=side<0)
        tube(mesh,points,.008,STEEL)
    left,right = corners
    mesh.grid([[left[0],right[0]],[left[1],right[1]]],GLASS)
    tube(mesh,[left[1],right[1]],.008,STEEL)
    tube(mesh,[left[0],right[0]],.008,STEEL)


def engine(mesh):
    # The two six-port banks on each side sit nearly flush with the cheeks.
    # Trace each elliptical lip onto its own skin section, including the gradual
    # change in normal around the lower side of the cowl nose.
    for sign in (-1,1):
        for s in (230,255,281,307,333,359,424,450,476,501,527,552):
            rows = []
            for rx,ry,offset in [(8.5,4.2,.0007),(8.1,4.1,.005),(6.8,2.8,.006),(6.6,2.6,.0017),(.01,.01,.0019)]:
                row = []
                for t in np.linspace(0,math.tau,17):
                    station,height = s+rx*math.cos(t),y(207+ry*math.sin(t))
                    row.append((sign*(cross_section_width(station,height)+offset),height,z(station)))
                rows.append(row)
            mesh.grid(rows,lambda i,j: STEEL if i<3 else DARK,flip=sign>0,closed=True,
                      shade=lambda i,j:1-.09*i)
        # Only a restrained panel joint and a few tiny catches around the cowl.
        for s in (215,397,643):
            curve=[]
            for p in shell_ring(s,96)[:20]:
                curve.append((sign*(p[0]+.001),p[1]+.001,z(s)))
            tube(mesh,curve,.0025,STEEL,6)
        for s in (267,339,471,540,610):
            height=y(193)
            oval(mesh,(sign*(cross_section_width(s,height)+.001),height,z(s)),(.003,.005,.006),ALLOY,8,4)
        # The lower access covers have pressed longitudinal returns. Ends fade
        # into the nose cheeks; a flat detached strip would silhouette as a rail.
        for line in (265,277):
            rows=[]
            for s in spaced([260,275,295,594,629,647],18):
                fade=np.clip(min((s-260)/35,(647-s)/18),0,1)
                row=[]
                for delta,relief in ((-1.2,.0004),(0,.0055),(1.6,.002),(2.1,.0004)):
                    height=y(line+delta)
                    xx=cross_section_width(s,height)
                    row.append((sign*(xx+fade*relief),height,z(s)))
                rows.append(row)
            mesh.grid(rows,PAINT,flip=sign<0,uv=lambda i,j:(i/(len(rows)-1),.345+j*.003))
    # Concentric fairings close the shaft from the pointed spinner through both
    # blade roots to the engine nose, including the gap between rotor planes.
    stations=[(82,.001),(86,.024),(96,.071),(112,.12),(127,.15),(135,.155),
              (141,.153),(151,.170),(166,.204),(173,.219),(179,.227)]
    rows=[[(radius*math.sin(t),D['shaftY']+radius*math.cos(t),z(s)) for t in np.linspace(0,math.tau,49)]
          for s,radius in stations]
    mesh.grid(rows,ALLOY,closed=True)
    for s,radius in ((140,.155),(171,.215)):
        tube(mesh,[(radius*math.sin(t),D['shaftY']+radius*math.cos(t),z(s)) for t in np.linspace(0,math.tau,45)],.003,STEEL,6)


# The plan drawing shows a constant-chord wing through most of its span, with
# elliptical tips. The low spar passes under the engine bay, ahead of the seat.
WING = np.array(PROFILE['wingPlan'])
TAIL = np.array(PROFILE['tailPlan'])
CHORD = [0,.012,.032,.065,.12,.20,.32,.50,.68,.78,.86,.92,.97,1]


def wing_limits(span,profile):
    return [float(np.interp(span,profile[:,0],v)) for v in profile.T[1:]]


def foil(mesh,span_rows,profile,sign,section_part,hinge,tail=False):
    for lower in (False,True):
        rows=[]
        for span in span_rows:
            lead,back=wing_limits(span,profile)
            cut=min(back,max(lead,hinge))
            if section_part=='fixed':
                front,rear=lead,cut
            elif section_part=='control':
                front,rear=cut+.95,back
            else:
                front,rear=lead,back
            front=min(front,rear)
            row=[]
            for u in CHORD:
                s=front+(rear-front)*u
                fraction=(s-lead)/max(.01,back-lead)
                # Modified NACA thickness, shared across the fixed and hinged slices.
                p=fraction
                thickness=5*(.2969*math.sqrt(p)-.1260*p-.3516*p*p+.2843*p**3-.1036*p**4)
                line=226 if tail else 313-.5*span/754
                centre=y(line)+(0 if tail else .012*math.sin(p*math.pi))
                semi=(.10 if tail else .115)*(z(back)-z(lead))*thickness
                row.append((sign*width(span),centre+(-semi if lower else semi),z(s)))
            rows.append(row)
        flip=(sign>0)!=lower
        def material(i,j):
            if tail or section_part=='control' or lower: return PAINT
            span=(span_rows[i]+span_rows[i+1])/2
            xx,_,zz=(np.array(rows[i][j])+rows[i+1][j+1])/2
            lead,back=wing_limits(span,profile)
            fraction=(zz-z(lead))/(z(back)-z(lead))
            # Pressed brass skin replaces upper wing faces. Leave the outlines,
            # hinge and access strips in lacquer.
            return BRASS if 122<span<551 and .12<(CHORD[j]+CHORD[j+1])*.5<.68 and not any(a<span<b for a,b in [(233,238),(412,417),(551,556)]) else PAINT
        mesh.grid(rows,material,flip=flip,uv=lambda i,j:(span_rows[i]/profile[-1,0],CHORD[j]))
        if not lower:
            upper=rows
        else:
            for j in (0,-1):
                if section_part=='control' and j==0 or section_part=='fixed' and j==-1:
                    mesh.grid([[upper[i][j],row[j]] for i,row in enumerate(rows)],PAINT,flip=(sign>0)==(j==0))
            for i in (0,-1):
                mesh.grid([upper[i],rows[i]],PAINT,flip=(sign>0)==(i==0))


def fins(body,rudder,green,tailpaint):
    # Front view supplies the thin section, side view the forward fillet, high
    # rounded crown, almost vertical trailing edge and ventral rudder balance.
    hinge=1238
    shape = np.array(PROFILE['finSide'])
    for moving,mesh in ((False,body),(True,rudder)):
        for sign in (-1,1):
            rows=[]
            lines=spaced([r[0] for r in shape],10)
            for line in lines:
                lead,back=wing_limits(line,shape)
                split=float(np.clip(hinge,lead,back))
                a,b=(min(back,split+1.2),back) if moving else (lead,split)
                row=[]
                stations=(np.interp(np.arange(22),[0,7,14,21],[a,np.clip(1261,a,b),np.clip(1284,a,b),b])
                          if moving else np.linspace(a,b,22))
                for s in stations:
                    t=(s-lead)/max(.1,back-lead)
                    thick=min(.049,(back-lead)*.00050)*math.sqrt(max(0,math.sin(t*math.pi)))*(.95-.18*t)
                    row.append((sign*thick,y(line),z(s)))
                rows.append(row)
            def stripes(i,j):
                if not moving:return PAINT
                # On the photographed rudder the bands are vertical from the
                # hinge aft. Keep the tricolour on the moving skin.
                return green if j<7 else IVORY if j<14 else tailpaint
            mesh.grid(rows,stripes,flip=sign>0)
            if sign<0:
                port=rows
            else:
                j=0 if moving else -1
                mesh.grid([[left[j],right[j]] for left,right in zip(port,rows)],PAINT,flip=moving)
                for i in (0,-1):
                    mesh.grid([port[i],rows[i]],PAINT,flip=i==-1)


def float_struts_and_wires(body,sockets):
    for sign in (-1,1):
        float_x=sign*width(201)
        front=(float_x,-1.113,-2.68)
        rear=(float_x,-1.113,z(633))
        roots=[(sign*.23,belly_height(s,.23)+.025,z(s)) for s in (372,628)]
        # Broad, streamlined float pylons. Airfoil sections lean outward and
        # their shoes end within the float deck, not beside the pontoons.
        for foot,top,taper in zip((front,rear),roots,(.98,1.06)):
            rows=[]
            for h in (0,.035,.10,.30,.60,.86,.96,1):
                centre=np.array(foot)*(1-h)+np.array(top)*h
                chord=(.33+.074*math.cos(math.pi*h))*taper
                if h<.04: chord*=1.04
                ring=[]
                for t in np.linspace(0,math.tau,29):
                    point=centre+[.041*math.sin(t),0,-chord*.03+chord*.5*math.cos(t)]
                    if h==1:
                        station=D['cowlStation']+(point[2]-D['cowlZ'])*(D['tailStation']-D['cowlStation'])/(D['tailZ']-D['cowlZ'])
                        point[1]=belly_height(station,point[0])+.014
                    ring.append(point)
                rows.append(ring)
            body.grid(rows,PAINT,flip=True,closed=True)
        for a,b in ((front,roots[1]),(rear,roots[0]),
                    (front,(sign*width(417),y(313),z(576))),
                    (rear,(sign*width(417),y(313),z(446))),
                    ((sign*cross_section_width(402,y(189)),y(189),z(402)),(sign*width(417),y(302),z(446))),
                    ((sign*cross_section_width(630,y(189)),y(189),z(630)),(sign*width(417),y(302),z(576)))):
            tube(body,[a,b],.006,STEEL)
            for end,other in ((a,b),(b,a)):
                end=np.array(end); axis=normalize(np.array(other)-end)
                tube(sockets,[end+t*axis for t in (0,.009,.025,.045,.065)],[.010,.014,.014,.010,.0065],STEEL)


def racing_float(fittings):
    # Both views place the float bow ahead of the spinner and the keel step
    # between the pylons. Independent deck, chine and keel curves preserve the
    # uninterrupted upper shoulder at the step. All coordinates are float-local.
    profile = np.array(PROFILE['floatStations'])
    banks=((146,311),(382,583),(676,858))
    headers=[s for a,b in banks for s in np.arange(a,b,23)]
    stations=spaced([*profile[:,0],*(v for pair in banks for v in pair),
                     *headers,*(s+1.6 for s in headers)],17)
    # Positive side from deck crown to keel. A separate patch below the chine
    # retains the crease in its normal while sharing an identical perimeter.
    tops=[(0,0),(.14,.004),(.30,.012),(.48,.027),(.66,.055),(.79,.10),
          (.90,.19),(.97,.32),(1,.49),(.992,.63),(.97,.77),(.939,.92),(.91,1)]
    bottoms=[(.91,0),(.76,.17),(.55,.44),(.30,.72),(0,1)]
    float_z=lambda s: -4.74+(s-20)*(z(1034)+4.74)/1014
    level=lambda line: -1.14+(454-line)*.00498
    surface=Surface()
    for side in (-1,1):
        for bottom,contour in ((False,tops),(True,bottoms)):
            rows=[]
            for s in stations:
                breadth,deck,chine,keel=wing_limits(s,profile)
                a,b=(chine,keel) if bottom else (deck,chine)
                rows.append([(side*width(breadth)*fraction,level(a+(b-a)*v),float_z(s)) for fraction,v in contour])
            def panel(i,j):
                if bottom:return 8  # original light-coloured keel enamel
                # Preserve the original panel spacing under red lacquer.
                return PAINT
            surface.grid(rows,panel,flip=side<0,uv=lambda i,j:(stations[i]/1034,j/(len(contour)-1)))
            for i in (0,-1):
                rim=rows[i]
                surface.grid([rim,[(0,h,zz) for _,h,zz in rim]],PAINT if not bottom else 8,flip=(side<0)==(i==-1))

    def flange(zz,rx,rz,layers,mat):
        surface.grid([[(rx*size*math.sin(t),height,zz+rz*size*math.cos(t)) for t in np.linspace(0,math.tau,33)]
                      for size,height in layers],mat,flip=True,closed=True)
    for foot in (-2.68,z(633)):
        flange(foot,.086,.235,[(1,-1.154),(.98,-1.135),(.63,-1.118),(.50,-1.107),(0,-1.107)],fittings)
    flange(.74,.092,.124,[(1,-1.152),(.96,-1.139),(.85,-1.133),(0,-1.133)],fittings)
    for t in np.linspace(0,math.tau,6,endpoint=False):
        oval(surface,(.076*math.sin(t),-1.131,.74+.105*math.cos(t)),(.006,.003,.006),ALLOY,8,4)
    return surface


def compact(asset):
    """Pack live geometry and embedded maps once, keeping in-place rebakes stable."""
    doc=asset.doc
    accs,views=doc['accessors'],doc['bufferViews']
    new_accs,new_views,data=[],[],bytearray()
    used_a,used_v={},{}
    def copy_view(i):
        if i not in used_v:
            view=views[i].copy()
            old=view.get('byteOffset',0);length=view['byteLength']
            data.extend(bytes(-len(data)%4));view['byteOffset']=len(data)
            data.extend(asset.data[old:old+length])
            used_v[i]=len(new_views);new_views.append(view)
        return used_v[i]
    def copy_accessor(i):
        if i not in used_a:
            a=accs[i].copy();a['bufferView']=copy_view(a['bufferView'])
            used_a[i]=len(new_accs);new_accs.append(a)
        return used_a[i]
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            p['attributes']={k:copy_accessor(i) for k,i in p['attributes'].items()}
            if 'indices' in p:p['indices']=copy_accessor(p['indices'])
    for image in doc['images']:
        image['bufferView']=copy_view(image['bufferView'])
    doc['accessors'],doc['bufferViews'],asset.data=new_accs,new_views,data


def build(path):
    asset=Asset(path); doc=asset.doc
    nodes={n['name']:n for n in doc['nodes']}
    root=nodes['AircraftRoot']
    def material(name,base):
        match=next((i for i,m in enumerate(doc['materials']) if m['name']==name),None)
        if match is not None:return match
        i=len(doc['materials'])
        doc['materials'].append(dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=[*base,1],metallicFactor=.09,roughnessFactor=.40)))
        return i
    green=material('MC72 Italian rudder green',[.025,.19,.073])
    tailpaint=material('MC72 vermilion rudder dope',[.48,.035,.018])
    cooler=material('MC72 bronze belly oil radiator',[.26,.16,.075])
    doc['materials'][cooler]['pbrMetallicRoughness'].update(metallicFactor=.68,roughnessFactor=.45)
    doc['materials'][BRASS]['pbrMetallicRoughness']['baseColorFactor']=[.36,.219,.084,1]
    deck=next(m for m in doc['materials'] if m['name']=='MC72 float deck fittings')
    deck['pbrMetallicRoughness'].update(baseColorFactor=[.25,.26,.27,1],roughnessFactor=.38)
    def assign(name,surface,origin=(0,0,0)):
        if name not in nodes:
            node=dict(name=name,mesh=len(doc['meshes']));nodes[name]=node
            root['children'].append(len(doc['nodes']));doc['nodes'].append(node)
            doc['meshes'].append({})
        doc['meshes'][nodes[name]['mesh']]=dict(name=name,primitives=surface.pack(asset,origin))
    body,skin,sockets,rudder,elevator=([Surface() for _ in range(5)])
    fuselage(skin,spaced([*STATIONS[STATIONS[:,0]<=1237,0],829,854,1077,1104],13),cooler)
    cockpit(body);engine(body);float_struts_and_wires(body,sockets)
    fins(body,rudder,green,tailpaint)
    # The last few centimetres of the dorsal fairing move with the rudder.
    fuselage(rudder,spaced([1239,1272,1307],12),cooler)
    hinge_y=D['shaftY']
    rudder_pivot=[0,hinge_y,z(1238)]
    nodes['Rudder']['translation']=rudder_pivot
    nodes['Rudder control horn']['translation']=[.034,-.11,.055]
    nodes['Elevator']['translation']=[0,hinge_y,z(1238)]
    for side,pivot,child in ((-1,'LeftAileron','Airfoil aileron with hinge clearance'),(1,'RightAileron','Airfoil aileron with hinge clearance.001')):
        wing_rows=sorted({*WING[:,0],71,233,238,412,417,551,556,683,693})
        # Independent moving outer trailing edge; the centre panel is continuous.
        for stations,part in (([s for s in wing_rows if s<=380]+[380],'all'),
                              ([380]+[s for s in wing_rows if 380<s<=683],'fixed'),
                              ([s for s in wing_rows if s>=683],'all')):
            foil(body,spaced(stations,70),WING,side,part,624)
        aileron=Surface()
        foil(aileron,spaced([381,417,551,620,662,682],60),WING,side,'control',624)
        pos=[side*width(532),y(312.65),z(624)]
        nodes[pivot]['translation']=pos
        assign(child,aileron,pos)
        foil(body,spaced([s for s in TAIL[:,0] if s<=213],18),TAIL,side,'fixed',1238,True)
        foil(elevator,spaced([0,22,54,101,145,177,200,212],18),TAIL,side,'control',1238,True)
        # Rounded fixed tips outside the ends of the elevator.
        foil(body,[213,218],TAIL,side,'all',1238,True)
        float_name=('Port' if side<0 else 'Starboard')+' stepped racing float'
        nodes[float_name]['translation']=[side*width(201),0,0]
        fittings=next(i for i,m in enumerate(doc['materials']) if m['name']=='MC72 float deck fittings')
        assign(float_name,racing_float(fittings))
    for pivot,s,parked_angle in (('PropellerPivot',136,-7),('PropellerPivotRear',168,14)):
        nodes[pivot]['translation']=[0,D['shaftY'],z(s)]
        angle=math.radians(parked_angle)/2
        nodes[pivot]['rotation']=[0,0,math.sin(angle),math.cos(angle)]
    assign('AircraftBody',body);assign('MC72 Fuselage Shell',skin);assign('RiggingSockets',sockets)
    assign('Broad rounded rudder',rudder,rudder_pivot)
    assign('Rounded elevator',elevator,nodes['Elevator']['translation'])
    root['extras'].update(
        fuselage_max_width_m=2*width(max(STATIONS[:,3])),
        fuselage_max_depth_m=max(STATIONS[:,2]-STATIONS[:,1])*D['heightScale'],
        reference='Supplied MC.72 three-view and contemporary side photograph; Aeronautica Militare aircraft dimensions',
        detail_revision='v019 fittings retained; MC.72 orthographic fuselage, cockpit and empennage rebuild')
    compact(asset)
    temporary=path.with_suffix('.glb.tmp'); asset.save(temporary); temporary.replace(path)


if __name__=='__main__':
    build(PROJECT/'public/models/mc72.glb')
