// MIT License. Copyright (c) 2026 Andrew Andrade.
import {distanceField,makeField,modelGrid,binarySTL} from './core.js';
import {cleanSVG,rasterize} from './svg.js';
import {makePreview,drawModel} from './preview.js';
import {demo,icons} from './art.js';

const $ = id => document.getElementById(id);
const sizes = ['width','base','margin','resolution'];
const defaults = {width:160,base:4,margin:5,resolution:256};
const profiles = [...document.querySelectorAll('[data-shape]')];
const storageKey = 'relief-workshop:backup:v1';
const initialView = () => ({yaw:-.32,tilt:.69,zoom:1});
const undo = [], redo = [];
let state, art, model, cached, selected=0, flat=false, camera=initialView();
let revision=0, animation, pick, drag, backup, request=0;

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('width',17);
  svg.setAttribute('height',17);
  svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width',1.8);
  svg.setAttribute('stroke-linecap','round');
  svg.setAttribute('stroke-linejoin','round');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',icons[name]);
  svg.append(path);
  return svg;
}
for (const el of document.querySelectorAll('[data-icon]')) el.prepend(icon(el.dataset.icon));

function notice(message='') {
  $('notice').hidden=!message;
  $('notice').textContent=message;
}
function status(message) { $('status').textContent=message; }
const mm = n => Number(n.toFixed(2))+' mm';
const validNumber = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;

function projectFromSVG(source,title,example=false) {
  const parsed=cleanSVG(source);
  const layers=parsed.leaves.map(({name,color},i)=>({
    name,color,visible:true,height:example?[3,2,2,4,5,5,2,7][i]:3,
    shape:example?['round','round','bevel','bevel','flat','round','round','bevel'][i]:'flat',
    edge:example?[2,6,2,3,1,3,2,1.5][i]:2
  }));
  return {parsed,project:{format:'relief-workshop',version:1,...defaults,title:title.slice(0,120),
    example,source:parsed.source,skipped:parsed.skipped,layers}};
}

function readProject(p) {
  if (p?.format!=='relief-workshop' || p.version!==1 || typeof p.source!=='string' || !Array.isArray(p.layers))
    throw Error('Choose a Relief Workshop project JSON.');
  const parsed=cleanSVG(p.source,true);
  modelGrid(p,parsed.aspect);
  if (parsed.leaves.length!==p.layers.length) throw Error('Project region count does not match.');
  const layers=p.layers.map((l,i)=>{
    if (typeof l?.name!=='string' || !validNumber(l.height,0,100) || !validNumber(l.edge,.25,100) ||
        !['flat','bevel','round'].includes(l.shape) || typeof l.visible!=='boolean')
      throw Error('Invalid region settings.');
    return {name:l.name.slice(0,100),color:parsed.leaves[i].color,height:l.height,edge:l.edge,shape:l.shape,visible:l.visible};
  });
  return {parsed,project:{format:p.format,version:1,title:typeof p.title==='string'?p.title.slice(0,120):'My relief',
    example:p.example===true,source:parsed.source,layers,skipped:parsed.skipped||p.skipped===true,
    width:p.width,base:p.base,margin:p.margin,resolution:p.resolution}};
}

function snapshot() {
  // Exclude render caches and share the immutable source string between edits.
  return {project:{...state,layers:state.layers.map(l=>({...l}))},parsed:art,index:selected};
}
function remember() {
  undo.push(snapshot());
  if (undo.length>32) undo.shift();
  redo.length=0;
}
function persist() {
  if (!$('autosave').checked) return;
  try {
    localStorage.setItem(storageKey,JSON.stringify(state));
    $('backup').textContent='Saved in this browser';
  } catch {
    $('backup').textContent='Download a project to save';
  }
}
function install({project,parsed,index},save=true) {
  state=project;
  art=parsed;
  selected=index??state.layers.length-1;
  if (save) persist();
  $('title').textContent=state.title;
  $('origin').textContent=state.example?'Example':'SVG';
  for (const k of sizes) $(k).value=state[k];
  renderLayers();
  update();
}
function replaceProject(next) {
  request++;
  if (state) remember();
  camera=initialView();
  install(next);
}
function travel(from,to) {
  if (!from.length) return;
  request++;
  to.push(snapshot());
  install(from.pop());
}
$('undo').onclick=()=>travel(undo,redo);
$('redo').onclick=()=>travel(redo,undo);
document.addEventListener('keydown',e=>{
  if (e.target.matches('input,select') || !(e.ctrlKey||e.metaKey) || e.key.toLowerCase()!=='z') return;
  e.preventDefault();
  (e.shiftKey?$('redo'):$('undo')).click();
});

