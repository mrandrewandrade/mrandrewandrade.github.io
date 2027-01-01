import test from 'node:test';
import assert from 'node:assert/strict';
import {compareTarget,cutterStudy} from '../compare.js';
const field=new Float32Array(21*21);
field[10*21+10]=1;
const model={nx:20,ny:20,width:10,height:10,field};
const flat={kind:'flat',step:.5,diameter:3.175};
const target=compareTarget(model,1);

test('Equal tools give equal finishes, and a flat end cannot enter a narrow valley',async()=>{
  const valley=field.map(x=>1-x);
  const goal=compareTarget({...model,field:valley},1);
  const a=await cutterStudy(goal,flat),b=await cutterStudy(goal,{...flat,kind:'ball'});
  const v=await cutterStudy(goal,{...flat,kind:'v',angle:60});
  const i=220;
  assert.equal(a.finish[i],0);
  assert.ok(b.finish[i]<a.finish[i]&&b.finish[i]>v.finish[i]);
  assert.deepEqual(b,await cutterStudy(goal,{...flat,kind:'ball'}));
});
test('Sampled stock stays above the target and spacing controls theoretical ridges',async()=>{
  for(const kind of ['ball','flat','v']){
    const r=await cutterStudy(target,{...flat,kind,angle:60});
    assert.equal(r.passes,21);
    assert.ok(r.finish.every((v,i)=>v>=target.field[i]-1e-8&&v<=0));
    if(kind==='v')assert.ok(Math.abs(r.ridge-.25*Math.sqrt(3))<1e-6);
    if(kind==='ball')assert.ok(Math.abs(r.ridge-(1.5875-Math.sqrt(1.5875**2-.25**2)))<1e-6);
    if(kind==='flat')assert.equal(r.ridge,0);
  }
  assert.ok((await cutterStudy(target,{...flat,step:4})).gap);
  assert.equal(field[220],1);
});
test('Bad geometry and oversized comparisons stop without results',async()=>{
  assert.throws(()=>compareTarget(model,1.1),/depth/);
  assert.throws(()=>compareTarget({...model,bounds:{}},1),/rectangular/);
  await assert.rejects(cutterStudy(target,{...flat,kind:'v',diameter:.7,angle:90}),/short/);
  await assert.rejects(cutterStudy(target,{...flat,step:NaN}),/stepover/);
  await assert.rejects(cutterStudy({...target,height:200}, {...flat,step:.01}),/many/);
  await assert.rejects(cutterStudy(target,flat,()=>{throw Error('cancel');}),/cancel/);
});
