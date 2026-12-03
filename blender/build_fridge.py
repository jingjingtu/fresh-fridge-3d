"""Deterministic editable refrigerator. Blender 4.5 LTS; no external assets required."""
import bpy, math, random, json, os, sys
from mathutils import Vector
from pathlib import Path
from math import sin, cos, pi

ROOT = Path(__file__).resolve().parents[1]
random.seed(142)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for block in bpy.data.materials: bpy.data.materials.remove(block)

def rgb(h):
    h=h.lstrip('#'); a=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in a)

def material(name, color, rough=.3, metal=0, coat=0, transmission=0, alpha=1):
    m=bpy.data.materials.new(name); m.diffuse_color=(*rgb(color),alpha); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb(color),alpha)
    p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=.16
    p.inputs['Transmission Weight'].default_value=transmission
    p.inputs['IOR'].default_value=1.46; p.inputs['Alpha'].default_value=alpha
    if alpha<1: m.surface_render_method='DITHERED'
    return m

cream=material('Porcelain • warm ivory enamel','#eee5d3',.25,0,.38)
white=material('Interior • warm sanitary porcelain','#e6e9e1',.33,0,.18)
chrome=material('Hardware • polished brushed nickel','#b8c7c9',.2,.94,.15)
dark=material('Gasket • warm charcoal rubber','#62685d',.66)
rubber=material('Feet • dark rubber','#303a34',.64)
blue=material('Brand • mist blue enamel','#8eb8c8',.28,0,.26)
green=material('Brand • fresh sage paper','#cbd79d',.67)
ink=material('Lettering • forest ink','#354e3d',.48)
paper=material('Note • cotton white','#f9f4e5',.8)
yellow=material('Magnet • butter yellow','#e4bb61',.3,0,.2)
glass=material('Shelves • clear ice blue glass','#c5e2e8',.12,0,.2,.28,.28)
plastic=material('Bins • frosted clear polymer','#d8e6e1',.2,0,.2,.15,.32)
trim=material('Shelf edges • satin blue alloy','#90b2b7',.26,.48)
tomato_mat=material('Tomato • ripe vermilion skin','#d84c27',.3,0,.24)
leafmat=material('Spinach • forest leaf','#427e35',.46,0,.15)
stemmat=material('Stems • living green','#6b933c',.5)
veinmat=material('Leaf veins • yellow green','#8eac55',.6)
eggmat=material('Egg • warm speckled shell','#d4ae80',.58)
cartonmat=material('Carton • moulded oat fibre','#bbae87',.85)
milkmat=material('Milk • soft opaque cream','#fff2d4',.38)
capmat=material('Caps • cornflower enamel','#719cac',.24,.15)
carrotmat=material('Carrot • tangerine skin','#e58730',.5)
lemonmat=material('Lemon • golden zest','#e6c442',.46,0,.12)

def empty(name, loc=(0,0,0), parent=None):
    o=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(o)
    o.location=loc; o.parent=parent; return o

root=empty('FreshFridge_Root')
root['units']='metres'; root['reference']='User supplied 20.64 second modelling video'
body=empty('Cabinet_Fixed',parent=root)
main=empty('Door_Main_Pivot',(.69,-.555,.91),root)
freezer=empty('Door_Freezer_Pivot',(.69,-.555,1.985),root)
for p in (main,freezer):
    p['hinge_axis']='local Z / glTF local Y'; p['max_angle_degrees']=108
    p['fixed_pivot']=True

def parent_keep(o, par):
    if par:
        m=o.matrix_world.copy(); o.parent=par; o.matrix_world=m
    return o

def finish(o,name,mat,parent=body,smooth=True):
    o.name=name
    if mat: o.data.materials.append(mat)
    if o.type=='MESH' and smooth:
        for f in o.data.polygons: f.use_smooth=True
    bpy.context.view_layer.update()
    return parent_keep(o,parent)

