# Small helpers shared by the Blender scripts.
import bpy, math, random, sys, os
from mathutils import Vector
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.world=bpy.data.worlds.new('w'); s.world.use_nodes=True
    return s
def mat(name,color=(.8,.8,.8),rough=.6,metal=0,emit=None,strength=0,trans=0,ior=1.45,bump=0,scale=5,var=0,coat=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    b=next(x for x in n if x.type=='BSDF_PRINCIPLED'); i=b.inputs
    i['Base Color'].default_value=(*color,1); i['Roughness'].default_value=rough; i['Metallic'].default_value=metal; i['IOR'].default_value=ior
    i['Transmission Weight'].default_value=trans; i['Coat Weight'].default_value=coat
    if emit: i['Emission Color'].default_value=(*emit,1); i['Emission Strength'].default_value=strength
    if bump or var:
        t=n.new('ShaderNodeTexCoord'); z=n.new('ShaderNodeTexNoise'); z.inputs['Scale'].default_value=scale; z.inputs['Detail'].default_value=6
        l.new(t.outputs['Object'],z.inputs['Vector'])
        if bump:
            u=n.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=.05
            l.new(z.outputs[0],u.inputs['Height']); l.new(u.outputs['Normal'],i['Normal'])
        if var:
            r=n.new('ShaderNodeValToRGB'); e=r.color_ramp.elements
            e[0].position=.3; e[1].position=.75
            e[0].color=(*[c*(1-var) for c in color],1); e[1].color=(*color,1)
            l.new(z.outputs[0],r.inputs[0]); l.new(r.outputs[0],i['Base Color'])
    return m
def put(o,m=None,smooth=False):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth=True
    return o
def box(c,s,m,rot=(0,0,0),bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=c,rotation=rot); o=bpy.context.object; o.scale=s
    if bevel:
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=3
    return put(o,m)
def ball(c,r,m,seg=96):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=c,segments=seg,ring_count=seg//2); return put(bpy.context.object,m,True)
def rod(a,b,r,m):
    a,b=Vector(a),Vector(b); d=b-a
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=d.length,location=(a+b)/2,vertices=12); o=bpy.context.object
    o.rotation_euler=d.to_track_quat('Z','Y').to_euler(); return put(o,m,True)
def camera(loc,to,lens=35,focus=None,f=2.8,level=True):
    d=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',d); bpy.context.collection.objects.link(o)
    o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); d.lens=lens
    if level:
        v=Vector(to)-Vector(loc); flat=Vector((v.x,v.y,0)); o.rotation_euler=flat.to_track_quat('-Z','Y').to_euler(); d.shift_y=v.z/flat.length*lens/d.sensor_width
    if focus: d.dof.use_dof=True; d.dof.focus_distance=focus; d.dof.aperture_fstop=f
    bpy.context.scene.camera=o; return o
def light(kind,loc,to=None,power=100,color=(1,1,1),**k):
    d=bpy.data.lights.new('l',kind); d.energy=power; d.color=color
    for a,v in k.items(): setattr(d,a,v)
    HIDE=kind=='POINT'
    o=bpy.data.objects.new('l',d); bpy.context.collection.objects.link(o); o.location=loc
    if HIDE: o.visible_glossy=False; o.visible_camera=False; o.visible_transmission=False
    if to is not None: o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return o
def world(color,strength):
    b=next(x for x in bpy.context.scene.world.node_tree.nodes if x.type=='BACKGROUND')
    b.inputs[0].default_value=(*color,1); b.inputs[1].default_value=strength; return b
