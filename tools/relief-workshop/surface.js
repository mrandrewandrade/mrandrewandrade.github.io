// MIT License. Copyright (c) 2026 Andrew Andrade.
import {tuneMap} from './depth.js';
// Locate the boundary between sample centres using coverage and the local normal.
// Propagate the nearest point, rather than counting orthogonal and diagonal steps.
export function edgeDistances(alpha, w, h, limit) {
  const dx=new Float32Array(alpha.length), dy=new Float32Array(alpha.length);
  const dist=new Float32Array(alpha.length).fill((limit+2)**2);
  const at=(x,y)=>x<0||x>=w||y<0||y>=h ? 0 : alpha[y*w+x]/255;
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i=y*w+x;
    if (!alpha[i]) continue;
    const l=at(x-1,y), r=at(x+1,y), u=at(x,y-1), d=at(x,y+1);
    if (alpha[i]===255 && l+r+u+d===4) continue;
    const gx=r-l, gy=d-u, len=Math.hypot(gx,gy);
    const nx=len?gx/len:1, ny=len?gy/len:0;
    // Partial pixels locate an edge within the pixel. Full pixels next to
    // partial ones use their neighbour's projected point on the next pass.
    if (alpha[i]===255 && l*r*u*d>0) continue;
    const a=Math.max(Math.abs(nx),Math.abs(ny)), b=Math.min(Math.abs(nx),Math.abs(ny));
    const c=alpha[i]/255, f=Math.min(c,1-c);
    const offset=(c<.5?-1:1)*(f*a<b/2 ? (a+b)/2-Math.sqrt(2*a*b*f) : (.5-f)*a);
    dx[i]=offset*nx;
    dy[i]=offset*ny;
    dist[i]=offset*offset;
  }
  function test(i,j,x,y) {
    if (dist[j]>=dist[i]) return;
    const a=dx[j]+x,b=dy[j]+y,s=a*a+b*b;
    if (s<dist[i]) { dist[i]=s; dx[i]=a; dy[i]=b; }
  }
  for (const step of [1,-1]) {
    for (let y=step===1?0:h-1;y>=0&&y<h;y+=step) {
      for (let x=step===1?0:w-1;x>=0&&x<w;x+=step) {
        const i=y*w+x;
        if (alpha[i]<128) continue;
        if (x-step>=0&&x-step<w) test(i,i-step,step,0);
        if (y-step<0||y-step>=h) continue;
        const j=i-step*w;
        test(i,j,0,step);
        if (x) test(i,j-1,1,step);
        if (x<w-1) test(i,j+1,-1,step);
      }
    }
  }
  return dist;
}

export function paintLayer(z,grid,base,layer,alpha,tone) {
  const {nx,ny,width,height}=grid, pitch=Math.min(width/nx,height/ny);
  const map=tone?tuneMap(tone,alpha,layer,nx+1):null;
  const reach=layer.edge/pitch, target=base+layer.height;
  const distances=layer.shape==='flat'?null:edgeDistances(alpha,nx+1,ny+1,reach);
  for (let i=0;i<z.length;i++) {
    if (!alpha[i]) continue;
    let t=alpha[i]/255;
    if (distances) {
      const d=Math.sqrt(distances[i])*(alpha[i]<128?-1:1);
      // Integrate the transition over one sample to soften narrow ridges.
      const a=Math.max(0,Math.min(reach,d-.5)), b=Math.max(0,Math.min(reach,d+.5));
      t=(b*b-a*a)/(2*reach)+Math.max(0,Math.min(1,d+.5-reach));
      if (layer.shape==='round') t=Math.sqrt(Math.max(0,t*(2-t)));
    }
    const level=map?base+layer.height*map[i]:target;
    z[i]+=(level-z[i])*t;
  }
  return map;
}

// A solid outline must be a single interval on each column. No hidden bridges
// across holes, islands or inward notches. Coordinates are in grid units.
export function outlineBounds(alpha,nx,ny) {
  const stride=nx+1, first=new Float64Array(stride),last=new Float64Array(stride);
  const error=()=>Error('Use a solid bottom layer spanning the canvas. Each vertical slice must cross one continuous area.');
  let min=ny,max=0;
  for (let x=0;x<=nx;x++) {
    let a=-1,b=-1;
    for (let y=0;y<=ny;y++) {
      if (alpha[y*stride+x]<128) continue;
      if (a<0) a=y;
      else if (b!==y-1) throw error();
      b=y;
    }
    if (a<0) throw error();
    const edge=(y,step)=>{
      if (y+step<0||y+step>ny) return y;
      const i=y*stride+x;
      return y+step*(alpha[i]-127.5)/(alpha[i]-alpha[i+step*stride]);
    };
    first[x]=edge(a,-1);
    last[x]=edge(b,1);
    if (last[x]-first[x]<.01) throw error();
    min=Math.min(min,first[x]);
    max=Math.max(max,last[x]);
    if (x && Math.min(last[x-1],last[x])<=Math.max(first[x-1],first[x])) throw error();
  }
  if (min>.51 || max<ny-.51) throw error();
  // A sharp tip may cover less than half the last pixel. Snap only the
  // extrema to the canvas, preserving the requested overall dimensions.
  for (let x=0;x<=nx;x++) {
    if (first[x]===min) first[x]=0;
    if (last[x]===max) last[x]=ny;
  }
  return {first,last};
}

