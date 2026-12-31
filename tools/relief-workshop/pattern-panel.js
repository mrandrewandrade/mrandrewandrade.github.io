// MIT License. Copyright (c) 2026 Andrew Andrade.
import {makePattern,patternSVG,patternDXF} from './patterns.js';

const patternFields={
  pitch:'patternPitch',inset:'patternInset',minDot:'minDot',maxDot:'maxDot',
  angle:'patternAngle',rays:'patternRays',opening:'patternOpening'
};

export function readPattern(p) {
  if(!p||!['dots','hatch','cross','burst','test'].includes(p.mode)||typeof p.invert!=='boolean') return;
  const copy={mode:p.mode,invert:p.invert};
  for(const key of Object.keys(patternFields)) {
    if(!Number.isFinite(p[key])||p[key]<0||p[key]>10000) return;
    copy[key]=p[key];
  }
  return copy;
}

export function setupPatterns(el,getDesign,save,saveSettings) {
  const dialog=el('patternDialog'),canvas=el('patternCanvas'),mode=el('methodPattern');
  const hints={
    dots:'Higher areas make larger circles. Use two-colour stock for contrasting dots. Set the pocket depth in CAM.',
    hatch:'Higher areas get more lines. Angle runs clockwise from horizontal. Import lines as centre paths.',
    cross:'Higher areas add a second set of lines at right angles. Import lines as centre paths.',
    burst:'Make a separate radial background with a clear circular centre. The current artwork sets the page size only.',
    test:'Compare four patches on a flat offcut. The current artwork sets the page size only. Spacing starts at the value below.'
  };
  let result,settings,edited;
  function defaults() {
    const {model:{width,height}}=getDesign(),size=Math.min(width,height);
    el('patternPitch').value=({dots:1.2,test:.5})[mode.value]??.4;
    el('patternInset').value=Math.min(2,size/10);
    el('minDot').value=.3;
    el('maxDot').value=1;
    el('patternAngle').value=30;
    el('patternRays').value=96;
    el('patternOpening').value=+(size*.45).toFixed(3);
    el('patternInvert').checked=false;
    render();
  }
  function render() {
    const {model,base}=getDesign(),kind=mode.value;
    const dots=kind==='dots',burst=kind==='burst',test=kind==='test';
    const show=(id,on)=>el(id).closest('label').hidden=!on;
    show('patternPitch',!burst);
    show('minDot',dots);
    show('maxDot',dots);
    show('patternAngle',!dots&&!test);
    show('patternRays',burst);
    show('patternOpening',burst);
    show('patternInvert',!burst&&!test);
    el('patternHint').textContent=hints[kind];
    const ctx=canvas.getContext('2d');
    result=null;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    try {
      settings={mode:kind,invert:el('patternInvert').checked};
      for(const [key,id] of Object.entries(patternFields)) settings[key]=el(id).valueAsNumber;
      result=makePattern(model,base,settings);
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
    el('patternSVG').disabled=el('patternDXF').disabled=!result;
  }
  el('patterns').onclick=()=>{
    const {model,pattern}=getDesign();
    if(!model) return;
    edited=false;
    mode.value=pattern?.mode||'dots';
    if(pattern) {
      for(const [key,id] of Object.entries(patternFields)) el(id).value=pattern[key];
      el('patternInvert').checked=pattern.invert;
      render();
    } else defaults();
    dialog.showModal();
    dialog.scrollTop=0;
  };
  el('closePattern').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    if(result&&edited) saveSettings(settings);
  };
  mode.onchange=el('patternReset').onclick=()=>{edited=true;defaults();};
  for(const input of dialog.querySelectorAll('input')) input.oninput=()=>{edited=true;render();};
  el('patternSVG').onclick=()=>{if(result)save(patternSVG(result),'image/svg+xml','-'+result.mode+'.svg');};
  el('patternDXF').onclick=()=>{if(result)save(patternDXF(result),'application/dxf','-'+result.mode+'.dxf');};
}
