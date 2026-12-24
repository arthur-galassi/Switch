"""Plano de detalhe do gravador da cabine. Blender 4.3 / Cycles."""
import math
import os
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.fps = 24
scene.render.use_persistent_data = True
scene.world = bpy.data.worlds.new("Cabine")
scene.world.color = (.05,.07,.09)

def material(name, rgb, metal=0, rough=.35, light=0, grain=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb,1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if light:
        bsdf.inputs['Emission Color'].default_value = (*rgb,1)
        bsdf.inputs['Emission Strength'].default_value = light
    if grain:
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = grain
        bump = tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .23
        bump.inputs['Distance'].default_value = .005
        tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'],bsdf.inputs['Normal'])
    return m

ink = material('Carvão',(.012,.014,.016),.24,grain=200)
metal = material('Alumínio',(.54,.55,.52),.88,grain=360)
brass = material('Latão',(.58,.3,.11),.78)
tape = material('Fita',(.044,.023,.016),.22,.5)
panel = material('Esmalte',(.044,.077,.076),.54,grain=380)
wood = material('Madeira',(.14,.054,.022),grain=160)
print_ink = material('Tinta',(.81,.75,.57))
amber = material('Âmbar',(1,.40,.06),light=5)
red = material('Vermelho',(1,.014,.003),light=5)

def finish(mat, bevel=.012):
    ob = bpy.context.object
    ob.data.materials.append(mat)
    if bevel:
        edge = ob.modifiers.new('Borda','BEVEL')
        edge.width = bevel
        edge.segments = 3
        ob.modifiers.new('Normal','WEIGHTED_NORMAL')
    return ob

def box(mat,x,y,z,w,h,d,b=.018):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    ob = bpy.context.object
    ob.dimensions = (w,h,d)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(mat,b)

def disc(mat,x,y,z,r,d,b=.012):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=r,depth=d,location=(x,y,z))
    return finish(mat,b)

def label(text,x,y,z,size,mat=print_ink):
    bpy.ops.object.text_add(location=(x,y,z))
    font = bpy.context.object.data
    font.body = text
    font.align_x = font.align_y = 'CENTER'
    font.size = size
    font.space_character = 1.3
    finish(mat,0)

box(wood,0,0,-.55,12,12,.8)
box(panel,0,0,-.1,5.5,4.7,.2,.075)
for sign in [-1,1]:
    box(wood,sign*2.78,0,0,.16,4.7,.32,.034)
    for y in [-2.16,2.16]:
        x=sign*2.53
        disc(metal,x,y,.01,.065,.034)
        box(ink,x,y,.028,.098,.012,.004,.001).rotation_euler.z = x*y
    x,y = 1.23*sign,.72
    disc(ink,x,y,.04,1.14,.08)
    disc(metal,x,y,.105,1.08,.06)
    disc(tape,x,y,.215,.96,.18)
    disc(ink,x,y,.31,1.096,.03)
    disc(metal,x,y,.34,1.09,.025)
    disc(tape,x,y,.355,1,.01,.003)
    for i in range(20):
        bpy.ops.mesh.primitive_torus_add(major_radius=.55+.022*i,minor_radius=.002,major_segments=96,minor_segments=5, location=(x,y,.36))
        finish(ink,0)
    # A fita desce da bobina e passa pela guia até o cabeçote.
    dx = sign*.79
    ribbon = box(tape,sign*1.26,-.34,.146,.013,.99,.16,.002)
    ribbon.rotation_euler.z = -sign*math.radians(53)
    box(tape,dx*.5,-.672,.146,.79,.01,.16,.002)
    disc(metal,x,y,.36,.51,.055)
    # Três raios idênticos permitem repetir a cada 120 graus.
    bpy.ops.object.empty_add(location=(x,y,0))
    axis = bpy.context.object
    for i in range(3):
        phi = i*math.tau/3
        spoke = box(metal,0,0,.368,.65,.235,.042,.02)
        spoke.parent = axis
        spoke.location.xy = (.717*math.cos(phi),.717*math.sin(phi))
        spoke.rotation_euler.z = phi
        bolt = disc(brass,0,0,.394,.043,.022)
        bolt.parent = axis
        bolt.location.xy = (.35*math.cos(phi),.35*math.sin(phi))
    axis.driver_add('rotation_euler',2).driver.expression = f'{sign*.5}-frame*2*pi/3/24'
    disc(ink,x,y,.41,.265,.09)
    disc(metal,x,y,.47,.174,.065)
    disc(brass,x,y,.512,.088,.042)
    disc(metal,x*.66,-.56,.108,.113,.215)
    disc(ink,x*.66,-.56,.227,.06,.045)
    disc(metal,x*1.67,-1.55,.125,.33,.25)
    disc(ink,x*1.67,-1.55,.26,.29,.036)
    box(print_ink,x*1.67,-1.38,.28,.024,.18,.01,.002)
    for i in range(21):
        phi = (i/20*1.5-.25)*math.pi
        tick = box(print_ink,x*1.67+.42*math.cos(phi),-1.55+.42*math.sin(phi),.002,.06,.015,.004,.001)
        tick.rotation_euler.z = phi
box(ink,0,-.55,.115,1.29,.64,.23,.06)
box(brass,0,-.55,.24,1.16,.51,.04)
box(ink,0,-.55,.263,1.10,.45,.017)
label("LINHA  04",0,-.55,.277,.146)
box(ink,0,-1.48,.04,2.75,.72,.08)
for i in range(6):
    x=(i-2.5)*.428
    box(metal,x,-1.48,.13,.39,.64,.14)
    box(ink,x,-1.48,.205,.32,.07,.02,.01)
    if i==2:
        box(amber,x,-1.48,.22,.26,.036,.014,.005)
label("PLAY",-.214,-2,.005,.096)
disc(metal,0,.35,.026,.115,.052)
disc(red,0,.35,.067,.077,.046)
label("REC",0,.62,.005,.094)
for i in range(13):
    box(ink,0,1.03+i*.071,.004,.94,.032,.01,.005)

def aim(ob, point):
    ob.rotation_euler = (Vector(point)-ob.location).to_track_quat('-Z','Y').to_euler()

for xyz,power,size,color in [
    ((-3,3,4),380,3,(1,.51,.21)),((4,0,2),220,3,(.36,.66,1)),
    ((1,-4,4),220,2,(1,.74,.43)),((0,.35,.21),.5,.16,(1,.01,.001))]:
    bpy.ops.object.light_add(type='AREA', location=xyz)
    light = bpy.context.object
    aim(light,(0,0,0))
    light.data.energy=power
    light.data.color=color
    light.data.size=size
bpy.ops.object.camera_add(location=(1.28,-3.9,8.7))
cam = scene.camera = bpy.context.object
aim(cam,(0,.04,.24))
cam.data.lens=61
cam.data.dof.use_dof=True
cam.data.dof.focus_distance=(cam.location-Vector((0,-.5,.3))).length
cam.data.dof.aperture_fstop=1.8
scene.render.filepath=os.path.join(os.environ.get('FRAMES','/tmp/switch-recorder'),'take-')
scene.frame_start,scene.frame_end=1,24