function edit(object,key,value) {
  if (object[key]===value) return;
  remember();
  object[key]=value;
  persist();
  updateControls();
  update();
}
function updateControls() {
  const layer=state.layers[selected];
  $('selectedName').textContent=layer.name;
  $('height').value=layer.height;
  $('rise').max=Math.max(12,Math.ceil(layer.height));
  $('rise').value=layer.height;
  $('edge').value=layer.edge;
  $('edgeRow').hidden=layer.shape==='flat';
  $('profileHelp').textContent=!layer.visible?'Show this region to see it in the model.':
    layer.shape==='flat'?'Set the height to 0 to recess this fill to the base.':
    'The edge slopes inward. Narrow details may rise less than the chosen height.';
  for (const b of profiles) b.setAttribute('aria-pressed',b.dataset.shape===layer.shape);
  for (const row of $('layers').children) {
    const i=Number(row.dataset.index), l=state.layers[i];
    row.classList.toggle('selected',i===selected);
    row.classList.toggle('off',!l.visible);
    row.firstChild.setAttribute('aria-pressed',i===selected);
    row.querySelector('.level').textContent=mm(l.height);
    const eye=row.lastChild;
    if (eye.getAttribute('aria-pressed')!==String(l.visible)) {
      eye.replaceChildren(icon(l.visible?'eye':'off'));
      eye.setAttribute('aria-pressed',l.visible);
      eye.setAttribute('aria-label','Visibility of '+l.name);
      eye.title=l.visible?'Hide region':'Show region';
    }
  }
}
function selectRegion(i) {
  selected=i;
  updateControls();
  const wrap=$('layers'), row=wrap.querySelector('.selected');
  const diff=row.getBoundingClientRect().top-wrap.getBoundingClientRect().top;
  if (diff<0 || diff+row.offsetHeight>wrap.clientHeight) wrap.scrollTop+=diff;
  if (flat) draw();
  else status('Selected '+state.layers[i].name);
}
function renderLayers() {
  $('layers').replaceChildren();
  $('regionCount').textContent=state.layers.length;
  for (let i=state.layers.length-1;i>=0;i--) {
    const l=state.layers[i],row=document.createElement('div');
    row.className='layer';
    row.dataset.index=i;
    const button=document.createElement('button'),eye=document.createElement('button');
    const swatch=document.createElement('span'),label=document.createElement('span'),level=document.createElement('span');
    swatch.className='swatch';
    swatch.style.backgroundColor=art.leaves[i].color;
    label.className='name';
    label.textContent=l.name;
    level.className='level';
    button.title=l.name;
    button.append(swatch,label,level);
    button.onclick=()=>selectRegion(i);
    eye.onclick=()=>edit(l,'visible',!l.visible);
    row.append(button,eye);
    $('layers').append(row);
  }
  updateControls();
}
for (const b of profiles) b.onclick=()=>edit(state.layers[selected],'shape',b.dataset.shape);
for (const key of ['height','edge','rise']) $(key).onchange=()=>{
  const value=$(key).valueAsNumber, min=key==='edge'?.25:0;
  if (!validNumber(value,min,100)) {
    notice('Enter a value from '+min+' to 100 mm.');
    updateControls();
    return;
  }
  edit(state.layers[selected],key==='rise'?'height':key,value);
};
$('rise').oninput=()=>{ $('height').value=$('rise').value; };
for (const k of sizes) $(k).onchange=()=>{
  const value=k==='resolution'?Number($(k).value):$(k).valueAsNumber;
  try {
    modelGrid({...state,[k]:value},art.aspect);
    edit(state,k,value);
  } catch (err) {
    $(k).value=state[k];
    notice(err.message);
  }
};

function draw() {
  cancelAnimationFrame(animation);
  animation=requestAnimationFrame(()=>{
    if (!model) return;
    pick=drawModel($(flat?'artwork':'preview'),model,camera,selected,flat);
  });
}
async function update() {
  const ticket=++revision;
  $('undo').disabled=!undo.length;
  $('redo').disabled=!redo.length;
  $('export').disabled=true;
  status('Building relief...');
  model=pick=null;
  notice();
  try {
    const grid=modelGrid(state,art.aspect);
    const {width,height,nx,ny,pitch,bytes}=grid;
    const key=[width,state.margin,nx,ny].join('/');
    if (cached?.art!==art || cached.key!==key) {
      const masks=await rasterize(art,grid,()=>ticket!==revision);
      if (ticket!==revision) return;
      cached={art,key,masks,distances:[]};
    }
    const layers=state.layers.map((l,i)=>{
      const mask=cached.masks[i];
      if (l.visible && l.shape!=='flat') cached.distances[i]??=distanceField(mask,nx+1,ny+1);
      return {...l,mask,rgb:art.leaves[i].rgb,distance:cached.distances[i]};
    });
    const field=makeField(layers,nx,ny,width,height,state.base);
    model=makePreview(grid,field,layers);
    draw();
    $('physicalHeight').textContent=mm(height);
    $('dimensions').textContent=[width,height,model.top].map(n=>Number(n.toFixed(2))).join(' × ')+' mm';
    $('sampling').textContent=pitch.toFixed(2)+' mm spacing · '+(bytes/1e6).toFixed(1)+' MB STL';
    const warnings=[];
    if (state.skipped) warnings.push('Some SVG styling or objects were skipped. Check the 2D artwork before export.');
    const missing=layers.filter(l=>l.visible && !l.mask.includes(1));
    if (missing.length) warnings.push(missing.length+' region(s) have no samples. Increase detail or simplify the SVG.');
    if (model.top===Math.fround(state.base)) warnings.push('Only a flat base is visible. Check region heights and visibility.');
    notice(warnings.join(' '));
    $('export').disabled=false;
    status('Ready to export');
  } catch (e) {
    if (ticket!==revision) return;
    notice(e.message);
    status('Could not build relief');
    for (const id of ['preview','artwork']) $(id).getContext('2d').clearRect(0,0,$(id).width,$(id).height);
  }
}

