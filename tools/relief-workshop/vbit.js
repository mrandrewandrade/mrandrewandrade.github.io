// MIT License. Copyright (c) 2026 Andrew Andrade.
// Model-space cutter study only. All distances are millimetres.
// At radius d a V cutter rises k*max(0,d-flatRadius) above its tip.
// For a line segment, find the maximum of height minus that rise. The
// optimum is at an endpoint, a stationary point or a flat-tip boundary.
function edgePeak(x,y,z,u,v,dz,k,f) {
  const length=Math.sqrt(u*u+v*v);
  if(!length) return Math.max(z,z+dz)-k*Math.max(0,Math.sqrt(x*x+y*y)-f);
  const along=-(x*u+y*v)/length,across=Math.abs(x*v-y*u)/length;
  const slope=dz/length;
  let at;
  if(Math.abs(slope)>=k) at=slope>0?length:0;
  else {
    const tangent=across*Math.abs(slope)/Math.sqrt(k*k-slope*slope);
    const rim=Math.sqrt(Math.max(0,f*f-across*across));
    at=along+(slope>=0?1:-1)*Math.max(rim,tangent);
    at=Math.max(0,Math.min(length,at));
  }
  return z+slope*at-k*Math.max(0,Math.sqrt((at-along)**2+across*across)-f);
}

// A linear face can peak inside its projection at the tip or on the
// uphill side of the flat. Other maxima are covered by its edges.
export function vContact({width,height,nx,ny},z,k,f,reach) {
  const dx=width/nx,dy=height/ny,n=nx+1;
  function face(x,y,a,gx,gy,sign) {
    const norm=Math.sqrt(gx*gx+gy*gy);
    const factor=norm?f/norm:0;
    const u=(gx*factor-x)*sign,v=(gy*factor-y)*sign;
    return u>=0&&v>=0&&u/dx+v/dy<=1 ? a+sign*(gx*u+gy*v) : -Infinity;
  }
  function point(x,y) {
    const X=x/dx,Y=y/dy,i=Math.min(nx-1,Math.floor(X)),j=Math.min(ny-1,Math.floor(Y));
    const u=X-i,v=Y-j,t=j*n+i;
    let best=u+v<=1?z[t]*(1-u-v)+z[t+1]*u+z[t+n]*v:
      z[t+n+1]*(u+v-1)+z[t+1]*(1-v)+z[t+n]*(1-u);
    const first=Math.max(0,Math.floor((x-reach)/dx)),last=Math.min(nx-1,Math.floor((x+reach)/dx));
    const bottom=Math.min(ny-1,Math.floor((y+reach)/dy));
    for(let b=Math.max(0,Math.floor((y-reach)/dy));b<=bottom;b++) {
      for(let a=first;a<=last;a++) {
        const h=b*n+a,A=z[h],B=z[h+1],C=z[h+n],D=z[h+n+1];
        if(Math.max(A,B,C,D)<=best)continue;
        const p=a*dx-x,q=b*dy-y;
        best=Math.max(best,
          face(p,q,A,(B-A)/dx,(C-A)/dy,1),
          face(p+dx,q+dy,D,(D-C)/dx,(D-B)/dy,-1),
          edgePeak(p,q,A,dx,0,B-A,k,f),edgePeak(p,q,A,0,dy,C-A,k,f),
          edgePeak(p+dx,q,B,-dx,dy,C-B,k,f),
          edgePeak(p+dx,q,B,0,dy,D-B,k,f),edgePeak(p,q+dy,C,dx,0,D-C,k,f));
      }
    }
    return best;
  }

  // With the cutter moving from x0 to x1, translate a surface point and
  // the tool together in X. Their relative height is linear until either
  // a move endpoint or a triangle edge. Endpoints were checked by point().
  // Each moving vertex traces a line in tool coordinates. Each nonhorizontal
  // edge sweeps a parallelogram whose interior maximum can be on the flat.
  function lift(x0,x1,y,z0,z1) {
    const length=x1-x0,s=(z1-z0)/length,minZ=Math.min(z0,z1);
    let excess=0;
    function side(x,q,A,B,run) {
      if(Math.max(A,B)<=minZ+excess)return;
      const g=(B-A-s*run)/dy;
      const norm=Math.sqrt(s*s+g*g),factor=norm?f/norm:0;
      const t=(g*factor-q)/dy;
      if(t<0||t>1)return;
      const at=x+run*t-s*factor;
      if(at>=0&&at<=length)excess=Math.max(excess,A+(B-A)*t-z0-s*at);
    }
    const first=Math.max(0,Math.floor((x0-reach)/dx)),last=Math.min(nx,Math.ceil((x1+reach)/dx));
    const bottom=Math.min(ny,Math.ceil((y+reach)/dy));
    for(let b=Math.max(0,Math.floor((y-reach)/dy));b<=bottom;b++) {
      const q=b*dy-y;
      for(let a=first;a<=last;a++) {
        const h=b*n+a,x=a*dx-x0;
        if(z[h]>minZ+excess)
          excess=Math.max(excess,edgePeak(x,q,z[h]-z0,-length,0,z0-z1,k,f));
        if(b<bottom) {
          side(x,q,z[h],z[h+n],0);
          if(a>first)side(x,q,z[h],z[h+n-1],-dx);
        }
      }
    }
    return excess;
  }
  return {point,lift};
}

