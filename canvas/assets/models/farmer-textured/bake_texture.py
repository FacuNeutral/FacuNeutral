"""Project generated orthographic albedos onto a padded triangle UV atlas.

Retain original GLB animation/skin buffers and duplicate only mesh vertices at UV seams.
"""
from pathlib import Path
import io, json, math, struct
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parent
SOURCE=Path(r'C:\Users\facu9\Downloads\programacion\girl+character+3d+model.glb')
raw=SOURCE.read_bytes(); json_len=struct.unpack_from('<I',raw,12)[0]
doc=json.loads(raw[20:20+json_len]); binary=bytearray(raw[28+json_len:])
DT={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def read_accessor(i):
    a=doc['accessors'][i]; v=doc['bufferViews'][a['bufferView']]
    dtype=np.dtype(DT[a['componentType']]); width=NC[a['type']]
    offset=v.get('byteOffset',0)+a.get('byteOffset',0)
    return np.ndarray((a['count'],width),dtype=dtype,buffer=binary,offset=offset,
                      strides=(v.get('byteStride',dtype.itemsize*width),dtype.itemsize)).copy()
primitive=doc['meshes'][0]['primitives'][0]
positions=read_accessor(primitive['attributes']['POSITION']); indices=read_accessor(primitive['indices']).ravel()
triangles=positions[indices].reshape(-1,3,3)
vertex_normals=read_accessor(primitive['attributes']['NORMAL'])[indices].reshape(-1,3,3)
lo=positions.min(0); hi=positions.max(0)
directions=[np.array([0,0,1]),np.array([0,0,-1]),np.array([1,0,0]),np.array([-1,0,0])]
def projection(p,view):
    if view==0: horizontal=(p[...,0]-lo[0])/(hi[0]-lo[0])
    elif view==1: horizontal=(hi[0]-p[...,0])/(hi[0]-lo[0])
    else: horizontal=(hi[2]-p[...,2])/(hi[2]-lo[2])
    return np.stack([horizontal,(hi[1]-p[...,1])/(hi[1]-lo[1])],axis=-1)
def depth(p,view): return p @ directions[view]
images=[]; boxes=[]; image_spans=[]
def row_spans(mask):
    good=mask.any(1); rows=np.where(good)[0]
    left=mask.argmax(1); right=mask.shape[1]-1-mask[:,::-1].argmax(1)
    return np.interp(np.arange(len(mask)),rows,left[good]),np.interp(np.arange(len(mask)),rows,right[good])
for filename in ['front-albedo.png','back-albedo.png','side-albedo.png']:
    img=np.array(Image.open(ROOT/filename).convert('RGB'))
    span=img.max(2).astype(float)-img.min(2)
    mask=span>35
    image_spans.append(row_spans(mask))
    yy,xx=np.where(mask)
    bbox=np.array([xx.min(),yy.min(),xx.max(),yy.max()])
    # Extend colored silhouette into background to avoid gray borders on mesh edges.
    valid=(span>18)|(img.min(2)>195)|(img.max(2)<45)
    for step in range(12):
        added=np.zeros_like(valid); color_sum=np.zeros_like(img,dtype=np.float32); count=np.zeros(valid.shape,dtype=np.float32)
        for axis,shift in [(0,1),(0,-1),(1,1),(1,-1)]:
            near=np.roll(valid,shift,axis); candidate=near & ~valid
            color_sum[candidate]+=np.roll(img,shift,axis)[candidate]; count[candidate]+=1
        added=count>0; img[added]=(color_sum[added]/count[added,None]).astype(np.uint8); valid|=added
    images.append(img); boxes.append(bbox)
images.append(images[2]); boxes.append(boxes[2])
image_spans.append(image_spans[2])
print('Projection bounds',boxes,flush=True)
SIZE=512
buffers=[]
for view in range(4):
    zbuf=np.full((SIZE,SIZE),-np.inf,dtype=np.float32)
    for triangle in triangles:
        xy=projection(triangle,view)*(SIZE-1); ds=depth(triangle,view)
        xmin,ymin=np.floor(xy.min(0)).astype(int).clip(0,SIZE-1)
        xmax,ymax=np.ceil(xy.max(0)).astype(int).clip(0,SIZE-1)
        if xmax<xmin or ymax<ymin: continue
        xx,yy=np.meshgrid(np.arange(xmin,xmax+1),np.arange(ymin,ymax+1))
        a,b,c=xy; determinant=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(determinant)<1e-8: continue
        u=((b[1]-c[1])*(xx-c[0])+(c[0]-b[0])*(yy-c[1]))/determinant
        v=((c[1]-a[1])*(xx-c[0])+(a[0]-c[0])*(yy-c[1]))/determinant
        inside=(u>=-0.01)&(v>=-0.01)&(u+v<=1.01)
        z=u*ds[0]+v*ds[1]+(1-u-v)*ds[2]
        patch=zbuf[ymin:ymax+1,xmin:xmax+1]; np.maximum(patch,np.where(inside,z,-np.inf),out=patch)
    buffers.append(zbuf)
mesh_spans=[row_spans(np.isfinite(b)) for b in buffers]
def sample(p,normal):
    colors=[]; scores=[]
    for view in range(2):
        xy=projection(p,view).clip(0,1); bbox=boxes[view]; img=images[view]
        pix=xy*(bbox[2:]-bbox[:2])+bbox[:2]
        if view==1:
            # The generated rear reference shortened the upper body; register its landmarks.
            guide_y=512+(0.5-p[...,1])*1024/1.12
            pix[...,1]=np.interp(guide_y,[55,130,200,270,377,495,520,600,840,880,968],
                                         [55,130,200,275,385,538,580,705,980,1030,1153])
        model_y=np.rint(xy[...,1]*(SIZE-1)).astype(int).clip(0,SIZE-1)
        image_y=np.rint(pix[...,1]).astype(int).clip(0,img.shape[0]-1)
        ml,mr=mesh_spans[view]; il,ir=image_spans[view]
        fraction=(xy[...,0]*(SIZE-1)-ml[model_y])/np.maximum(mr[model_y]-ml[model_y],1)
        if view==1:
            registered_x=il[image_y]+fraction.clip(0,1)*(ir[image_y]-il[image_y])
            pix[...,0]=np.where(p[...,1]>0.77,registered_x,pix[...,0])
        ix=np.rint(pix[...,0]).astype(int).clip(0,img.shape[1]-1); iy=np.rint(pix[...,1]).astype(int).clip(0,img.shape[0]-1)
        color=img[iy,ix].astype(float)
        neutral=(color.max(-1)-color.min(-1)<20)&(color.mean(-1)>45)&(color.mean(-1)<190)
        fallback=np.broadcast_to([53.,132.,163.],color.shape).copy()
        fallback[p[...,1]<0.15]=[151,83,39]
        fallback[p[...,1]<0.035]=[73,47,28]
        fallback[(p[...,1]>.58)&(p[...,1]<.69)]=[237,113,27]
        fallback[(np.abs(p[...,0])>.215)&(p[...,1]>.58)&(p[...,1]<.7)]=[244,174,119]
        fallback[(p[...,1]>.47)&(p[...,1]<.79)&(np.abs(p[...,0])<.195)&(p[...,2]<.035)]=[132,67,28]
        fallback[p[...,1]>.77]=[222,173,95]
        fallback[(p[...,1]>.86)&(p[...,1]<.92)]=[129,75,37]
        color[neutral]=fallback[neutral]
        colors.append(color)
        check=np.rint(xy*(SIZE-1)).astype(int)
        visible=(depth(p,view)>=buffers[view][check[...,1],check[...,0]]-0.016)
        dot=np.maximum(normal @ directions[view],0.0)
        score=(dot**2+0.025)*np.where(visible,1,0.0001)
        # Facial features and collar must come from the frontal projection alone.
        frontal=(p[...,2]>0.07)&(p[...,1]>0.56)&(p[...,1]<0.87)
        if view==0: score=np.where(frontal,1,score)
        else: score=np.where(frontal,0,score)
        scores.append(score)
    scores=np.array(scores); scores/=scores.sum(0)
    return np.einsum('vij,vijk->ijk',scores,np.array(colors)).clip(0,255).astype(np.uint8)
ATLAS=4096; grid=math.ceil(math.sqrt(len(triangles))); tile=ATLAS//grid; margin=3
atlas=np.zeros((ATLAS,ATLAS,3),dtype=np.uint8); uv=np.zeros((len(indices),2),dtype='<f4')
yy,xx=np.mgrid[:tile,:tile]; u=np.clip((xx-margin)/(tile-1-2*margin),0,1); v=np.clip((yy-margin)/(tile-1-2*margin),0,1)
total=np.maximum(u+v,1); u=u/total; v=v/total
for i,triangle in enumerate(triangles):
    ns=vertex_normals[i]
    normal=ns[0]+u[...,None]*(ns[1]-ns[0])+v[...,None]*(ns[2]-ns[0])
    normal/=np.maximum(np.linalg.norm(normal,axis=-1,keepdims=True),1e-10)
    p=triangle[0]+u[...,None]*(triangle[1]-triangle[0])+v[...,None]*(triangle[2]-triangle[0])
    bx=(i%grid)*tile; by=(i//grid)*tile
    atlas[by:by+tile,bx:bx+tile]=sample(p,normal)
    uv[i*3:i*3+3]=np.array([[bx+margin+.5,by+margin+.5],[bx+tile-margin-.5,by+margin+.5],[bx+margin+.5,by+tile-margin-.5]])/ATLAS
    if i%2000==0: print('Baked triangles',i,flush=True)
Image.fromarray(atlas).save(ROOT/'farmer-basecolor.png')
def append_view(data,target=None):
    while len(binary)%4: binary.append(0)
    item={'buffer':0,'byteOffset':len(binary),'byteLength':len(data)}
    if target: item['target']=target
    binary.extend(data); doc['bufferViews'].append(item); return len(doc['bufferViews'])-1
def append_accessor(array,component,kind,target):
    view=append_view(array.tobytes(),target)
    item={'bufferView':view,'componentType':component,'count':len(array),'type':kind}
    if kind=='VEC3': item.update(min=array.min(0).tolist(),max=array.max(0).tolist())
    doc['accessors'].append(item); return len(doc['accessors'])-1
for name,accessor in list(primitive['attributes'].items()):
    original=doc['accessors'][accessor]
    primitive['attributes'][name]=append_accessor(read_accessor(accessor)[indices],original['componentType'],original['type'],34962)
primitive['attributes']['TEXCOORD_0']=append_accessor(uv,5126,'VEC2',34962)
primitive['indices']=append_accessor(np.arange(len(indices),dtype='<u2').reshape(-1,1),5123,'SCALAR',34963)
imageview=append_view((ROOT/'farmer-basecolor.png').read_bytes())
doc['images']=[{'name':'Farmer albedo 4K','bufferView':imageview,'mimeType':'image/png'}]
doc['samplers']=[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}]
doc['textures']=[{'source':0,'sampler':0}]
doc['materials']=[{'name':'Farmer painted texture','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':0.85},'doubleSided':True}]
primitive['material']=0
doc['buffers'][0]['byteLength']=len(binary)
doc['asset']['extras']={'textureWorkflow':'Orthographic ImageGen albedos projected with visibility onto padded triangle UV atlas','sourceFile':SOURCE.name}
js=json.dumps(doc,separators=(',',':')).encode(); js+=b' '*((-len(js))%4); binary.extend(b'\0'*((-len(binary))%4))
length=12+8+len(js)+8+len(binary)
output=struct.pack('<III',0x46546C67,2,length)+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(binary),0x004E4942)+binary
(ROOT/'girl-character-farmer-textured.glb').write_bytes(output)
assert doc['animations']==json.loads(raw[20:20+json_len])['animations']
assert doc['skins']==json.loads(raw[20:20+json_len])['skins']
assert np.allclose(positions[indices],read_accessor(primitive['attributes']['POSITION']))
print('Saved',ROOT/'girl-character-farmer-textured.glb','bytes',len(output),'animations',len(doc['animations']),flush=True)
