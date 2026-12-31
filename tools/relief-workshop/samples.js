// MIT License. Copyright (c) 2026 Andrew Andrade.
// Small material studies based on the current preview. The actual output
// settings and full-resolution geometry belong to the individual tools.
const sampleMethods=[
  ['relief','Relief STL','Download the 3D relief as STL'],
  ['litho','Lithophane','Preview a backlit lithophane'],
  ['cam','V-bit preview','Open the V-bit CAM preview'],
  ['map','Heightmap PNG','Download a 16-bit heightmap PNG'],
  ['hatch','Drag hatch','Diamond drag engraving with parallel hatching'],
  ['cross','Crosshatch','Diamond drag engraving with crossed lines'],
  ['dots','Drill dots','Preview drilled halftone dots'],
  ['burst','Starburst','Preview radial engraving lines'],
  ['test','Spacing test','Compare four line spacings']
];
const sampleH=144;

export function makeSamples(parent,choose,patternsOnly=false) {
  return sampleMethods.slice(patternsOnly?4:0).map(([id,label,description])=>{
    const b=document.createElement('button'),image=document.createElement('canvas');
    b.type='button';
    b.dataset.output=id;
    b.title=description;
    b.setAttribute('aria-label',label+' · '+description);
    b.onclick=()=>choose(id);
    b.disabled=!patternsOnly;
    if(id!=='relief'&&id!=='map'&&!patternsOnly)b.setAttribute('aria-haspopup','dialog');
    image.width=288;
    image.height=sampleH;
    image.setAttribute('aria-hidden','true');
    const caption=document.createElement('span');
    caption.textContent=label;
    b.append(image,caption);
    parent.append(b);
    return b;
  });
}

function lineSample(ctx,kind) {
  const w=ctx.canvas.width,h=sampleH;
  const burst=kind==='burst';
  const ground=ctx.createLinearGradient(0,0,w,h);
  ground.addColorStop(0,burst?'#522915':'#243148');
  ground.addColorStop(.42,burst?'#c07b45':'#4c6173');
  ground.addColorStop(1,burst?'#6f371d':'#17273c');
  ctx.fillStyle=ground;
  ctx.fillRect(0,0,w,h);
  ctx.beginPath();
  if(burst) {
    for(let i=0;i<96;i++){
      const angle=2*Math.PI*i/96,x=Math.cos(angle),y=Math.sin(angle);
      ctx.moveTo(w/2+29*x,h/2+29*y);
      ctx.lineTo(w/2+w*x,h/2+w*y);
    }
  } else {
    for(let p=0;p<4;p++)for(let x=15+70*p;x<70+p*70;x+=[5,8,12,18][p]){
      ctx.moveTo(x*w/300,24);
      ctx.lineTo(x*w/300,120);
    }
  }
  ctx.lineWidth=3;
  ctx.strokeStyle=burst?'#693416':'#172533';
  ctx.stroke();
  ctx.translate(1,-1);
  ctx.lineWidth=2;
  ctx.strokeStyle=burst?'#ffe1a9':'#dceef2';
  ctx.stroke();
  ctx.resetTransform();
}

// Cards in a row share one resampling of the design. Refit after resizing
// so that a long banner or a tall logo remains visible in every button.
export function renderSamples(buttons,model) {
  if(!model)return;
  const groups=new Map();
  for(const b of buttons){
    const image=b.firstChild;
    if(!image.clientHeight)continue;
    const w=Math.min(768,Math.max(128,8*Math.round(sampleH*image.clientWidth/image.clientHeight/8)));
    if(!groups.has(w))groups.set(w,[]);
    groups.get(w).push(b);
  }
  const floor=model.field.reduce((a,b)=>Math.min(a,b),model.top);
  for(const [w,group] of groups)drawSampleRow(group,model,floor,w,sampleH);
}

function drawSampleRow(buttons,model,floor,w,h) {
  const {nx,ny,field,ink,top,width,height}=model;
  const scale=Math.min((w-4)/width,(h-2)/height);
  const span=top-floor||1;
  const dark=new Float32Array(w*h),rise=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=((x+.5-w/2)/scale/width+.5)*nx;
    const v=((y+.5-h/2)/scale/height+.5)*ny;
    if(u<0||u>nx||v<0||v>ny)continue;
    const i=Math.round(v)*(nx+1)+Math.round(u);
    dark[y*w+x]=ink[i];
    rise[y*w+x]=(field[i]-floor)/span;
  }

  for(const b of buttons){
    const kind=b.dataset.output,image=b.firstChild,ctx=image.getContext('2d');
    const resized=image.width!==w;
    if(resized)image.width=w;
    if(kind==='burst'||kind==='test'){
      if(resized||!b.dataset.drawn)lineSample(ctx,kind);
      b.dataset.drawn='true';
      continue;
    }
    const frame=ctx.createImageData(w,h),p=frame.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,a=dark[i],z=rise[i];
      const grain=3*Math.sin(.8*y+.03*x+Math.sin(.09*x))+1.8*Math.cos(2*y+x*.05);
      let r,g,blue;
      if(kind==='map') {
        r=g=blue=255*z;
      } else if(kind==='litho'){
        const light=(1-.84*a)*(1-.23*((x-w/2)**2/(w*w/4)+(y-h/2)**2/(h*h/4)));
        r=59+210*light;g=35+207*light;blue=29+152*light;
      } else if(kind==='relief'||kind==='cam'){
        const dx=rise[i+(x<w-2?2:0)]-rise[i-(x>=2?2:0)];
        const dy=rise[i+(y<h-2?2*w:0)]-rise[i-(y>=2?2*w:0)];
        const light=.54+.32*z+.48*(dx+dy)/Math.sqrt(.045+dx*dx+dy*dy);
        if(kind==='relief'){
          r=262*light+grain;g=189*light+grain;blue=112*light+grain;
        } else {
          const pass=(y%5===0?-25:y%5===1?25:0)+grain;
          r=172*light+pass;g=212*light+pass;blue=232*light+pass;
        }
      } else if(kind==='dots') {
        const u=x%8-4,v=y%8-4;
        const radius=3.95*Math.sqrt(dark[(y-v)*w+x-u]);
        const amount=radius?Math.min(1,Math.max(0,radius+.4-Math.sqrt(u*u+v*v))):0;
        const edge=amount*(1-amount)*(u+v)*11;
        r=239-217*amount+edge;g=216-182*amount+edge;blue=176-135*amount+edge;
      } else {
        const cross=kind==='cross';
        const distance=Math.abs((x+2*y)%14-7);
        const other=Math.abs((x-2*y+2*h*7)%14-7);
        const strength=a?Math.min(1,Math.max(0,.5+Math.sqrt(a)*(cross?5:6.5)-
          (cross?Math.min(distance,other):distance))):0;
        if(cross){
          r=242-202*strength;g=231-181*strength;blue=207-144*strength;
        } else {
          r=22+201*strength+grain;g=55+187*strength+grain;blue=69+170*strength+grain;
        }
      }
      p[4*i]=r;p[4*i+1]=g;p[4*i+2]=blue;p[4*i+3]=255;
    }
    ctx.putImageData(frame,0,0);
  }
}