// Retain fine detail around edges, collapsing only rows whose neighbourhood
// is level. Consecutive strips share every vertex along their common seam.
export function compactSTL(z,grid,bounds) {
  const {nx,ny,width,height}=grid,w=nx+1;
  if (z.length!==w*(ny+1)||z.some(v=>!Number.isFinite(v)||v<=0))
    throw Error('Invalid relief surface.');
  const keep=new Uint8Array(z.length);
  for (let y=0;y<ny;y++) for (let x=0;x<=nx;x++) {
    const i=y*w+x;
    if (z[i]===z[i+w]) continue;
    for (let j=Math.max(0,x-1);j<=Math.min(nx,x+1);j++) {
      keep[y*w+j]=1;
      keep[(y+1)*w+j]=1;
    }
  }
  const columns=[];
  let count=0;
  for (let x=0;x<=nx;x++) {
    const lo=bounds?bounds.first[x]:0, hi=bounds?bounds.last[x]:ny;
    const rows=[lo];
    for (let y=Math.floor(lo)+1;y<hi;y++)
      if (y-lo>.002 && hi-y>.002 && (keep[y*w+x] || y%32===0)) rows.push(y);
    rows.push(hi);
    const col=new Float32Array(rows.length*3);
    for (let j=0;j<rows.length;j++) {
      const y=rows[j];
      col[3*j]=x*width/nx;
      col[3*j+1]=(ny-y)*height/ny;
      col[3*j+2]=z[Math.round(y)*w+x];
    }
    columns.push(col);
    if (x) count+=rows.length+columns[x-1].length/3-2+6;
    if (x===0 || x===nx) count+=rows.length;
    if (count>6000000) throw Error('Over six million triangles. Choose a lower detail level.');
  }
  const buffer=new ArrayBuffer(84+count*50), data=new DataView(buffer);
  new Uint8Array(buffer,0,80).set(new TextEncoder().encode('LayerCarve by TechEdu Commons | millimetres | model only'));
  data.setUint32(80,count,true);
  let pos=84;
  function write(a,b,c) {
    data.setFloat32(pos,a,true);
    data.setFloat32(pos+4,b,true);
    data.setFloat32(pos+8,c,true);
    pos+=12;
  }
  function facet(a,i,b,j,c,k) {
    const ux=b[j]-a[i],uy=b[j+1]-a[i+1],uz=b[j+2]-a[i+2];
    const vx=c[k]-a[i],vy=c[k+1]-a[i+1],vz=c[k+2]-a[i+2];
    const X=uy*vz-uz*vy,Y=uz*vx-ux*vz,Z=ux*vy-uy*vx;
    const n=Math.sqrt(X*X+Y*Y+Z*Z);
    if (!(n>0)) throw Error('Collapsed face. Check the outline and model dimensions.');
    write(X/n,Y/n,Z/n);
    write(a[i],a[i+1],a[i+2]);
    write(b[j],b[j+1],b[j+2]);
    write(c[k],c[k+1],c[k+2]);
    pos+=2;
  }
  const floor=col=>[col[0],col[1],0,col[0],col[col.length-2],0];
  for (let x=0;x<nx;x++) {
    const a=columns[x],b=columns[x+1],p=floor(a),q=floor(b);
    const end=a.length-3,stop=b.length-3;
    let i=0,j=0;
    while (i<end || j<stop) {
      if (j===stop || (i<end && a[i+4]>=b[j+4])) {
        facet(a,i,a,i+3,b,j);
        i+=3;
      } else {
        facet(a,i,b,j+3,b,j);
        j+=3;
      }
    }
    facet(p,0,q,0,p,3);
    facet(p,3,q,0,q,3);
    facet(a,0,b,0,q,0);
    facet(a,0,q,0,p,0);
    facet(a,end,p,3,q,3);
    facet(a,end,q,3,b,stop);
  }
  for (const x of [0,nx]) {
    const a=columns[x],p=floor(a),end=a.length-3;
    for (let i=0;i<end;i+=3) {
      if (x===0) facet(a,i+3,a,i,p,0);
      else facet(a,i,a,i+3,p,0);
    }
    if (x===0) facet(a,end,p,0,p,3);
    else facet(a,end,p,3,p,0);
  }
  if (pos!==buffer.byteLength) throw Error('Unexpected surface size.');
  return buffer;
}
