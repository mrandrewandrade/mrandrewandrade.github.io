import test from 'node:test';
import assert from 'node:assert/strict';
import {artworkInk,flatLitho,readLitho} from '../lithophane.js';
import {drillCentres,makePattern} from '../patterns.js';
const options={min:1,max:3,cell:0,step:0,invert:false,alpha:false};
test('Single-size drilling changes density with constant radius and bounded margins',()=>{
  const opts={mode:'dots',fixed:true,inset:1,pitch:1,maxDot:.7};
  const sample=v=>makePattern({width:32,height:32,nx:1,ny:1,field:[v,v,v,v],top:1},0,opts).marks;
  const grey=sample(.5);
  assert.ok(sample(.25).length<grey.length&&sample(.75).length>grey.length);
  assert.ok(grey.every(([x,y,r])=>r===.35&&x>=1.35&&x<=30.65&&y>=1.35&&y<=30.65));
  assert.throws(()=>sample(0),/No marks/);
});
const model={width:10,height:10,nx:1,ny:1,ink:[0,.32,.5,1]};
test('Black is thick and white is thin, with optional inversion and print rounding',()=>{
  assert.deepEqual([...flatLitho(model,{...options,step:.5}).field],[1,1.5,2,3]);
  assert.deepEqual([...flatLitho(model,{...options,step:.5,invert:true}).field],[3,2.5,2,1]);
  assert.equal(readLitho({...options,max:1}),undefined);
  assert.throws(()=>flatLitho({...model,bounds:{}},options),/rectangular/);
  assert.throws(()=>flatLitho(model,{...options,cell:50}),/smaller/);
});
test('Averaging reduces samples and keeps the physical size',()=>{
  const r=flatLitho({...model,nx:3,ink:[0,1,1,1,0,0,1,0]},{...options,cell:10});
  assert.deepEqual([r.nx,r.ny,r.width,r.height],[1,1,10,10]);
  assert.deepEqual([...r.field],[2,3,1,2]);
});
test('Visible artwork composites on white and respects photo alpha',()=>{
  const black={rgb:[0,0,0],mask:[255,255,255,0],visible:true};
  const white={rgb:[255,255,255],mask:[255,0,255,0],visible:true};
  assert.deepEqual([...artworkInk([black,white],4)].map(Math.round),[0,1,0,0]);
  const photo={visible:true,mask:[0,127,254,255],tone:[0,1,1,1]};
  assert.deepEqual([...artworkInk([photo],4,true)],[0,.5,1,0]);
  assert.deepEqual([...artworkInk([{...black,visible:false}],4)],[0,0,0,0]);
});
test('Drill table matches DXF orientation and converts radii to diameters',()=>{
  const csv=drillCentres({mode:'dots',height:10,marks:[[1,2,.35],[4,7,.25]]});
  assert.deepEqual(csv.trim().split('\r\n').slice(1),['1,8,0.7','4,3,0.5']);
  assert.throws(()=>drillCentres({mode:'hatch'}),/halftone/);
});
