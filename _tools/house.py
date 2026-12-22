# Models the room, house and chair, and bakes their light. Run with Blender's bpy.
import sys, math, random, os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector, Matrix
from common import reset, mat, world, light
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out',''); os.makedirs(OUT,exist_ok=True)
s=reset(); random.seed(5)
W,D,H,OW,OH,TH=13,17,7.6,7.2,6.1,.5
def mesh(name,verts,faces,m):
    me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.materials.append(m); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
def cube(c,size,m,rot=(0,0,0),bevel=.006,wedge=0):
    x,y,z=[q/2 for q in size]
    v=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    o=mesh('b',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m)
    o.location=c; o.rotation_euler=rot
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=1
    return o
def join(objs,name):
    dg=bpy.context.evaluated_depsgraph_get
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join()
    o=bpy.context.object; o.name=name; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return o
# ---- room, one skin seen from inside
pl=mat('plaster',(.80,.77,.73),.9); fl=mat('floor',(.40,.385,.37),.8)
x,y0,y1,o=W/2,-D/2,D/2,OW/2
walls=mesh('room',[],[],pl); V=[];F=[]
def quad(*p): n=len(V); V.extend(p); F.append((n,n+1,n+2,n+3))
quad((-x,y0,0),(-x,y1,0),(-x,y1,H),(-x,y0,H)); quad((x,y1,0),(x,y0,0),(x,y0,H),(x,y1,H))
quad((-x,y0,H),(-x,y1,H),(x,y1,H),(x,y0,H)); quad((x,y0,0),(-x,y0,0),(-x,y0,H),(x,y0,H))
quad((-x,y1,0),(-o,y1,0),(-o,y1,H),(-x,y1,H)); quad((o,y1,0),(x,y1,0),(x,y1,H),(o,y1,H)); quad((-o,y1,OH),(o,y1,OH),(o,y1,H),(-o,y1,H))
q=y1+TH
quad((-o,y1,0),(-o,q,0),(-o,q,OH),(-o,y1,OH)); quad((o,q,0),(o,y1,0),(o,y1,OH),(o,q,OH)); quad((-o,y1,OH),(-o,q,OH),(o,q,OH),(o,y1,OH))
nw=len(F); quad((-x,y0,0),(x,y0,0),(x,y1,0),(-x,y1,0)); quad((-o,y1,0),(o,y1,0),(o,q,0),(-o,q,0))
bpy.data.objects.remove(walls); room=mesh('room',V,F,pl); room.data.materials.append(fl)
for i,p in enumerate(room.data.polygons): p.material_index=1 if i>=nw else 0
room.data.uv_layers.new(name='UVMap')
# pack by hand: rows in a square atlas, constant texel size
S=36.0; boxes=[(D,H),(D,H),(W,D),(W,H),((W-OW)/2,H),((W-OW)/2,H),(OW,H-OH),(TH,OH),(TH,OH),(TH,OW),(W,D),(OW,TH)]
pos=[(0,0),(18,0),(0,8.6),(18,8.6),(18,17),(22,17),(26,17),(34,17),(35,17),(36.5,8.6),(0,26.2),(26,21)]
S=44.0
uv=room.data.uv_layers[0].data
for i,(p,(w,h),(u,v)) in enumerate(zip(room.data.polygons,boxes,pos)):
    P=[room.data.vertices[k].co for k in p.vertices]; e1=(P[1]-P[0]); e2=(P[3]-P[0])
    for k,li in enumerate(p.loop_indices):
        r=P[k]-P[0]; uv[li].uv=((u+.4+r.dot(e1)/e1.length)/S,(v+.4+r.dot(e2)/e2.length)/S)
# ---- house
def wood(name,c,var=.35):
    return mat(name,c,.7,scale=6,var=var)
