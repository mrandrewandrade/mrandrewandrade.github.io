// MIT License. Copyright (c) 2026 Andrew Andrade.
export function modelGrid({width, margin, base, resolution}, aspect) {
  if (![width,margin,base,aspect].every(Number.isFinite) || width<10 || width>1000 ||
      base<.5 || base>100 || margin<0 || margin>100 || 2*margin>=width ||
      aspect<.1 || aspect>10 || ![128,256,384,640,1600,3200].includes(resolution))
    throw Error('Check dimensions. The border must be less than half the width.');
  const height = (width - 2*margin)*aspect + 2*margin;
  const scale = resolution/Math.max(width,height);
  const nx = Math.round(width*scale), ny = Math.round(height*scale);
  const pitch = Math.max(width/nx,height/ny);
  return {width,height,margin,nx,ny,pitch,bytes:84+50*faceCount(nx,ny)};
}

function faceCount(nx,ny) { return 4*(nx*ny+nx+ny); }

export function distanceField(mask, nx, ny) {
  const d = new Float32Array(mask.length), inf = nx + ny + 10;
  for (let y=0;y<ny;y++) for(let x=0;x<nx;x++) {
    const i=y*nx+x; d[i]=mask[i] ? ((x===0||y===0||x===nx-1||y===ny-1)?1:inf) : 0;
  }
  const q=Math.SQRT2;
  for(let y=0;y<ny;y++) for(let x=0;x<nx;x++) {const i=y*nx+x;if(x)d[i]=Math.min(d[i],d[i-1]+1);if(y){d[i]=Math.min(d[i],d[i-nx]+1);if(x)d[i]=Math.min(d[i],d[i-nx-1]+q);if(x<nx-1)d[i]=Math.min(d[i],d[i-nx+1]+q);}}
  for(let y=ny-1;y>=0;y--) for(let x=nx-1;x>=0;x--) {const i=y*nx+x;if(x<nx-1)d[i]=Math.min(d[i],d[i+1]+1);if(y<ny-1){d[i]=Math.min(d[i],d[i+nx]+1);if(x)d[i]=Math.min(d[i],d[i+nx-1]+q);if(x<nx-1)d[i]=Math.min(d[i],d[i+nx+1]+q);}}
  return d;
}
export function makeField(layers, nx, ny, width, height, base) {
  const z=new Float32Array((nx+1)*(ny+1)); z.fill(base);
  for(const layer of layers) {
    if(!layer.visible) continue;
    const reach=Math.max(.001,layer.edge), pitch=Math.min(width/nx,height/ny);
    for(let y=0;y<=ny;y++) for(let x=0;x<=nx;x++) {
      const k=y*(nx+1)+x;if(!layer.mask[k])continue;
      let t=layer.shape==='flat' ? 1 : Math.min(1,Math.max(0,(layer.distance[k]-.5)*pitch/reach));
      if(layer.shape==='round')t=Math.sqrt(Math.max(0,1-(1-t)*(1-t)));
      z[k]=base+Math.max(0,layer.height)*t;
    }
  }
  return z;
}
export function *triangles(z,nx,ny,width,height) {
  const p=(x,y,b=false)=>[x*width/nx,y*height/ny,b?0:z[(ny-y)*(nx+1)+x]];
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++) {
    yield [p(x,y),p(x+1,y),p(x+1,y+1)];yield [p(x,y),p(x+1,y+1),p(x,y+1)];
    yield [p(x,y,true),p(x+1,y+1,true),p(x+1,y,true)];yield [p(x,y,true),p(x,y+1,true),p(x+1,y+1,true)];
  }
  const side=function*(a,b,c,d){yield[a,b,c];yield[a,c,d];};
  for(let x=0;x<nx;x++) {
    yield*side(p(x,0,true),p(x+1,0,true),p(x+1,0),p(x,0));
    yield*side(p(x,ny,true),p(x,ny),p(x+1,ny),p(x+1,ny,true));
  }
  for(let y=0;y<ny;y++) {
    yield*side(p(0,y,true),p(0,y),p(0,y+1),p(0,y+1,true));
    yield*side(p(nx,y,true),p(nx,y+1,true),p(nx,y+1),p(nx,y));
  }
}
export function normal(t) {
  const [a,b,c]=t,u=b.map((v,i)=>v-a[i]),v=c.map((s,i)=>s-a[i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],len=Math.hypot(...n)||1;
  return n.map(x=>x/len);
}
export function binarySTL(z,nx,ny,width,height) {
  if (![nx,ny].every(n=>Number.isSafeInteger(n)&&n>0) ||
      ![width,height].every(v=>Number.isFinite(v)&&v>0) ||
      z.length!==(nx+1)*(ny+1) || z.some(v=>!Number.isFinite(v)||v<=0))
    throw Error('A closed relief needs a complete grid above a positive base.');
  const count=faceCount(nx,ny),buffer=new ArrayBuffer(84+count*50),d=new DataView(buffer);
  new Uint8Array(buffer,0,80).set(new TextEncoder().encode('Relief Workshop | millimetres | MIT | model only, not machine code'));
  d.setUint32(80,count,true);let offset=84;
  for(const t of triangles(z,nx,ny,width,height)) {
    for(const f of [...normal(t),...t.flat()]) {d.setFloat32(offset,f,true);offset+=4;}
    d.setUint16(offset,0,true);offset+=2;
  }
  return buffer;
}
