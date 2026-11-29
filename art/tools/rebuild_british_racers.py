"""Reconstruct 1929 N247 and N249 in flight axes. Metres, nose along -Z.
References: NACA TM 712, Mendenhall's Air Racer plates 48/51, N247 period photograph,
and the supplied N249 elevation. Loft stations are visual reconstructions.
Only the rotating hardware and manufactured-skin materials are inherited.
"""
from io import BytesIO
from functools import lru_cache
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from airframe_mesh import Surface, tube, oval, spaced, normalize
from refine_airframes import Asset
from rebuild_mc72 import compact

ROOT=Path(__file__).resolve().parents[2]
TAU=math.tau
# z, top, keel, half breadth. Shaft axis y=.36 m.
GL=[(-3.05,.57,.16,.19),(-2.87,.75,.11,.27),(-2.62,.92,.055,.33),(-2.18,.98,-.005,.40),
    (-1.30,.988,-.045,.435),(-.45,.995,-.04,.407),(.20,.98,-.035,.367),(.64,.97,-.015,.34),
    (1.40,.88,.022,.29),(2.31,.775,.075,.222),(3.05,.704,.126,.155),(3.76,.63,.21,.077),(4.10,.49,.295,.013)]
S6=[(-3.74,.56,.165,.182),(-3.53,.73,.105,.26),(-3.22,.915,-.025,.37),(-2.68,.99,-.14,.46),
    (-1.65,1.008,-.22,.475),(-.85,.995,-.21,.44),(-.12,.96,-.15,.389),(.72,.91,-.08,.34),
    (1.25,.86,-.035,.30),(1.95,.78,.03,.248),(2.83,.675,.11,.168),(3.55,.54,.22,.078),(3.925,.42,.285,.012)]


def interp(table,x):
    return hermite(tuple(map(tuple,table)),x)


@lru_cache(maxsize=16384)
def hermite(table,x):
    # Monotone Hermite interpolation keeps the sheer, keel and fin tangent
    # continuous while preserving the section dimensions at every station.
    data=np.array(table);z=data[:,0];v=data[:,1:];width=np.diff(z)
    gradients=np.diff(v,axis=0)/width[:,None]
    slopes=np.zeros_like(v);slopes[0]=gradients[0];slopes[-1]=gradients[-1]
    left,right=gradients[:-1],gradients[1:];valid=left*right>0
    np.divide(2*left*right,left+right,out=slopes[1:-1],where=valid)
    i=np.clip(np.searchsorted(z,x)-1,0,len(z)-2);t=np.clip((x-z[i])/width[i],0,1)
    return (1+2*t)*(1-t)**2*v[i]+t*(1-t)**2*width[i]*slopes[i]+t*t*(3-2*t)*v[i+1]+t*t*(t-1)*width[i]*slopes[i+1]


def placard(asset,name,serial,base):
    doc=asset.doc
    im=Image.new('RGBA',(256,192),(0,0,0,0))
    draw=ImageDraw.Draw(im)
    try:font=ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc',64)
    except OSError:font=ImageFont.load_default(size=64)
    draw.multiline_text((128,93),serial,font=font,anchor='mm',align='center',spacing=0,fill=base)
    im=im.crop(im.getbbox());im.thumbnail((220,164));canvas=Image.new('RGBA',(im.width+8,im.height+8));canvas.paste(im,(4,4))
    out=BytesIO();canvas.save(out,'PNG');data=out.getvalue()
    asset.data.extend(bytes(-len(asset.data)%4));offset=len(asset.data);asset.data.extend(data)
    doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)))
    for i,material in enumerate(doc['materials']):
        if material.get('name')==name:
            tex=material['pbrMetallicRoughness']['baseColorTexture']['index']
            doc['images'][doc['textures'][tex]['source']]['bufferView']=len(doc['bufferViews'])-1
            return i
    doc['images'].append(dict(name=name,mimeType='image/png',bufferView=len(doc['bufferViews'])-1))
    doc['textures'].append(dict(source=len(doc['images'])-1))
    doc['materials'].append(dict(name=name,alphaMode='MASK',alphaCutoff=.4,doubleSided=True,
        pbrMetallicRoughness=dict(baseColorTexture=dict(index=len(doc['textures'])-1),metallicFactor=.08,roughnessFactor=.46)))
    return len(doc['materials'])-1


