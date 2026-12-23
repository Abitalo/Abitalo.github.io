# The afternoon behind the dots: a riverside park, lit three times. Run with Blender's bpy:
#   python afternoon.py 1|2|3      (afternoon, late sun, lamps)
import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
import numpy as np
T=int(sys.argv[1]); BIG=os.environ.get('BIG'); OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out',''); os.makedirs(OUT,exist_ok=True)
s=reset(); random.seed(8); rng=np.random.default_rng(8); V=Vector
def srgb(h): return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)>10 else int(h[i:i+2],16)/3294 for i in (0,2,4))
def M(h,rough=.9,**k):
    n=f'{h}{rough}{sorted(k.items())}'
    return bpy.data.materials.get(n[:60]) or mat(n[:60],srgb(h),rough,**k)
def mesh(name,v,f,m,smooth=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,q)) for q in v],[],[tuple(map(int,q)) for q in f]); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def lathe(profile,m,sx=1,sy=.8,seg=28):
    v=[];f=[]
    for z,r in profile:
        for i in range(seg): a=i/seg*math.tau; v.append((math.cos(a)*r*sx,math.sin(a)*r*sy,z))
    for j in range(len(profile)-1):
        for i in range(seg): k=(i+1)%seg; f.append((j*seg+i,j*seg+k,(j+1)*seg+k,(j+1)*seg+i))
    return mesh('lathe',v,f,m)
# ---- ground and river. The bank runs from the near left to the far right.
def bank(x): return 7.5+.62*(x+9)+1.1*math.sin(x*.21+.6)                     # y of the water's edge
def gz(x,y): d=bank(x)-y; return .55*math.tanh(d/2.2)-.02+.10*math.sin(x*.5+y*.3)*math.tanh(max(d,0)/4)
gx=np.linspace(-34,60,240); gy=np.linspace(-14,64,240)
gv=[(x,y,gz(x,y)) for y in gy for x in gx]; gf=[(j*240+i,j*240+i+1,(j+1)*240+i+1,(j+1)*240+i) for j in range(239) for i in range(239)]
mesh('lawn',gv,gf,mat('lawn',srgb('9fc23c'),.95,var=.42,scale=.55))
water=mat('water',srgb('2f6f9e'),.07,bump=.32,scale=1.1); box((10,60,-.06),(500,240,.02),water)
v=[];f=[]                                                                     # far bank
xs=np.linspace(-170,190,150)
for i,x in enumerate(xs): h=2.2+3.2*abs(math.sin(x*.031+1))+1.6*abs(math.sin(x*.083)); v+=[(x,104,-.2),(x,112,h*.75),(x,130,h*1.5)]
for i in range(149): a=i*3; f+=[(a,a+3,a+4,a+1),(a+1,a+4,a+5,a+2)]
mesh('far',v,f,M('6f9a6b',var=.35,scale=.08))
# ---- leaves: many small cards gathered in clumps
def leaves(clumps,n,size,m):
    c=np.array([q[:3] for q in clumps]); r=np.array([q[3] for q in clumps]); w=r**2/np.sum(r**2); k=rng.choice(len(c),n,p=w); d=rng.normal(size=(n,3)); d/=np.linalg.norm(d,axis=1)[:,None]
    p=c[k]+d*(r[k]*rng.uniform(.45,1.05,n)**.6)[:,None]*np.array([1,1,.72]); a=rng.normal(size=(n,3)); a/=np.linalg.norm(a,axis=1)[:,None]; b=np.cross(a,rng.normal(size=(n,3))); b/=np.linalg.norm(b,axis=1)[:,None]; z=size*rng.uniform(.6,1.4,n)[:,None]
    vv=np.stack([p-a*z,p-b*z*.6,p+a*z,p+b*z*.6],1).reshape(-1,3); ff=np.arange(n*4).reshape(-1,4); return mesh('leaves',vv,ff,m,False)
def leaf(h1,h2):
    m=mat('leaf'+h1,srgb(h1),.8,var=.5,scale=.9); n=m.node_tree.nodes; l=m.node_tree.links; o=next(q for q in n if q.type=='OUTPUT_MATERIAL'); t=n.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value=(*srgb(h2),1); x=n.new('ShaderNodeMixShader'); x.inputs[0].default_value=.42; l.new(o.inputs[0].links[0].from_socket,x.inputs[1]); l.new(t.outputs[0],x.inputs[2]); l.new(x.outputs[0],o.inputs[0]); return m
