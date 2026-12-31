// MIT License. Copyright (c) 2026 Andrew Andrade.
import {flatLitho} from './lithophane.js';
import {binarySTL} from './core.js';
import {makeSamples,renderSamples} from './samples.js';

export function setupOutputs(el,source,openPattern,save,commit) {
  const dialog=el('lithoDialog'),canvas=el('lithoCanvas');
  const defaults={min:.8,max:3,cell:.4,step:0,invert:false,alpha:false};
  const fields={min:'lithoMin',max:'lithoMax',cell:'lithoCell',step:'lithoStep',invert:'lithoInvert',alpha:'lithoAlpha'};
  let panel,settings,edited;
  function paint() {
    panel=null;
    el('lithoSave').disabled=true;
    canvas.hidden=true;
    try {
      settings={};
      for(const [key,id] of Object.entries(fields))settings[key]=el(id).type==='checkbox'?el(id).checked:el(id).valueAsNumber;
      panel=flatLitho(source().model,settings);
      const {width,height,nx,ny,field,low,high}=panel;
      canvas.width=nx+1;
      canvas.height=ny+1;
      const ctx=canvas.getContext('2d'),img=ctx.createImageData(nx+1,ny+1);
      for(let i=0;i<field.length;i++) {
        const light=1-(field[i]-settings.min)/(settings.max-settings.min);
        img.data.set([37+218*light,29+213*light,43+162*light,255],i*4);
      }
      ctx.putImageData(img,0,0);
      canvas.hidden=false;
      el('lithoStats').textContent=width.toFixed(2)+' × '+height.toFixed(2)+' mm · '+(nx+1)+' × '+(ny+1)+
        ' samples · '+low.toFixed(3)+' to '+high.toFixed(3)+' mm thick'+(high-low<.00001?' · Flat panel. Try a smaller layer height or check the artwork.':'');
      el('lithoSave').disabled=false;
    } catch(err) {
      panel=null;
      el('lithoStats').textContent=err.message;
    }
  }
  function set(values) {
    for(const [key,id] of Object.entries(fields)){
      if(el(id).type==='checkbox')el(id).checked=values[key];
      else el(id).value=values[key];
    }
    paint();
  }
  el('lithoFields').oninput=()=>{edited=true;paint();};
  el('lithoReset').onclick=()=>{edited=true;set(defaults);};
  el('lithoSave').onclick=()=>{
    if(!panel)return;
    const {field,nx,ny,width,height}=panel;
    save(binarySTL(field,nx,ny,width,height),'model/stl','-lithophane.stl');
  };
  el('closeLitho').onclick=()=>dialog.close();
  dialog.onclose=()=>{
    if(panel&&edited)commit(settings);
    panel=null;
  };
  function open(kind) {
    const {model,litho}=source();
    if(!model)return;
    const id={relief:'export',map:'exportMap',cam:'openCam'}[kind];
    if(id)el(id).click();
    else if(kind==='litho') {
      edited=false;
      set(litho||defaults);
      dialog.showModal();
      dialog.scrollTop=0;
    } else openPattern(kind);
  }
  const buttons=makeSamples(el('makeSamples'),open);
  new ResizeObserver(()=>renderSamples(buttons,source().model)).observe(el('makeSamples'));
  return {
    open,
    update(model) {
      for(const button of buttons)button.disabled=!model;
      if(model)renderSamples(buttons,model);
    },
    exporting(busy) {
      buttons.find(b=>b.dataset.output==='relief').disabled=busy;
    }
  };
}