def exchanger_material(asset,s6):
    """Tileable stamped metal, including tube relief, solder seams and shallow fasteners."""
    doc=asset.doc;name='N247 aluminium cooling skin' if s6 else 'N249 brass cooling skin'
    for i,m in enumerate(doc['materials']):
        if m['name']==name:return i
    y,x=np.mgrid[:256,:256]
    tube_relief=.5+.5*np.cos(x*TAU/16)
    seam=np.exp(-(np.minimum(y,256-y)/2.1)**2)
    fasteners=np.exp(-((np.minimum(x%64,64-x%64)/2)**2+((y-7)/2)**2))
    height=tube_relief*.62-seam*.50-fasteners*.85
    dx=np.roll(height,-1,1)-np.roll(height,1,1);dy=np.roll(height,-1,0)-np.roll(height,1,0)
    normal=normalize(np.stack((-dx,-dy,np.ones_like(dx)),axis=2))
    stream=BytesIO();Image.fromarray(np.uint8((normal+1)*127.5)).save(stream,'PNG')
    data=stream.getvalue();asset.data.extend(bytes(-len(asset.data)%4));offset=len(asset.data);asset.data.extend(data)
    doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)))
    doc['images'].append(dict(name=name,mimeType='image/png',bufferView=len(doc['bufferViews'])-1))
    doc['textures'].append(dict(source=len(doc['images'])-1))
    doc['materials'].append(dict(name=name,normalTexture=dict(index=len(doc['textures'])-1,scale=.66),
        pbrMetallicRoughness=dict(baseColorFactor=[.53,.59,.62,1] if s6 else [.57,.34,.105,1],metallicFactor=.69,roughnessFactor=.34)))
    return len(doc['materials'])-1