def mesh(name,verts,faces,mat,parent=body,smooth=True):
    m=bpy.data.meshes.new(name); m.from_pydata(verts,[],faces); m.update()
    o=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(o)
    return finish(o,name,mat,parent,smooth)

def box(name,loc,dim,bevel,mat,parent=body):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object
    o.dimensions=dim; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=o.modifiers.new('Machined continuous corner radii','BEVEL'); mod.width=bevel; mod.segments=8
        bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=o.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL'); mod.keep_sharp=True; mod.weight=40
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish(o,name,mat,parent)

def curve(name,points,radius,mat,parent=body,cyclic=False):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.resolution_u=20
    c.bevel_depth=radius; c.bevel_resolution=4
    s=c.splines.new('BEZIER'); s.bezier_points.add(len(points)-1)
    for p,co in zip(s.bezier_points,points): p.co=co; p.handle_left_type='AUTO'; p.handle_right_type='AUTO'
    s.use_cyclic_u=cyclic
    o=bpy.data.objects.new(name,c); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); o=bpy.context.object; o.select_set(False)
    return finish(o,name,mat,parent)

def cyl(name,loc,radius,depth,mat,parent=body,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=radius,depth=depth,location=loc,rotation=rotation)
    o=bpy.context.object
    mod=o.modifiers.new('Turned metal edge','BEVEL'); mod.width=min(.006,depth*.15); mod.segments=3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish(o,name,mat,parent)

def lathe(name,profile,mat,parent=body,segments=64,loc=(0,0,0)):
    verts=[]; faces=[]
    for z,r in profile:
        for i in range(segments):
            a=2*pi*i/segments; verts.append((r*cos(a)+loc[0],r*sin(a)+loc[1],z+loc[2]))
    for j in range(len(profile)-1):
        for i in range(segments):
            a=j*segments+i; b=j*segments+(i+1)%segments
            faces.append((a,b,b+segments,a+segments))
    faces += [tuple(reversed(range(segments))),tuple((len(profile)-1)*segments+i for i in range(segments))]
    return mesh(name,verts,faces,mat,parent)

def hinge_sleeve(name,loc,parent):
    # Annular bearing, with an actual clearance bore around the 10.5mm pin.
    verts=[]; faces=[]; n=48
    for dz,r in [(-.0155,.019),(.0155,.019),(.0155,.0118),(-.0155,.0118)]:
        verts.extend((loc[0]+r*cos(2*pi*i/n),loc[1]+r*sin(2*pi*i/n),loc[2]+dz) for i in range(n))
    for j in range(4):
        for i in range(n):
            faces.append((j*n+i,j*n+(i+1)%n,((j+1)%4)*n+(i+1)%n,((j+1)%4)*n+i))
    return mesh(name,verts,faces,chrome,parent)

def contour(w,h,r,cz=1.24,n=16):
    points=[]
    radii=r if isinstance(r,(tuple,list)) else (r,r,r,r)
    for radius,sx,sz,a0 in zip(radii,[1,-1,-1,1],[1,1,-1,-1],[0,90,180,270]):
        cx=sx*(w/2-radius); z=cz+sz*(h/2-radius)
        for i in range(n):
            a=math.radians(a0+i*90/n); points.append((cx+radius*cos(a),z+radius*sin(a)))
    return points

def ring_sweep(name,rings,mat,parent=body,caps=False):
    verts=[]; faces=[]; n=len(rings[0][1])
    for y,pts in rings: verts.extend((x,y,z) for x,z in pts)
    for j in range(len(rings)-1):
        for i in range(n): faces.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    if caps: faces += [tuple(reversed(range(n))),tuple((len(rings)-1)*n+i for i in range(n))]
    return mesh(name,verts,faces,mat,parent)

# Continuous hollow cabinet: rounded shell and inward-returning porcelain liner.
shell_rings=[(-.448,contour(1.29,2.08,.16)),(-.415,contour(1.34,2.12,.18)),
             (-.35,contour(1.34,2.12,.18)),(.39,contour(1.34,2.12,.18)),
             (.45,contour(1.29,2.08,.16))]