cedar=[wood('c%d'%i,c) for i,c in enumerate([(.50,.31,.18),(.55,.35,.21),(.46,.28,.165),(.52,.33,.20)])]
trim=wood('trim',(.62,.50,.36),.15); tile=[wood('t%d'%i,c,.25) for i,c in enumerate([(.34,.10,.065),(.39,.125,.08),(.30,.085,.06),(.36,.115,.09)])]
door=wood('door',(.085,.17,.16),.2); brass=mat('brass',(.7,.45,.15),.4); brick=[mat('k%d'%i,c,.9) for i,c in enumerate([(.42,.17,.11),(.36,.14,.10),(.47,.21,.14)])]; log=wood('log',(.33,.21,.13),.4); dark=mat('dark',(.02,.015,.01),.9)
hw,hd,hh,t=1.6,1.9,1.42,.86; P=[]; A=P.append
A(cube((0,0,hh/2),(hw-.05,hd-.05,hh),dark,bevel=0))
bh=.118; n=int(hh/bh)
def tilt(axis,sg): return (sg*.10,0,0) if axis=='y' else (0,sg*.10,0)
wy,wz,ww,wh=.36,.80,.50,.56   # front window centre x, z, size
dx,dw,dh=-.38,.46,1.02
sy=.12                        # side window centre y
for i in range(n+1):
    z=(i+.5)*bh; zt=z+bh/2
    if z>hh: break
    def run(a,b,face):
        L=b-a
        if L<.02: return
        c=(a+b)/2; m=random.choice(cedar)
        if face=='f': A(cube((c,-hd/2,z),(L,.028,bh+.03),m,(.12,0,0),.004))
        if face=='b': A(cube((c,hd/2,z),(L,.028,bh+.03),m,(-.12,0,0),.004))
        if face=='r': A(cube((hw/2,c,z),(.028,L,bh+.03),m,(0,.12,0),.004))
        if face=='l': A(cube((-hw/2,c,z),(.028,L,bh+.03),m,(0,-.12,0),.004))
    cuts=[]
    if z<dh+.05: cuts.append((dx-dw/2,dx+dw/2))
    if abs(z-wz)<wh/2: cuts.append((wy-ww/2,wy+ww/2))
    a=-hw/2
    for c0,c1 in sorted(cuts): run(a,c0,'f'); a=c1
    run(a,hw/2,'f'); run(-hw/2,hw/2,'b')
    if abs(z-wz)<wh/2:
        for f in 'rl': run(-hd/2,sy-ww/2,f); run(sy+ww/2,hd/2,f)
    else:
        for f in 'rl': run(-hd/2,hd/2,f)
# gables
i=0
while True:
    z=hh+(i+.5)*bh; half=(hw/2)*(1-(z+bh*.45-hh)/t)
    if half<.03: break
    lo=(hw/2)*(1-(z-bh*.5-hh)/t)
    for sg in (-1,1):
        y=sg*hd/2; m=random.choice(cedar); f=.016*sg
        v=[(-lo,y+f*1.5,z-bh*.62),(lo,y+f*1.5,z-bh*.62),(half,y+f*.3,z+bh*.5),(-half,y+f*.3,z+bh*.5),(-lo,y-sg*.02,z-bh*.62),(lo,y-sg*.02,z-bh*.62),(half,y-sg*.02,z+bh*.5),(-half,y-sg*.02,z+bh*.5)]
        fc=[(0,1,2,3),(7,6,5,4),(0,4,5,1),(3,2,6,7),(1,5,6,2),(0,3,7,4)]
        A(mesh('g',v,fc if sg<0 else [tuple(reversed(q)) for q in fc],m))
    i+=1
A(mesh('gd',[(-hw/2,-hd/2+.02,hh),(hw/2,-hd/2+.02,hh),(0,-hd/2+.02,hh+t),(-hw/2,hd/2-.02,hh),(hw/2,hd/2-.02,hh),(0,hd/2-.02,hh+t)],[(0,1,2),(5,4,3)],dark))
for sx in (-1,1):
    for sg in (-1,1): A(cube((sx*(hw/2+.002),sg*(hd/2+.002),hh/2),(.075,.075,hh+.02),trim))
# roof: rows of shingles
ang=math.atan2(t,hw/2); L=math.hypot(t,hw/2); over=.17; rows=9; rl=(L+over)/rows; dl=hd+.36
for sg in (-1,1):
    ux,uz=sg*math.cos(ang),-math.sin(ang); nx,nz=sg*math.sin(ang),math.cos(ang)
    A(cube((ux*(L+over)/2+nx*.02,0,hh+t+uz*(L+over)/2+nz*.02),(L+over,dl-.02,.035),dark if False else log,(0,sg*ang,0),.003))
    for r in range(rows):
        y=-dl/2+(0 if r%2 else -.05); d=(r+.55)*rl
        while y<dl/2-.01:
            w=random.uniform(.12,.21); a=max(y,-dl/2); b=min(y+w,dl/2); y+=w
            if b-a<.02: continue
            j=random.uniform(-.006,.006)
            A(cube((ux*(d+j)+nx*.055,(a+b)/2,hh+t+uz*(d+j)+nz*.055),(rl*1.22,b-a-.008,.02),random.choice(tile),(0,sg*(ang-.07),0),.003))
    for e in (-1,1): A(cube((ux*(L+over)/2+nx*.02,e*(dl/2+.005),hh+t+uz*(L+over)/2+nz*.02),(L+over+.02,.035,.09),trim,(0,sg*ang,0)))
