// MIT License. Copyright (c) 2026 Andrew Andrade.
import {compareTarget,cutterStudy} from './compare.js';
import {shadedStudy} from './cam-panel.js';

export function setupCompare(el,getModel) {
  const dialog=el('bitDialog'),slice=el('bitSlice'),heat=el('bitHeat'),depth=el('bitDepth');
  const pair=dialog.querySelector('.bitPair'),colors=['#096582','#aa481e'];
  const zoom=el('bitZoom');
  let target,model,focusX;
  function crop(){
    const {nx,ny}=target;
    const w=zoom.checked?Math.max(1,Math.round(nx/3)):nx;
    const h=zoom.checked?Math.max(1,Math.round(ny/3)):ny;
    const start=(center,size,max)=>Math.max(0,Math.min(max-size,Math.round(center-size/2)));
    return {x:start(focusX,w,nx),y:start(slice.valueAsNumber,h,ny),w,h};
  }
  const sides=['Left','Right'].map((name,i)=>{
    const section=el('bitSide').content.firstElementChild.cloneNode(true);
    section.dataset.side=name.toLowerCase();
    section.setAttribute('aria-label',name+' cutter');
    section.querySelector('h3').textContent=name;
    pair.append(section);
    const input=Object.fromEntries([...section.querySelectorAll('input')].map(node=>[node.dataset.key,node]));
    const canvas=section.querySelector('canvas'),copy=section.querySelector('.copyBit');
    canvas.setAttribute('aria-label',name+' estimated finish');
    const s={section,input,canvas,stats:section.querySelector('.bitStats'),detail:section.querySelector('.bitDetail'),ticket:0};
    copy.textContent=i?'Copy to left':'Copy to right';
    copy.onclick=()=>{set(sides[1-i],values(s));schedule(sides[1-i]);};
    for(const b of section.querySelectorAll('[data-bit]'))b.onclick=()=>{
      if(b.dataset.bit===s.kind)return;
      set(s,{...values(s),kind:b.dataset.bit,diameter:b.dataset.bit==='v'?6.35:3.175});
      schedule(s);
    };
    section.oninput=()=>schedule(s);
    canvas.onclick=e=>{
      if(!s.result)return;
      const rect=canvas.getBoundingClientRect(),h=Math.min(rect.height,rect.width*canvas.height/canvas.width);
      const w=h*canvas.width/canvas.height,view=crop();
      const u=(e.clientX-rect.left-rect.width/2)/w+.5,v=(e.clientY-rect.top-rect.height/2)/h+.5;
      if(u<0||u>1||v<0||v>1)return;
      focusX=view.x+u*view.w;
      slice.value=Math.round(view.y+v*view.h);
      draw();
    };
    return s;
  });
  function values(s){
    const {diameter,step,angle}=s.input;
    return {kind:s.kind,diameter:diameter.valueAsNumber,step:step.valueAsNumber,angle:angle.valueAsNumber};
  }
  function set(s,settings){
    s.kind=settings.kind;
    for(const b of s.section.querySelectorAll('[data-bit]'))b.setAttribute('aria-pressed',s.kind===b.dataset.bit);
    for(const key of Object.keys(s.input))s.input[key].value=Number.isFinite(settings[key])?settings[key]:'';
    s.input.angle.closest('label').hidden=s.kind!=='v';
  }
  function clear(s) {
    s.ticket++;
    clearTimeout(s.timer);
    s.image=s.result=null;
    s.canvas.getContext('2d').clearRect(0,0,s.canvas.width,s.canvas.height);
    s.stats.textContent=s.detail.textContent='';
  }
  function shade(s){
    if(!s.result)return;
    s.image=document.createElement('canvas');
    shadedStudy(s.image,heat.checked?s.result.extra:s.result.finish,target,heat.checked);
    s.canvas.width=s.image.width;
    s.canvas.height=s.image.height;
  }
  function draw(){
    if(!target||!dialog.open)return;
    const {ny,nx,height,depth}=target,j=slice.valueAsNumber,view=crop();
    el('bitY').textContent=(j*height/ny).toFixed(2)+' mm from top';
    for(const s of sides)if(s.image){
      const ctx=s.canvas.getContext('2d');
      ctx.drawImage(s.image,view.x,view.y,view.w+1,view.h+1,0,0,nx+1,ny+1);
      ctx.fillStyle='#db2760';
      const thickness=Math.max(1,ny/150);
      ctx.fillRect(0,Math.min(ny+1-thickness,(j-view.y)*ny/view.h),nx+1,thickness);
    }
    const c=el('bitPlot'),ctx=c.getContext('2d');
    const w=c.width=Math.max(540,c.clientWidth*2);
    c.height=186;
    ctx.fillStyle='#364053';
    ctx.font='24px sans-serif';
    ctx.fillText('0 mm',8,28);
    ctx.fillText('−'+Number(depth.toFixed(3)),8,168,103);
    const traces=[target.field,...sides.map(s=>s.result?.finish)];
    for(let t=0;t<traces.length;t++)if(traces[t]){
      ctx.beginPath();
      ctx.strokeStyle=t===0?'#18213d':colors[t-1];
      ctx.lineWidth=[8,5,3][t];
      ctx.setLineDash(t===2?[10,5]:[]);
      for(let i=0;i<=view.w;i++)ctx.lineTo(116+(w-128)*i/view.w,15-154*traces[t][j*(nx+1)+view.x+i]/depth);
      ctx.stroke();
    }
    el('bitDelta').textContent=heat.checked?'Orange shows 0 to 0.2+ mm left over':'Vertical scale exaggerated';
  }
  function schedule(s) {
    clear(s);
    if(!target)return;
    const id=s.ticket,settings=values(s);
    s.stats.textContent='Calculating…';
    draw();
    s.timer=setTimeout(async()=>{
      try {
        let last=performance.now();
        const result=await cutterStudy(target,settings,async()=>{
          if(performance.now()-last>22){
            await new Promise(resolve=>setTimeout(resolve,0));
            last=performance.now();
          }
          if(id!==s.ticket)throw Error('Cancelled');
        });
        if(id!==s.ticket||!dialog.open)return;
        s.result=result;
        const {passes,spacing,over,ridge,gap}=result;
        s.stats.textContent=(over*100).toFixed(1)+'% of samples have over 0.1 mm left';
        s.detail.textContent=passes+' rows · '+spacing.toFixed(3)+' mm apart · '+
          (gap?'Gaps on a flat floor':ridge.toFixed(3)+' mm flat-floor ridge');
        shade(s);
        draw();
      } catch(err) {
        if(id===s.ticket)s.stats.textContent=err.message;
      }
    },100);
  }
  function rebuild(){
    target=null;
    for(const s of sides)clear(s);
    try {
      target=compareTarget(model,depth.valueAsNumber);
      el('bitError').hidden=true;
      el('bitSection').hidden=false;
      for(const s of sides)schedule(s);
    } catch(err){
      el('bitSection').hidden=true;
      el('bitError').textContent=err.message;
      el('bitError').hidden=false;
    }
  }
  function reset(){
    const range=model.top-model.field.reduce((a,b)=>Math.min(a,b),Infinity);
    depth.max=+range.toFixed(5);
    depth.value=Math.min(3,+range.toFixed(5));
    el('bitRange').textContent='Design range '+range.toFixed(2)+' mm · '+(model.nx+1)+' × '+(model.ny+1)+' samples';
    slice.max=model.ny;
    slice.value=Math.round(model.ny/2);
    heat.checked=false;
    zoom.checked=false;
    focusX=model.nx/2;
    const step=model.width>100?.5:.2;
    set(sides[0],{kind:'flat',diameter:3.175,step,angle:60});
    set(sides[1],{kind:'ball',diameter:3.175,step,angle:60});
    rebuild();
  }
  el('compareBits').onclick=()=>{
    model=getModel();
    if(!model)return;
    dialog.showModal();
    dialog.scrollTop=0;
    reset();
  };
  el('closeBits').onclick=()=>dialog.close();
  dialog.onclose=()=>{for(const s of sides)clear(s);model=target=null;};
  el('resetBits').onclick=reset;
  depth.oninput=rebuild;
  slice.oninput=draw;
  zoom.onchange=draw;
  heat.onchange=()=>{for(const s of sides)shade(s);draw();};
  new ResizeObserver(draw).observe(el('bitPlot'));
}