shell=ring_sweep('Cabinet_Enamel_Shell',shell_rings,cream)
ring_sweep('Front_Return_Rim',[(-.448,contour(1.29,2.08,.16)),(-.448,contour(1.145,1.93,.11)),
           (-.415,contour(1.105,1.89,.095))],cream)
liner=ring_sweep('Cavity_Continuous_Liner',[(-.415,contour(1.105,1.89,.095)),(.30,contour(1.105,1.89,.095)),
          (.355,contour(1.02,1.81,.12))],white)
box('Cavity_Back_Panel',(0,.377,1.24),(1.04,.06,1.83),.07,white)
box('Outer_Rear_Panel',(0,.438,1.24),(1.20,.07,1.98),.10,cream)
box('Freezer_Structural_Divider',(0,-.025,1.655),(1.11,.76,.055),.023,white)
box('Divider_Front_Bridge',(0,-.425,1.655),(1.26,.055,.032),.012,cream)

def door(name,z,h,pivot):
    r=(.14,.14,.035,.035) if name=='Freezer' else (.035,.035,.14,.14)
    rings=[(-.455,contour(1.26,h-.035,r,z)),(-.485,contour(1.315,h,r,z)),
           (-.575,contour(1.315,h,r,z)),(-.62,contour(1.27,h-.025,r,z)),
           (-.643,contour(1.13,h-.16,.09,z)),(-.649,contour(.91,h-.30,.11,z))]
    panel=ring_sweep(name+'_Crowned_Enamel',rings,cream,pivot,True)
    # A separate rigid compression seal behind the steel door.
    outline=contour(1.19,h-.1,.055,z)
    curve(name+'_Compression_Seal',[(x,-.462,zz) for x,zz in outline],.012,dark,pivot,True)
    inner_h=1.22 if name=='Main' else .40
    ring_sweep(name+'_Moulded_Inner_Panel',[
        (-.467,contour(1.09,inner_h,.07,z)),(-.438,contour(1.09,inner_h,.07,z)),
        (-.432,contour(1.04,inner_h-.05,.06,z))],white,pivot,True)
    # Bracket and bowed horizontal grip, as in the video.
    hz=z+h*.5-.16 if name=='Main' else z-h*.5+.15
    for x in [-.47,-.07]:
        box(name+'_Handle_Pedestal',(x,-.659,hz),(.073,.047,.065),.018,chrome,pivot)
    curve(name+'_Chrome_Bow_Handle',[(-.47,-.68,hz),(-.445,-.73,hz-.004),(-.27,-.756,hz-.01),
            (-.09,-.73,hz-.004),(-.07,-.68,hz)],.024,chrome,pivot)
    return panel

main_panel=door('Main',.924,1.44,main)
freezer_panel=door('Freezer',1.984,.642,freezer)

# Real knuckles: stationary pin and alternating body/door leaves share exactly one axis.
for z,p in [(.34,main),(1.50,main),(1.77,freezer),(2.20,freezer)]:
    box('Hinge_Fixed_Leaf',(.643,-.415,z),(.11,.045,.095),.010,chrome)
    box('Hinge_Moving_Leaf',(.643,-.548,z),(.11,.06,.026),.005,chrome,p)
    cyl('Hinge_Stationary_Pin',(.69,-.555,z),.0105,.108,chrome)
    for dz,par in [(-.034,body),(0,p),(.034,body)]:
        hinge_sleeve('Hinge_Bored_Knuckle',(.69,-.555,z+dz),par)
        if par==body:
            box('Hinge_Fixed_Support_Arm',(.682,-.483,z+dz),(.034,.150,.020),.005,chrome)
    for zz in [-.026,.026]:
        cyl('Hinge_Screw',(.65,-.442,z+zz),.007,.008,chrome,body,(pi/2,0,0))

for x in [-.48,.48]:
    for y in [-.29,.29]:
        cyl('Levelling_Foot',(x,y,.105),.058,.14,chrome)
        cyl('Rubber_Foot_Pad',(x,y,.041),.061,.025,rubber)
