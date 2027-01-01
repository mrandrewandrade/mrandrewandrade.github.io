// MIT License. Copyright (c) 2026 Andrew Andrade.
import {logoProfiles,logoSVG} from './local1212.js';
import {cleanSVG,rasterize} from './svg.js';
import {paintLayer} from './surface.js';
import {packMap,unpackMap} from './map-io.js';
import {firefighters} from './firefighters.js';

export function logoProject(){
  const parsed=cleanSVG(logoSVG);
  const layers=parsed.leaves.map(({name,color},index)=>{
    const [height,shape,edge]=logoProfiles[index];
    return {index,name,color,height,shape,edge,visible:true};
  });
  return {format:'relief-workshop',version:2,example:true,title:firefighters.title,
    width:210,base:5,margin:5,resolution:1600,units:'mm',source:parsed.source,layers};
}

// Rasterize the same 24 paths locally so the examples also work offline.
// Every transparent PNG retains the full artwork bounds, including margins.
async function logoStack(){
  const project=logoProject(),art=cleanSVG(project.source,true);
  const canvas=document.createElement('canvas');
  const w=canvas.width=800,h=canvas.height=968;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
  const pngs=[];
  await rasterize(art,{nx:w-1,ny:h-1,width:200,height:242,margin:0},()=>false,(mask,index)=>{
    const [r,g,b]=art.leaves[index].rgb;
    for(let i=0;i<mask.length;i++){
      image.data[i*4]=r;image.data[i*4+1]=g;image.data[i*4+2]=b;image.data[i*4+3]=mask[i];
    }
    ctx.putImageData(image,0,0);
    pngs.push(canvas.toDataURL('image/png'));
  });
  // Only use inert placeholders in the saved stack, just like PNG import.
  const rects=project.layers.map(l=>'<rect width="100%" height="100%" fill="'+l.color+'"/>');
  return {...project,pngs,source:'<svg viewBox="0 0 800 968">'+rects.join('')+'</svg>'};
}

async function logoHeightmap(){
  const project=logoProject(),art=cleanSVG(project.source,true);
  const w=420,h=504,grid={nx:w-1,ny:h-1,width:210,height:252,margin:5};
  const field=new Float32Array(w*h).fill(5);
  await rasterize(art,grid,()=>false,(mask,i)=>paintLayer(field,grid,5,project.layers[i],mask));
  const map=packMap({w,h,values:field.map(z=>Math.min(1,Math.max(0,(z-5)/7.5)))},'Heightmap');
  const layer={...firefighters.layers[0],smooth:0,height:7.5,name:'Combined heights'};
  return {...project,version:3,source:'',resolution:384,margin:0,layers:[layer],map};
}

let stack,combined;
export async function logoExample(kind){
  if(kind==='photo')return firefighters;
  if(kind==='stack')return stack??=await logoStack();
  if(kind==='heightmap')return combined??=await logoHeightmap();
  return logoProject();
}

export function setupExamples(el,open){
  const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(logoSVG);
  el('exampleSvg').href=src;
  el('exampleVector').src=src;
  el('exampleStack').src=src;
  const map=unpackMap(firefighters.map),c=el('examplePhoto');
  c.width=map.w;c.height=map.h;
  const ctx=c.getContext('2d'),img=ctx.createImageData(map.w,map.h);
  for(let i=0;i<map.values.length;i++){
    const v=map.values[i]*255;
    img.data[4*i]=img.data[4*i+1]=img.data[4*i+2]=v;
    img.data[4*i+3]=map.alpha?.[i]??255;
  }
  ctx.putImageData(img,0,0);
  const gray=el('exampleHeights');
  gray.width=160;gray.height=194;
  const g=gray.getContext('2d');
  g.fillStyle='#12182b';g.fillRect(0,0,160,194);
  const paths=new DOMParser().parseFromString(logoSVG,'image/svg+xml').querySelectorAll('path');
  g.scale(.4,.4);g.translate(-118,-52);
  paths.forEach((path,i)=>{
    const light=Math.round(255*logoProfiles[i][0]/7.5);
    g.fillStyle='rgb('+[light,light,light].join(',')+')';
    g.fill(new Path2D(path.getAttribute('d')),'evenodd');
  });
  for(const button of document.querySelectorAll('[data-example]'))button.onclick=()=>open(button.dataset.example);
}
