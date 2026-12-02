"""Bake the daylight excursion fleet in metres, in their flight attitude (nose -Z).

S.56: American Marchetti three-place, 1929 Aircraft Year Book and Peter Bowers'
photographs. FBA: 17 HMT.2, Schreck assembly notice and photographs of F-AIPY.
The liveries are civilian interpretations. No reference image is shipped.
"""
from io import BytesIO
from pathlib import Path
import math

import numpy as np
from PIL import Image

from airframe_mesh import Surface, normalize, oval, spaced, tube
from refine_airframes import Asset

ROOT = Path(__file__).resolve().parents[2]
LINEN, HULL, BOTTOM, WOOD, ALLOY, DARK, LEATHER, GLASS, STRIPE = range(9)
TAU = math.tau


def pigment(rgb):
    return [((c/255+.055)/1.055)**2.4 if c>10 else c/3294.6 for c in rgb]


class BoatAsset(Asset):
    def __init__(self, name, french, parasol):
        self.data = bytearray()
        self.doc = dict(asset=dict(version='2.0',generator='Adriatic airframe workshop'), scene=0,
                        scenes=[dict(nodes=[0])], nodes=[dict(name=name, children=[])],
                        buffers=[{}], bufferViews=[],accessors=[], meshes=[],materials=[],
                        images=[],textures=[],samplers=[dict(wrapS=10497,wrapT=10497,minFilter=9987,magFilter=9729)])
        y,x=np.mgrid[:128,:128]
        weave=(np.cos(x*TAU/8)*np.sin(y*TAU/8)+.36*np.sin(2*x*TAU/8))
        grain=(np.sin(y*TAU/128*12+.70*np.sin(x*TAU/128))+.30*np.sin(y*TAU/128*38))
        def image(values,name):
            stream=BytesIO(); Image.fromarray(np.uint8(values.clip(0,255))).save(stream,format='PNG')
            self.data.extend(bytes(-len(self.data)%4)); offset=len(self.data); self.data.extend(stream.getvalue())
            views=self.doc['bufferViews'];views.append(dict(buffer=0,byteOffset=offset,byteLength=len(self.data)-offset))
            index=len(self.doc['images']);self.doc['images'].append(dict(name=name,mimeType='image/png',bufferView=len(views)-1))
            self.doc['textures'].append(dict(source=index,sampler=0));return index
        def normal(field,strength,name):
            dx=(np.roll(field,-1,1)-np.roll(field,1,1))*strength
            dy=(np.roll(field,-1,0)-np.roll(field,1,0))*strength
            return image((normalize(np.stack((-dx,-dy,np.ones_like(dx)),axis=2))+1)*127.5,name)
        cloth=normal(weave,.21,'Woven and doped linen');veneer=normal(grain,.16,'Sealed plywood grain')
        palette=[
            ('Doped linen',(228,199,123) if french else (237,219,174),.66,0,cloth),
            ('Varnished topsides',(207,163,79) if french else (175,110,63),.38,.02,veneer),
            ('Painted planing bottom',(42,58,59) if french else (41,63,61),.42,.10,None),
            ('Spruce and laminated propeller',(145,90,49),.37,.02,veneer),
            ('Satin metal fittings',(157,160,156),.38,.73,None),
            ('Engine and tension wires',(59,62,59),.50,.62,None),
            ('Cockpit coaming and upholstery',(75,48,36),.62,0,None),
            ('Triplex windscreen',(155,190,196),.13,.05,None),
            ('Trim dope',(72,96,109) if french else (145,60,40),.47,.10,None)]
        if parasol:
            colors = {LINEN:(220,228,217), HULL:(39,101,135), BOTTOM:(30,47,62), STRIPE:(222,181,79)}
        elif french:
            colors = {LINEN:(227,181,79), HULL:(60,69,68), BOTTOM:(35,46,47), STRIPE:(215,188,120)}
        else:
            colors = {LINEN:(237,222,183), HULL:(151,52,41), BOTTOM:(65,42,36), STRIPE:(230,189,113)}
        palette = [(name,colors.get(i,color),rough,metal,tex)
                   for i,(name,color,rough,metal,tex) in enumerate(palette)]
        for name,color,rough,metal,tex in palette:
            m=dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=[*pigment(color),.35 if name=='Triplex windscreen' else 1],
                   roughnessFactor=rough,metallicFactor=metal))
            if tex is not None: m['normalTexture']=dict(index=tex,scale=.34)
            if name=='Triplex windscreen':m.update(alphaMode='BLEND',doubleSided=True)
            self.doc['materials'].append(m)

    def attach(self,name,mesh,origin=(0,0,0),parent=0):
        i=len(self.doc['nodes']);self.doc['nodes'][parent].setdefault('children',[]).append(i)
        node=dict(name=name,translation=list(origin),mesh=len(self.doc['meshes']))
        self.doc['nodes'].append(node)
        self.doc['meshes'].append(dict(name=name,primitives=mesh.pack(self,origin)))
        return i


