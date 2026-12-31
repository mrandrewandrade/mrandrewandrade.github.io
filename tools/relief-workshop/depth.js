// MIT License. Copyright (c) 2026 Andrew Andrade.
// Normalized heights use image coordinates (positive y down), white high.
export function normalize(values) {
  let min=Infinity,max=-Infinity;
  for (const v of values) { min=Math.min(min,v); max=Math.max(max,v); }
  if (!Number.isFinite(max-min)||max-min<1e-7) throw Error('No depth variation detected. Check your photos.');
  return values.map(v=>(v-min)/(max-min));
}

// Opposed lights at 45 degrees cancel the surface colour in each ratio.
// Solve for the height whose differences best match the measured gradients.
// A coarse solution seeds finer grids to avoid long-range drift.
function integrate(gx,gy,w,h) {
  let z=new Float32Array(w*h);
  if (Math.min(w,h)>8) {
    const W=Math.ceil(w/2),H=Math.ceil(h/2);
    function coarse(g) {
      const small=new Float32Array(W*H);
      for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
        const i=2*(y*w+x),r=2*x+1<w?1:0,d=2*y+1<h?w:0;
        small[y*W+x]=(g[i]+g[i+r]+g[i+d]+g[i+d+r])*.5;
      }
      return small;
    }
    const start=integrate(coarse(gx),coarse(gy),W,H);
    for(let i=0;i<z.length;i++) z[i]=start[Math.floor(i/(2*w))*W+Math.floor((i%w)/2)];
  }
  const rhs=new Float32Array(z.length);
  for(let i=0;i<z.length;i++) {
    if(i%w) { const a=(gx[i]+gx[i-1])*.5; rhs[i]+=a; rhs[i-1]-=a; }
    if(i>=w) { const a=(gy[i]+gy[i-w])*.5; rhs[i]+=a; rhs[i-w]-=a; }
  }
  for (let n=0;n<(w*h<5000?90:14);n++) for(let i=0;i<z.length;i++) {
    let sum=rhs[i],count=0;
    if(i%w) {sum+=z[i-1];count++;}
    if(i%w<w-1) {sum+=z[i+1];count++;}
    if(i>=w) {sum+=z[i-w];count++;}
    if(i+w<z.length) {sum+=z[i+w];count++;}
    z[i]+=1.55*(sum/count-z[i]);
  }
  return z;
}
export function fourLights([left,right,top,bottom],w,h) {
  const gradient=(a,b)=>a.map((v,i)=>{
    const x=v**2.2,y=b[i]**2.2;
    return (x-y)/(x+y+.015);
  });
  return normalize(integrate(gradient(left,right),gradient(top,bottom),w,h));
}

export function sampleMap(map,grid) {
  const {width,height,nx,ny,margin}=grid,{w,h,values,alpha}=map;
  const scale=Math.min((width-2*margin)/w,(height-2*margin)/h);
  const tone=new Float32Array((nx+1)*(ny+1)),mask=new Uint8Array(tone.length);
  for (let y=0;y<=ny;y++) {
    const v=(y/ny-.5)*height/(scale*h)+.5;
    if(v< -1e-8 || v>1.00000001) continue;
    const gy=Math.max(0,Math.min(h-1,v*(h-1))),iy=Math.floor(gy),dy=gy-iy;
    for (let x=0;x<=nx;x++) {
      const u=(x/nx-.5)*width/(scale*w)+.5;
      if(u< -1e-8 || u>1.00000001) continue;
      const gx=Math.max(0,Math.min(w-1,u*(w-1))),ix=Math.floor(gx),dx=gx-ix;
      const i=y*(nx+1)+x,a=iy*w+ix,b=a+(ix<w-1?1:0),d=iy<h-1?w:0;
      const mix=t=>(1-dy)*((1-dx)*t[a]+dx*t[b])+dy*((1-dx)*t[a+d]+dx*t[b+d]);
      mask[i]=alpha?Math.round(mix(alpha)):255;
      tone[i]=mix(values);
    }
  }
  return {mask,tone};
}

// Separable box blur with constant work per pixel. Weight by coverage to
// avoid a dark fringe on a transparent edge or the rectangular margin.
export function tuneMap(tone,mask,layer,w) {
  const r=Math.round(layer.smooth*.001*Math.max(w,tone.length/w));
  function blur(src) {
    const tmp=new Float32Array(src.length),dest=new Float32Array(src.length);
    function pass(from,to,n,stride,step) {
      for(let j=0;j<from.length/n;j++){
        const start=j*step;
        let sum=0;
        for(let i=-r;i<n;i++){
          if(i+r<n) sum+=from[start+(i+r)*stride];
          if(i>r) sum-=from[start+(i-r-1)*stride];
          if(i>=0) to[start+i*stride]=sum;
        }
      }
    }
    pass(src,tmp,w,1,w);
    pass(tmp,dest,src.length/w,w,1);
    return dest;
  }
  const result=r?blur(tone.map((v,i)=>v*mask[i])):tone.slice(),coverage=r?blur(mask):null;
  for(let i=0;i<result.length;i++){
    const v=result[i]/(coverage?coverage[i]||1:1);
    const t=Math.max(0,Math.min(1,(v-.5)*layer.contrast/100+.5));
    result[i]=layer.invert?1-t:t;
  }
  return result;
}

export function shellMap() {
  // A fluted scallop with curved growth lines and a rolled lip.
  const w=640,h=540,values=new Float32Array(w*h);
  for(let i=0;i<values.length;i++) {
    const x=(i%w-w/2)/300,y=(h*.88-Math.floor(i/w))/300;
    const a=Math.atan2(x,y),r=Math.hypot(x,y);
    const rib=Math.cos(38*a),rim=1.49-.4*a*a+.025*rib;
    const fade=Math.min(1,Math.max(0,(1.13-Math.abs(a))*8));
    const t=Math.min(1,r/rim);
    if (fade&&r<rim) {
      const dome=Math.sin(t*Math.PI)**.58;
      values[i]=fade*dome*(.76+.16*rib+.023*Math.cos(134*t)+.04*Math.cos(76*a))*(1-.24*a*a);
    }
    if(Math.abs(x)<.36 && y>-.08 && y<.19) {
      const foot=Math.min(1,(.36-Math.abs(x))*26,(y+.08)*25,(.19-y)*15);
      values[i]=Math.max(values[i],foot*(.2+.035*Math.cos(90*y)));
    }
  }
  return {w,h,values:normalize(values)};
}
