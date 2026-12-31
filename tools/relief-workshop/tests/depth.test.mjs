import test from 'node:test';
import assert from 'node:assert/strict';
import {fourLights,normalize,sampleMap,shellMap,tuneMap} from '../depth.js';
import {depthPNG,packMap,unpackMap,readPhoto} from '../map-io.js';
import {paintLayer} from '../surface.js';

test('16-bit round trip preserves differences smaller than 1/255',async()=>{
  const values=Float32Array.of(0,1/65535,.5,1);
  const blob=await depthPNG(values,2,2,0,1);
  const map=await readPhoto(blob,'Heightmap');
  const copy=unpackMap(packMap(map,'Heightmap'));
  for(let i=0;i<values.length;i++) assert.ok(Math.abs(copy.values[i]-values[i])<.00001);
  const bad=new Uint8Array(await blob.arrayBuffer());
  bad[bad.length-14]^=1;
  await assert.rejects(readPhoto(new Blob([bad]),'Heightmap'),/Damaged/);
  assert.throws(()=>unpackMap({...packMap(map,'Heightmap'),data:'AA=='}),/Incomplete/);
  assert.throws(()=>unpackMap({w:9999999,h:9999999}),/megapixels/);
});

test('height, inversion, alpha and layer order share the same physical range',()=>{
  const grid={nx:2,ny:2,width:10,height:10,margin:0};
  const {mask,tone}=sampleMap({w:2,h:2,values:Float32Array.of(0,1,0,1),
    alpha:Uint8Array.of(255,255,0,255)},grid);
  const options={height:6,smooth:0,contrast:100,shape:'flat',edge:1};
  const z=new Float32Array(9).fill(4);
  paintLayer(z,grid,2,options,mask,tone);
  assert.deepEqual([...z.slice(0,3)],[2,5,8]);
  assert.equal(z[6],4);
  paintLayer(z,grid,2,{...options,invert:true},mask,tone);
  assert.deepEqual([...z.slice(0,3)],[8,5,2]);
  const stamp=new Uint8Array(9); stamp[0]=255;
  paintLayer(z,grid,2,{...options,height:9},stamp);
  assert.equal(z[0],11);
});

test('blur respects masks and contrast clips to the available height',()=>{
  const values=new Float32Array(100),mask=new Uint8Array(100);
  values[34]=1; mask.fill(255);
  const soft=tuneMap(values,mask,{smooth:10,contrast:100},100);
  assert.ok(Math.abs(soft[34]-1/3)<1e-6);
  assert.equal(soft[33],soft[35]);
  mask.fill(0); mask[34]=255;
  assert.equal(tuneMap(values,mask,{smooth:10,contrast:100},100)[34],1);
  assert.equal(tuneMap(values,mask,{smooth:0,contrast:250},100)[34],1);
});

test('four opposed lights recover a dome with a varying surface colour',()=>{
  const w=81,h=65,n=w*h,frames=Array.from({length:4},()=>new Float32Array(n));
  const reference=new Float32Array(n);
  for(let i=0;i<n;i++){
    const x=(i%w-40)/40,y=(Math.floor(i/w)-32)/40;
    const albedo=i%w<35?.32:.48;
    reference[i]=1-x*x-y*y;
    [1-x*.6,1+x*.6,1-y*.6,1+y*.6].forEach((t,k)=>frames[k][i]=(albedo*t)**(1/2.2));
  }
  const found=fourLights(frames,w,h),expected=normalize(reference);
  const mae=found.reduce((sum,v,i)=>sum+Math.abs(v-expected[i]),0)/n;
  assert.ok(mae<.04,String(mae));
  assert.throws(()=>fourLights(frames.fill(frames[0]),w,h),/variation/);
});

test('sample shell has a flat base and smooth heights',()=>{
  const shell=shellMap();
  assert.equal(shell.values[0],0);
  assert.ok(shell.values.includes(1));
  assert.ok(shell.values.every(v=>v>=0&&v<=1));
});