LEAF=[leaf('3f7f3a','b7d63c'),leaf('5d9a34','dbe04a'),leaf('2f6d52','8cc24a')]
def tree(x,y,h,r,n,size=.2,lean=0,m=0,trunk=.2):
    z=gz(x,y); bark=M('6a4c43',var=.4,scale=4); top=V((x+lean,y,z+h)); pts=[V((x,y,z-.2)),V((x+lean*.25,y,z+h*.4)),top]
    rod(pts[0],pts[1],trunk,bark); rod(pts[1],pts[2],trunk*.72,bark); cl=[(top.x,top.y,top.z+r*.3,r*.7)]
    for i in range(9): a=i*2.4; q=(top.x+math.cos(a)*r*.75,top.y+math.sin(a)*r*.75,top.z+r*random.uniform(-.28,.55),r*random.uniform(.36,.56)); cl.append(q); rod(pts[1]+(top-pts[1])*random.uniform(.3,1),q[:3],trunk*.25,bark)
    leaves(cl,n,size,LEAF[m])
N=1 if BIG else .5
tree(8.2,2.6,6.2,3.9,int(42000*N),.17,-.5,0,.30); tree(12.6,8.5,6.6,4.2,int(34000*N),.20,.3,1,.30); tree(17,17,7,4.4,int(24000*N),.24,0,2,.3); tree(24,27,7,4.8,int(18000*N),.3,0,0,.3); tree(33,37,7.5,5.5,int(14000*N),.36,0,1,.3)
tree(3.2,-9.5,7.2,4.4,int(20000*N),.2,-1,2,.3); tree(-6.5,-11.5,7.4,3.4,int(12000*N),.2,.6,0,.3)      # behind the viewer: only their shade is seen
fc=[(x,113+random.uniform(-3,8),4+random.uniform(0,3.6),random.uniform(2.6,5)) for x in np.arange(-150,170,4.2)]; leaves(fc,int(40000*N),.9,LEAF[2])
for x,h in ((-44,8),(-41,10.5),(-37,7),(-52,6.5),(-20,7),(-16.5,9),(6,7.5),(11,6.5),(-66,8)):      # houses across the river
    box((x,107,h/2),(3.1,4,h),M(random.choice(('f3e3c2','f0c9a0','e8d8d0','f6efdc')))); o=lathe([(h,2.5),(h+1.9,.02)],M('b8543c'),1,1,4); o.location=(x,107,0); o.rotation_euler[2]=math.pi/4
    if T==3:
        for i in range(3):
            for j in range(int(h//2.4)): box((x-.95+i*.95,104.9,1.5+j*2.2),(.5,.06,.9),M('ffc56a',emit=srgb('ffb14e'),strength=5))
# ---- people
def limb(p,r,m):
    for a,b in zip(p,p[1:]): rod(a,b,r,m)
    for q in p[1:]: ball(q,r*1.02,m,12)
def place(before,loc,turn,h):
    e=bpy.data.objects.new('who',None); bpy.context.collection.objects.link(e)
    for o in bpy.context.collection.objects:
        if o not in before and o is not e and o.parent is None: o.parent=e
    e.location=loc; e.rotation_euler[2]=turn; e.scale=(h/1.7,)*3
SKIN='e9b48c'
def who(x,y,turn=0,h=1.7,top='c2334d',low=None,hat=None,hair='4a2e24',brolly=None,man=False,sit=False,arms='down',z=None,robot=False):
    before=set(bpy.context.collection.objects); t=M(top); lo=M(low or top); sk=M(SKIN,.6); up=0
    if robot:                                                                 # one guest who is not a person
        sh=M('dfe6ea',.35); box((0,0,.92),(.42,.30,.52),sh,bevel=.07); box((0,-.01,1.40),(.36,.30,.28),sh,bevel=.08); box((0,-.162,1.41),(.25,.02,.12),M('243b55',.2)); rod((0,0,1.54),(0,0,1.68),.012,sh); ball((0,0,1.70),.035,M('ffb14e',emit=srgb('ffb14e'),strength=2 if T<3 else 14),12)
        for q in (-.11,.11): limb([V((q,0,.68)),V((q,0,.06))],.055,sh); limb([V((q*2.2,0,1.12)),V((q*2.9,-.04,.86)),V((q*3.1,-.10,.66))],.04,sh)
        place(before,(x,y,gz(x,y) if z is None else z),turn,h); return
    if sit: up=-.50
    if man or low is None and not man and h<0: pass
    if sit:
        limb([V((-.10,0,.40)),V((-.13,-.48,.46)),V((-.14,-.78,.06))],.085,lo); limb([V((.10,0,.40)),V((.14,-.46,.36)),V((.12,-.86,.05))],.085,lo)
        if not man: q=lathe([(.02,.62),(.12,.60),(.34,.40),(.52,.17)],lo,1,1.05); q.location=(0,-.30,0)
    elif man: limb([V((-.10,0,.86)),V((-.11,.02,.46)),V((-.12,.0,.05))],.085,lo); limb([V((.10,0,.86)),V((.13,-.06,.46)),V((.13,-.02,.05))],.085,lo)
    else: lathe([(.02,.40),(.05,.42),(.35,.33),(.70,.235),(.98,.145),(1.02,.135)],lo,1,1)
    b=lathe([(.80 if man else .98,.20 if man else .13),(1.04,.165 if man else .135),(1.24,.20),(1.38,.205),(1.45,.12),(1.50,.055)],t,1,.66); b.location.z=up
    rod((0,0,1.44+up),(0,0,1.56+up),.05,sk); q=ball((0,-.01,1.625+up),.105,sk,24); q.scale=(.9,1,1.18); q=ball((0,.025,1.655+up),.115,M(hair),24); q.scale=(.98,1,1.1)
    if not man: ball((0,.11,1.70+up),.06,M(hair),16)
    if hat: q=lathe([(1.71,.235),(1.725,.24),(1.735,.125),(1.80,.12),(1.83,.02)],M(hat),1,1); q.location.z=up
    sh=1.38+up; P={'down':(.27,-.02,1.10,.25,-.09,.86),'out':(.36,-.10,1.20,.52,-.22,1.06),'hold':(.29,-.10,1.13,.17,-.27,1.22),'lap':(.27,-.10,1.12,.10,-.34,1.0),'up':(.34,-.05,1.52,.42,-.10,1.80)}
    for side in (-1,1):
        a=P['hold' if brolly and side>0 else arms if side>0 or arms in('lap','down') else 'down']; limb([V((side*.185,0,sh)),V((side*a[0],a[1],a[2]+up)),V((side*a[3],a[4],a[5]+up))],.05,t); ball((side*a[3],a[4],a[5]+up),.045,sk,12)
    if brolly:
        rod((.17,-.27,1.10+up),(.25,-.10,2.18+up),.012,M('5a4038')); m=leaf(brolly,brolly); q=lathe([(2.20,.02),(2.17,.22),(2.09,.42),(1.96,.60),(1.87,.68)],m,1,1,20); q.rotation_euler=(-.10,.10,0); q.location=(.03,-.09,up)
    place(before,(x,y,gz(x,y) if z is None else z),turn,h)
def dog(x,y,turn,c='4a3228',k=1):
    before=set(bpy.context.collection.objects); m=M(c); q=ball((0,0,.42),.17,m,20); q.scale=(1.9,.85,.9); ball((.40,0,.60),.12,m,16); rod((.22,0,.46),(.40,0,.58),.085,m); q=ball((.52,0,.57),.06,m,12); q.scale=(1.5,1,1); rod((-.30,0,.48),(-.50,0,.70),.03,m)
    for a in (-.22,.22):
        for b in (-.08,.08): rod((a,b,.42),(a+.03,b,0),.05,m)
    place(before,(x,y,gz(x,y)),turn,1.7*k)
# in the shade, nearest: a pair with a parasol
who(-2.35,-.6,2.75,1.72,'d8425a','6b3fa0','f2b632',brolly='ff7a4d'); who(-1.45,-.35,3.0,1.82,'2b3a6b','26305a','20263f',man=True)
dog(-.35,-.9,.5)
# a cloth on the grass, and friends around it
box((4.1,2.0,gz(4.1,2)+.03),(2.3,1.7,.03),M('fff3dc'),rot=(0,0,.2)); ball((4.0,2.1,gz(4,2)+.16),.13,M('e2583e'),16); ball((4.35,1.8,gz(4,2)+.13),.10,M('f2b632'),16); box((3.6,1.7,gz(4,2)+.16),(.36,.24,.22),M('a8743c'),rot=(0,0,.5))
who(2.75,2.35,1.9,1.7,'ffffff','4a7fc9','f0d9a0',sit=True,arms='lap'); who(5.5,2.5,-1.7,1.75,'f2b632','55606e',man=True,sit=True,hair='2a1c18',arms='lap'); who(4.3,3.35,.1,1.66,'ff9db0','ff9db0','fff6df',sit=True,arms='lap',hair='a8642c')
# a child walking hand in hand with the other guest
who(.55,4.3,.35,1.12,'ffcf3f','ffcf3f','ffffff',hair='7a4a28',arms='out'); who(1.12,4.12,.35,1.06,robot=True)
# further off
who(-6.4,3.1,-2.5,1.7,'f7f0df','5c8fd6','e8a93a',brolly='fff0b8'); who(-7.6,.6,2.2,1.72,'3f8f7a','efe3c8','e8d9b0',sit=True,arms='lap',man=True)
who(6.6,9.4,2.7,1.7,'e2583e','7a4a8c',None,arms='out'); who(7.6,9.8,2.4,1.1,'8fd0e8','f4f4ec','c2334d',arms='up'); who(9.9,12.2,.9,1.76,'f4ecd8','b89a6a','f4ecd8',man=True); who(10.8,12.4,.9,1.68,'b06ad0','b06ad0','ffffff',brolly='ff9db0')
who(3.6,8.4,2.0,1.7,'ffffff','c2334d',hair='1f1a1a',arms='down'); who(15.5,20,2,1.75,'2b3a6b','2b3a6b',man=True); who(16.6,20.3,2,1.68,'ffcf3f','e88a3a',brolly='ffffff'); who(20.5,25,1,1.7,'e2583e','f4ecd8'); dog(8.7,8.6,2.6,'f1e6d2',.8)
# ---- boats
def sail(x,y,k,c='fffaf0',hull='b8483a',turn=.2):
    before=set(bpy.context.collection.objects); q=ball((0,0,.12),1,M(hull),32); q.scale=(1.9,.5,.34); box((0,0,.40),(2.9,.62,.05),M('f0d9a0')); rod((0,0,.2),(0,0,4.6),.04,M('8a6a4a')); m=leaf(c,c)
    mesh('sail',[(.08,0,.7),(.08,0,4.5),(1.9,.28,.8),(.9,.34,2.2)],[(0,2,3),(0,3,1),(3,2,1)],m); mesh('jib',[(-.10,0,.8),(-.08,0,4.0),(-1.7,.2,.6)],[(0,1,2)],m); ball((.8,0,.75),.2,M('2b3a6b'),12); ball((.8,0,1.05),.12,M(SKIN),12)
    if T==3: ball((-.2,-.4,.95),.12,M('ffc56a',emit=srgb('ffa640'),strength=22),12)
    place(before,(x,y,-.05),turn,1.7*k)
sail(-9.5,19,1.25); sail(-21,42,1.3,'ffe9c4','2f6d8a',-.3); sail(3,38,1.15,'ffffff','6b3fa0',.3); sail(-2,66,1.3,'ffd9b0','b8483a',-.2); sail(24,74,1.4,'ffffff','2b3a6b',.3)
b0=set(bpy.context.collection.objects); q=ball((0,0,.10),1,M('2f6d52'),32); q.scale=(1.7,.52,.30); place(b0,(-13.2,11.6,-.05),.35,1.7); who(-13.7,11.4,-1.2,1.7,'f4ecd8','55606e','f0d9a0',man=True,sit=True,arms='out',z=.0); who(-12.6,11.8,1.9,1.62,'ff9db0','ff9db0','fff6df',sit=True,arms='lap',z=.0); rod((-13.6,11.2,.6),(-14.6,9.6,-.05),.025,M('c9a66b'))
# ---- lamps strung between the trees
def string(a,b,n,dip):
    a,b=V(a),V(b); p=[a.lerp(b,i/n)-V((0,0,dip*4*(i/n)*(1-i/n))) for i in range(n+1)]
    for i in range(n): rod(p[i],p[i+1],.012,M('4a3a34'))
    for i in range(1,n):
        c=('ffb14e','ffd98a','ff8f5a')[i%3]; ball(p[i]-V((0,0,.12)),.105,M(c,emit=srgb(c),strength=9) if T==3 else M('fff3dc'),14)
        if T==3 and i%2: light('POINT',p[i]-V((0,0,.3)),power=26,color=(1,.60,.27)).data.shadow_soft_size=.12
string((-9.2,3.6,3.9),(7.9,2.5,4.7),17,1.05); string((8.0,2.8,4.9),(12.4,8.4,5.2),9,.7); rod((-9.2,3.6,-.2),(-9.2,3.6,4.0),.05,M('4a3a34'))
# ---- light
def sky(stops,cloud,strength,amount):
    w=s.world.node_tree; n,l=w.nodes,w.links; bg=next(q for q in n if q.type=='BACKGROUND'); tc=n.new('ShaderNodeTexCoord'); sp=n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Generated'],sp.inputs[0]); r=n.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].position=stops[0][0]; e[0].color=(*srgb(stops[0][1]),1); e[1].position=stops[-1][0]; e[1].color=(*srgb(stops[-1][1]),1)
    for p,c in stops[1:-1]: q=e.new(p); q.color=(*srgb(c),1)
    l.new(sp.outputs[2],r.inputs[0]); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.1,1.1,5.5); l.new(tc.outputs['Generated'],mp.inputs[0]); z=n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value=2.6; z.inputs['Detail'].default_value=7; l.new(mp.outputs[0],z.inputs['Vector'])
    k=n.new('ShaderNodeValToRGB'); k.color_ramp.elements[0].position=.50; k.color_ramp.elements[1].position=.70; k.color_ramp.elements[1].color=(amount,amount,amount,1); l.new(z.outputs[0],k.inputs[0]); x=n.new('ShaderNodeMix'); x.data_type='RGBA'; l.new(k.outputs[0],x.inputs[0]); l.new(r.outputs[0],x.inputs[6]); x.inputs[7].default_value=(*srgb(cloud),1); l.new(x.outputs[2],bg.inputs[0]); bg.inputs[1].default_value=strength
def sunlight(az,el,power,color,angle):                                          # az: where it stands, 0 = straight ahead, positive = right
    a,e=math.radians(az),math.radians(el); o=light('SUN',(0,0,9),power=power,color=color); o.data.angle=angle; o.rotation_euler=V((-math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),-math.sin(e))).to_track_quat('-Z','Y').to_euler()
