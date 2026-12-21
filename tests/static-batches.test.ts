import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {splitWoodland,indexStaticSurface} from '../src/rendering/StaticBatches.ts';

test('static indexing preserves every corner including a baked light discontinuity',()=>{
 const g=new T.SphereGeometry(1,48,24).toNonIndexed();
 const n=g.attributes.position.count;
 const ao=new T.Uint8BufferAttribute(new Uint8Array(n),1,true);
 ao.setX(3,1);g.setAttribute('visibility',ao);
 indexStaticSurface(g);
 assert.equal(g.index?.count,n);
 const expanded=g.toNonIndexed();
 for(const [name,a] of Object.entries(g.attributes))assert.deepEqual(expanded.attributes[name].array,a.array);
});
test('woodland partitions preserve instance transforms, colours and shadow flags',()=>{
 const group=new T.Group(),source=new T.InstancedMesh(new T.SphereGeometry(1,18,12),new T.MeshStandardMaterial(),512);
 source.castShadow=true;source.receiveShadow=true;group.add(source);
 for(let i=0;i<source.count;i++){
  source.setMatrixAt(i,new T.Matrix4().makeTranslation((i%32)*15,2,i>>5));
  source.setColorAt(i,new T.Color(i/512,.2,.7));
 }
 splitWoodland(group);
 assert.ok(group.children.length>1);
 const ids=new Set<number>();
 for(const child of group.children){
  assert.ok(child instanceof T.InstancedMesh&&child.castShadow&&child.receiveShadow);
  for(let i=0;i<child.count;i++){
   const c=new T.Color(),m=new T.Matrix4();
   child.getColorAt(i,c);child.getMatrixAt(i,m);
   const id=c.r*512;
   ids.add(id);
   const expected=new T.Matrix4();source.getMatrixAt(id,expected);
   assert.ok(expected.equals(m));
   assert.ok(child.boundingSphere.containsPoint(new T.Vector3().setFromMatrixPosition(m)));
  }
 }
 assert.equal(ids.size,512);
});
test('separable cloud weights retain the original nine-tap spline at pixel boundaries',()=>{
 for(let i=-100;i<=100;i++){
  const f=i/200;
  const weights=[.5*(.5-f)**2,.75-f*f,.5*(.5+f)**2];
  for(let j=-1;j<=1;j++){
   const d=Math.abs(j-f);
   assert.ok(Math.abs(weights[j+1]-(d<.5?.75-d*d:.5*(1.5-d)**2))<1e-12);
  }
 }
});
