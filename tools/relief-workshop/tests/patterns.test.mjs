import test from 'node:test';
import assert from 'node:assert/strict';
import {makePattern,patternSVG,patternDXF} from '../patterns.js';

const model={width:40,height:24,nx:80,ny:48,top:5,field:new Float32Array(81*49).fill(5)};
const options={mode:'dots',inset:2,pitch:2,minDot:.5,maxDot:1.75,angle:35,rays:48,opening:12};
const create=(mode,extra={})=>makePattern(model,4,{...options,mode,...extra});
test('halftone area follows relief height and inversion swaps light and dark',()=>{
  const ramp=Float32Array.from(model.field,(_,i)=>4+(i%81)/80);
  const a=makePattern({...model,field:ramp},4,options);
  const b=makePattern({...model,field:ramp},4,{...options,invert:true});
  assert.ok(a.marks[0][2]<a.marks[1][2]);
  assert.equal(a.marks.length,b.marks.length);
  for(let i=0;i<a.marks.length;i++)
    assert.ok(Math.abs(a.marks[i][2]**2+b.marks[i][2]**2-(.5**2+1.75**2)/4)<1e-6);
});
test('all marks remain inside the margin for each method',()=>{
  for(const mode of ['dots','hatch','cross','burst','test']) for(const angle of [0,12,45,90,180,270,359]){
    const {marks}=create(mode,{pitch:mode==='test' ? .5 : 2,angle});
    const inside=(x,y)=>x>=1.99999&&x<=38.00001&&y>=1.99999&&y<=22.00001;
    for(const [x,y,a,b] of marks)
      assert.ok(b===undefined?inside(x-a,y-a)&&inside(x+a,y+a):inside(x,y)&&inside(a,b));
  }
});
test('starburst keeps the centre clear and crosshatching uses both directions',()=>{
  const rays=create('burst').marks;
  assert.equal(rays.length,48);
  for(const [x,y,X,Y] of rays) {
    assert.ok(Math.abs(Math.hypot(x-20,y-12)-6)<1e-6);
    assert.ok(Math.abs(Math.hypot(X-20,Y-12)-10)<1e-6);
  }
  const lines=create('cross',{angle:0}).marks;
  assert.ok(lines.some(([x,y,a,b])=>x===a&&y!==b));
  assert.ok(lines.some(([x,y,a,b])=>x!==a&&y===b));
});
test('DXF uses millimetres, mirrors Y once and contains only intended entities',()=>{
  const art={width:20,height:15,marks:[[3,4,1],[1,2,3,6]]};
  const dxf=patternDXF(art).replaceAll('\r','');
  assert.ok(dxf.includes('$INSUNITS\n70\n4\n'));
  assert.ok(dxf.includes('10\n3\n20\n11\n30\n0\n40\n1\n'));
  assert.ok(dxf.includes('10\n1\n20\n13\n30\n0\n11\n3\n21\n9\n'));
  assert.equal(dxf.match(/\n(?:CIRCLE|LINE)\n/g).length,2);
  const svg=patternSVG(art);
  assert.match(svg,/width="20mm" height="15mm"/);
  assert.match(svg,/<circle cx="3" cy="4" r="1"/);
  assert.match(svg,/<line x1="1" y1="2" x2="3" y2="6"/);
});
test('invalid, empty or oversized exports stop with useful feedback',()=>{
  assert.throws(()=>create('dots',{maxDot:2}),/diameter/);
  assert.throws(()=>create('dots',{pitch:0}),/spacing/);
  assert.throws(()=>create('burst',{opening:100}),/centre/);
  assert.throws(()=>create('dots',{invert:true}),/No marks/);
  assert.throws(()=>create('dots',{pitch:.06,minDot:.02,maxDot:.04}),/dense/);
  assert.throws(()=>makePattern({...model,bounds:{}},4,options),/rectangular/);
});
