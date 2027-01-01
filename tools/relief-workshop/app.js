// MIT License. Copyright (c) 2026 Andrew Andrade.
import {modelGrid,binarySTL} from './core.js';
import {paintLayer,outlineBounds,compactSTL} from './surface.js';
import {pngStack,pngBox,exportSurface} from './layers.js';
import {cleanSVG,rasterize} from './svg.js';
import {makePreview,drawModel} from './preview.js';
import {demo,icons} from './art.js';
import {firefighters} from './firefighters.js';
import {logoProject,logoExample,setupExamples} from './examples.js';
import {setupCompare} from './compare-panel.js';
import {fourLights,shellMap} from './depth.js';
import {packMap,unpackMap,readPhoto,depthPNG} from './map-io.js';
import {estimateDepth} from './estimate.js';
import {setupPatterns,readPattern} from './pattern-panel.js';
import {setupCAM} from './cam-panel.js';
import {readVBit} from './vbit.js';
import {artworkInk,readLitho} from './lithophane.js';
import {setupOutputs} from './output-panel.js';

const $ = id => document.getElementById(id);
const sizes = ['width','base','margin','resolution'];
const defaults = {width:160,base:4,margin:5,resolution:256,units:'mm',outline:false};
const profiles = [...document.querySelectorAll('[data-shape]')];
const storageKey = 'relief-workshop:backup:v1';
const initialView = () => ({yaw:-.32,tilt:.69,zoom:1});
const undo = [], redo = [];
let state, art, model, cached, selected=0, flat=false, camera=initialView();
let revision=0, animation, pick, drag, backup, request=0;
let launchPatterns=location.hash==='#patterns';
let launchCam=location.hash==='#cam';
let launchOutput=location.hash.slice(1);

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
  $('notice').textContent=message?'Check your design. '+message:'';
}
function status(message) { $('status').textContent=message; }
const unitScale=()=>state.units==='in'?25.4:1;
const displayed=n=>Number((n/unitScale()).toFixed(state.units==='in'?5:4));
const measure=n=>Number((n/unitScale()).toFixed(state.units==='in'?4:2))+' '+state.units;
const gridFor=p=>modelGrid({...p,margin:p.outline?0:p.margin},art.aspect);
const layerArt=l=>art.leaves[l.index];
function fillInputs() {
  for (const el of document.querySelectorAll('.suffix')) el.textContent=state.units;
  for (const [key,min,max] of [['width',10,1000],['base',.5,100],['margin',0,100],['height',0,100],['edge',.25,100]]) {
    $(key).min=displayed(min);
    $(key).max=displayed(max);
    $(key).step='any';
  }
  for (const k of sizes) $(k).value=k==='resolution'?state[k]:displayed(state[k]);
  $('mm').setAttribute('aria-pressed',state.units==='mm');
  $('inch').setAttribute('aria-pressed',state.units==='in');
  $('outline').value=state.outline?'layer':'rect';
  $('borderRow').hidden=state.outline;
  $('baseHint').textContent=state.outline?'Use one solid bottom layer. Its outline must touch all four sides of the canvas.':'Width sets the height of the artwork. Each layer rises from the base.';
}
function inputMM(key) {
  const el=$(key),n=el.valueAsNumber;
  if (n===Number(el.min)) return {width:10,base:.5,margin:0,height:0,edge:.25,rise:0}[key];
  if (key!=='rise' && n===Number(el.max)) return key==='width'?1000:100;
  return Number((n*unitScale()).toFixed(8));
}
const validNumber = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;

function projectFromSVG(source,title,example=false,stack=null) {
  const parsed=stack?.parsed||cleanSVG(source);
  const layers=parsed.leaves.map(({name,color},i)=>({
    index:i,name,color,visible:true,height:example?[3,2,2,4,5,5,2,7][i]:3,
    shape:example?['round','round','bevel','bevel','flat','round','round','bevel'][i]:'flat',
    edge:example?[2,6,2,3,1,3,2,1.5][i]:2
  }));
  return {parsed,project:{format:'relief-workshop',version:2,...defaults,pngs:stack?.sources,title:title.slice(0,120),
    example,source:parsed.source,skipped:parsed.skipped,layers}};
}