# z, half-beam, keel, chine, sheer. The afterbody starts with a vertical planing step.
ITALIAN=[(-3.84,.012,.24,.27,.38),(-3.60,.28,-.04,.14,.45),(-3.0,.56,-.43,-.13,.47),
        (-2.1,.70,-.65,-.29,.44),(-1.35,.74,-.72,-.32,.40),(-.4,.69,-.77,-.36,.36),
        (.22,.62,-.78,-.37,.35),(.24,.61,-.58,-.23,.35),(1.25,.47,-.42,-.12,.36),
        (2.55,.26,-.18,.045,.42),(3.43,.095,.03,.14,.46),(3.79,.018,.22,.24,.44)]
FRENCH=[(-4.42,.012,.52,.56,.63),(-4.18,.28,.08,.29,.67),(-3.56,.55,-.38,-.04,.65),
        (-2.65,.68,-.66,-.22,.58),(-1.65,.72,-.78,-.34,.49),(-.63,.70,-.84,-.36,.45),
        (.05,.65,-.86,-.40,.42),(.075,.64,-.62,-.23,.42),(1.28,.49,-.45,-.13,.45),
        (2.48,.34,-.24,.01,.50),(3.62,.17,.02,.15,.54),(4.28,.018,.25,.29,.51)]


def hull(body,detail,profile,french,near):
    table=np.array(profile); fore,aft,beam=(-3.06,-1.73,.48) if french else (-2.06,-.35,.55)
    def frame(z):
        return [np.interp(z,table[:,0],table[:,i]) for i in range(1,5)]
    def opening(z):
        u=(z-(aft+fore)/2)/((aft-fore)/2)
        return beam*math.sqrt(max(0,1-u*u))
    def deck(x,z):
        w,_,_,sheer=frame(z);return sheer+.075*(1-min(1,(x/w)**2))
    cuts=sorted({*table[:,0],*np.linspace(fore,aft,39 if near else 13)})
    zs=spaced(cuts,.13 if near else .36)
    for side in (-1,1):
        for part,material in [('bottom',BOTTOM),('flank',HULL),('deck',HULL)]:
            rows=[]
            for z in zs:
                w,keel,chine,sheer=frame(z)
                if part=='bottom':points=[(0,keel),(.52*w,keel+(chine-keel)*.41),(w,chine)]
                elif part=='flank':points=[(w,chine),(w*1.025,chine+.40*(sheer-chine)),(.97*w,sheer)]
                else:
                    inside=opening(z);points=[(x,deck(x,z)) for x in np.linspace(inside,.97*w,5)]
                rows.append([(side*x,y,z) for x,y in points])
            body.grid(rows,material,flip=(side>0 if part!='deck' else side<0),
                      uv=lambda i,j:(zs[i]*.75,j*.40),shade=lambda i,j:.84+.16*j/(len(rows[0])-1) if part=='flank' else .96)
        edge=[(side*.97*frame(z)[0],frame(z)[3]+.005,z) for z in zs]
        tube(body,edge,.021,STRIPE,6)
        if near:
            chine=[(side*frame(z)[0],frame(z)[2],z) for z in zs]
            tube(detail,chine,.011,WOOD,6)
            for fraction in (.36,.68):
                tube(detail,[(side*(1+.016)*frame(z)[0],frame(z)[2]*(1-fraction)+frame(z)[3]*fraction,z) for z in zs],.006,WOOD,5)
    # Leave a real elliptical opening in the top skin. Rolled rim and inner well follow it.
    ring=[]
    for a in np.linspace(0,TAU,65 if near else 25):
        x=beam*math.sin(a);z=(aft+fore)/2+(aft-fore)/2*math.cos(a);ring.append((x,deck(x,z)+.01,z))
    well=[(x*.86,.01,z*.86+.14*(fore+aft)/2) for x,y,z in ring]
    body.grid([ring,well],LEATHER,flip=True,closed=True)
    body.grid([well,[(0,-.005,(aft+fore)/2)]*len(well)],DARK,flip=True,closed=True)
    tube(body,ring,.033,LEATHER,8)
    if not near:return
    seats=[(-.24,fore+.54),(.24,fore+.54),(0,aft-.33)] if not french else [(-.23,(fore+aft)/2),(.23,(fore+aft)/2)]
    for x,z in seats:
        oval(detail,(x,.10,z),(.18,.07,.19),LEATHER,16,8)
        oval(detail,(x,.22,z+.14),(.18,.16,.051),LEATHER,16,8)
    panel_z=fore+.24
    oval(detail,(0,.31,panel_z),(.35,.13,.042),WOOD)
    for i in range(4):
        x=(i-1.5)*.14;oval(detail,(x,.33,panel_z+.041),(.045,.045,.009),ALLOY,14,6)
        oval(detail,(x,.33,panel_z+.049),(.037,.037,.008),DARK,14,6)
        tube(detail,[(x,.33,panel_z+.058),(x+.021,.35,panel_z+.058)],.004,LINEN,5)
    # Air deflector ahead of the crew: open above and aft.
    bottom=[];top=[]
    for ang in np.linspace(-1.22,1.22,19):
        x=.48*math.sin(ang);z=fore+.22-.29*math.cos(ang);y=deck(x,z)
        bottom.append((x,y+.02,z));top.append((x*.92,y+.05+.22*math.cos(ang),z+.105))
    detail.grid([bottom,top],GLASS);tube(detail,top,.012,ALLOY)
    for j in (0,len(top)//2,len(top)-1):tube(detail,[bottom[j],top[j]],.011,ALLOY)
    tube(detail,[(0,.10,fore+.60),(0,.34,fore+.54)],.022,DARK)
    # Boarding handhold beside the occupied part of the cockpit, seated on
    # the sheer at both ends. The two hulls have different cockpit stations.
    for side in (-1,1):
        grip=[]
        for t,lift in [(0,0),(.09,.056),(.20,.070),(.80,.070),(.91,.056),(1,0)]:
            z=aft-.59+.39*t
            w=frame(z)[0]
            grip.append((side*.91*w,deck(.91*w,z)+lift,z))
        tube(detail,grip,.012,ALLOY,8)


def wing(body,detail,half,chord,leading,height,*,dihedral=.045,french=False,tail=False,near=True):
    n=max(6,round(half/(.33 if not tail else .24)))
    spans=sorted({*np.linspace(0,1,n*3+1 if near else n+1),.78,.88,.93,.97,.99,1})
    angles=np.linspace(0,TAU,29 if near else 15)
    def section(s,a):
        tip=max(0,(s-.79)/.21)
        rounded=math.sqrt(max(.0005,1-tip*tip))
        chordwise=(1-math.cos(a))*.5
        length=chord*(1-(.18 if tail else .055)*s)
        le=leading+(.26 if tail else .14)*s+length*(1-rounded)*.54
        c=length*rounded
        thickness=5*(.072 if tail else .114)*(.2969*math.sqrt(chordwise)-.126*chordwise-.3516*chordwise**2+.2843*chordwise**3-.1036*chordwise**4)
        # The Italian wire trailing edge cuts small scallops between rib ends.
        scallop=(.051 if not french and not tail else .017)*math.sin(s*n*math.pi)**2 *chordwise**7 *rounded
        camber=.020*math.sin(math.pi*chordwise)
        y=height+half*s*dihedral+c*(camber+math.copysign(thickness,math.sin(a)))
        if near and not tail:y+=.0045*math.cos(TAU*s*n)*math.sin(a)
        return y,le+c*chordwise-scallop
    for sign in (-1,1):
        rows=[[(sign*half*s,*section(s,a)) for a in angles] for s in spans]
        body.grid(rows,LINEN,flip=sign>0,closed=True,uv=lambda i,j:(spans[i]*half*2,(1-math.cos(angles[j]))*chord),
                  shade=lambda i,j:.93+.07*max(0,math.sin(angles[j])))
        if not near:continue
        # Aileron hinge line and rib tapes lay directly on the airfoil.
        for s in np.linspace(1/n,1-1/n,n-1):
            samples=np.linspace(.23,2.88,11)
            pts=[(sign*half*s,section(s,a)[0]+.004,section(s,a)[1]) for a in samples]
            tube(detail,pts,.006,LINEN,5)
        pts=[]
        for s in np.linspace(.15 if tail else .49,.94,23):
            y,z=section(s,2.13);pts.append((sign*half*s,y+.004,z))
        tube(detail,pts,.009,WOOD,5)


def fin(body,detail,profile,hinge,near):
    # Separate the fixed fin and rudder at the hinge. Both cut faces turn
    # under the cloth, so the narrow gap reads correctly from either side.
    sections=np.asarray(profile)
    def flank(y,z,side):
        fore,aft,width=[np.interp(y,sections[:,0],col) for col in sections.T[1:]]
        t=np.clip((z-fore)/(aft-fore),0,1)
        bevel=.74+.26*min(1,abs(z-hinge)/.033)
        return side*bevel*width*2*math.sqrt(t*(1-t))*(1-.47*t)
    for moving in (False,True):
        rows=[]
        for y,fore,aft,_ in profile:
            start,end=(hinge+.007,aft) if moving else (fore,hinge-.007)
            if end<=start:
                raise ValueError('Rudder hinge is outside the fin')
            stations=start+(end-start)*(.5-.5*np.cos(np.linspace(0,math.pi,15 if near else 8)))
            face=[(flank(y,z,1),y,z) for z in stations]
            face += [(flank(y,z,-1),y,z) for z in reversed(stations)]
            rows.append(face+[face[0]])
        body.grid(rows,LINEN,closed=True)
        for end in (0,-1):
            rim=rows[end]
            body.grid([rim,[np.mean(rim[:-1],axis=0)]*len(rim)],LINEN,flip=end==0)
    if near:
        for side in (-1,1):
            for y in (.76,1.04,1.32):
                aft=np.interp(y,sections[:,0],sections[:,2])
                rows=[]
                for across in (-1,0,1):
                    yy=y+.017*across
                    rows.append([(flank(yy,z,side)+side*(.006 if across==0 else -.001),yy,z)
                                 for z in np.linspace(hinge+.025,aft-.022,9)])
                detail.grid(rows,LINEN,flip=side<0)


def strut(mesh,a,b,chord,thick,material=WOOD):
    # Faired, fore-and-aft section rather than circular broomsticks.
    axis=normalize(np.array(b)-a);fore=normalize(np.array([0.,0.,1.])-axis*axis[2]);across=np.cross(axis,fore)
    rings=[]
    for t,f in [(0,.70),(.05,1),(.95,1),(1,.70)]:
        p=(1-t)*np.array(a)+t*np.array(b)
        rings.append([p+f*(fore*chord*math.cos(u)+across*thick*math.sin(u)) for u in np.linspace(0,TAU,13)])
    mesh.grid(rings,material,flip=True,closed=True)


def outrigger(body,detail,x,z,half_length,french,parasol,near):
    """Spray-shedding bow, deck shoulder, hard chine and immersed V bottom."""
    # Station, half beam, sheer, keel in metres. Keep the old mounting and
    # water-contact envelope while giving each service its own bow and stern.
    transom=.077 if french else .040 if parasol else .055
    peak=-.085 if parasol else -.10
    stations=np.array([
        (-1,.008,peak+.012,peak-.025),(-.84,.096,peak-.005,-.31),
        (-.52,.177,peak-.013,-.48),(0,.213,peak-.019,-.545),
        (.19,.208,peak-.019,-.54),(.21,.207,peak-.020,-.485),
        (.64,.159 if french else .134,peak-.036,-.405),(1,transom,peak-.074,-.30)])
    sections=spaced(stations[:,0],.13) if near else stations[:,0]
    def frame(t):
        return [np.interp(t,stations[:,0],col) for col in stations.T[1:]]
    def section(t):
        w,deck,keel=frame(t)
        ring=[(0,1),(.73,.96),(.97,.86),(1,.39),(.57,.20),(0,0),
              (-.57,.20),(-1,.39),(-.97,.86),(-.73,.96),(0,1)]
        return [(x+w*u,keel+(deck-keel)*v,z+t*half_length) for u,v in ring]
    rings=[section(t) for t in sections]
    body.grid(rings,lambda i,j: BOTTOM if 3<=j<=6 else HULL,closed=True,
              uv=lambda i,j:(sections[i]*half_length,j*.15))
    for end in (0,-1):
        ring=rings[end]
        body.grid([ring,[np.mean(ring[:-1],axis=0)]*len(ring)],HULL,flip=end==0)
    if near:
        for zz in (-.30,.30):
            _,y,_=frame(zz/half_length)
            oval(detail,(x,y-.003,z+zz),(.075,.016,.103),ALLOY,16,6)


def wheel(mesh,centre,r,near):
    x,y,z=centre;rounds=29 if near else 13
    mesh.grid([[(x+.067*math.sin(v),y+(r-.053+.053*math.cos(v))*math.cos(a),z+(r-.053+.053*math.cos(v))*math.sin(a))
                for v in np.linspace(0,TAU,9)] for a in np.linspace(0,TAU,rounds)],DARK,closed=True)
    tube(mesh,[(x-.072,y,z),(x+.072,y,z)],.061,ALLOY,12)
    count=16 if near else 6
    for j in range(count):
        a=j*TAU/count;tube(mesh,[(x+.048*(-1)**j,y,z),(x,y+(r-.081)*math.cos(a+.16),z+(r-.081)*math.sin(a+.16))],.008,ALLOY,5)


def cylinder(mesh,start,end,r,mat,n=16):
    tube(mesh,[start,end],[r,r],mat,n)
    for p in [start,end]:oval(mesh,p,(r,r,r*.19),mat,n,5)


def installation(mesh,detail,h,z,french,near):
    if french:
        oval(mesh,(0,h,z),(.28,.24,.56),DARK,24,12)
        # Frontal radiator, rear drive and the two rows of four jacketed cylinders.
        oval(mesh,(0,h+.03,z-.54),(.32,.34,.085),ALLOY,24)
        oval(mesh,(0,h+.03,z-.60),(.283,.30,.041),DARK,24)
        for side in [-1,1]:
            for i in range(4):
                zz=z-.30+i*.19;a=(side*.12,h-.01,zz);b=(side*.29,h+.20,zz)
                tube(mesh,[a,b],.087,DARK,12)
                if near:
                    oval(detail,b,(.094,.07,.09),ALLOY,12,6)
                    tube(detail,[b,(side*.375,h+.16,zz),(side*.39,h+.13,zz+.09)],.030,DARK)
            tube(mesh,[(side*.25,h+.22,z-.34),(side*.25,h+.22,z+.35)],.065,DARK)
        if near:
            for x in np.linspace(-.25,.25,17):
                rad=.275*math.sqrt(max(0,1-(x/.27)**2));tube(detail,[(x,h+.03-rad,z-.633),(x,h+.03+rad,z-.633)],.007,ALLOY,5)
            for side in (-1,1):
                tube(detail,[(side*.28,h-.08,z-.48),(side*.32,h-.17,z),(side*.21,h-.09,z+.41)],.023,WOOD)
    else:
        oval(mesh,(0,h,z),(.23,.23,.25),ALLOY,24,12)
        for i in range(5):
            ang=TAU*i/5;v=np.array([math.sin(ang),math.cos(ang),0]);p=np.array([0.,h,z])
            tube(mesh,[p+.12*v,p+.44*v],.107,DARK,12)
            oval(mesh,p+.44*v,(.117,.09,.115),ALLOY,14,8)
            if near:
                for r in np.linspace(.235,.414,7):tube(detail,[p+r*v,p+(r+.013)*v],.126,DARK,12)
                for lateral in (-.062,.062):
                    sideways=np.array([v[1],-v[0],0])*lateral
                    start=p+sideways+.16*v;start[2]-=.17
                    end=p+sideways+.44*v;end[2]-=.078
                    tube(detail,[start,end],.011,ALLOY)
                exh=p+.38*v;exh[2]+=.09
                tube(detail,[exh,exh+.073*v+[0,0,.095],exh+.045*v+[0,0,.19]],.035,DARK)


def propeller(mesh,origin,radius,near):
    x,y,z=origin
    for sign in (-1,1):
        sections=[(.06,.042,.002),(.18,.070,-.006),(.37,.114,.003),(.58,.132,.022),(.78,.108,.041),(.93,.06,.048),(1,.007,.04)]
        rows=[]
        for t,c,sweep in sections:
            angle=.68*(1-t)+.19
            row=[]
            for a in np.linspace(0,TAU,19 if near else 11):
                u=c*math.cos(a);v=(.020+.02*(1-t))*math.sin(a)*(1.015-t)**.40
                row.append((x+sign*(sweep+u*math.cos(angle)),y+sign*t*radius,z+u*math.sin(angle)+v))
            rows.append(row)
        mesh.grid(rows,WOOD,flip=False,closed=True)
    oval(mesh,origin,(.125,.125,.095),ALLOY)
    if near:
        for a in np.linspace(0,TAU,7)[:-1]:
            oval(mesh,(x+.078*math.cos(a),y+.078*math.sin(a),z-.084),(.016,.016,.012),DARK,10,5)


def build(french=False, parasol=False):
    name='Schreck FBA 17 HMT.2' if french else 'Savoia-Marchetti S.56'
    if parasol:name="Adriatic Parasol / Windmill Town service"
    asset=BoatAsset(name,french,parasol);half=5.9 if parasol else 6.435 if french else 5.20
    upper=2.62 if french else 2.50;lower=.42 if french else .38
    engine_y=1.92 if french else 1.97;engine_z=.05 if french else -1.63
    prop_z=engine_z+(.63 if french else -.31);pivot=(0,engine_y,prop_z)
    for near in (True,False):
        body,detail,prop=Surface(),Surface(),Surface()
        hull(body,detail,FRENCH if french else ITALIAN,french,near)
        wing(body,detail,half,1.86 if french or parasol else 1.58,-1.30 if french or parasol else -1.68,
             upper,dihedral=.015,french=french,near=near)
        bottom_half=half*(.98 if french else .84)
        if not parasol:
            wing(body,detail,bottom_half,1.64 if french else 1.44,-1.20 if french else -1.16,
                 lower,dihedral=.045,french=french,near=near)
        tail_end=4.52 if french else 3.96
        wing(body,detail,2.10 if french else 1.64,1.13 if french else .92,tail_end-(1.32 if french else 1.06),
             .68 if french else .57,dihedral=0,tail=True,near=near)
        base=tail_end
        profile=[(.25,base-.90,base-.29,.044),(.53,base-1.12,base-.08,.052),(.76,base-.99,base,.058),
                 (1.09,base-.78,base-.025,.055),(1.36,base-.62,base-.05,.048),(1.54,base-.50,base-.09,.038),(1.60,base-.34,base-.19,.018)]
        fin(body,detail,profile,base-.32,near)
        for side in (-1,1):
            # S.56 has one staggered bay; the Schreck carries two braced bays.
            stations=[] if parasol else [.46,.81] if french else [.77]
            if parasol:
                # A pair of lift struts joins each hull chine to the parasol spar.
                for z in (-.94,.26):
                    strut(body,(side*.59,.06,z),(side*2.84,upper+2.84*.015,z),.087,.045)
                if near:
                    tube(detail,[(side*.58,.19,-.87),(side*2.8,upper+.035,.22)],.013,DARK,8)
            inner=.58
            for t in stations:
                bx=side*(bottom_half*t);tx=side*(half*t)
                by=lower+abs(bx)*.045;ty=upper+abs(tx)*.015
                front=-.93 if french else -.88;back=.10 if french else .03
                forward=(tx,ty,front-(.03 if french else .45));aft=(tx,ty,back-(.03 if french else .44))
                for a,b in [((bx,by,front),forward),((bx,by,back),aft)]:
                    strut(body,a,b,.058,.027)
                if near:
                    for a,b in [((side*inner,lower+inner*.045,front),forward),((side*inner,upper+inner*.015,aft[2]),(bx,by,back)),
                                ((bx,by,back),forward)]:
                        tube(detail,[a,b],.009,DARK,6)
                inner=abs(bx)
            for z in (engine_z-.24,engine_z+.34):
                a=(side*.54,.39,z+.27);b=(side*.20,engine_y-.10,z)
                strut(body,a,b,.065,.033,DARK)
                strut(body,b,(side*.79,upper+.015,z+.09),.042,.024,DARK)
                if near:oval(detail,b,(.058,.061,.055),ALLOY,12,6)
            fx=side*(2.55 if parasol else bottom_half*.76)
            float_z=-.09 if french else -.31
            outrigger(body,detail,fx,float_z,.86 if french else .66,french,parasol,near)
            for zz in (float_z-.30,float_z+.30):
                if parasol:
                    strut(body,(fx,-.19,zz),(side*.66,.13,zz-.24),.073,.047)
                    strut(body,(fx,-.19,zz),(side*2.03,1.85,zz-.12),.043,.022)
                else:
                    strut(body,(fx,-.19,zz),(fx,lower+abs(fx)*.045,zz-.09),.046,.024)
            wheel_pos=(side*.89,.32,-1.14 if french else -1.09)
            if not parasol:
                wheel(body,wheel_pos,.342 if french else .309,near)
                for zz in (-1.62,-.57):strut(body,(side*.62,-.18,zz),wheel_pos,.049,.023,DARK)
            if near:
                tube(detail,[(side*.12,.37,base-1.50),(side*1.48,.70,base-.74)],.013,DARK)
        installation(body,detail,engine_y,engine_z,french,near)
        propeller(prop,pivot,1.04 if french else .98,near)
        suffix='Near' if near else 'Far'
        asset.attach('Airframe'+suffix,body)
        if near:asset.attach('CloseFittings',detail)
        asset.attach('Propeller'+suffix,prop,pivot)
    asset.doc['nodes'][0]['extras']=dict(wingspan_m=2*half,civilian=True,
        reference='Fictional civilian parasol flying boat' if parasol else '1926 Schreck 17 HMT.2 assembly notice; F-AIPY 1928 photograph' if french else '1929 Aircraft Year Book S-56 three-view; Kinner five-cylinder tractor')
    out=ROOT/'public/models/traffic'/('parasol.glb' if parasol else 'fba17.glb' if french else 's56.glb')
    out.parent.mkdir(parents=True,exist_ok=True);asset.save(out)
    print(name,round(out.stat().st_size/1024),'KiB')


if __name__=='__main__':
    for french in (False,True):build(french)
    build(parasol=True)
