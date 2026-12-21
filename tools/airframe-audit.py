"""Report source meshes before optional runtime details, instancing or LOD."""
import json, struct
from pathlib import Path
print('| 机型文件 | 原始三角面 | 材质数 | 内嵌图像数 |')
print('|---|---:|---:|---:|')
for file in sorted(Path('public/models').rglob('*.glb')):
 if file.stem in ('environment','m67'): continue
 with file.open('rb') as src:
  magic,version,total,length,kind=struct.unpack('<4sIII4s',src.read(20))
  assert (magic,version,kind)==(b'glTF',2,b'JSON')
  model=json.loads(src.read(length))
 count=0
 for mesh in model['meshes']:
  for primitive in mesh['primitives']:
   mode=primitive.get('mode',4)
   n=model['accessors'][primitive.get('indices',primitive['attributes']['POSITION'])]['count']
   count+=n//3 if mode==4 else max(0,n-2) if mode in (5,6) else 0
 print(f"| {file.stem} | {count:,} | {len(model.get('materials',[]))} | {sum('bufferView' in img for img in model.get('images',[]))} |")
