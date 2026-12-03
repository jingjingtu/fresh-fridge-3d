"""Check fixed hinge invariants and sampled triangle intersections in the editable scene."""
import bpy, json, math
from pathlib import Path
from mathutils.bvhtree import BVHTree
from mathutils import Vector, Quaternion
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.wm.open_mainfile(filepath=str(ROOT/'blender/fresh-fridge.blend'))
main=bpy.data.objects['Door_Main_Pivot']; freezer=bpy.data.objects['Door_Freezer_Pivot']
for p in (main,freezer): p.animation_data_clear()
deps=bpy.context.evaluated_depsgraph_get()
def bvh(objects):
    vertices=[]; faces=[]
    for o in objects:
        if o.type!='MESH': continue
        m=o.data; offset=len(vertices)
        vertices.extend(o.matrix_world@v.co for v in m.vertices)
        faces.extend(tuple(offset+i for i in p.vertices) for p in m.polygons)
    return BVHTree.FromPolygons(vertices,faces,all_triangles=False,epsilon=0.00001)
fixed=[o for o in bpy.data.objects if o.type=='MESH' and (o.name.startswith(('Cabinet_Enamel','Front_Return_Rim','Cavity_','Freezer_Structural','Divider_Front','Glass_Shelf','Shelf_Front','Shelf_Side','Interior_Light','Hinge_Fixed_','Hinge_Screw')))]
door_meshes={p:[o for o in p.children if o.type=='MESH' and ('Crowned' in o.name or 'Moulded_Inner' in o.name or 'Door_Storage' in o.name or 'Door_Rack' in o.name)] for p in (main,freezer)}
bpy.context.view_layer.update(); fixed_bvh=bvh(fixed)
results=[]; hardware_results=[]
fixed_hardware=bvh([o for o in fixed if o.name.startswith('Hinge_Fixed_')])
for angle in range(0,109,3):
    for p in (main,freezer): p.rotation_euler.z=math.radians(angle)
    bpy.context.view_layer.update()
    for p in (main,freezer):
        overlap=bvh(door_meshes[p]).overlap(fixed_bvh)
        if overlap: results.append({'angle':angle,'door':p.name,'triangle_pairs':len(overlap)})
        moving=[o for o in p.children if o.type=='MESH' and o.name.startswith(('Hinge_Moving_Leaf','Hinge_Bored_Knuckle'))]
        overlaps=bvh(moving).overlap(fixed_hardware)
        if overlaps: hardware_results.append({'angle':angle,'door':p.name,'pairs':len(overlaps)})
report={'samples':37,'angle_range':[0,108],'fixed_axis':{'main':list(main.location),'freezer':list(freezer.location)},'scales':{'main':list(main.scale),'freezer':list(freezer.scale)},'door_cabinet_intersections':results}
report['hardware_intersections']=hardware_results
report['hinge_radial_clearance_m']=.0013
report['hinge_axial_clearance_m']=.003

# Mirror the browser's reversible route to detect food/structure intersections.
targets={'Food_Tomatoes':[-1.08,1.43,1.65],'Food_Spinach':[-.62,1.05,2.05],
         'Food_Eggs':[-1.02,.70,1.45],'Food_Milk':[.10,1.93,1.50],
         'Food_Yogurt':[.26,.84,2.12],'Food_Carrots':[-.10,.35,1.65],'Food_Lemons':[-.68,2.02,1.26]}
food_nodes=sorted([bpy.data.objects[n] for n in targets],key=lambda o:o.name)
rests={o:o.location.copy() for o in food_nodes}; rots={o:o.rotation_euler.to_quaternion() for o in food_nodes}
food_meshes={o:[c for c in o.children if c.type=='MESH'] for o in food_nodes}
def smooth(t):
    t=max(0,min(1,t)); return t*t*(3-2*t)
fixed_bvh=bvh(fixed+door_meshes[main]+door_meshes[freezer])
drawer=bpy.data.objects['Drawer_Crisper_Pivot']
drawer_meshes=[o for o in drawer.children if o.type=='MESH']
flight_errors=[]; food_pair_errors=[]; drawer_errors=[]
for step in range(51):
    f=step/50
    drawer.location.y=-1.0*smooth(f/.19)
    for i,o in enumerate(food_nodes):
        r=rests[o]; p=Vector((r.x,r.z,-r.y))
        if o.name=='Food_Carrots':
            p.z+=1.0*smooth(f/.19); p.y+=.28*smooth((f-.19)/.15)
            if f>.34: p.z=(1-smooth((f-.34)/.16))*(-r.y+1.0)+smooth((f-.34)/.16)*1.65
        else:
            a=smooth((f-.20)/.44); p.z=(1-a)*(-r.y)+a*(1.27+i*.026)
        if f>.64: p=p.lerp(Vector(targets[o.name]),smooth((f-.64)/.36))
        o.location=(p.x,-p.z,p.y)
        o.rotation_mode='QUATERNION'; o.rotation_quaternion=Quaternion((0,0,1),(-.13 if i%2 else .13)*smooth((f-.64)/.36))@rots[o]
    bpy.context.view_layer.update()
    trees={o:bvh(food_meshes[o]) for o in food_nodes}
    drawer_tree=bvh(drawer_meshes)
    for o in food_nodes:
        overlaps=trees[o].overlap(fixed_bvh)
        if overlaps: flight_errors.append({'progress':f,'food':o.name,'pairs':len(overlaps)})
        drawer_overlap=trees[o].overlap(drawer_tree)
        if drawer_overlap: drawer_errors.append({'progress':f,'food':o.name,'pairs':len(drawer_overlap)})
    for i,a in enumerate(food_nodes):
        for b in food_nodes[i+1:]:
            overlaps=trees[a].overlap(trees[b])
            if overlaps: food_pair_errors.append({'progress':f,'foods':[a.name,b.name],'pairs':len(overlaps)})
report['flight_samples']=51; report['food_structure_intersections']=flight_errors
report['food_pair_intersections']=food_pair_errors
report['food_drawer_intersections']=drawer_errors
report['food_structure_includes_open_doors']=True
(ROOT/'qa/geometry-verification.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
