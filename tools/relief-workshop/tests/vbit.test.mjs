import test from 'node:test';
import assert from 'node:assert/strict';
import {vPreview,readVBit,vContact} from '../vbit.js';

const grid={nx:2,ny:2,width:2,height:2,field:new Float32Array([0,0,0,0,1,0,0,0,0])};
const tool={diameter:6.35,flat:0,angle:60,step:.2,depth:1};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' versus '+y);
test('Conical and flat tips touch a sloping face and respect the rim',()=>{
  const surface=[0,.5,1,0,.5,1,0,.5,1];
  for(const f of [0,.2]) {
    const {point}=vContact(grid,surface,1.7,f,1);
    near(point(.3,.4),(.3+f)*.5);
    near(point(1.35,.8),(1.35+f)*.5);
    near(point(2,2),1);
  }
});
test('Preview scales relief independently, with a finite groove and closed row ends',async()=>{
  const original=grid.field.slice();
  const r=await vPreview(grid,{...tool,depth:.5,step:.31});
  near(r.groove,1/Math.sqrt(3));
  near(r.spacing,2/7);
  near(r.ridge,Math.sqrt(3)/7);
  assert.equal(r.rows.length,8);
  near(r.target[0],-.5);
  near(r.target[4],0);
  assert.ok(r.extra.every(x=>x>=-1e-7));
  for(const row of r.rows) {
    near(row.moves[0][0],0);
    near(row.moves.at(-1)[0],2);
  }
  assert.deepEqual(grid.field,original);
});
test('A wider flat increases groove width and preserves narrow high points',async()=>{
  const r=await vPreview(grid,{...tool,flat:.4,step:.13});
  near(r.groove,.4+2/Math.sqrt(3));
  near(r.ridge,0);
  near(r.finish[4],0);
  assert.ok(r.max>0);
});
test('Swept segments clear independently sampled triangle interiors',async()=>{
  const m={...grid,field:[0,.3,1,.2,0,.3,1,.5,0]};
  for(const flat of [0,.3]){
    const r=await vPreview(m,{...tool,flat,step:.4,angle:90});
    for(const {y,moves} of r.rows)for(let i=1;i<moves.length;i++){
      const [x0,z0]=moves[i-1],[x1,z1]=moves[i];
      for(let p=0;p<=10;p++)for(let a=0;a<40;a++)for(let b=0;b<40;b++){
        const X=a/20,Y=b/20,u=X%1,v=Y%1,t=Math.floor(Y)*3+Math.floor(X),h=m.field;
        const z=u+v<=1?h[t]*(1-u-v)+h[t+1]*u+h[t+3]*v:
          h[t+4]*(u+v-1)+h[t+3]*(1-u)+h[t+1]*(1-v);
        const rise=Math.max(0,Math.hypot(X-x0-(x1-x0)*p/10,Y-y)-flat/2);
        assert.ok(z-1<=z0+(z1-z0)*p/10+rise+1e-7);
      }
    }
  }
});
test('Invalid tools, flat and shaped models, large studies and cancellation',async()=>{
  assert.equal(readVBit({...tool,angle:NaN}),undefined);
  await assert.rejects(vPreview(grid,{...tool,flat:7}),/narrower/);
  await assert.rejects(vPreview(grid,{...tool,diameter:.8}),/profile/);
  await assert.rejects(vPreview(grid,{...tool,depth:1.1}),/height range/);
  await assert.rejects(vPreview({...grid,bounds:{}},tool),/rectangular/);
  await assert.rejects(vPreview({...grid,height:900},tool),/too large/);
  await assert.rejects(vPreview({...grid,field:Array(9).fill(2)},tool),/difference/);
  await assert.rejects(vPreview(grid,tool,()=>{throw Error('stop');}),/stop/);
});
