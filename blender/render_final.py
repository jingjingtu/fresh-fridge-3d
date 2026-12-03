"""Re-render the saved editable scene with complete framing, without rebuilding geometry."""
import bpy,math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'blender/fresh-fridge.blend'))
scene=bpy.context.scene; camera=scene.camera
camera.rotation_euler=(Vector((.30,-.15,1.15))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.ortho_scale=3.85
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'blender/fresh-fridge.blend'))
for name in ['Door_Main_Pivot','Door_Freezer_Pivot']: bpy.data.objects[name].animation_data_clear()
prefs=bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='METAL'; prefs.get_devices()
for d in prefs.devices: d.use=d.type=='METAL'
scene.cycles.device='GPU'; scene.cycles.samples=96
for label,angle in [('closed',0),('half-open',55),('open',108)]:
    for name in ['Door_Main_Pivot','Door_Freezer_Pivot']: bpy.data.objects[name].rotation_euler.z=math.radians(angle)
    bpy.context.view_layer.update()
    scene.render.filepath=str(ROOT/f'renders/fridge-{label}.png')
    bpy.ops.render.render(write_still=True)
print('FINAL_RENDERS_COMPLETE',flush=True)
