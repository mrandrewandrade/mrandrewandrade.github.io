import {test} from 'node:test';
import assert from 'node:assert/strict';
import {distanceField,makeField,triangles,binarySTL,modelGrid} from '../core.js';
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

test('dimensions preserve border, aspect, spacing and exact file size',()=>{
  const settings={width:160,base:4,margin:5,resolution:128};
  const grid=modelGrid(settings,.74);
  assert.equal(grid.height,121);
  assert.equal(grid.nx,128);
  assert.equal(grid.ny,97);
  assert.equal(grid.pitch,1.25);
  const z=new Float32Array((grid.nx+1)*(grid.ny+1)).fill(4);
  assert.equal(binarySTL(z,grid.nx,grid.ny,160,121).byteLength,grid.bytes);
  assert.equal(modelGrid(settings,2).ny,128);
  for (const change of [{width:NaN},{base:0},{margin:80},{resolution:0}])
    assert.throws(()=>modelGrid({...settings,...change},1));
});

test('binary facets of an asymmetric non-flat relief are watertight and right side up',()=>{
  const z=Float32Array.of(8,4,4,4, 5,4,7,4, 4,4,4,6);
  const view=new DataView(binarySTL(z,3,2,30,16));
  const edges=new Map(), corners=new Set();
  let volume=0;
  for(let i=0;i<view.getUint32(80,true);i++) {
    let pos=84+i*50;
    const vector=()=>Array.from({length:3},()=>{pos+=4;return view.getFloat32(pos-4,true);});
    const normal=vector(),a=vector(),b=vector(),c=vector();
    assert.equal(view.getUint16(pos,true),0);
    const cross=(a,b)=>a.map((_,j)=>a[(j+1)%3]*b[(j+2)%3]-a[(j+2)%3]*b[(j+1)%3]);
    const dot=(a,b)=>a.reduce((acc,x,j)=>acc+x*b[j],0);
    const subtract=(a,b)=>a.map((v,j)=>v-b[j]);
    const area=cross(subtract(b,a),subtract(c,a));
    assert.ok(Math.hypot(...area)>0);
    assert.ok(Math.abs(dot(area,normal)/Math.hypot(...area)-1)<1e-6);
    volume+=dot(a,cross(b,c))/6;
    for (const [p,q] of [[a,b],[b,c],[c,a]]) {
      corners.add(p.join());
      const key=[p.join(),q.join()].sort().join('|');
      if (!edges.has(key)) edges.set(key,[]);
      edges.get(key).push(p.join()<q.join()?1:-1);
    }
  }
  for (const pair of edges.values()) assert.deepEqual(pair.sort(),[-1,1]);
  assert.ok(corners.has('0,16,8'));
  assert.ok(corners.has('30,0,6'));
  assert.ok(volume>30*16*4 && volume<30*16*8);
});

test('invalid or incomplete fields cannot be exported as solids',()=>{
  for (const z of [[4,4],[0,4,4,4],[4,4,NaN,4],[4,Infinity,4,4]])
    assert.throws(()=>binarySTL(z,1,1,5,5));
});

import {outlineBounds,compactSTL,paintLayer} from '../surface.js';

test('precision surfaces blend with the lower layer and preserve partial edge coverage',()=>{
  const grid={nx:8,ny:8,width:8,height:8};
  const alpha=new Uint8Array(81).fill(255), z=new Float32Array(81).fill(4);
  for(let y=0;y<=8;y++) {
    alpha[9*y]=0;
    alpha[9*y+1]=192;
  }
  const layer={height:6,shape:'bevel',edge:2};
  paintLayer(z,grid,2,layer,alpha);
  assert.equal(z[36],4);
  assert.ok(z[37]>4 && z[37]<5);
  assert.ok(z[38]>6 && z[38]<7);
  assert.equal(z[40],8);
  const round=new Float32Array(81).fill(4);
  paintLayer(round,grid,2,{...layer,shape:'round'},alpha);
  assert.ok(round[38]>z[38]);
  paintLayer(z,grid,2,{...layer,shape:'flat',height:0},alpha);
  assert.equal(z[36],4);
  assert.equal(z[40],2);
});

test('compact export closes a shaped solid with varying end columns and sparse rows',()=>{
  const nx=12,ny=80,grid={nx,ny,width:36,height:160};
  const mask=new Uint8Array((nx+1)*(ny+1)), z=new Float32Array(mask.length).fill(4);
  for (let x=0;x<=nx;x++) {
    const d=Math.abs(x-6);
    for(let y=d;y<=ny-2*d;y++) {
      const i=y*(nx+1)+x;
      mask[i]=255;
      if (y===16+x || y===55-x) z[i]=9;
    }
  }
  mask[ny*(nx+1)+6]=108;
  const bounds=outlineBounds(mask,nx,ny);
  assert.equal(bounds.last[6],ny);
  for(const outline of [bounds,null]) {
    const view=new DataView(compactSTL(z,grid,outline));
    const count=view.getUint32(80,true);
    assert.equal(view.byteLength,84+50*count);
    assert.ok(count<2*nx*ny);
    const edges=new Set(),vertices=new Set();
    let volume=0;
    for(let i=0;i<count;i++) {
      const vector=k=>[0,1,2].map(j=>view.getFloat32(84+i*50+12*k+4*j,true));
      const [n,a,b,c]=[0,1,2,3].map(vector);
      volume+=(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;
      const cross=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
      if(cross) assert.equal(Math.sign(n[2]),a[2]===0?-1:1);
      assert.ok(Math.abs(Math.hypot(...n)-1)<1e-6);
      for(const [p,q] of [[a,b],[b,c],[c,a]]) {
        vertices.add(p.join());
        const key=p.join()+'|'+q.join();
        assert.ok(!edges.has(key));
        edges.add(key);
      }
    }
    for(const edge of edges) assert.ok(edges.has(edge.split('|').reverse().join('|')));
    assert.equal(vertices.size-count/2,2);
    assert.ok(vertices.has('18,0,0') && vertices.has('18,160,0'));
    assert.ok(volume>16000);
  }
  mask[10*(nx+1)+6]=0;
  assert.throws(()=>outlineBounds(mask,nx,ny),/continuous/);
});

test('precision spacing depends on physical size',()=>{
  const grid=modelGrid({width:508,base:11.5,margin:0,resolution:3200},1.1);
  assert.equal(grid.ny,3200);
  assert.ok(grid.pitch<.175);
});
