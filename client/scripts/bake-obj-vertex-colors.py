"""Bake an OBJ base-color texture into a texture-free GLB without subdivision."""
import json, math, struct, sys
from pathlib import Path
from PIL import Image
source, texture, output = map(Path, sys.argv[1:])
pos, uv, norm, faces = [], [], [], []
for line in source.read_text().splitlines():
    a = line.split()
    if not a: continue
    if a[0] == 'v': pos.append(tuple(map(float,a[1:4])))
    elif a[0] == 'vt': uv.append(tuple(map(float,a[1:3])))
    elif a[0] == 'vn': norm.append(tuple(map(float,a[1:4])))
    elif a[0] == 'f':
        corners=[]
        for token in a[1:]:
            parts=token.split('/')
            if len(parts)!=3 or not all(parts): raise ValueError('Position, UV and normal required')
            corners.append(tuple(int(s)-1 if int(s)>0 else len(data)+int(s) for s,data in zip(parts,[pos,uv,norm])))
        faces.extend((corners[0],corners[i],corners[i+1]) for i in range(1,len(corners)-1))
im=Image.open(texture).convert('RGB'); w,h=im.size; pixels=im.load()
def sample(u,v):
    x=min(w-1,max(0,u*w-.5)); y=min(h-1,max(0,(1-v)*h-.5))
    x0,y0=math.floor(x),math.floor(y); tx,ty=x-x0,y-y0
    result=[]
    for k in range(3):
        c=sum(pixels[min(w-1,x0+dx),min(h-1,y0+dy)][k]*wx*wy for dx,wx in [(0,1-tx),(1,tx)] for dy,wy in [(0,1-ty),(1,ty)])/255
        result.append(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)
    return result
vertices=[]; lookup={}; indices=[]; sums=[]; counts=[]
for face in faces:
    center=[sum(uv[c[1]][axis] for c in face)/3 for axis in range(2)]
    for corner in face:
        if corner not in lookup:
            lookup[corner]=len(vertices); vertices.append(corner); sums.append([0.,0.,0.]); counts.append(0)
        i=lookup[corner]; indices.append(i); u,v=uv[corner[1]]
        distance=math.hypot((center[0]-u)*w,(center[1]-v)*h)
        # Inset sampling reduces atlas padding bleed at seams.
        inset=min(.1,.75/distance) if distance else 0
        rgb=sample(u+(center[0]-u)*inset,v+(center[1]-v)*inset)
        for axis in range(3): sums[i][axis]+=rgb[axis]
        counts[i]+=1
binary=bytearray(); views=[]; accessors=[]
def attr(values,component,kind,target,bounds=False):
    binary.extend(b'\0'*(-len(binary)%4)); offset=len(binary)
    flat=[x for row in values for x in row]
    binary.extend(struct.pack('<'+{5126:'f',5123:'H',5125:'I'}[component]*len(flat),*flat))
    views.append(dict(buffer=0,byteOffset=offset,byteLength=len(binary)-offset,target=target))
    a=dict(bufferView=len(views)-1,componentType=component,count=len(values),type=kind)
    if bounds:
        a['min']=[min(row[i] for row in values) for i in range(len(values[0]))]
        a['max']=[max(row[i] for row in values) for i in range(len(values[0]))]
    accessors.append(a); return len(accessors)-1
p=attr([pos[c[0]] for c in vertices],5126,'VEC3',34962,True)
n=attr([norm[c[2]] for c in vertices],5126,'VEC3',34962)
c=attr([[x/counts[i] for x in sums[i]] for i in range(len(vertices))],5126,'VEC3',34962)
ix=attr([(i,) for i in indices],5123 if len(vertices)<65536 else 5125,'SCALAR',34963)
doc=dict(asset=dict(version='2.0',generator='OBJ UV to linear vertex colors'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name='duck-vertex-colors')],meshes=[dict(primitives=[dict(attributes=dict(POSITION=p,NORMAL=n,COLOR_0=c),indices=ix,material=0)])],materials=[dict(name='duck-vertex-colors',pbrMetallicRoughness=dict(baseColorFactor=[1,1,1,1],metallicFactor=0,roughnessFactor=.85))],buffers=[dict(byteLength=len(binary))],bufferViews=views,accessors=accessors)
header=json.dumps(doc,separators=(',',':')).encode(); header+=b' '*(-len(header)%4); binary+=b'\0'*(-len(binary)%4)
output.parent.mkdir(parents=True,exist_ok=True)
output.write_bytes(struct.pack('<III',0x46546C67,2,28+len(header)+len(binary))+struct.pack('<II',len(header),0x4E4F534A)+header+struct.pack('<II',len(binary),0x004E4942)+binary)
report=dict(triangles=len(faces),sourceVertices=len(pos),exportedVertices=len(vertices),outputBytes=output.stat().st_size,textureResolution=[w,h],bounds=dict(min=accessors[p]['min'],max=accessors[p]['max']),source=str(source),baseColor=str(texture),notes='No subdivision. UV/normal seams retained. Linear RGB. No textures, rig or animations. Normal and metallic/roughness maps omitted. Source/license supplied by user; no third-party license asserted.')
output.with_suffix('.json').write_text(json.dumps(report,indent=2)); print(json.dumps(report,indent=2))
