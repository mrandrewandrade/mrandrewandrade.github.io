// MIT License. Copyright (c) 2026 Andrew Andrade.
import {makePattern,patternSVG,patternDXF,drillCentres} from './patterns.js';
import {makeSamples,renderSamples} from './samples.js';

const patternFields={
  pitch:'patternPitch',inset:'patternInset',minDot:'minDot',maxDot:'maxDot',
  angle:'patternAngle',rays:'patternRays',opening:'patternOpening'
};

export function readPattern(p) {
  if(!p||!['dots','hatch','cross','burst','test'].includes(p.mode)||typeof p.invert!=='boolean') return;
  const copy={mode:p.mode,invert:p.invert};
  if(p.source==='ink')copy.source='ink';
  if(p.fixed===true&&p.mode==='dots')copy.fixed=true;
  for(const key of Object.keys(patternFields)) {
    if(!Number.isFinite(p[key])||p[key]<0||p[key]>10000) return;
    copy[key]=p[key];
  }
  return copy;
}

export function setupPatterns(el,getDesign,save,saveSettings) {
  const dialog=el('patternDialog'),canvas=el('patternCanvas');
  let mode;
  const samples=makeSamples(el('patternSamples'),kind=>{
    if(mode===kind)return;
    mode=kind;
    edited=true;
    defaults();
  },true);
  new ResizeObserver(()=>{
    if(dialog.open)renderSamples(samples,getDesign().model);
  }).observe(el('patternSamples'));
  const hints={
    dots:'CSV gives centres from the bottom left and target diameters in mm. For centre drilling, verify mark size with your tool in CAM. A fixed drill at one depth makes equal dots.',
    hatch:'Diamond drag uses the lines as centre paths. Angle runs clockwise from horizontal.',
    cross:'Diamond drag adds a second set of lines at right angles in denser areas.',
    burst:'Make a separate radial background with a clear circular centre. The current artwork sets the page size only.',
    test:'Compare four patches on a flat offcut. The current artwork sets the page size only. Spacing starts at the value below.'
  };
  let result,settings,edited;
  function defaults() {
    const {model:{width,height}}=getDesign(),size=Math.min(width,height);
    // Keep the initial lattice under the mark budget even on large panels.
    const pitch=Math.max(1.2,Math.ceil(10*Math.sqrt(width*height/18000))/10);
    el('patternPitch').value=({dots:pitch,test:.5})[mode]??.4;
    el('patternInset').value=Math.min(2,size/10);
    el('minDot').value=.3;
    el('maxDot').value=1;
    el('patternAngle').value=30;
    el('patternRays').value=96;
    el('patternOpening').value=+(size*.45).toFixed(3);
    el('patternInvert').checked=false;
    el('fixedDot').checked=false;
    render();
  }
  function render() {
    const {model,base}=getDesign(),kind=mode;
    for(const button of samples)button.setAttribute('aria-pressed',button.dataset.output===kind);
    const dots=kind==='dots',burst=kind==='burst',test=kind==='test';
    const show=(id,on)=>el(id).closest('label').hidden=!on;
    show('patternPitch',!burst);
    show('fixedDot',dots);
    const fixed=dots&&el('fixedDot').checked;
    show('minDot',dots&&!fixed);
    el('diameterLabel').textContent=fixed?'Dot diameter (mm)':'Max diameter (mm)';
    show('maxDot',dots);
    show('patternAngle',!dots&&!test);
    show('patternRays',burst);
    show('patternOpening',burst);
    show('patternInvert',!burst&&!test);
    el('patternSource').hidden=el('patternSource').labels[0].hidden=burst||test;
    el('patternCSV').hidden=!dots;
    el('patternHint').textContent=fixed?'One mark size, spaced more densely in stronger tones. CSV lists centres in mm from the bottom left. Verify the diameter in CAM.':hints[kind];
    const ctx=canvas.getContext('2d');
    result=null;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    try {
      settings={mode:kind,invert:el('patternInvert').checked};
      for(const [key,id] of Object.entries(patternFields)) settings[key]=el(id).valueAsNumber;
      if(fixed) {
        settings.fixed=true;
        settings.minDot=settings.maxDot;
      }
      const ink=el('patternSource').value==='ink'&&!burst&&!test;
      if(ink)settings.source='ink';
      result=ink?makePattern({...model,field:model.ink,top:1},0,settings):makePattern(model,base,settings);
      const {width,height,marks,note}=result,scale=1400/Math.max(width,height);
      canvas.width=Math.round(width*scale);
      canvas.height=Math.round(height*scale);
      ctx.scale(canvas.width/width,canvas.height/height);
      ctx.fillStyle=ctx.strokeStyle='#11182f';
      ctx.lineWidth=Math.max(.1,1/scale);
      ctx.beginPath();
      for(const [x,y,a,b] of marks) {
        if(dots) {ctx.moveTo(x+a,y);ctx.arc(x,y,a,0,Math.PI*2);}
        else {ctx.moveTo(x,y);ctx.lineTo(a,b);}
      }
      if(dots) ctx.fill(); else ctx.stroke();
      el('patternSummary').textContent=marks.length.toLocaleString()+(dots?' circles':' lines')+
        ' · '+(+width.toFixed(3))+' × '+(+height.toFixed(3))+' mm';
      el('patternNote').textContent=note;
    } catch(e) {
      result=null;
      el('patternSummary').textContent=e.message;
      el('patternNote').textContent='';
    }
    el('patternCSV').disabled=el('patternSVG').disabled=el('patternDXF').disabled=!result;
  }
  function open(kind) {
    const {model,pattern}=getDesign();
    if(!model) return;
    edited=!!kind;
    mode=kind||pattern?.mode||'dots';
    const restore=pattern&&(!kind||kind===pattern.mode);
    el('patternSource').value=restore?pattern.source||'height':kind?'ink':'height';
    if(restore) {
      for(const [key,id] of Object.entries(patternFields)) el(id).value=pattern[key];
      el('patternInvert').checked=pattern.invert;
      el('fixedDot').checked=!!pattern.fixed;
      render();
    } else defaults();
    dialog.showModal();
    renderSamples(samples,model);
    dialog.scrollTop=0;
  };
  el('patterns').onclick=()=>open();
  el('patternSource').onchange=()=>{edited=true;render();};
  el('patternCSV').onclick=()=>{if(result?.mode==='dots')save(drillCentres(result),'text/csv','-drill-centres.csv');};
  el('closePattern').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    if(result&&edited) saveSettings(settings);
  };
  el('patternReset').onclick=()=>{edited=true;defaults();};
  for(const input of dialog.querySelectorAll('input')) input.oninput=()=>{edited=true;render();};
  el('patternSVG').onclick=()=>{if(result)save(patternSVG(result),'image/svg+xml','-'+result.mode+'.svg');};
  el('patternDXF').onclick=()=>{if(result)save(patternDXF(result),'application/dxf','-'+result.mode+'.dxf');};
  return open;
}