box('Lower_Plinth',(0,-.0,.205),(1.13,.73,.055),.025,dark)

# Rear serpentine condenser, with return bends and fixed support bars.
for x in [-.48,.48]: box('Condenser_Mount',(x,.501,1.20),(.025,.045,1.65),.009,dark)
pts=[]
for i in range(9):
    z=.45+i*.177
    if i%2==0: pts += [(-.43,.535,z),(.38,.535,z),(.45,.535,z+.055),(.38,.535,z+.088)]
    else: pts +=[(.38,.535,z),(-.38,.535,z),(-.45,.535,z+.055),(-.38,.535,z+.088)]
curve('Condenser_Serpentine_Tube',pts,.018,chrome)
for i in range(14):
    x=-.38+i*.058
    curve('Condenser_Fin',[(x,.529,.47),(x,.529,1.96)],.0025,dark)

# Shelves, rack supports, a genuinely hollow crisper with four walls.
for z in [.60,1.04,1.395]:
    box('Glass_Shelf',(0,.075,z),(1.055,.54,.014),.006,glass)
    box('Shelf_Front_Trim',(0,-.198,z),(1.065,.017,.022),.007,trim)
    for x in [-.535,.535]: box('Shelf_Side_Rail',(x,.075,z-.012),(.018,.53,.022),.007,white)

def tray(name,cx,cy,z,w,d,h,mat,parent=body):
    box(name+'_Base',(cx,cy,z+.009),(w,d,.018),.008,mat,parent)
    for x in [cx-w/2+.01,cx+w/2-.01]: box(name+'_Side',(x,cy,z+h/2),(.018,d,h),.008,mat,parent)
    for y in [cy-d/2+.01,cy+d/2-.01]: box(name+'_Wall',(cx,y,z+h/2),(w,.018,h),.008,mat,parent)
    return z

drawer=empty('Drawer_Crisper_Pivot',parent=root)
tray('Crisper_Drawer',0,.08,.317,1.03,.52,.228,plastic,drawer)
box('Crisper_Grip',(0,-.202,.51),(.28,.035,.034),.014,trim,drawer)
for z in [.44,.87,1.27]:
    tray('Door_Storage',-.01,-.354,z,.91,.16,.13,plastic,main)
    curve('Door_Rack_Chrome_Rail',[(-.46,-.27,z+.13),(0,-.267,z+.13),(.44,-.27,z+.13)],.009,trim,main)
tray('Freezer_Door_Tray',0,-.36,1.77,.91,.14,.14,plastic,freezer)

# Interior light diffuser and cooling vents, all geometric.
lightmat=material('Interior_Light_Diffuser','#fff1cd',.28)
p=lightmat.node_tree.nodes.get('Principled BSDF'); p.inputs['Emission Color'].default_value=(*rgb('#fff0ce'),1); p.inputs['Emission Strength'].default_value=1.2
box('Interior_Light',(0,.06,1.611),(.50,.20,.018),.008,lightmat)
for i in range(9): box('Rear_Air_Vent',(-.26+i*.065,.339,1.48),(.027,.008,.065),.01,dark)
box('Freezer_Inner_Tray',(0,.07,1.72),(1.03,.51,.032),.012,blue)

def text_obj(name,txt,loc,size,mat,parent=body,rot=(pi/2,0,0),font=None):
    c=bpy.data.curves.new(name,'FONT'); c.body=txt; c.size=size; c.extrude=.0007; c.bevel_depth=.00025
    c.align_x='CENTER'; c.align_y='CENTER'
    if font: c.font=font
    o=bpy.data.objects.new(name,c); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=rot
    c.materials.append(mat); bpy.context.view_layer.update(); parent_keep(o,parent)
    return o