export function readVBit(o) {
  if(!o||!['diameter','angle','flat','step','depth'].every(key=>Number.isFinite(o[key]))) return;
  const {diameter,angle,flat,step,depth}=o;
  if(diameter<.1||diameter>100||angle<10||angle>150||flat<0||flat>=diameter||
     step<.01||step>100||depth<.01||depth>100)return;
  return {diameter,angle,flat,step,depth};
}

export async function vPreview(model,settings,progress=()=>{}) {
  if(!readVBit(settings))throw Error('Check the tool dimensions and spacing. The tip must be narrower than the cutter.');
  const {width,height,nx,ny,field,bounds}=model;
  if(bounds)throw Error('Choose a rectangular base to preview the V-bit.');
  if(![width,height].every(x=>x>0&&Number.isFinite(x))||![nx,ny].every(x=>Number.isInteger(x)&&x>0)||
     field.length!==(nx+1)*(ny+1)||!field.every(Number.isFinite))throw Error('Invalid height grid.');
  const {diameter,angle,flat,step,depth}=settings;
  const k=1/Math.tan(angle*Math.PI/360),f=flat/2,reach=f+depth/k;
  if(reach>diameter/2+1e-10)
    throw Error('Depth exceeds the V profile. Reduce depth below '+((diameter-flat)*k/2).toFixed(3)+' mm or change the tool.');
  const low=field.reduce((a,b)=>Math.min(a,b),Infinity),high=field.reduce((a,b)=>Math.max(a,b),-Infinity);
  if(high-low<1e-7)throw Error('Show a relief with a height difference.');
  if(depth>high-low+.00001)throw Error('Keep the preview depth within the height range of this design.');
  const dx=width/nx,dy=height/ny,N=Math.max(1,Math.ceil(height/step)),spacing=height/N;
  const cost=(N+1)*(nx+1)*(2*Math.ceil(reach/dx)+3)*(2*Math.ceil(reach/dy)+3);
  if(cost>90000000||N>3000)throw Error('Study too large. Try a shallower relief, wider stepover or lower surface detail.');
  const target=Float64Array.from(field,z=>(z-high)*depth/(high-low));
  const finish=new Float64Array(field.length);
  const {point,lift}=vContact(model,target,k,f,reach);
  const rows=[];
  let count=0,largestLift=0;
  for(let j=0;j<=N;j++) {
    if(j%8===0)await progress(j/N);
    const y=j*height/N,points=[],moves=[];
    // Subdivide where a linear move between compensated samples would
    // dip into the model. Lift both ends by the remaining maximum error.
    function append(a,b,iteration=0) {
      const adjust=lift(a.x,b.x,y,a.z,b.z);
      if(adjust>.01&&iteration<10) {
        const x=(a.x+b.x)/2,m={x,z:point(x,y),add:0};
        append(a,m,iteration+1);
        append(m,b,iteration+1);
      } else {
        if(++count>1500000)throw Error('Too many samples. Increase stepover or reduce detail.');
        largestLift=Math.max(largestLift,adjust);
        a.add=Math.max(a.add,adjust);
        b.add=Math.max(b.add,adjust);
        points.push(b);
      }
    }
    points.push({x:0,z:point(0,y),add:0});
    for(let i=1;i<=nx;i++) {
      const x=i*width/nx;
      append(points.at(-1),{x,z:point(x,y),add:0});
    }
    // Inverse check: sweep the cutter over the grid, starting at stock top.
    for(let i=0;i<points.length;i++) {
      const p=points[i],z=p.z+p.add;
      moves.push([p.x,z]);
      if(!i)continue;
      const [x0,z0]=moves[i-1],len=p.x-x0;
      const left=Math.max(0,Math.ceil((x0-reach)/dx)),right=Math.min(nx,Math.floor((p.x+reach)/dx));
      const bottom=Math.min(ny,Math.floor((y+reach)/dy));
      for(let b=Math.max(0,Math.ceil((y-reach)/dy));b<=bottom;b++)for(let a=left;a<=right;a++) {
        const index=b*(nx+1)+a;
        finish[index]=Math.min(finish[index],-edgePeak(x0-a*dx,y-b*dy,-z0,len,0,z0-z,k,f));
      }
    }
    rows.push({y,moves});
  }
  const extra=finish.map((v,i)=>v-target[i]);
  let max=0,over=0;
  for(const e of extra) {
    if(!Number.isFinite(e)||e<-.000001)throw Error('Surface verification failed. No path was exported.');
    if(e>.1)over++;
    max=Math.max(max,e);
  }
  // Even when rows coincide exactly with grid lines, unsampled ridges
  // can remain halfway between passes across a constant-depth floor.
  const ridge=Math.min(depth,k*Math.max(0,spacing/2-f));
  return {target,finish,extra,rows,spacing,groove:2*reach,ridge,max,over:over/field.length,largestLift,count};
}