A(cube((0,0,hh+t+.075),(.10,dl+.02,.045),tile[2]))
# front window, side windows: frames round an empty pane
def frame(cx,cy,cz,axis,out):
    def bar(u,v,su,sv,dep=.06,o=0):
        if axis=='y': A(cube((cx+u,cy+out*(.012+o),cz+v),(su,dep,sv),trim,bevel=.005))
        else: A(cube((cx+out*(.012+o),cy+u,cz+v),(dep,su,sv),trim,bevel=.005))
    for e in (-1,1): bar(e*ww/2,0,.055,wh+.055); bar(0,e*wh/2,ww+.055,.055)
    bar(0,0,.022,wh,.03); bar(0,.03,ww,.022,.03); bar(0,-wh/2-.035,ww+.14,.03,.13,.03)
frame(wy,-hd/2,wz,'y',-1); frame(hw/2,sy,wz,'x',1); frame(-hw/2,sy,wz,'x',-1)
# door
A(cube((dx,-hd/2-.004,dh/2+.02),(dw-.05,.04,dh-.03),door))
for v,hgt in ((.28,.34),(.72,.38)):
    for e in (-1,1): A(cube((dx+e*.095,-hd/2-.028,v+.02),(.135,.014,hgt),door,bevel=.006))
for e in (-1,1): A(cube((dx+e*dw/2,-hd/2-.012,dh/2),(.055,.06,dh+.05),trim))
A(cube((dx,-hd/2-.012,dh+.03),(dw+.13,.07,.06),trim)); A(cube((dx,-hd/2-.13,.03),(dw+.1,.24,.06),log))
bpy.ops.mesh.primitive_uv_sphere_add(radius=.022,segments=12,ring_count=8,location=(dx+.165,-hd/2-.05,.52)); k=bpy.context.object; k.data.materials.append(brass); A(k)
# chimney
cx,cy=.42,.38
A(cube((cx,cy,hh+.30+13*.034-.04),(.17,.17,13*.068),mat('mortar',(.33,.29,.26),.95),bevel=0))
for r in range(13):
    z=hh+.30+r*.068
    for j,(ox,oy,sx,sy2) in enumerate([(-.055,-.085,.13,.075),(.085,-.055,.075,.13),(.055,.085,.13,.075),(-.085,.055,.075,.13)] if r%2 else [(.055,-.085,.13,.075),(.085,.055,.075,.13),(-.055,.085,.13,.075),(-.085,-.055,.075,.13)]):
        A(cube((cx+ox,cy+oy,z),(sx,sy2,.06),random.choice(brick),bevel=.004))
A(cube((cx,cy,hh+.30+13*.068),(.30,.30,.045),trim))
# raft
for i in range(9): A(cube((-1.12+i*.28,random.uniform(-.03,.03)-.05,-.055),(.262,2.62+random.uniform(-.06,.06),.055),random.choice([log,cedar[2],cedar[0]]),(0,random.uniform(-.008,.008),0),.008))
for i in range(4):
    bpy.ops.mesh.primitive_cylinder_add(radius=.085,depth=2.55,vertices=14,location=(0,-1.05+i*.68,-.165),rotation=(0,math.pi/2,0)); c=bpy.context.object; c.data.materials.append(log); A(c)
house=join(P,'house')
# ---- chair
paint=mat('paint',(.74,.71,.65),.6,scale=9,var=.12); C=[]; B=C.append
B(cube((0,0,.45),(.43,.42,.035),paint,bevel=.012))
def leg(a,b,r=.017):
    a,b=Vector(a),Vector(b); d=b-a
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=d.length,location=(a+b)/2,vertices=10); o=bpy.context.object; o.rotation_euler=d.to_track_quat('Z','Y').to_euler(); o.data.materials.append(paint); B(o)
for e in (-1,1):
    leg((e*.205,-.20,0),(e*.18,-.175,.44)); leg((e*.20,.215,0),(e*.18,.18,.44)); leg((e*.18,.185,.44),(e*.185,.25,.96))
    leg((e*.193,-.187,.2),(e*.19,.198,.2),.010)
