import {test} from 'node:test';
import assert from 'node:assert/strict';
import {distanceField,makeField,triangles,binarySTL} from '../core.js';
test('closed STL has paired opposite edges, outward faces and correct volume',()=>{
  const nx=3,ny=2,w=12,h=8,z=new Float32Array((nx+1)*(ny+1));z.fill(4);
  const edges=new Map();let volume=0;
  for(const [a,b,c] of triangles(z,nx,ny,w,h)){
    volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
    for(const [u,v] of [[a,b],[b,c],[c,a]]){const x=u.join(','),y=v.join(','),key=[x,y].sort().join('|'),entry=edges.get(key)||{count:0,balance:0};entry.count++;entry.balance+=x<y?1:-1;edges.set(key,entry);}
  }
  for(const e of edges.values()){assert.equal(e.count,2);assert.equal(e.balance,0);}
  assert.ok(Math.abs(volume-w*h*4)<1e-8);
  const stl=binarySTL(z,nx,ny,w,h),count=new DataView(stl).getUint32(80,true);assert.equal(stl.byteLength,84+count*50);assert.equal(count,4*nx*ny+4*nx+4*ny);
});
test('relief composition preserves holes, order, hidden regions and base',()=>{
  const mask=Uint8Array.from([0,0,0,0,1,0,0,0,0]),distance=distanceField(mask,3,3);
  const a={mask,distance,height:5,edge:1,shape:'flat',visible:true};
  let z=makeField([a],2,2,10,10,3);assert.equal(z[4],8);assert.equal(z[0],3);
  z=makeField([a,{...a,height:0}],2,2,10,10,3);assert.equal(z[4],3);
  z=makeField([a,{...a,height:0,visible:false}],2,2,10,10,3);assert.equal(z[4],8);
});
test('edge profiles remain bounded and round rises above a bevel',()=>{
  const mask=new Uint8Array(25);mask.fill(1);const distance=distanceField(mask,5,5),a={mask,distance,height:6,edge:3,visible:true};
  const bevel=makeField([{...a,shape:'bevel'}],4,4,4,4,2),round=makeField([{...a,shape:'round'}],4,4,4,4,2);
  assert.ok(round[12]>bevel[12]);assert.ok([...round].every(x=>x>=2&&x<=8));
});