fontpath='/System/Library/Fonts/Supplemental/Arial Unicode.ttf'
font=bpy.data.fonts.load(fontpath) if os.path.exists(fontpath) else None
box('Brand_Blue_Badge',(.21,-.656,2.075),(.34,.013,.095),.028,blue,freezer)
text_obj('Brand_鲜有数','鲜有数',(.21,-.665,2.075),.058,white,freezer,font=font)
text_obj('Brand_FRESH','F R E S H',(.21,-.654,1.951),.026,ink,freezer)
# Thick cotton note, drawn leaf emblem and two actual ceramic magnets.
note=box('Fresh_Note',(.23,-.655,1.20),(.27,.009,.34),.009,paper,main)
note.rotation_euler.y=math.radians(-5)
box('Note_Sage_Card',(.24,-.663,1.20),(.225,.004,.275),.006,green,main)
text_obj('Note_Title','KEEP FRESH',(.235,-.669,1.27),.023,ink,main)
text_obj('Note_Chinese','好好吃饭',(.235,-.669,1.19),.038,ink,main,font=font)
for z in [1.12,1.095]: curve('Note_Rule',[(.16,-.669,z),(.30,-.669,z)],.0013,ink,main)
cyl('Yellow_Note_Magnet',(.24,-.677,1.37),.029,.02,yellow,main,(pi/2,0,0))
cyl('Blue_Ceramic_Magnet',(-.15,-.66,.64),.044,.014,blue,main,(pi/2,0,0))
text_obj('Tiny_Magnet_Star','✳',(-.15,-.67,.64),.044,white,main,font=font)

foods=[]
def food_group(name,loc):
    o=empty('Food_'+name,loc,root); o['is_food']=True; o['rest_position']=list(loc)
    foods.append(o); return o

def organic(name,loc,scale,mat,parent,lobes=0,egg=False):
    nu=56; nv=32; verts=[]; faces=[]
    for j in range(nv+1):
        t=pi*j/nv
        for i in range(nu):
            a=2*pi*i/nu
            rr=sin(t)*(1+.038*lobes*cos(5*a)*sin(t)**2)
            if egg: rr*=1-.17*cos(t)
            rr*=1+.003*sin(17*a+13*t)*sin(t)
            verts.append((loc[0]+scale[0]*rr*cos(a),loc[1]+scale[1]*rr*sin(a),loc[2]+scale[2]*cos(t)))
    for j in range(nv):
        for i in range(nu):
            a=j*nu+i; b=j*nu+(i+1)%nu; faces.append((a,b,b+nu,a+nu))
    o=mesh(name,verts,faces,mat,parent)
    # glTF-exportable vertex color gives gentle skin variation without shader mismatch.
    if not mat.get('vertex_color'):
        p=mat.node_tree.nodes.get('Principled BSDF'); v=mat.node_tree.nodes.new('ShaderNodeVertexColor'); v.layer_name='Skin'
        mat.node_tree.links.new(v.outputs['Color'],p.inputs['Base Color']); mat['vertex_color']=True
    attr=o.data.color_attributes.new(name='Skin',type='FLOAT_COLOR',domain='POINT')
    base=mat.diffuse_color[:3]
    for i,v in enumerate(o.data.vertices):
        factor=.89+.11*sin(v.co.x*43+v.co.z*17)+random.random()*.035
        attr.data[i].color=(*[min(1,c*factor) for c in base],1)
    return o

tom=food_group('Tomatoes',(-.28,.035,1.058))
for x,y,r in [(-.08,-.05,.108),(.10,-.025,.102),(.015,.14,.095)]:
    organic('Tomato_Lobed_Skin',(x+tom.location.x,y+tom.location.y,1.058+r),(r,r,r*.91),tomato_mat,tom,1)
    cz=1.058+r*1.91
    for i in range(5):
        a=2*pi*i/5
        curve('Tomato_Sepal',[(x+tom.location.x,y+tom.location.y,cz+.016),
              (x+tom.location.x+.045*cos(a),y+tom.location.y+.045*sin(a),cz+.005),
              (x+tom.location.x+.066*cos(a),y+tom.location.y+.066*sin(a),cz-.023)],.006,stemmat,tom)
    curve('Tomato_Peduncle',[(x+tom.location.x,y+tom.location.y,cz),
          (x+tom.location.x+.008,y+tom.location.y,cz+.044)],.009,stemmat,tom)

