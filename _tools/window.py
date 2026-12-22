# Draws what is behind the windows: a lamp, books, a plant and a cat. Run with Blender's bpy.
import os, sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
import random
s=reset(); random.seed(3); world((1,.6,.3),.12)
wall=mat('w',(.78,.55,.33),.9); woodm=mat('wd',(.35,.19,.10),.6,scale=5,var=.3); cur=mat('cu',(.86,.72,.52),.9); shade=mat('sh',(1,.8,.5),.8,emit=(1,.62,.28),strength=5.5)
box((0,1.5,.5),(4,.1,3),wall); box((-1.4,.6,.5),(.1,2,3),wall); box((1.4,.6,.5),(.1,2,3),wall); box((0,.6,-.75),(4,2,.1),woodm)
# shelf and books
for z in (.10,.40): box((.33,1.36,z),(.75,.22,.03),woodm)
for z in (.115,):
    x=.02
    while x<.66:
        w=random.uniform(.025,.05); h=random.uniform(.17,.25)
        if random.random()<.85: box((x+w/2,1.36,z+h/2),(w*.92,.15,h),mat('b%f%f'%(x,z),random.choice([(.45,.1,.07),(.12,.22,.25),(.6,.42,.18),(.75,.68,.55),(.2,.12,.2),(.16,.28,.17)]),.7))
        x+=w
# lamp
box((-.23,1.0,-.3),(.42,.42,.04),woodm)
bpy.ops.mesh.primitive_cone_add(vertices=48,radius1=.17,radius2=.10,depth=.2,location=(-.22,1.0,.17)); put(bpy.context.object,shade,True)
rod((-.22,1.0,-.3),(-.22,1.0,.08),.018,mat('br',(.6,.4,.15),.35,1)); light('POINT',(-.22,.9,.16),power=13,color=(1,.62,.3),shadow_soft_size=.1)
# curtains
for sg in (-1,1):
    V=[];F=[];N=60
    for i in range(N+1):
        u=i/N; 
        for z in (-.6,.75):
            sp=(.30 if z>0 else .27); xx=sg*(.52-u*sp*(1 if z>0 else .85)); V.append((xx,.10+.022*math.sin(u*34),z))
    for i in range(N): F.append((2*i,2*i+2,2*i+3,2*i+1))
    me=bpy.data.meshes.new('c'); me.from_pydata(V,[],F); o=bpy.data.objects.new('c',me); bpy.context.collection.objects.link(o); put(o,cur,True)
# plant on the sill
pot=mat('pot',(.55,.22,.11),.8); leaf=mat('leaf',(.06,.13,.04),.6)
bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=.035,radius2=.05,depth=.08,location=(.14,.02,-.24)); put(bpy.context.object,pot,True)
for i in range(16):
    a=random.uniform(0,6.28); r=random.uniform(.02,.075); z=random.uniform(-.17,-.06); b=ball((.14+r*math.cos(a),.02+r*.4*math.sin(a),z),.026,leaf,12); b.scale=(.55,.2,1.2); b.rotation_euler=(0,math.cos(a)*.9,0)
# a cat looking out
fur=mat('fur',(.03,.024,.02),.9)
b=ball((-.11,.03,-.19),.075,fur,32); b.scale=(.85,.75,1.2); ball((-.11,.0,-.075),.05,fur,32).scale=(1.05,.9,.88)
for e in (-1,1):
    bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=.02,radius2=0,depth=.045,location=(-.11+e*.03,.0,-.028),rotation=(0,e*.25,0)); put(bpy.context.object,fur)
bpy.ops.mesh.primitive_torus_add(major_radius=.05,minor_radius=.011,location=(-.05,.01,-.255)); put(bpy.context.object,fur,True)
camera((0,-2.6,.02),(0,1,.02),100,level=False)
s.cycles.samples=200; s.render.resolution_x,s.render.resolution_y=500,560; c=bpy.context.scene.camera.data; c.type='ORTHO'; c.ortho_scale=.66
s.render.engine='CYCLES'; s.cycles.use_denoising=True; s.view_settings.view_transform='AgX'; s.view_settings.exposure=.9; s.view_settings.look='AgX - Medium High Contrast'; s.render.filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out','')+'inside.png'; bpy.ops.render.render(write_still=True)