leg((-.19,-.187,.27),(.19,-.187,.27),.010)
for i in range(3): B(cube((0,.205+i*.018,.62+i*.135),(.37,.016,.055),paint,(-.12,0,0),.005))
chair=join(C,'chair')
for ob in (house,chair):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
    while ob.data.uv_layers: ob.data.uv_layers.remove(ob.data.uv_layers[0])
    ob.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60),island_margin=.0012 if ob is house else .006); bpy.ops.object.mode_set(mode='OBJECT')
print('TRIS',{o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in (room,house,chair)})
# export while everything sits at the origin
bpy.ops.object.select_all(action='DESELECT')
for ob in (room,house,chair): ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT+'scene.glb',use_selection=True,export_materials='NONE',export_yup=True,export_normals=True,export_texcoords=True)
# ---- bake
s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.max_bounces=10; c.diffuse_bounces=8; c.caustics_reflective=c.caustics_refractive=False
FAST=os.environ.get('FAST')
def bake(ob,name,size,spp,kind='DIFFUSE',**k):
    im=bpy.data.images.new(name,size,size,float_buffer=True); im.colorspace_settings.name='Non-Color'
    for m in {q.material for q in ob.material_slots}:
        n=m.node_tree.nodes; t=n.new('ShaderNodeTexImage'); t.image=im; n.active=t; t.select=True
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active=ob
    c.samples=4 if FAST else spp; bpy.ops.object.bake(type=kind,margin=6,**k)
    a=np.array(im.pixels[:],dtype=np.float32).reshape(size,size,4)[::-1,:,:3]; np.save(OUT+name+'.npy',a); print('BAKED',name,a.mean(),flush=True)
bake(house,'house_albedo',2048,16,pass_filter={'COLOR'}); bake(chair,'chair_albedo',512,16,pass_filter={'COLOR'})
house.location=(1.1,2.4,.6); house.rotation_euler=(0,0,-.42); chair.location=(-2.0,.6,.05); chair.rotation_euler=(0,0,2.5)
world((1,1,1),1.0)
LI={'DIRECT','INDIRECT'}
# outside, below the horizon, is sea: dark, so the room is lit by sky
sea=mesh('sea',[(-300,y1+TH,-.02),(300,y1+TH,-.02),(300,700,-.02),(-300,700,-.02)],[(0,1,2,3)],mat('sea',(.05,.06,.07),.9))
shell=[cube((0,-.0,H+.35),(W+3,D+1,.6),dark,bevel=0),cube((-x-.4,0,H/2),(.7,D+1,H+2),dark,bevel=0),cube((x+.4,0,H/2),(.7,D+1,H+2),dark,bevel=0),cube((0,y0-.4,H/2),(W+3,.7,H+2),dark,bevel=0),cube((-(o+x)/2-.6,y1+.3,H/2),(x-o+1.0,.35,H+2),dark,bevel=0),cube(((o+x)/2+.6,y1+.3,H/2),(x-o+1.0,.35,H+2),dark,bevel=0),cube((0,y1+.3,(OH+H)/2+.55),(OW+.2,.35,H-OH+1),dark,bevel=0)]
for ob in shell[4:6]: ob.location.x+=math.copysign(.12,ob.location.x)
bake(house,'house_sky',1024,400,pass_filter=LI); bake(chair,'chair_sky',256,400,pass_filter=LI)
house.hide_render=True; chair.hide_render=True
bake(room,'room_sky',1024,700,pass_filter=LI)
house.hide_render=False
# lamplight: from the windows, onto the house itself
world((0,0,0),0); R=house.matrix_world.copy() if False else Matrix.Translation(house.location)@house.rotation_euler.to_matrix().to_4x4()
glow=bpy.data.materials.new('glow')
def pane(c,to,w,h):
    l=light('AREA',R@Vector(c),R@Vector(to),power=30,shape='RECTANGLE',size=w,size_y=h); return l
pane((wy,-hd/2-.03,wz),(wy,-9,wz),ww-.06,wh-.06); pane((hw/2+.03,sy,wz),(9,sy,wz),ww-.06,wh-.06); pane((-hw/2-.03,sy,wz),(-9,sy,wz),ww-.06,wh-.06)
bake(house,'house_lamp',1024,400,pass_filter=LI)
