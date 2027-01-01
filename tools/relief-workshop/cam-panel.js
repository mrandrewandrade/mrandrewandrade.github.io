// MIT License. Copyright (c) 2026 Andrew Andrade.
import {vPreview} from './vbit.js';

export function shadedStudy(canvas,field,grid,heat) {
  const {nx,ny,width,height}=grid,n=nx+1;
  canvas.width=n;
  canvas.height=ny+1;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(n,ny+1);
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++) {
    const a=j*n+i;
    if(heat) {
      const s=Math.min(1,Math.max(0,field[a]/.2));
      img.data.set([247-43*s,241-160*s,221-209*s,255],a*4);
    } else {
      const x=(field[a+(i<nx)]-field[a-(i>0)])*nx/width;
      const y=(field[a+n*(j<ny)]-field[a-n*(j>0)])*ny/height;
      const light=.55+(.36+.39*x+.48*y)/Math.hypot(1,x,y);
      img.data.set([233*light,202*light,147*light,255],a*4);
    }
  }
  ctx.putImageData(img,0,0);
  return img;
}

export function setupCAM($,source,download,commit) {
  const dialog=$('camDialog'),status=$('camStatus'),slider=$('camSlice'),heat=$('camHeat');
  const inputs={diameter:$('camDiameter'),angle:$('camAngle'),flat:$('camFlat'),depth:$('camDepth'),step:$('camStep')};
  let grid,defaults,settings,result,images,ticket=0;
  const views=[$('camTarget'),$('camResult')];
  function invalidate(message) {
    ++ticket;
    $('camSave').disabled=true;
    $('camRun').disabled=false;
    $('camViews').hidden=true;
    result=images=null;
    status.textContent=message;
  }
  function plot() {
    if(!result)return;
    const j=slider.valueAsNumber,{nx,ny,height}=grid;
    $('camY').textContent=(j*height/ny).toFixed(2)+' mm from top';
    views.forEach((canvas,i)=>{
      const ctx=canvas.getContext('2d');
      ctx.putImageData(images[i],0,0);
      ctx.fillStyle='#087491';
      ctx.fillRect(0,j,nx+1,Math.max(1,ny/200));
    });
    const c=$('camPlot'),ctx=c.getContext('2d');
    c.width=Math.max(490,Math.min(1200,Math.round(c.clientWidth*2)));
    c.height=180;
    ctx.fillStyle='#f5f2eb';
    ctx.fillRect(0,0,c.width,c.height);
    ctx.font='23px sans-serif';
    ctx.fillStyle='#39415F';
    ctx.fillText('0 mm',12,28);
    ctx.fillText('−'+Number(settings.depth.toFixed(3)),12,165,100);
    for(const [data,color,weight] of [[result.target,'#1B2040',6],[result.finish,'#bb5615',3]]) {
      ctx.strokeStyle=color;
      ctx.lineWidth=weight;
      ctx.beginPath();
      for(let i=0;i<=nx;i++)ctx.lineTo(118+i*(c.width-128)/nx,14-150*data[j*(nx+1)+i]/settings.depth);
      ctx.stroke();
    }
  }
  function redraw() {
    if(!result)return;
    images=[shadedStudy(views[0],result.target,grid,false),
      shadedStudy(views[1],heat.checked?result.extra:result.finish,grid,heat.checked)];
    $('camLegend').textContent=heat.checked?'Left over · 0 to 0.2+ mm':'Estimated finish';
    plot();
  }
  slider.oninput=plot;
  new ResizeObserver(plot).observe($('camViews'));
  heat.onchange=redraw;
  for(const canvas of views)canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const h=Math.min(rect.height,rect.width*canvas.height/canvas.width);
    slider.value=Math.round(((e.clientY-rect.top-rect.height/2)/h+.5)*grid.ny);
    plot();
  };
  async function run(save) {
    invalidate('Calculating cutter contact…');
    const id=ticket;
    $('camRun').disabled=true;
    settings=Object.fromEntries(Object.entries(inputs).map(([k,input])=>[k,input.valueAsNumber]));
    let last=0;
    try {
      const output=await vPreview(grid,settings,async fraction=>{
        if(performance.now()-last>32) {
          status.textContent='Calculating cutter contact · '+Math.round(100*fraction)+'%';
          await new Promise(resolve=>setTimeout(resolve,0));
          last=performance.now();
        }
        if(id!==ticket||!dialog.open)throw Error('Cancelled');
      });
      if(id!==ticket||!dialog.open)return;
      result=output;
      status.textContent=result.rows.length+' passes · '+result.spacing.toFixed(3)+' mm apart · '+
        result.groove.toFixed(2)+' mm groove at full depth';
      $('camStats').textContent=(100*result.over).toFixed(1)+'% of grid points have over 0.1 mm left. Maximum sampled excess is '+result.max.toFixed(3)+' mm. On a flat floor at full depth, ridges reach '+result.ridge.toFixed(3)+' mm.'+
        (result.spacing>result.groove?' Passes leave untouched strips.':'');
      $('camViews').hidden=false;
      redraw();
      $('camSave').disabled=false;
      if(save)commit(settings);
    } catch(err) {
      if(id===ticket)invalidate(err.message);
    } finally {
      if(id===ticket)$('camRun').disabled=false;
    }
  }
  function fill(values) {
    for(const [key,input] of Object.entries(inputs))input.value=values[key];
  }
  $('openCam').onclick=()=>{
    const current=source();
    grid=current.model;
    if(!grid)return;
    const range=grid.top-grid.field.reduce((a,b)=>Math.min(a,b),Infinity);
    defaults={diameter:6.35,angle:60,flat:0,depth:Math.max(.01,Math.min(1,+range.toFixed(5))),step:.2};
    fill(current.cam||defaults);
    $('camScale').textContent='Design range '+range.toFixed(3)+' mm on a '+(grid.nx+1)+' × '+(grid.ny+1)+' preview grid. Depth changes here leave the STL unchanged.';
    slider.max=grid.ny;
    slider.value=Math.round(grid.ny/2);
    heat.checked=false;
    dialog.showModal();
    dialog.scrollTop=0;
    run(false);
  };
  $('camFields').oninput=()=>invalidate('Settings changed. Recalculate to update the study.');
  $('camReset').onclick=()=>{fill(defaults);run(true);};
  $('camRun').onclick=()=>run(true);
  $('camClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{invalidate('');grid=null;};
  $('camSave').onclick=()=>{
    if(!result)return;
    const {width,height,nx,ny}=grid;
    download(JSON.stringify({
      format:'layercarve-vbit-study',version:1,units:'mm',settings,width,height,nx,ny,
      coordinates:'Independent rows from image top (+Y down). Each moves entry is [X from left, Z relative to scaled high point].',
      warning:'Geometry only. No entry, retract, linking, stock, fixture, machine, feed or spindle checks. Do not run on a machine.',
      maxSampledExcess:result.max,fractionOverPointOne:result.over,spacing:result.spacing,flatFloorRidge:result.ridge,rows:result.rows
    }),'application/json','-vbit-study.json');
  };
}