# Spinach: individually surfaced curved heart-shaped leaves, raised midribs and branch veins.
spin=food_group('Spinach',(.27,.04,1.057))
def leaf(name,start,length,width,angle,tilt,parent):
    nu,nv=22,12; verts=[]; faces=[]
    def point(t,s):
        w=width*sin(pi*t)**.7*(1+.1*sin(6*pi*t))
        lateral=s*w
        xx=lateral*cos(angle)+length*t*sin(angle)
        yy=-lateral*sin(angle)+length*t*cos(angle)
        zz=tilt*t+.035*sin(pi*t)+.022*s*s*sin(pi*t)+.004*sin(5*pi*t+4*s)*abs(s)
        return (start[0]+xx,start[1]+yy,start[2]+zz)
    for j in range(nu+1):
        for i in range(nv+1): verts.append(point(j/nu,2*i/nv-1))
    for j in range(nu):
        for i in range(nv):
            a=j*(nv+1)+i; faces.append((a,a+1,a+nv+2,a+nv+1))
    o=mesh(name,verts,faces,leafmat,parent)
    mod=o.modifiers.new('Leaf flesh','SOLIDIFY'); mod.thickness=.0017
    bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier=mod.name)
    curve('Leaf_Midrib',[point(t,0) for t in [0,.2,.45,.7,.95]],.0017,veinmat,parent)
    for t in [.27,.43,.6,.74]:
        for side in [-1,1]: curve('Leaf_Branch_Vein',[point(t,0),point(t+.07,side*.48),point(t+.10,side*.84)],.0007,veinmat,parent)
for i in range(9):
    a=-.8+i*.20
    st=(.27+.025*cos(i),-.035,1.08+(i%3)*.014)
    curve('Spinach_Stem',[(.27,-.065,1.068),st,(st[0]+.03*sin(a),st[1]+.06,st[2]+.02)],.004,stemmat,spin)
    leaf('Spinach_Leaf',st,.23+random.random()*.05,.059+random.random()*.014,a,.025+(i%4)*.018,spin)
curve('Spinach_Twine',[(.245,-.048,1.07),(.27,-.060,1.09),(.295,-.047,1.073)],.004,cartonmat,spin)

eggs=food_group('Eggs',(-.28,.065,.616))
box('Egg_Carton_Base',(-.28,.065,.634),(.43,.31,.034),.021,cartonmat,eggs)
for ix in range(3):
    for iy in range(2):
        x=-.42+ix*.14; y=-.013+iy*.155
        lathe('Egg_Cup',[(0,.04),(.012,.055),(.062,.066),(.069,.064),(.061,.057),(.013,.035)],cartonmat,eggs,40,(x,y,.63))
        organic('Egg_Asymmetric_Shell',(x,y,.752),(.053,.053,.078),eggmat,eggs,egg=True)

milk=food_group('Milk',(.28,.08,1.41))
lathe('Milk_Glass_Bottle',[(0,.07),(.01,.077),(.20,.077),(.25,.070),(.285,.038),(.34,.036),(.35,.039)],glass,milk,64,(.28,.08,1.41))
lathe('Milk_Contents',[(.008,.069),(.20,.069),(.24,.062),(.27,.036)],milkmat,milk,64,(.28,.08,1.41))
cyl('Milk_Twist_Cap',(.28,.08,1.775),.042,.027,capmat,milk)
for i in range(32):
    a=2*pi*i/32
    curve('Milk_Cap_Fluting',[(.28+.042*cos(a),.08+.042*sin(a),1.765),(.28+.042*cos(a),.08+.042*sin(a),1.784)],.0014,chrome,milk)
box('Milk_Label',(.28,.006,1.55),(.103,.005,.11),.009,paper,milk)
text_obj('Milk_Label_Text','MILK',(.28,.001,1.56),.021,ink,milk)