function readProject(p) {
  if (p?.format!=='relief-workshop' || ![1,2,3].includes(p.version) || typeof p.source!=='string' || !Array.isArray(p.layers))
    throw Error('Choose a LayerCarve project file (.json).');
  const map=p.version===3?unpackMap(p.map):null;
  const parsed=map&&!p.source?{leaves:[],aspect:map.h/map.w,source:''}:cleanSVG(p.source,true);
  if(map) {
    if(p.pngs!==undefined) throw Error('Use SVG layers with a heightmap.');
    parsed.leaves.push({map,color:'#59697f',rgb:[89,105,127]});
  }
  if (p.pngs!==undefined) {
    if (!Array.isArray(p.pngs)||p.pngs.length!==parsed.leaves.length) throw Error('Invalid image layer count.');
    let size;
    p.pngs.forEach((url,i)=>{
      const box=pngBox(url);
      if ((size && size.join()!==box.join()) || Math.abs(box[1]/box[0]-parsed.aspect)>1e-6)
        throw Error('Mismatched image dimensions.');
      size=box;
      parsed.leaves[i].png=url;
    });
  }
  if (p.resolution===640) throw Error('Choose a supported export resolution.');
  modelGrid({...p,margin:p.outline===true?0:p.margin},parsed.aspect);
  if (!validNumber(p.margin,0,100)) throw Error('Invalid border.');
  const indices=new Set();
  if (parsed.leaves.length!==p.layers.length) throw Error('Project region count does not match.');
  const layers=p.layers.map((l,i)=>{
    if (typeof l?.name!=='string' || !validNumber(l.height,0,100) || !validNumber(l.edge,.25,100) ||
        !['flat','bevel','round'].includes(l.shape) || typeof l.visible!=='boolean')
      throw Error('Invalid region settings.');
    const index=p.version===1?i:l.index;
    if (!Number.isInteger(index)||!parsed.leaves[index]||indices.has(index)) throw Error('Invalid layer order.');
    indices.add(index);
    const settings={index,name:l.name.slice(0,100),color:parsed.leaves[index].color,height:l.height,edge:l.edge,shape:l.shape,visible:l.visible};
    if(parsed.leaves[index].map) {
      if(!validNumber(l.contrast,20,300)||!Number.isInteger(l.smooth)||l.smooth<0||l.smooth>25||typeof l.invert!=='boolean')
        throw Error('Invalid heightmap settings.');
      Object.assign(settings,{smooth:l.smooth,contrast:l.contrast,invert:l.invert});
    }
    return settings;
  });
  return {parsed,project:{format:p.format,version:map?3:2,map:map?{w:map.w,h:map.h,data:p.map.data,mode:p.map.mode}:undefined,units:p.units==='in'?'in':'mm',outline:p.outline===true,pngs:p.pngs,title:typeof p.title==='string'?p.title.slice(0,120):'My relief',
    example:p.example===true,source:parsed.source,layers,skipped:parsed.skipped||p.skipped===true,
    width:p.width,base:p.base,margin:p.margin,resolution:p.resolution,pattern:readPattern(p.pattern),cam:readVBit(p.cam),litho:readLitho(p.litho)}};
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
  const local=state.example&&state.title===firefighters.title;
  const active=state.pngs?'stack':state.map?.mode==='Heightmap'?'heightmap':state.map?'photo':'svg';
  for(const button of document.querySelectorAll('[data-example]'))
    button.setAttribute('aria-pressed',local&&button.dataset.example===active);
  $('demo').textContent=state.example&&!local?'Firefighters':'Alpine lake';
  $('origin').textContent=state.map?state.map.mode:state.pngs?'PNG':state.example&&!local?'Example':'SVG';
  $('search').value='';
  fillInputs();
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
  if(document.querySelector('dialog[open]')) return;
  if (e.target.matches('input,select,textarea') || !(e.ctrlKey||e.metaKey) || e.key.toLowerCase()!=='z') return;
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
  $('height').value=displayed(layer.height);
  $('up').disabled=selected===state.layers.length-1;
  $('down').disabled=selected===0;
  const group=layerArt(layer).group;
  $('mapControls').hidden=!layerArt(layer).map;
  if(layerArt(layer).map) {
    for(const key of ['smooth','contrast']) $(key).value=layer[key];
    $('invert').checked=layer.invert;
    $('overlay').hidden=!!state.source;
    $('toneHint').textContent=(layer.invert?'Black is high.':'White is high.')+' Relief height sets the full range. Check the tones in 2D artwork.';
    mapLabels();
  }
  $('group').hidden=!group;
  $('group').textContent=group?'Group · '+group:'';
  const members=group?state.layers.filter(l=>layerArt(l).groupNode===layerArt(layer).groupNode).length:0;
  $('applyGroup').hidden=members<2;
  $('applyGroup').textContent='Copy height and profile to group ('+members+')';
  $('rise').step=state.units==='in'?.005:.1;
  $('rise').max=displayed(Math.max(12.7,Math.ceil(layer.height)));
  $('rise').value=displayed(layer.height);
  $('edge').value=displayed(layer.edge);
  $('edgeRow').hidden=layer.shape==='flat';
  $('profileHelp').textContent=!layer.visible?'Show this layer to see it in the model.':
    layer.shape==='flat'?'Set the height to 0 to bring this layer down to the base.':
    'The edge slopes inward. Thin shapes may stay below the height you set.';
  for (const b of profiles) b.setAttribute('aria-pressed',b.dataset.shape===layer.shape);
  for (const row of $('layers').children) {
    const i=Number(row.dataset.index), l=state.layers[i];
    row.classList.toggle('selected',i===selected);
    row.classList.toggle('off',!l.visible);
    row.firstChild.setAttribute('aria-pressed',i===selected);
    row.querySelector('.level').textContent=l.visible?measure(l.height):'Hidden';
    const eye=row.lastChild;
    if (eye.getAttribute('aria-pressed')!==String(l.visible)) {
      eye.replaceChildren(icon(l.visible?'eye':'off'));
      eye.setAttribute('aria-pressed',l.visible);
      eye.setAttribute('aria-label','Visibility of '+l.name);
      eye.title=l.visible?'Hide layer':'Show layer';
    }
  }
}
function selectRegion(i) {
  selected=i;
  updateControls();
  const wrap=$('layers'), row=wrap.querySelector('.selected');
  if (row.hidden) { $('search').value=''; filterLayers(); }
  const diff=row.getBoundingClientRect().top-wrap.getBoundingClientRect().top;
  if (diff<0 || diff+row.offsetHeight>wrap.clientHeight) wrap.scrollTop+=diff;
  if (flat) draw();
  status('Selected '+state.layers[i].name);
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
    swatch.style.backgroundColor=layerArt(l).color;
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
  filterLayers();
}
function filterLayers() {
  const text=$('search').value.trim().toLowerCase();
  for (const row of $('layers').children) {
    const l=state.layers[row.dataset.index];
    row.hidden=!(l.name+' '+(layerArt(l).group||'')).toLowerCase().includes(text);
  }
}
$('search').oninput=filterLayers;
function moveLayer(dir) {
  remember();
  const [layer]=state.layers.splice(selected,1);
  selected+=dir;
  state.layers.splice(selected,0,layer);
  renderLayers();
  selectRegion(selected);
  persist();
  update();
}
$('up').onclick=()=>moveLayer(1);
$('down').onclick=()=>moveLayer(-1);
$('applyGroup').onclick=()=>{
  const current=state.layers[selected],group=layerArt(current).groupNode;
  if (!group) return;
  remember();
  for (const l of state.layers) if (layerArt(l).groupNode===group)
    Object.assign(l,{height:current.height,edge:current.edge,shape:current.shape});
  persist();
  updateControls();
  update();
};
function switchUnits(units) {
  if (units===state.units) return;
  edit(state,'units',units);
  fillInputs();
}
$('mm').onclick=()=>switchUnits('mm');
$('inch').onclick=()=>switchUnits('in');
$('outline').onchange=()=>{
  const outline=$('outline').value==='layer';
  if (!outline && 2*state.margin>=state.width) {
    remember();
    state.margin=0;
    state.outline=false;
    persist();
    update();
  } else edit(state,'outline',outline);
  fillInputs();
};
for (const b of profiles) b.onclick=()=>edit(state.layers[selected],'shape',b.dataset.shape);
for (const key of ['height','edge','rise']) $(key).onchange=()=>{
  const value=inputMM(key), min=key==='edge'?.25:0;
  if (!validNumber(value,min,100)) {
    notice('Enter a value from '+measure(min)+' to '+measure(100)+'.');
    updateControls();
    return;
  }
  edit(state.layers[selected],key==='rise'?'height':key,value);
};
$('rise').oninput=()=>{ $('height').value=$('rise').value; };
for (const k of sizes) $(k).onchange=()=>{
  const value=k==='resolution'?Number($(k).value):inputMM(k);
  try {
    gridFor({...state,[k]:value});
    edit(state,k,value);
  } catch (err) {
    fillInputs();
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
  $('exportMap').disabled=true;
  $('patterns').disabled=true;
  $('openCam').disabled=true;
  $('compareBits').disabled=true;
  outputs.update(null);
  status('Building relief...');
  model=pick=null;
  notice();
  try {
    const target=gridFor(state);
    const grid=target.nx>640||target.ny>640 ? gridFor({...state,resolution:640}) : target;
    const {width,height,nx,ny}=grid;
    $('physicalHeight').textContent=measure(height);
    const key=[width,grid.margin,nx,ny].join('/');
    if (cached?.art!==art || cached.key!==key) {
      const masks=await rasterize(art,grid,()=>ticket!==revision);
      if (ticket!==revision) return;
      cached={art,key,masks};
    }
    const layers=state.layers.map(l=>{
      const data=cached.masks[l.index];
      return {...l,mask:data.mask||data,tone:data.tone,rgb:layerArt(l).rgb};
    });
    if (state.outline) {
      if (!layers[0].visible) throw Error('Show the bottom layer to use its outline.');
      grid.bounds=outlineBounds(layers[0].mask,nx,ny);
    }
    const field=new Float32Array((nx+1)*(ny+1)).fill(state.base);
    for (const layer of layers) if (layer.visible) layer.tone=paintLayer(field,grid,state.base,layer,layer.mask,layer.tone);
    if (ticket!==revision) return;
    model=makePreview(grid,field,layers);
    model.ink=artworkInk(layers,field.length);
    model.alphaInk=layers.some(l=>l.visible&&l.tone)?artworkInk(layers,field.length,true):model.ink;
    draw();
    $('dimensions').textContent=[width,height,model.top].map(n=>Number((n/unitScale()).toFixed(state.units==='in'?4:2))).join(' × ')+' '+state.units;
    $('sampling').textContent=Number((target.pitch/unitScale()).toFixed(state.units==='in'?5:3))+' '+state.units+' spacing · '+(grid!==target?'Preview uses 640 steps. Export uses full detail.':state.outline?'Shaped solid':(target.bytes/1e6).toFixed(1)+' MB STL');
    const warnings=[];
    if (state.skipped) warnings.push('Some SVG styling or objects were skipped. Check the 2D artwork before export.');
    if (state.pngs && layers.some(l=>l.visible&&l.mask.every(v=>v>=128)))
      warnings.push('A PNG covers the whole canvas. Check for an opaque background.');
    const missing=layers.filter(l=>l.visible && !l.mask.some(v=>v>=128));
    if (missing.length) warnings.push(missing.length+(missing.length===1?' layer is':' layers are')+
      ' missing from the preview. Check the artwork and detail setting.');
    if (layers.some(l=>l.visible && l.shape!=='flat' && l.edge<target.pitch*2))
      warnings.push('Some edge widths span fewer than two samples. Increase detail or widen the edges.');
    if (model.top===Math.fround(state.base)) warnings.push('Only the base is visible. Check the layer heights and hidden layers.');
    notice(warnings.join(' '));
    $('export').disabled=false;
    $('exportMap').disabled=false;
    $('patterns').disabled=false;
    $('openCam').disabled=false;
    $('compareBits').disabled=false;
    outputs.update(model);
    if(launchOutput==='compare'){
      launchOutput='';
      $('compareBits').click();
    }
    if(['litho','dots','hatch','cross','burst','test'].includes(launchOutput)){
      outputs.open(launchOutput);
      launchOutput='';
    }
    if(launchCam) {launchCam=false;$('openCam').click();}
    if(launchPatterns) {launchPatterns=false;$('patterns').click();}
    status('Ready to export');
  } catch (e) {
    if (ticket!==revision) return;
    notice(e.message);
    $('dimensions').textContent='';
    $('sampling').textContent='';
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
$('export').onclick=async()=>{
  if (!model) return;
  const ticket=revision, cancelled=()=>revision!==ticket;
  const {field,nx,ny,width,height,bounds}=model;
  $('export').disabled=true;
  outputs.exporting(true);
  try {
    let data,top=model.top;
    if (state.resolution>640) {
      status('Preparing full detail...');
      const result=await exportSurface(art,state,gridFor(state),cancelled,
        (i,n)=>status('Building layer '+i+' of '+n));
      if (cancelled()) return;
      data=result.buffer;
      top=result.top;
    } else data=bounds?compactSTL(field,model,bounds):binarySTL(field,nx,ny,width,height);
    download(data,'model/stl','.stl');
    status('STL · '+[width,height,top].map(n=>+n.toFixed(3)).join(' × ')+' mm · '+(data.byteLength/1e6).toFixed(1)+' MB');
  } catch (err) {
    if (!cancelled()) {notice(err.message);status('Export stopped');}
  } finally {
    if (!cancelled()) {
      $('export').disabled=false;
      outputs.exporting(false);
    }
  }
};
$('save').onclick=()=>{
  download(JSON.stringify(state,null,2),'application/json','-project.json');
  status('Project downloaded');
};
$('png').onclick=()=>$('pngFiles').click();
$('pngFiles').onchange=async e=>{
  const files=[...e.target.files];
  if (!files.length) return;
  e.target.value='';
  const ticket=++request;
  try {
    const stack=await pngStack(files);
    if (ticket===request) replaceProject(projectFromSVG(null,files[0].name.replace(/\.png$/i,''),false,stack));
  } catch (error) { if (ticket===request) notice(error.message); }
};
$('import').onclick=()=>$('file').click();
$('open').onclick=()=>$('project').click();
$('demo').onclick=()=>replaceProject(state?.example&&state.title!==firefighters.title?
  readProject(logoProject()):projectFromSVG(demo,'Alpine lake',true));
async function openExample(kind,initial=false){
  const ticket=++request;
  status('Preparing Local 1212…');
  try {
    const example=await logoExample(kind);
    if(ticket!==request)return;
    const next=readProject(example);
    if(!initial&&state)remember();
    camera=initialView();
    install(next,false);
    setView(false);
  } catch(error) {
    if(ticket!==request)return;
    if(!state)install(readProject(firefighters),false);
    notice(error.message);
  }
}
for (const id of ['file','project']) $(id).onchange=async e=>{
  const file=e.target.files[0];
  if (!file) return;
  e.target.value='';
  const current=++request;
  try {
    if (file.size>(id==='file'?2000000:30000000)) throw Error('File too large. Use an SVG under 2 MB or a project under 30 MB.');
    const text=await file.text();
    if (current!==request) return;
    replaceProject(id==='file'?projectFromSVG(text,file.name.replace(/\.svg$/i,'')):readProject(JSON.parse(text)));
  } catch (err) { notice(err instanceof SyntaxError?'Choose a valid project JSON.':err.message); }
};

// Each project has one continuous field plus any number of vector regions.
function mapLabels() {
  $('smoothValue').textContent=Number($('smooth').value)/10+'%';
  $('contrastValue').textContent=$('contrast').value+'%';
}
for(const key of ['smooth','contrast']) {
  $(key).oninput=mapLabels;
  $(key).onchange=()=>edit(state.layers[selected],key,Number($(key).value));
}
$('invert').onchange=()=>edit(state.layers[selected],'invert',$('invert').checked);
$('exportMap').onclick=async()=>{
  if(!model) return;
  const {field,nx,ny,top}=model,range=top-state.base,ticket=revision;
  try {
    const png=await depthPNG(field,nx+1,ny+1,state.base,range);
    if(ticket===revision) {
      download(png,'image/png','-heightmap.png');
      status('Heightmap saved · black = base · white = +'+measure(range));
    }
  } catch(e) {notice(e.message);}
};

const modal=$('mapDialog');
const methods={
  Heightmap:'Use a grayscale PNG. Black stays on the base, white reaches your chosen height. For smooth gradients, try a 16-bit grayscale PNG.',
  Photo:'Turn light areas into raised details and dark areas into recesses. This uses brightness, including shadows. Try a high-contrast photo.',
  'Four lights':'Keep the camera, subject and exposure fixed. Take four photos of a matte object. Move one lamp left, right, above and below the lens at 45° to the camera axis. Use matching distances. This estimates shape without AI.',
  'AI depth':'Estimate relative depth from one photo with Depth Anything V2 Small. Downloads about 39 MB from Hugging Face and jsDelivr on first use. The photo stays on this device. Estimates can be inaccurate.'
};
let method,activeJob;
function setMethod(value) {
  method=value;
  for(const b of document.querySelectorAll('[data-method]')) b.setAttribute('aria-pressed',b.dataset.method===method);
  $('methodHelp').textContent=methods[method];
  $('processInfo').textContent='';
  $('inputPhotos').replaceChildren();
  const labels=method==='Four lights'?['Left','Right','Above','Below']:['Image'];
  for(const label of labels) {
    const row=document.createElement('label'),input=document.createElement('input');
    input.type='file';
    input.accept='image/png,image/jpeg';
    row.append(label,input);
    $('inputPhotos').append(row);
  }
  $('processMap').textContent=({'AI depth':'Download and estimate','Four lights':'Estimate shape','Photo':'Use brightness'})[method]||'Import heightmap';
}
for(const button of document.querySelectorAll('[data-method]')) button.onclick=()=>setMethod(button.dataset.method);
$('newMap').onclick=()=>{
  setMethod('Heightmap');
  $('placement').value='new';
  $('placement').disabled=!!state.pngs;
  $('placement').onchange();
  modal.showModal();
};
$('placement').onchange=()=>{
  $('placeHint').textContent=state.pngs?'PNG stacks use a separate canvas. Importing starts a new design.':
    $('placement').value==='new'?'You can undo to return to this design.':
    (state.map?'Replaces your current map. ':'')+'The image fits inside the artwork without stretching. Move layers to change which one covers the other.';
};
function createMap(raw,mode,title,place,initial=false) {
  const map=packMap(raw,mode);
  const project=place==='new'?{format:'relief-workshop',...defaults,units:state?.units||'mm',
    margin:0,source:'',title,layers:[],resolution:384}:{
    ...state,layers:state.layers.filter(l=>!layerArt(l).map),example:false};
  const layer={index:project.layers.length,name:title,visible:true,height:mode==='Scallop'?12:6,shape:'flat',edge:2,
    invert:false,smooth:mode==='Photo'?5:mode==='AI depth'?3:0,contrast:100};
  const index=place==='below'?0:project.layers.length;
  project.layers.splice(index,0,layer);
  const next={...readProject({...project,version:3,map}),index};
  if(initial) install(next,false);
  else replaceProject(next);
  setView(false);
}
function setBusy(busy) {
  for(const el of modal.querySelectorAll('button:not(#closeMap),input,select')) el.disabled=busy;
  $('placement').disabled=busy||!!state.pngs;
  $('closeMap').textContent=busy?'Cancel':'×';
}
$('closeMap').onclick=()=>modal.close();
modal.onclose=()=>{
  activeJob?.abort();
  activeJob=null;
  setBusy(false);
  $('inputPhotos').replaceChildren();
};
$('tryShell').onclick=()=>{
  createMap(shellMap(),'Scallop','Scallop shell',$('placement').value);
  modal.close();
};
$('processMap').onclick=async()=>{
  const files=Array.from($('inputPhotos').querySelectorAll('input'),el=>el.files[0]);
  if(files.some(f=>!f)){
    $('processInfo').textContent='Choose '+(files.length>1?'all four photos.':'a PNG or JPEG.');
    return;
  }
  const job=activeJob=new AbortController();
  const ticket=++request;
  setBusy(true);
  $('processInfo').textContent='Reading image data…';
  try {
    let raw=await readPhoto(files[0],method);
    if(method==='Four lights'){
      const frames=[raw.values];
      for(const f of files.slice(1)){
        const frame=await readPhoto(f,method);
        if(frame.w!==raw.w||frame.h!==raw.h) throw Error('Use four photos with matching dimensions.');
        frames.push(frame.values);
      }
      raw.values=fourLights(frames,raw.w,raw.h);
    } else if(method==='AI depth'){
      $('processInfo').textContent='Loading and checking model files…';
      raw=await estimateDepth(raw.canvas,job.signal,()=>$('processInfo').textContent='Estimating depth on this device…');
    }
    if(!job.signal.aborted&&ticket===request&&modal.open){
      createMap(raw,method,files[0].name.replace(/\.[^.]+$/,'')||method,$('placement').value);
      modal.close();
    }
  } catch(e) {
    if(!job.signal.aborted) $('processInfo').textContent=method==='AI depth'?'Could not estimate depth. Try Photo for offline use. '+e.message:e.message;
  } finally { if(activeJob===job) setBusy(false); }
};
$('overlay').onclick=()=>$('overlayFile').click();
$('overlayFile').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file) return;
  const ticket=++request;
  try {
    if(file.size>2000000) throw Error('Choose an SVG under 2 MB.');
    const source=await file.text();
    if(ticket!==request) return;
    const next=projectFromSVG(source,state.title);
    const {map}=state;
    if(Math.abs(next.parsed.aspect/(map.h/map.w)-1)>.01)
      throw Error('Use the same canvas proportions as the heightmap. You can also start with the SVG and fit a heightmap behind it.');
    const layers=next.project.layers;
    layers.unshift({...state.layers[0],index:layers.length});
    replaceProject(readProject({...state,source:next.project.source,layers,skipped:next.project.skipped}));
  } catch(e) {notice(e.message);}
};

function setView(isFlat) {
  flat=isFlat;
  $('preview').hidden=flat;
  $('artwork').hidden=!flat;
  $('view3d').setAttribute('aria-pressed',!flat);
  $('view2d').setAttribute('aria-pressed',flat);
  document.querySelector('.viewtools').hidden=flat;
  $('stagehelp').textContent=flat?'Click a shape to select its layer':'Select a layer · Drag to rotate · Scroll to zoom';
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
function saveOptions(key,value,label) {
  if(JSON.stringify(value)===JSON.stringify(state[key])) return;
  remember();
  state[key]=value;
  $('undo').disabled=false;
  $('redo').disabled=true;
  persist();
  status(label+' updated · Save project to keep these settings');
}
const openPattern=setupPatterns($,()=>({model,base:state.base,pattern:state.pattern}),download,p=>saveOptions('pattern',p,'Pattern'));
const outputs=setupOutputs($,()=>({model,litho:state?.litho}),openPattern,download,v=>saveOptions('litho',v,'Lithophane'));
setupCAM($,()=>({model,cam:state.cam}),download,c=>saveOptions('cam',c,'V-bit preview'));
setupCompare($,()=>model);
setupExamples($,openExample);
if(['#scallop','#patterns','#cam'].includes(location.hash)) createMap(shellMap(),'Scallop','Scallop shell','new',true);
else if(['photo','litho','dots','hatch','cross','burst','test'].includes(launchOutput))install(readProject(firefighters),false);
else if(['stack','heightmap'].includes(launchOutput)){
  install(readProject(logoProject()),false);
  openExample(launchOutput,true);
}
else install(readProject(logoProject()),false);