if T==1: sky([(-.02,'fff0cf'),(.10,'cfe6f2'),(.45,'6fb2e6')],'fffaf0',.95,.85); sunlight(62,40,5.2,(1,.92,.76),.012); ex=.0
if T==2: sky([(-.02,'ffd08a'),(.07,'ffb48a'),(.20,'e8a8b8'),(.50,'8f9fd8')],'ffd9b8',.75,.8); sunlight(-26,11,5.6,(1,.56,.25),.02); ex=.25
if T==3: sky([(-.02,'f08a6a'),(.06,'c06a9a'),(.18,'6a56a8'),(.50,'2c3a86')],'d88ab0',.34,.6); sunlight(-20,30,.35,(.45,.5,1),.4); ex=.75
c=camera((-.6,-8.6,2.75),(-.6,10,2.62),30); s.render.engine='CYCLES'; q=s.cycles; q.device='CPU'; q.samples=140 if BIG else 28; q.use_adaptive_sampling=True; q.adaptive_threshold=.03; q.use_denoising=True; q.denoiser='OPENIMAGEDENOISE'; q.max_bounces=6; q.transparent_max_bounces=4; q.sample_clamp_indirect=6; q.caustics_reflective=q.caustics_refractive=False
s.render.resolution_x,s.render.resolution_y=(2240,1260) if BIG else (960,540); s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=ex; s.render.image_settings.file_format='PNG'; s.render.filepath=f'{OUT}{T}{"" if BIG else "-s"}.png'; bpy.ops.render.render(write_still=True)
