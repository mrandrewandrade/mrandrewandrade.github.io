// MIT License. Copyright (c) 2026 Andrew Andrade.
import {cleanSVG,rasterize} from './svg.js';
import {compactSTL,outlineBounds,paintLayer} from './surface.js';

export function pngBox(url) {
  if (typeof url!=='string' || !/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(url))
    throw Error('Only embedded PNG layers are accepted.');
  const bytes=Uint8Array.from(atob(url.slice(22,54)),c=>c.charCodeAt(0));
  if (bytes.length!==24 || bytes.slice(0,8).join(',')!=='137,80,78,71,13,10,26,10' ||
      String.fromCharCode(...bytes.slice(12,16))!=='IHDR') throw Error('Invalid PNG layer.');
  const view=new DataView(bytes.buffer),w=view.getUint32(16),h=view.getUint32(20);
  if (!w||!h||w*h>25000000||Math.max(w,h)>12000) throw Error('Use a PNG canvas up to 25 megapixels and 12,000 px per side.');
  return [w,h];
}

export async function pngStack(files) {
  if (!files.length || files.length>160 || files.reduce((n,f)=>n+f.size,0)>18000000)
    throw Error('Choose up to 160 PNG layers totalling at most 18 MB.');
  const sources=[];
  let size;
  files.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  for (const file of files) {
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(Error('Could not read '+file.name));
      reader.readAsDataURL(file);
    });
    const box=pngBox(url);
    if (size && size.join()!==box.join()) throw Error('Export every PNG with the same canvas size. Keep transparent margins.');
    size=box;
    sources.push(url);
  }
  // Persist only inert rect placeholders in SVG. PNG bytes live separately
  // and are validated again when reopening the project.
  const rects=sources.map((_,i)=>'<rect width="100%" height="100%" fill="hsl('+(i*137%360)+' 35% 50%)"/>');
  const parsed=cleanSVG('<svg viewBox="0 0 '+size.join(' ')+'">'+rects.join('')+'</svg>');
  parsed.leaves.forEach((leaf,i)=>{
    leaf.png=sources[i];
    leaf.name=files[i].name.replace(/\.png$/i,'').slice(0,100);
  });
  return {parsed,sources};
}

export async function exportSurface(art,state,grid,cancelled,progress) {
  const z=new Float32Array((grid.nx+1)*(grid.ny+1)).fill(state.base);
  const visible=state.layers.filter(l=>l.visible);
  const order=visible.map(l=>l.index);
  let bounds,done=0;
  await rasterize(art,grid,cancelled,(alpha,index,tone)=>{
    const layer=visible[done];
    if (index!==layer.index) throw Error('Layer order changed during export.');
    if (state.outline && !done) bounds=outlineBounds(alpha,grid.nx,grid.ny);
    if (!alpha.some(a=>a>=128)) throw Error('No samples in '+layer.name+'. Enlarge it or hide this layer.');
    paintLayer(z,grid,state.base,layer,alpha,tone);
    progress(++done,order.length);
  },order);
  if (cancelled()) return;
  const buffer=compactSTL(z,grid,bounds);
  // Measure the actual exported solid, including clipping at the base outline.
  const view=new DataView(buffer);
  let top=0;
  for (let pos=84+20;pos<buffer.byteLength;pos+=50)
    top=Math.max(top,view.getFloat32(pos,true),view.getFloat32(pos+12,true),view.getFloat32(pos+24,true));
  return {buffer,top};
}
