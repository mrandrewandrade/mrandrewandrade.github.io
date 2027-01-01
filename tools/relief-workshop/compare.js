// MIT License. Copyright (c) 2026 Andrew Andrade.
// Sampled finishing comparison. Each row contains one tool placement per
// X grid point. No trajectory, machine coordinates or controller output.
export function compareTarget(model,depth) {
  const {field,nx,ny,width,height,bounds}=model;
  if(bounds)throw Error('Choose a rectangular base to compare cutters.');
  if(!(width>0&&height>0&&nx>=1&&ny>=1&&field.length===(nx+1)*(ny+1))||
    !field.every(Number.isFinite))throw Error('Invalid relief grid.');
  const low=field.reduce((a,b)=>Math.min(a,b),Infinity);
  const high=field.reduce((a,b)=>Math.max(a,b),-Infinity);
  if(high-low<.001)throw Error('Show a layer with a height difference.');
  if(!Number.isFinite(depth)||depth<.01||depth>high-low+.00001)
    throw Error('Enter a study depth within the design height range.');
  return {width,height,nx,ny,depth,field:Float64Array.from(field,z=>(z-high)*depth/(high-low))};
}

export async function cutterStudy(target,tool,tick=()=>{}) {
  const {nx,ny,width,height,field,depth}=target;
  const {kind,diameter,step,angle}=tool;
  if(!['flat','ball','v'].includes(kind))throw Error('Select a cutter.');
  if(!Number.isFinite(diameter)||diameter<.1||diameter>100||
     !Number.isFinite(step)||step<.01||step>100)
    throw Error('Use a diameter of 0.1 to 100 mm and stepover of 0.01 to 100 mm.');
  if(kind==='v'&&(!Number.isFinite(angle)||angle<10||angle>150))
    throw Error('Enter an included angle from 10° to 150°.');
  const r=diameter/2,k=kind==='v'?1/Math.tan(angle*Math.PI/360):0;
  if(kind==='v'&&depth>r*k+1e-7)throw Error('V profile is too short. Reduce depth or increase diameter.');
  const reach=kind==='v'?depth/k:r;
  const rise=d=>kind==='v'?d*k:kind==='flat'?0:r-Math.sqrt(Math.max(0,r*r-d*d));
  const n=nx+1,dx=width/nx,dy=height/ny,count=Math.ceil(height/step),spacing=height/count;
  const half=Math.min(nx,Math.floor(reach/dx+1e-9));
  const work=(count+1)*n*(2*half+1)*Math.min(ny+1,Math.ceil(2*reach/dy)+1);
  if(count>4000||work>130000000)throw Error('Too many samples. Increase stepover or reduce surface detail.');
  const finish=new Float64Array(field.length),tips=new Float64Array(n);
  for(let row=0;row<=count;row++) {
    if(row%8===0)await tick();
    const y=height*row/count,Y=y/dy;
    const j0=Math.max(0,Math.ceil((y-reach)/dy-1e-9)),j1=Math.min(ny,Math.floor((y+reach)/dy+1e-9));
    // The surface directly underneath the axis also constrains the tip,
    // even on a narrow tool between adjacent sampled rows.
    const a=Math.min(ny-1,Math.floor(Y)),t=Y-a;
    for(let x=0;x<n;x++)tips[x]=field[a*n+x]*(1-t)+field[(a+1)*n+x]*t;
    const profile=[];
    for(let j=j0;j<=j1;j++)for(let u=-half;u<=half;u++){
      const d=Math.hypot(u*dx,j*dy-y);
      if(d>reach+1e-9)continue;
      const h=rise(d),first=Math.max(0,-u),end=Math.min(n,n-u),index=j*n+u;
      profile.push({first,end,index,h});
      // Highest required tip across every surface point within the cutter.
      for(let i=first;i<end;i++)tips[i]=Math.max(tips[i],field[index+i]-h);
    }
    // Remaining stock is the lower envelope of those same placements.
    for(const {first,end,index,h} of profile)
      for(let i=first;i<end;i++)finish[index+i]=Math.min(finish[index+i],tips[i]+h);
  }
  const extra=finish.map((z,i)=>Math.max(0,z-field[i]));
  let over=0,worst=0;
  for(let i=0;i<field.length;i++){
    if(!Number.isFinite(finish[i])||finish[i]<field[i]-1e-6)throw Error('Sample verification failed.');
    if(extra[i]>.1)over++;
    worst=Math.max(worst,extra[i]);
  }
  return {finish,extra,over:over/field.length,worst,spacing,passes:count+1,
    ridge:spacing>2*reach?depth:Math.min(depth,rise(spacing/2)),gap:spacing>2*reach};
}
