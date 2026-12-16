import bpy, math, os
from mathutils import Vector
OUT=os.path.dirname(os.path.abspath(__file__))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=r'C:\Users\facu9\Downloads\programacion\girl+character+3d+model.glb')
scene=bpy.context.scene
for o in scene.objects:
    if o.type=='ARMATURE':
        o.data.pose_position='REST'
mesh=next(o for o in scene.objects if o.type=='MESH')
print('MESH',mesh.name, 'bounds', [list(mesh.matrix_world @ Vector(x)) for x in mesh.bound_box])
scene.render.engine='BLENDER_WORKBENCH'
scene.display.shading.light='STUDIO'
scene.display.shading.color_type='SINGLE'
scene.display.shading.single_color=(0.6,0.6,0.6)
scene.display.shading.show_shadows=True
scene.display.shading.show_cavity=True
scene.display.shading.background_type='WORLD'
scene.world.color=(0.16,0.16,0.16)
scene.render.resolution_x=1024; scene.render.resolution_y=1024; scene.render.resolution_percentage=100
for name,pos in [('front',(0,-3,0.5)),('back',(0,3,0.5)),('right',(3,0,0.5))]:
    cam_data=bpy.data.cameras.new(name); cam=bpy.data.objects.new(name,cam_data); scene.collection.objects.link(cam)
    cam.location=pos; cam.rotation_euler=(Vector((0,0,0.5))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam_data.type='ORTHO'; cam_data.ortho_scale=1.12; scene.camera=cam
    scene.render.filepath=os.path.join(OUT,name+'-guide.png'); bpy.ops.render.render(write_still=True)