yogurt=food_group('Yogurt',(.28,.07,.616))
for x in [.19,.37]:
    lathe('Yogurt_Glass_Jar',[(0,.061),(.015,.068),(.16,.068),(.182,.059),(.193,.062)],milkmat,yogurt,56,(x,.07,.616))
    cyl('Yogurt_Blue_Lid',(x,.07,.819),.073,.024,capmat,yogurt)
    box('Yogurt_Paper_Label',(x,.002,.725),(.09,.004,.066),.009,paper,yogurt)
    text_obj('Yogurt_Type','YOGURT',(x,-.002,.733),.012,ink,yogurt)
    text_obj('Yogurt_Fresh','fresh',(x,-.002,.708),.015,blue,yogurt)

carrots=food_group('Carrots',(-.24,.04,.36))
for i in range(3):
    x=-.36+i*.11
    o=lathe('Carrot_Tapered_Root',[(0,.008),(.025,.017),(.08,.028),(.18,.040),(.245,.046),(.265,.038),(.272,.021)],carrotmat,carrots,48,(x,.045,.35))
    for j in range(4):
        a=j*pi/2
        curve('Carrot_Petioles',[(x,.045,.60),(x+.027*cos(a),.045+.03*sin(a),.68),(x+.055*cos(a),.045+.06*sin(a),.71)],.004,stemmat,carrots)
    for z in [.39,.44,.50,.55]:
        curve('Carrot_Growth_Line',[(x-.017,.016,z),(x,.009,z-.002),(x+.019,.017,z+.003)],.0015,cartonmat,carrots)

lemons=food_group('Lemons',(-.25,.065,1.411))
for x,y in [(-.35,.0),(-.15,.14)]:
    organic('Lemon_Zest',(x,y,1.49),(.105,.069,.073),lemonmat,lemons)
    organic('Lemon_Tip',(x-.102,y,1.49),(.012,.018,.018),lemonmat,lemons)

# Fit every item below its shelf ceiling. Carrots lie in the crisper instead of crossing the shelf.
carrots.rotation_euler.y=math.radians(72)
carrots.scale=(.60,.60,.60)
carrots.location.z=.415
milk.scale=(.48,.48,.48)
for food in foods: food['rest_position']=list(food.location)

# Small bottle fixed in door rack, never part of fly-out choreography.
lathe('Door_Preserve_Bottle',[(0,.04),(.12,.04),(.15,.025),(.20,.023)],yellow,main,48,(-.24,-.354,.89))
cyl('Door_Bottle_Cap',(-.24,-.354,1.10),.026,.023,chrome,main)

# Keep authored objects editable in blend; export evaluated meshes. Convert text curves for glTF.
for o in list(bpy.data.objects):
    if o.type=='FONT':
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
        bpy.ops.object.convert(target='MESH')

# Film-style studio. This collection stays outside the exported fridge hierarchy.
studio=bpy.data.collections.new('STUDIO • render only'); bpy.context.scene.collection.children.link(studio)
def to_studio(o):
    for c in list(o.users_collection): c.objects.unlink(o)
    studio.objects.link(o)
floor=box('Studio_Cyclorama',(0,0,-.016),(200,200,.03),0,material('Studio • warm grey','#e5e4dc',.7),None)
to_studio(floor)
def area(name,loc,power,size,color,target):
    d=bpy.data.lights.new(name,'AREA'); d.energy=power; d.shape='DISK'; d.size=size; d.color=color
    o=bpy.data.objects.new(name,d); studio.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler(); return o
area('Key • large silk',(-3.5,-4.0,5),500,4.0,(1,.92,.80),(0,0,1.1))
area('Fill • cool softbox',(3,-2,3.5),330,3,(.80,.91,1),(0,0,1.1))
area('Rim • long reflection',(.3,3,4),620,3,(1,.97,.85),(0,0,1))
area('Front • narrow strip',(-1,-3,1.8),55,1,(1,1,1),(0,0,1.2))
interiorlight=area('Interior • warm LED',(0,-.05,1.60),1.8,.25,(1,.85,.59),(0,.12,.8))