function download(data,type,name) {
  const url=URL.createObjectURL(new Blob([data],{type})), link=document.createElement('a');
  link.href=url;
  const stem=state.title.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase();
  link.download=(stem || 'relief')+name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('export').onclick=()=>{
  if (!model) return;
  const {field,nx,ny,width,height}=model;
  try {
    download(binarySTL(field,nx,ny,width,height),'model/stl','.stl');
    status('STL exported in millimetres');
  } catch (err) { notice(err.message); }
};
$('save').onclick=()=>{
  download(JSON.stringify(state,null,2),'application/json','-project.json');
  status('Project downloaded');
};
$('import').onclick=()=>$('file').click();
$('open').onclick=()=>$('project').click();
$('demo').onclick=()=>replaceProject(projectFromSVG(demo,'Alpine lake',true));
for (const id of ['file','project']) $(id).onchange=async e=>{
  const file=e.target.files[0];
  if (!file) return;
  e.target.value='';
  const current=++request;
  try {
    if (file.size>(id==='file'?2000000:10000000)) throw Error('File too large. Use an SVG under 2 MB or a project under 10 MB.');
    const text=await file.text();
    if (current!==request) return;
    replaceProject(id==='file'?projectFromSVG(text,file.name.replace(/\.svg$/i,'')):readProject(JSON.parse(text)));
  } catch (err) { notice(err instanceof SyntaxError?'Choose a valid project JSON.':err.message); }
};

function setView(isFlat) {
  flat=isFlat;
  $('preview').hidden=flat;
  $('artwork').hidden=!flat;
  $('view3d').setAttribute('aria-pressed',!flat);
  $('view2d').setAttribute('aria-pressed',flat);
  document.querySelector('.viewtools').hidden=flat;
  $('stagehelp').textContent=flat?'Click a fill to select its region':'Click to select · Drag to rotate · Scroll to zoom';
  pick=null;
  draw();
}
$('view2d').onclick=()=>setView(true);
$('view3d').onclick=()=>setView(false);
$('resetView').onclick=()=>{camera=initialView(); draw();};
function zoom(factor) {
  camera.zoom=Math.min(4,Math.max(.4,camera.zoom*factor));
  draw();
}
$('plus').onclick=()=>zoom(1.2);
$('minus').onclick=()=>zoom(1/1.2);
function rotate(x,y) {
  camera.yaw+=x;
  camera.tilt=Math.min(1.48,Math.max(0,camera.tilt+y));
  draw();
}
const canvas=$('preview');
canvas.onkeydown=e=>{
  const vector={ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]}[e.key];
  if (vector) { e.preventDefault(); rotate(...vector); }
};
canvas.onwheel=e=>{ e.preventDefault(); zoom(Math.exp(-e.deltaY*.001)); };
canvas.onpointerdown=e=>{
  drag={x:e.clientX,y:e.clientY,moved:false};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if (!drag) return;
  const x=e.clientX-drag.x,y=e.clientY-drag.y;
  if (!drag.moved && Math.hypot(x,y)<4) return;
  drag={x:e.clientX,y:e.clientY,moved:true};
  rotate(x*.008,y*.008);
};
function choose(e) {
  const id=pick?.(e.clientX,e.clientY);
  if (id>=0) selectRegion(id);
}
canvas.onpointerup=e=>{ if (drag && !drag.moved) choose(e); drag=null; };
canvas.onpointercancel=()=>{drag=null;};
$('artwork').onclick=choose;
new ResizeObserver(draw).observe($('stage'));

try {
  backup=localStorage.getItem(storageKey);
  $('recover').hidden=!backup;
} catch { $('backup').textContent='Local storage unavailable'; }
$('autosave').onchange=()=>{
  if ($('autosave').checked) { persist(); return; }
  try {
    localStorage.removeItem(storageKey);
    backup=null;
    $('recover').hidden=true;
    $('backup').textContent='Recovery off';
    status('Local backup cleared');
  } catch { notice('Storage is unavailable. Download a project to keep your work.'); }
};
$('recover').onclick=()=>{
  try {
    replaceProject(readProject(JSON.parse(backup)));
    $('recover').hidden=true;
  } catch { notice('Could not recover the last edit. Open a downloaded project.'); }
};
install(projectFromSVG(demo,'Alpine lake',true),false);