def build(ident):
    path=ROOT/'public/models/race'/(ident+'.glb');asset=Asset(path);doc=asset.doc;s6=ident=='s6'
    table=S6 if s6 else GL;cp=.62 if s6 else .13
    shell=Surface();alloy=1;leather=2;black=3;glass=4;steel=6
    enamel=5 if s6 else 0
    serial=placard(asset,'Race serial','N\n247' if s6 else 'N\n249',(25,27,30,255))
    number=placard(asset,'Race numerals','2' if s6 else '6',(246,241,227,255) if s6 else (32,30,25,255))
    oldnodes=doc['nodes'];oldmeshes=doc['meshes'];doc['nodes']=[dict(name='AircraftRoot',children=[])];doc['meshes']=[]
    def node(name,mesh,origin=(0,0,0),parent=0):
        idx=len(doc['nodes']);doc['nodes'][parent].setdefault('children',[]).append(idx)
        n=dict(name=name,translation=list(origin))
        if mesh is not None:
            n['mesh']=len(doc['meshes']);doc['meshes'].append(dict(name=name,primitives=mesh.pack(asset,origin)))
        doc['nodes'].append(n);return idx
    def inherit(index,parent):
        n=oldnodes[index].copy();children=n.pop('children',[]);idx=len(doc['nodes'])
        doc['nodes'][parent].setdefault('children',[]).append(idx)
        if 'mesh' in n:
            mesh=oldmeshes[n['mesh']];n['mesh']=len(doc['meshes']);doc['meshes'].append(mesh)
        doc['nodes'].append(n)
        for child in children:inherit(child,idx)
        return n
    pivot=inherit(next(i for i,n in enumerate(oldnodes) if n['name']=='PropellerPivot'),0)
    pivot['translation']=[0,.36,-3.725 if s6 else -3.01]
    doc['scenes']=[dict(nodes=[0])];doc['scene']=0
    spinner=Surface()
    for_tip=.21 if s6 else .28
    rows=[]
    for t in np.linspace(0,1,31):
        radius=.199*max(.003,(1-t)**(.69 if s6 else .88))*(1+.29*t)
        rows.append([(radius*math.sin(a),radius*math.cos(a),.042-(for_tip+.042)*t) for a in np.linspace(0,TAU,49)])
    spinner.grid(rows,alloy,flip=True,closed=True)
    cap=next(n for n in doc['nodes'] if n['name']=='Spinner ogive and rear plate')
    doc['meshes'][cap['mesh']]=dict(primitives=spinner.pack(asset))
    if not s6:
        # Pale gold lacquer on dural. Brass heat-exchanger panels stay distinct.
        gold=doc['materials'][0]['pbrMetallicRoughness']
        gold.pop('baseColorTexture',None)
        gold.update(baseColorFactor=[.68,.45,.185,1],metallicFactor=.93,roughnessFactor=1)
        # Packed glTF image: satin grain along the skin, softer oxidation at panel seams.
        rng=np.random.default_rng(249)
        y,x=np.mgrid[:256,:512]
        seam=np.exp(-(np.minimum(x%128,128-x%128)/2.8)**2)
        grain=rng.normal(0,.018,(256,1))+rng.normal(0,.009,(256,512))
        rough=np.clip(.36+.048*np.sin(x*TAU/512)*np.cos(y*TAU/256)+.12*seam+grain,.27,.55)
        pixels=np.stack((np.ones_like(rough),rough,.98-.10*seam),axis=2)
        stream=BytesIO();Image.fromarray(np.uint8(pixels*255)).save(stream,'PNG')
        data=stream.getvalue();asset.data.extend(bytes(-len(asset.data)%4));offset=len(asset.data);asset.data.extend(data)
        doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(data)))
        tex=gold['metallicRoughnessTexture']['index']
        doc['images'][doc['textures'][tex]['source']]['bufferView']=len(doc['bufferViews'])-1
    # One continuous envelope with the cylinder banks swelling out of its forward sections.
    def skin(z,a):
        top,keel,w=interp(table,z);center=(top+keel)*.5
        t=np.clip((z-table[0][0])/(2.40 if s6 else 2.02),0,1)
        amp=.105 if s6 else .125
        bank=sum(math.exp(-(math.remainder(a-b,TAU)/.30)**2) for b in ((-.83,.83) if s6 else (-1.39,0,1.39)))
        d=amp*math.sin(math.pi*t)**.8*bank*(.38 if not s6 and math.cos(a)>.9 else 1)
        return np.array([(w+d)*math.sin(a),center+((top-keel)*.5+d)*math.cos(a),z])
    cooling=exchanger_material(asset,s6)
    half=.395 if s6 else .266
    def gap(z):
        t=(z-cp)/half
        return .89*math.sqrt(max(0,1-t*t))
    zs=spaced([*(r[0] for r in table),*np.linspace(cp-half,cp+half,31)],.12)
    angles=np.linspace(0,1,61)
    shell.grid([[skin(z,gap(z)+(TAU-2*gap(z))*u) for u in angles] for z in zs],0,
               uv=lambda i,j:((zs[i]-table[0][0])/(table[-1][0]-table[0][0]),(gap(zs[i])+(TAU-2*gap(zs[i]))*angles[j])/TAU),closed=True)
    rim=[skin(z,gap(z)) for z in zs if cp-half<=z<=cp+half]
    ring=rim+[p*[-1,1,1] for p in reversed(rim[:-1])]
    tube(shell,ring,.019,leather)
    well=[(x*.82,.40,cp+(z-cp)*.88) for x,y,z in ring]
    shell.grid([ring,well],black,flip=True);shell.grid([well,[(0,.38,cp)]*len(well)],black,flip=True)
    oval(shell,(0,.44,cp+.05),(.19,.08,.21),leather)
    oval(shell,(0,.58,cp+half*.60),(.192,.158,.056),leather)
    panel_z=cp-half*.60
    oval(shell,(0,.64,panel_z),(.214,.132,.035),black,20,8)
    for x,y,r in [(-.115,.665,.051),(0,.685,.055),(.115,.665,.049),(-.065,.585,.032),(.065,.585,.032)]:
        centre=np.array([x,y,panel_z+.039])
        bezel=[centre+[r*math.cos(a),r*math.sin(a),0] for a in np.linspace(0,TAU,21)]
        tube(shell,bezel,.005,alloy,5)
        tube(shell,[centre,centre+[r*.52,r*.53,.002]],.003,alloy,5)
    tube(shell,[(0,.425,cp-.09),(0,.57,cp-.07),(0,.60,cp-.054)],.012,steel)
    front=cp-half
    row1=[];row2=[]
    for x in np.linspace(-1,1,13):
        p=skin(front+.15*x*x,.52*x);row1.append(p);row2.append(p+[0,.055+.09*(1-x*x),.095])
    shell.grid([row1,row2],glass);tube(shell,row2,.012,alloy)
    for k in (0,6,12):tube(shell,[row1[k],row2[k]],.011,alloy,7)
    for side in (-1,1):
        # Long detachable cylinder-bank covers taper into the shell fore and aft.
        ang=side*(.90 if s6 else 1.40);first,last=(-3.50,-.85) if s6 else (-2.96,-1.04)
        fairing=[]
        for t in np.linspace(0,1,40):
            z=first+(last-first)*t;e=math.sin(math.pi*t)**.60
            row=[]
            for u in np.linspace(-1,1,21):
                a=ang+u*(.095+.30*e)
                displacement=-.009+e*(1-u*u)**1.24*(.088 if s6 else .091)
                row.append(skin(z,a)+displacement*np.array([math.sin(a),math.cos(a),0]))
            fairing.append(row)
        shell.grid(fairing,alloy if s6 else enamel)
        tube(shell,[row[-3] for row in fairing[3:-3]],.006,steel,5)
    # Recessed exhaust mouths, rolled lips, bonnet joint and flush fasteners.
    for side in (-1,1):
        for j in range(6 if s6 else 4):
            z=(-3.10 if s6 else -2.59)+j*(.243 if s6 else .265)
            center=skin(z,side*1.27)
            loop=[center+[side*.026,.035*math.sin(a),.064*math.cos(a)] for a in np.linspace(0,TAU,17)]
            back=[q+[-side*.034,0,-.022] for q in loop]
            shell.grid([back,loop],steel,flip=side<0);tube(shell,loop,.008,alloy,6)
            oval(shell,center+[side*.026,0,0],(.006,.030,.055),black,14,6)
        for z in (-2.56,-1.48):
            line=[skin(z,side*a) for a in np.linspace(.22,1.82,22)]
            tube(shell,line,.008,alloy,6)
            for p in line[2::7]:oval(shell,p,(.012,.012,.014),steel,8,5)
        for a in np.linspace(1.68,1.97,9):
            line=[skin(z,side*a)+[side*.013,0,0] for z in np.linspace(-2.42 if s6 else -1.90,-.52,21)]
            tube(shell,line,.010,enamel if s6 else alloy,6)
        # Painted number projected onto the curvature instead of flat text through the hull.
        rows=[[skin(z,side*a)+[side*.004,0,0] for z in np.linspace(1.39,1.85,11)] for a in np.linspace(.92,2.10,10)]
        if s6:shell.grid(rows,number,uv=lambda i,j:(j/10 if side<0 else 1-j/10,i/9))
    # Floating hulls have separate deck and bottom patches, faired bow, square
    # transom and a genuine vertical step just abaft the centre of buoyancy.
    main_half_span=4.85 if s6 else 4.50
    floats=1.32 if s6 else 1.16
    tip=-3.85 if s6 else -4.115
    length=5.9182 if s6 else 6.16
    float_table=[(0,.007,-1.23,-1.244),(.035,.105,-1.135,-1.42),(.10,.23,-1.108,-1.59),
                 (.22,.315,-1.091,-1.73),(.40,.357,-1.089,-1.817),(.525,.353,-1.087,-1.82),
                 (.526,.347,-1.087,-1.72),(.70,.29,-1.091,-1.61),(.88,.22,-1.096,-1.47),(1,.144,-1.10,-1.345)]
    for side in (-1,1):
        hull=Surface();ts=spaced([r[0] for r in float_table],.028)
        def section(t):
            w,top,keel=interp(float_table,t);z=tip+t*length
            return [(side*floats+w*x,top+(top-keel)*y,z) for x,y in
                [(0,.049),(.50,.03),(.87,-.055),(1,-.20),(.975,-.52),(.72,-.72),(0,-1),(-.72,-.72),(-.975,-.52),(-1,-.20),(-.87,-.055),(-.5,.03),(0,.049)]]
        rows=[section(t) for t in ts]
        def float_skin(i,j):
            if 4<=j<=7:return enamel if s6 else steel
            return alloy
        hull.grid(rows,float_skin,closed=True)
        for end in (0,-1):
            r=rows[end];center=np.mean(r[:-1],axis=0);hull.grid([r,[center]*len(r)],enamel if s6 else alloy,flip=end==0)
        for t in (.23,.52,.75):
            r=section(t);hull_center=r[0];oval(hull,np.array(hull_center)+[0,.003,0],(.071,.009,.084),alloy,14,5)
        node(('Port' if side<0 else 'Starboard')+' hard-chine stepped float',hull)
        fore=-1.65 if s6 else -1.53;aft=-.41 if s6 else -.52
        low1=(side*floats,-1.086,fore-.38);low2=(side*floats,-1.086,aft+.65)
        high1=(side*.26,-.009,fore);high2=(side*.27,-.008,aft)
        for a,b in [(low1,high1),(low2,high2)]:
            axis=normalize(np.array(b)-a);chord=normalize(np.array([0.,0.,1.])-axis*axis[2]);normal=np.cross(axis,chord)
            sections=[]
            for t,k in ((0,.79),(.06,1),(.86,.93),(1,.71)):
                p=np.array(a)*(1-t)+np.array(b)*t
                sections.append([p+k*(chord*.14*math.cos(u)+normal*.029*math.sin(u)) for u in np.linspace(0,TAU,17)])
            shell.grid(sections,alloy if s6 else enamel,flip=True,closed=True)
            oval(shell,a,(.068,.029,.17),alloy,14,6)
        for a,b in ((low1,high2),(low2,high1),(low1,(side*(main_half_span*3.24/4.57 if s6 else main_half_span*2.99/3.96),.008,-.87))):
            tube(shell,[a,b],.009,steel,6)
    # Independent moving wing and tail surfaces follow the same section as the fixed skin.
    def foil(span,plan,y,tail=False):
        for side in (-1,1):
            moving=Surface()
            for low,high,split in [(0,.49 if not tail else .05,False),(.49 if not tail else .05,.945,True),(.945,1,False)]:
                for ctl in ([False,True] if split else [False]):
                    rows=[]
                    stations=[p[0] for p in plan]
                    if not s6 and not tail:stations.extend((.115,.60,.695,.94))
                    for t in spaced([low,high,*[t for t in stations if low<t<high]],.065):
                        le,te=interp(plan,t);c=te-le;row=[]
                        for a in np.linspace(0,TAU,37):
                            u=(1-math.cos(a))/2
                            if split:u=.728+.272*u if ctl else .722*u
                            h=5*(.069 if tail else .098)*(.2969*math.sqrt(u)-.126*u-.3516*u*u+.2843*u**3-.1036*u**4)
                            row.append((side*span*t,y+t*.036+c*(.013*math.sin(math.pi*u)+math.copysign(h,math.sin(a))),le+c*u))
                        rows.append(row)
                    def wing_skin(i,j):
                        x,y,z=rows[i][j];t=abs(x/span);le,te=interp(plan,t)
                        chord_fraction=(z-le)/(te-le)
                        if s6:
                            panel=.105<t<.87 and .115<chord_fraction<.69
                        else:
                            panel=(.115<t<.60 or .695<t<.94) and .105<chord_fraction<.71
                        if panel and not tail and not ctl:return cooling
                        return alloy if s6 else enamel
                    (moving if ctl else shell).grid(rows,wing_skin,flip=side>0,closed=True,
                        uv=lambda i,j:(abs(rows[i][j][0])*1.52,rows[i][j][2]*1.8))
            pivot_t=.65;le,te=interp(plan,pivot_t)
            if tail:
                elevator_parts.append(moving)
            else:node('LeftAileron' if side<0 else 'RightAileron',moving,(side*span*pivot_t,y,le+.725*(te-le)))
    elevator_parts=[]
    foil(main_half_span,
         [(0,-1.51,.22),(.5,-1.50,.13),(.79,-1.46,.012),(.94,-1.31,-.23),(.99,-.99,-.58),(1,-.83,-.80)] if s6 else
         [(0,-1.51,-.40),(.22,-1.51,-.18),(.50,-1.50,.20),(.69,-1.49,.25),(.83,-1.46,.14),(.91,-1.39,.04),(.95,-1.31,-.10),(.978,-1.16,-.28),(.994,-.96,-.53),(1,-.76,-.745)],-.034)
    end=3.935 if s6 else 4.115
    foil(1.45 if s6 else 1.24,[(0,end-1.38,end-.06),(.5,end-1.24,end-.09),(.80,end-1.06,end-.16),(.96,end-.78,end-.32),(1,end-.54,end-.525)],.37,True)
    elevator=node('Elevator',None,(0,.37,end-.46))
    for k,part in enumerate(elevator_parts):node('Elevator leaf '+str(k),part,(0,0,0),elevator);doc['nodes'][-1]['translation']=[0,-.37,-end+.46]
    # Station-defined swept fin; colour bands are flush faces of the rudder.
    hinge=end-(.43 if s6 else .49)
    profile=[(.35,end-1.94,end-.04),(.58,end-1.76,end),(.87,end-1.39,end-.01),(1.15,end-1.14,end-.015),
             (1.42,end-.94,end-.045),(1.61,end-.78,end-.10),(1.72,end-.64,end-.19),(1.76,end-.48,end-.31)]
    if not s6:profile=[(.34,end-2.02,end-.06),(.58,end-1.95,end),(.78,end-1.64,end-.005),(1.04,end-1.33,end-.01),
                        (1.29,end-1.08,end-.025),(1.48,end-.87,end-.071),(1.58,end-.70,end-.15),(1.604,end-.53,end-.28)]
    rudder=Surface()
    for side in (-1,1):
        for part in ('fixed','rudder'):
            rows=[];mats=[]
            for yy in spaced([r[0] for r in profile],.047):
                fore,aft=interp(profile,yy)
                bounds=[fore,min(aft,max(fore,hinge-.004))] if part=='fixed' else [min(aft,max(fore,hinge+.004)),min(aft,max(fore,hinge+.15)),min(aft,max(fore,hinge+.30)),aft]
                row=[]
                for z in bounds:
                    u=(z-fore)/(aft-fore);row.append((side*(.012+.049*math.sin(math.pi*u)),yy,z))
                rows.append(row)
            (shell if part=='fixed' else rudder).grid(rows,enamel if part=='fixed' else (lambda i,j: [8,7,9][j] if s6 else [7,8,9][j]),flip=side<0)
        rows=[]
        for y in np.linspace(1.39,.98,10):
            fore,aft=interp(profile,y)
            rows.append([(side*(.015+.049*math.sin(math.pi*(z-fore)/(aft-fore))),y,z) for z in np.linspace(hinge+.055,hinge+.37,8)])
        rudder.grid(rows,serial,uv=lambda i,j:(j/7 if side<0 else 1-j/7,i/9))
    node('Rudder',rudder,(0,.8,hinge));node('AircraftBody',shell)
    compact(asset);asset.save(path)


if __name__=='__main__':
    for ident in ('s6','gloster6'):build(ident)