scene=bpy.context.scene
scene.world.color=(.34,.34,.34)
scene.render.engine='CYCLES'; scene.cycles.samples=48; scene.cycles.use_denoising=True
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='METAL'; prefs.get_devices()
    metal_devices=[d for d in prefs.devices if d.type=='METAL']
    if metal_devices:
        for d in prefs.devices: d.use=(d.type=='METAL')
        scene.cycles.device='GPU'; scene.cycles.samples=96
        print('RENDER_DEVICE',metal_devices[0].name,flush=True)
except Exception as e: print('CPU_RENDER_FALLBACK',str(e),flush=True)
scene.cycles.preview_samples=16
scene.render.resolution_x=1400; scene.render.resolution_y=1400; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'; scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'; scene.view_settings.look='AgX - Medium High Contrast'
scene.render.image_settings.color_mode='RGBA'
camera_data=bpy.data.cameras.new('Product Camera'); camera=bpy.data.objects.new('Product Camera',camera_data); studio.objects.link(camera)
camera.location=(-3.5,-5.8,3.15); target=Vector((.30,-.15,1.15))
camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler(); camera_data.type='ORTHO'; camera_data.ortho_scale=3.85
scene.camera=camera

# Native hinge-only animation, inspectable inside the editable scene.
scene.frame_start=1; scene.frame_end=180; scene.render.fps=30
for p in (main,freezer):
    for frame,angle in [(1,0),(20,0),(65,108),(115,108),(165,0),(180,0)]:
        p.rotation_euler.z=math.radians(angle); p.keyframe_insert(data_path='rotation_euler',frame=frame,group='Fixed hinge rotation')
scene.frame_set(1)

# Export ONLY model hierarchy; never lights, camera, floor, or external images.
bpy.ops.object.select_all(action='DESELECT')
def select_tree(o):
    o.select_set(True)
    for c in o.children: select_tree(c)
select_tree(root)
out=ROOT/'public/models/fresh-fridge.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_apply=True,
    export_animations=False,export_extras=True,export_yup=True,export_materials='EXPORT')

manifest={'generator':'Blender '+bpy.app.version_string,'model':out.name,'units':'m',
    'pivots':{'main':{'name':main.name,'blender_position':list(main.location),'gltf_position':[main.location.x,main.location.z,-main.location.y]},
              'freezer':{'name':freezer.name,'blender_position':list(freezer.location),'gltf_position':[freezer.location.x,freezer.location.z,-freezer.location.y]}},
    'maxDoorAngle':108,'foods':[o.name for o in foods],
    'objectCount':len([o for o in bpy.data.objects if o.type=='MESH' and o!=floor]),
    'triangleCount':sum(len(o.data.loop_triangles) for o in bpy.data.objects if o.type=='MESH')}
(ROOT/'public/models/manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))

scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=root
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.shading.type='MATERIAL'
            area.spaces.active.overlay.show_overlays=False
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'blender/fresh-fridge.blend'))

if '--no-render' not in sys.argv:
    mode=os.environ.get('FRIDGE_RENDER','all')
    actions={p:p.animation_data.action for p in (main,freezer)}
    for p in (main,freezer): p.animation_data.action=None
    for label,angle in [('closed',0),('half-open',55),('open',108)]:
        if mode!='all' and mode!=label: continue
        # Disable native animation evaluation here; same rigid objects, only hinge rotations.
        main.rotation_euler.z=math.radians(angle); freezer.rotation_euler.z=math.radians(angle)
        bpy.context.view_layer.update()
        scene.render.filepath=str(ROOT/f'renders/fridge-{label}.png')
        bpy.ops.render.render(write_still=True)
    for p,action in actions.items(): p.animation_data.action=action
    scene.frame_set(1)
print('FRESH_FRIDGE_COMPLETE',json.dumps(manifest,ensure_ascii=False))
