import bpy, math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'blender/fresh-fridge.blend'))
bpy.context.view_layer.update()
def tree(objects):
    v=[];f=[]
    for o in objects:
        off=len(v);v.extend(o.matrix_world@p.co for p in o.data.vertices)
        f.extend(tuple(off+i for i in p.vertices) for p in o.data.polygons)
    return BVHTree.FromPolygons(v,f)
o=bpy.data.objects['Food_Carrots']; objects=[c for c in o.children if c.type=='MESH']
v=[c.matrix_world@p.co for c in objects for p in c.data.vertices]
print('CARROT_BOUNDS',[[min(p[i] for p in v),max(p[i] for p in v)] for i in range(3)],flush=True)
a=tree(objects)
for c in bpy.data.objects:
    if c.type=='MESH' and c.parent and c.parent.name=='Cabinet_Fixed':
        overlaps=a.overlap(tree([c]))
        if overlaps:print('CARROT_COLLISION',c.name,len(overlaps),flush=True)
for name in ['Door_Main_Pivot','Door_Freezer_Pivot']:
    p=bpy.data.objects[name]; p.animation_data_clear()
    children=[o for o in p.children if o.type=='MESH' and ('Crowned' in o.name or 'Moulded_Inner' in o.name or 'Door_Storage' in o.name or 'Door_Rack' in o.name)]
    for angle in [0,15]:
        p.rotation_euler.z=math.radians(angle); bpy.context.view_layer.update(); a=tree(children)
        for c in bpy.data.objects:
            if c.type=='MESH' and c.parent and c.parent.name=='Cabinet_Fixed':
                overlaps=a.overlap(tree([c]))
                if overlaps:print('DOOR_COLLISION',name,angle,c.name,len(overlaps),flush=True)
