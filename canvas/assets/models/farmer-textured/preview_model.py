import bpy,os
from mathutils import Vector
ROOT=os.path.dirname(os.path.abspath(__file__))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT,'girl-character-farmer-textured.glb'))
scene=bpy.context.scene
for obj in scene.objects:
    if obj.type=='ARMATURE': obj.data.pose_position='REST'
scene.render.engine='BLENDER_EEVEE'
scene.render.resolution_x=1024; scene.render.resolution_y=1024; scene.render.resolution_percentage=100
scene.world.use_nodes=True; scene.world.node_tree.nodes['Background'].inputs[0].default_value=(0.6,0.6,0.6,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=0.5
scene.view_settings.view_transform='Standard'
for name,loc,power,size in [('key',(-2,-3,4),180,4),('fill',(3,-1,2),100,3),('back',(0,3,3),150,3)]:
    light=bpy.data.lights.new(name,'AREA'); light.energy=power; light.shape='DISK'; light.size=size
    obj=bpy.data.objects.new(name,light); scene.collection.objects.link(obj); obj.location=loc
    obj.rotation_euler=(Vector((0,0,0.5))-obj.location).to_track_quat('-Z','Y').to_euler()
for name,loc in [('front',(0,-3,.5)),('back',(0,3,.5)),('side',(3,0,.5)),('three-quarter',(2,-3,1.1))]:
    data=bpy.data.cameras.new(name); cam=bpy.data.objects.new(name,data); scene.collection.objects.link(cam)
    cam.location=loc; cam.rotation_euler=(Vector((0,0,.5))-cam.location).to_track_quat('-Z','Y').to_euler()
    data.type='ORTHO'; data.ortho_scale=1.12; scene.camera=cam
    scene.render.filepath=os.path.join(ROOT,'preview-'+name+'.png'); bpy.ops.render.render(write_still=True)
print('Imported texture successfully; mesh vertices',sum(len(o.data.vertices) for o in scene.objects if o.type=='MESH'))
