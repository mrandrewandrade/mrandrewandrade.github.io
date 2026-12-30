// MIT License. Copyright (c) 2026 Andrew Andrade.
import {distanceField,makeField,triangles,normal,binarySTL} from './core.js';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const demo=`<svg xmlns="${NS}" viewBox="0 0 160 180"><path id="Shield" fill="#40647d" d="M10 10H150V85Q150 138 80 171Q10 138 10 85Z"/><path id="Inset" fill="#9ebbc9" d="M23 23H137V85Q137 126 80 156Q23 126 23 85Z"/><path id="Gear" fill="#314c60" fill-rule="evenodd" d="M67 44h26l4 11 12 5 11-4 18 18-5 11 5 12 11 4v26l-11 4-5 12 5 11-18 18-11-5-12 5-4 11H67l-4-11-12-5-11 5-18-18 5-11-5-12-11-4v-26l11-4 5-12-5-11 18-18 11 4 12-5Z M80 75a39 39 0 1 0 0 78a39 39 0 1 0 0-78Z" transform="translate(20 5) scale(.75)"/><circle id="Centre" fill="#d3e1e6" cx="80" cy="91" r="25"/><path id="Spark" fill="#547d80" d="M84 70L66 94h12l-3 18 20-27H82Z"/><path id="Banner" fill="#a8ceb6" d="M29 126Q80 140 131 126v17Q80 157 29 143Z"/></svg>`;
let state={width:160,base:4,margin:5,resolution:256,source:demo,layers:[]},svg=null,aspect=1,selected=0,view='3d',field=null,nx=0,ny=0,physicalH=180,maskKey='',generation=0,scene=[],yaw=-.42,pitch=.79,zoom=1,busy=false;
const allowed=new Set(['path','rect','circle','ellipse','polygon','polyline']);
function cleanSVG(source) {
  if(source.length>2000000)throw Error('SVG is too large. Keep the artwork under 2 MB.');
  const doc=new DOMParser().parseFromString(source,'image/svg+xml');
  if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg')throw Error('Choose a valid SVG file.');
  const original=doc.documentElement,root=document.createElementNS(NS,'svg');
  let box=(original.getAttribute('viewBox')||'').trim().split(/[ ,]+/).map(Number);
  if(box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0) {
    const w=parseFloat(original.getAttribute('width')),h=parseFloat(original.getAttribute('height'));
    if(!(w>0&&h>0))throw Error('The SVG needs a viewBox or numeric width and height.');
    box=[0,0,w,h];
  }
  if(box[3]/box[2]<.1||box[3]/box[2]>10)throw Error('Use artwork with an aspect ratio between 1:10 and 10:1.');
  root.setAttribute('viewBox',box.join(' '));
  const attrs=['d','x','y','width','height','rx','ry','cx','cy','r','points','transform','fill','fill-rule','opacity','fill-opacity','display','visibility'];
  const leaves=[];let skipped=false;
  function copy(node,parent){
    const tag=node.localName;if(!['svg','g',...allowed].includes(tag)){skipped=true;return;}
    const out=document.createElementNS(NS,tag==='svg'?'g':tag);
    for(const attr of attrs){let value=node.getAttribute(attr);if(value&&!/url\s*\(|javascript:|[<>]/i.test(value))out.setAttribute(attr,value);}
    for(const entry of (node.getAttribute('style')||'').split(';')){const pos=entry.indexOf(':');if(pos<0)continue;const key=entry.slice(0,pos).trim(),value=entry.slice(pos+1).trim();if(['fill','fill-rule','fill-opacity','opacity','display','visibility'].includes(key)&&value&&!/url\s*\(|javascript:|[<>]/i.test(value))out.setAttribute(key,value);}
    parent.appendChild(out);
    if(allowed.has(tag)) {out.setAttribute('data-region',String(leaves.length));leaves.push({node:out,name:node.getAttribute('id')||`${tag} ${leaves.length+1}`,color:out.getAttribute('fill')||'#6da6a0'});}
    else for(const child of node.children)copy(child,out);
  }
  copy(original,root);
  if(!leaves.length)throw Error('No filled vector shapes found. Convert text and strokes to filled paths first.');
  if(leaves.length>160)throw Error('Use 160 or fewer shapes. Simplify or combine paths first.');
  return {root,leaves,aspect:box[3]/box[2],skipped};
}
function status(message){$('status').textContent=message;}
function imageFromSVG(root){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'})),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Could not render this SVG. Convert it to plain filled paths.'));};img.src=url;});}
function dimensions(res=state.resolution){
  physicalH=(state.width-2*state.margin)*aspect+2*state.margin;
  const x=Math.max(8,Math.round(res*state.width/Math.max(state.width,physicalH))),y=Math.max(8,Math.round(res*physicalH/Math.max(state.width,physicalH)));
  return {x,y};
}
async function rasterize(ticket){
  const dims=dimensions(),key=JSON.stringify([state.source,dims,state.margin,state.width]);
  if(maskKey===key)return true;
  const newMasks=[],localLayers=state.layers,localRoot=svg.root,localWidth=state.width,localMargin=state.margin,localHeight=physicalH;
  for(let k=0;k<localLayers.length;k++){
    if(ticket!==generation)return false;
    const clone=localRoot.cloneNode(true);
    for(const el of clone.querySelectorAll('[data-region]'))if(+el.getAttribute('data-region')!==k)el.setAttribute('display','none');
    const outer=document.createElementNS(NS,'svg');outer.setAttribute('width',dims.x+1);outer.setAttribute('height',dims.y+1);
    clone.setAttribute('x',localMargin/localWidth*dims.x);clone.setAttribute('y',localMargin/localHeight*dims.y);
    clone.setAttribute('width',(localWidth-2*localMargin)/localWidth*dims.x);clone.setAttribute('height',(localHeight-2*localMargin)/localHeight*dims.y);
    outer.appendChild(clone);
    const img=await imageFromSVG(outer),c=document.createElement('canvas');c.width=dims.x+1;c.height=dims.y+1;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,c.width,c.height).data,mask=new Uint8Array(c.width*c.height);for(let i=0;i<mask.length;i++)mask[i]=pixels[i*4+3]>127?1:0;
    newMasks.push({mask,distance:distanceField(mask,c.width,c.height)});
  }
  if(ticket!==generation)return false;
  nx=dims.x;ny=dims.y;newMasks.forEach((m,i)=>Object.assign(localLayers[i],m));maskKey=key;return true;
}
function buildScene(){
  scene=[];const sx=Math.min(64,nx),sy=Math.min(64,ny),sample=new Float32Array((sx+1)*(sy+1));
  for(let y=0;y<=sy;y++)for(let x=0;x<=sx;x++)sample[y*(sx+1)+x]=field[Math.round(y*ny/sy)*(nx+1)+Math.round(x*nx/sx)];
  for(const t of triangles(sample,sx,sy,state.width,physicalH)){
    const n=normal(t);if(n[2]<-.9)continue;
    scene.push({t,n});
  }
}
function canvasSize(c){const r=c.getBoundingClientRect(),d=Math.min(window.devicePixelRatio||1,2);if(c.width!==Math.round(r.width*d)||c.height!==Math.round(r.height*d)){c.width=Math.round(r.width*d);c.height=Math.round(r.height*d);}return {w:c.width,h:c.height};}
function draw3d(){
  if(!scene.length||view!=='3d')return;
  const c=$('preview'),{w,h}=canvasSize(c),ctx=c.getContext('2d');ctx.clearRect(0,0,w,h);
  const cy=Math.cos(yaw),sn=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),scale=Math.min(w/(state.width+physicalH),h/(.75*(state.width+physicalH)))*1.2*zoom;
  function rotate(p){const x=p[0]-state.width/2,y=p[1]-physicalH/2,z=p[2]-state.base/2,a=x*cy-y*sn,b=x*sn+y*cy;return [a,b*cp-z*sp,b*sp+z*cp];}
  const polys=scene.map(s=>{const v=s.t.map(rotate);return {v,depth:v.reduce((a,p)=>a+p[2],0)/3,n:s.n};}).sort((a,b)=>a.depth-b.depth);
  for(const {v,n} of polys){const light=Math.max(.18,.40+.52*(n[0]*-.3+n[1]*.4+n[2]*.86)),r=Math.round(124*light+30),g=Math.round(184*light+25),b=Math.round(163*light+28);ctx.fillStyle=`rgb(${r},${g},${b})`;ctx.beginPath();v.forEach((p,i)=>{const x=w/2+p[0]*scale,y=h/2-p[1]*scale;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.65;ctx.stroke();}
}
function draw2d(){
  if(!field||view!=='2d')return;const c=$('artwork'),{w,h}=canvasSize(c),ctx=c.getContext('2d'),scale=Math.min((w-50)/state.width,(h-65)/physicalH),dw=state.width*scale,dh=physicalH*scale,left=(w-dw)/2,top=(h-dh)/2;
  ctx.clearRect(0,0,w,h);const off=document.createElement('canvas');off.width=nx+1;off.height=ny+1;const oc=off.getContext('2d'),data=oc.createImageData(nx+1,ny+1);
  for(let i=0;i<field.length;i++){
    let region=-1;for(let j=0;j<state.layers.length;j++)if(state.layers[j].visible&&state.layers[j].mask[i])region=j;
    const active=region===selected,level=field[i]-state.base;const color=active?[124,235,179]:region<0?[223,230,235]:[80+level*12,116+level*10,132+level*8];
    data.data.set([...color.map(x=>Math.min(255,x)),255],i*4);
  }
  oc.putImageData(data,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(off,left,top,dw,dh);c.dataset.rect=JSON.stringify({left,top,dw,dh});
}
function draw(){view==='3d'?draw3d():draw2d();}
let timer;
function schedule(){clearTimeout(timer);timer=setTimeout(()=>update(),90);}
async function update(){
  const ticket=++generation;busy=true;$('export').disabled=true;status('Updating relief...');
  try{if(!await rasterize(ticket)||ticket!==generation)return;field=makeField(state.layers,nx,ny,state.width,physicalH,state.base);buildScene();draw();const tallest=field.reduce((a,b)=>Math.max(a,b),0);$('physicalHeight').textContent=physicalH.toFixed(1)+' mm';$('dimensions').textContent=`${state.width.toFixed(1)} × ${physicalH.toFixed(1)} × ${tallest.toFixed(1)} mm`;$('sampling').textContent=`Sample spacing: ${Math.max(state.width/nx,physicalH/ny).toFixed(2)} mm. Finer detail increases STL size.`;status('Ready to export');}
  catch(e){field=null;status(e.message);}
  finally{if(ticket===generation){busy=false;$('export').disabled=!field;}}
}
function select(index){selected=index;renderLayers();const l=state.layers[index];$('selectedName').textContent=l.name;$('height').value=l.height;$('shape').value=l.shape;$('edge').value=l.edge;$('edge').disabled=l.shape==='flat';draw2d();}
function renderLayers(){
  const wrap=$('layers');wrap.replaceChildren();$('regionCount').textContent=state.layers.length+' shapes';
  for(let i=state.layers.length-1;i>=0;i--){const l=state.layers[i],row=document.createElement('div');row.className='layer'+(selected===i?' selected':'');const box=document.createElement('input');box.type='checkbox';box.checked=l.visible;box.setAttribute('aria-label','Show '+l.name);box.onchange=()=>{l.visible=box.checked;schedule();};const b=document.createElement('button'),sw=document.createElement('span'),name=document.createElement('span');sw.className='swatch';sw.style.background=l.color;name.className='name';name.textContent=l.name;b.append(sw,name);b.onclick=()=>select(i);row.append(box,b);wrap.append(row);}
}
async function load(source,settings=null){
  const parsed=cleanSVG(source);svg=parsed;aspect=parsed.aspect;state.source=new XMLSerializer().serializeToString(parsed.root);maskKey='';field=null;
  state.layers=parsed.leaves.map((l,i)=>({name:l.name,color:l.color,height:[2,3,5,6,8,6.5][i%6],shape:i<2?'round':'flat',edge:3,visible:true}));
  if(settings){state.width=settings.width;state.base=settings.base;state.margin=settings.margin;state.resolution=settings.resolution;state.layers.forEach((l,i)=>Object.assign(l,settings.layers[i]));}
  for(const k of ['width','base','margin','resolution'])$(k).value=state[k];
  select(state.layers.length-1);await update();
  if(parsed.skipped)status('Some SVG features were skipped. Use plain filled paths.');
}
function download(data,type,name){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{await load(await f.text());}catch(err){status(err.message);}e.target.value='';};
$('demo').onclick=()=>load(demo);
for(const id of ['height','edge'])$(id).onchange=()=>{const v=Number($(id).value),minimum=id==='edge'?.25:0;if(!Number.isFinite(v)||v<minimum||v>100){$(id).value=state.layers[selected][id];return;}state.layers[selected][id]=v;schedule();};
$('shape').onchange=()=>{state.layers[selected].shape=$('shape').value;$('edge').disabled=$('shape').value==='flat';schedule();};
for(const id of ['width','base','margin','resolution'])$(id).onchange=()=>{const value=Number($(id).value),next={...state,[id]:value};if(!Number.isFinite(value)||next.width<10||next.width>1000||next.base<.5||next.base>100||next.margin<0||next.margin>100||next.margin*2>=next.width||![128,256,384].includes(next.resolution)){status('Check dimensions. The border must be less than half the width.');$(id).value=state[id];return;}state[id]=value;schedule();};
$('export').onclick=async()=>{if(busy)return;clearTimeout(timer);await update();if(!field)return;download(binarySTL(field,nx,ny,state.width,physicalH),'model/stl','relief.stl');status('STL exported in millimetres');};
$('save').onclick=()=>{const project={format:'relief-workshop',version:1,width:state.width,base:state.base,margin:state.margin,resolution:state.resolution,source:state.source,layers:state.layers.map(({name,color,height,shape,edge,visible})=>({name,color,height,shape,edge,visible}))};download(JSON.stringify(project,null,2),'application/json','relief-project.json');status('Project saved');};
$('project').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>3000000)throw Error('Project is too large.');const p=JSON.parse(await f.text());if(p.format!=='relief-workshop'||p.version!==1||typeof p.source!=='string'||!Array.isArray(p.layers))throw Error('Choose a Relief Workshop project.');if(!Number.isFinite(p.width)||p.width<10||p.width>1000||!Number.isFinite(p.base)||p.base<.5||p.base>100||!Number.isFinite(p.margin)||p.margin<0||p.margin>100||p.margin*2>=p.width||![128,256,384].includes(p.resolution))throw Error('Invalid project dimensions.');const parsed=cleanSVG(p.source);if(parsed.leaves.length!==p.layers.length)throw Error('Project region count does not match.');for(const l of p.layers)if(typeof l.name!=='string'||typeof l.color!=='string'||!Number.isFinite(l.height)||l.height<0||l.height>100||!Number.isFinite(l.edge)||l.edge<.25||l.edge>100||!['flat','bevel','round'].includes(l.shape)||typeof l.visible!=='boolean')throw Error('Invalid region settings.');await load(p.source,p);}catch(err){status(err.message);}e.target.value='';};
function setView(v){view=v;$('preview').hidden=v!=='3d';$('artwork').hidden=v!=='2d';$('view3d').classList.toggle('active',v==='3d');$('view2d').classList.toggle('active',v==='2d');$('stagehelp').textContent=v==='3d'?'Drag to rotate · Scroll to zoom':'Click a filled region to select it';draw();}
$('view3d').onclick=()=>setView('3d');$('view2d').onclick=()=>setView('2d');$('resetView').onclick=()=>{yaw=-.42;pitch=.79;zoom=1;draw();};
let pointer=null;const canvas=$('preview');canvas.onpointerdown=e=>{pointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);};canvas.onpointermove=e=>{if(!pointer)return;yaw+=(e.clientX-pointer.x)*.008;pitch=Math.max(.12,Math.min(1.5,pitch+(e.clientY-pointer.y)*.008));pointer={x:e.clientX,y:e.clientY};requestAnimationFrame(draw3d);};canvas.onpointerup=canvas.onpointercancel=()=>pointer=null;canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.4,Math.min(3,zoom*Math.exp(-e.deltaY*.001)));draw3d();};
$('artwork').onclick=e=>{const c=$('artwork');if(!c.dataset.rect)return;const r=c.getBoundingClientRect(),{left,top,dw,dh}=JSON.parse(c.dataset.rect),x=Math.round(((e.clientX-r.left)*c.width/r.width-left)/dw*nx),y=Math.round(((e.clientY-r.top)*c.height/r.height-top)/dh*ny);if(x<0||y<0||x>nx||y>ny)return;for(let i=state.layers.length-1;i>=0;i--)if(state.layers[i].visible&&state.layers[i].mask[y*(nx+1)+x]){select(i);return;}};
new ResizeObserver(()=>draw()).observe($('stage'));
load(demo).catch(e=>status(e.message));
