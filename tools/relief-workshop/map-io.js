// MIT License. Copyright (c) 2026 Andrew Andrade.
// Keep linear samples independent of display gamma. Browsers normally truncate
// 16-bit PNGs when reading canvas pixels, so handle grayscale scans directly.
function mapSize(w,h) {
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w*h>4200000||Math.max(w/h,h/w)>10)
    throw Error('Use a map up to 4.2 megapixels with proportions between 1:10 and 10:1.');
}
export function packMap({w,h,values,alpha},mode) {
  mapSize(w,h);
  const bytes=new Uint8Array(w*h*(alpha?3:2));
  for(let i=0;i<values.length;i++) {
    const v=Math.round(values[i]*65535);
    bytes[2*i]=v>>8; bytes[2*i+1]=v&255;
  }
  if(alpha) bytes.set(alpha,w*h*2);
  let data='';
  for(let i=0;i<bytes.length;i+=24576) data+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
  return {w,h,mode,data};
}
export function unpackMap(map) {
  const {w,h,data,mode}=map;
  mapSize(w,h);
  if(!['Heightmap','Photo','Four lights','AI depth','Scallop'].includes(mode) ||
     typeof data!=='string'||data.length>4*w*h+4) throw Error('Invalid heightmap data.');
  const raw=atob(data),n=w*h;
  if(raw.length!==2*n&&raw.length!==3*n) throw Error('Incomplete heightmap.');
  const values=new Float32Array(n),alpha=raw.length===3*n?new Uint8Array(n):null;
  for(let i=0;i<n;i++){
    values[i]=(raw.charCodeAt(i*2)*256+raw.charCodeAt(i*2+1))/65535;
    if(alpha) alpha[i]=raw.charCodeAt(2*n+i);
  }
  return {w,h,values,alpha};
}
function pngWord(v) {
  return Uint8Array.of(v>>>24,v>>>16,v>>>8,v);
}
function mapCRC(bytes) {
  let n=-1;
  for(const b of bytes) {
    n^=b;
    for(let bit=0;bit<8;bit++) n=(n>>>1)^((n&1)?0xedb88320:0);
  }
  return (~n)>>>0;
}
function mapChunk(label,bytes) {
  const body=new Uint8Array(4+bytes.length);
  body.set(new TextEncoder().encode(label)); body.set(bytes,4);
  return new Blob([pngWord(bytes.length),body,pngWord(mapCRC(body))]);
}
export async function depthPNG(values,w,h,base,range) {
  const raw=new Uint8Array((2*w+1)*h);
  for(let i=0;i<values.length;i++) {
    const v=Math.round(65535*Math.min(1,Math.max(0,(values[i]-base)/(range||1))));
    const j=2*i+Math.floor(i/w)+1;
    raw[j]=v>>8; raw[j+1]=v&255;
  }
  const zip=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
  const compressed=new Uint8Array(await new Response(zip).arrayBuffer());
  const header=Uint8Array.of(...pngWord(w),...pngWord(h),16,0,0,0,0);
  return new Blob([Uint8Array.of(137,80,78,71,13,10,26,10),mapChunk('IHDR',header),
    mapChunk('IDAT',compressed),mapChunk('IEND',[])],{type:'image/png'});
}
async function readGray16(bytes) {
  const dv=new DataView(bytes.buffer),w=dv.getUint32(16),h=dv.getUint32(20);
  mapSize(w,h);
  if(bytes[28]!==0) throw Error('Save your 16-bit grayscale PNG without interlacing.');
  const stride=bytes[25]===4?4:2,parts=[];
  for(let i=8;i+12<=bytes.length;) {
    const len=dv.getUint32(i),end=i+8+len;
    if(end+4>bytes.length||mapCRC(bytes.subarray(i+4,end))!==dv.getUint32(end)) throw Error('Damaged PNG chunk.');
    if(dv.getUint32(i+4)===0x49444154) parts.push(bytes.subarray(i+8,end));
    if(dv.getUint32(i+4)===0x74524e53) throw Error('Use an alpha channel for transparency in 16-bit PNGs.');
    i=end+4;
  }
  const reader=new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const row=w*stride+1,raw=new Uint8Array(row*h);
  let pos=0;
  while(true) {
    const {done,value}=await reader.read();
    if(done) break;
    if(pos+value.length>raw.length){ await reader.cancel(); throw Error('Oversized PNG stream.'); }
    raw.set(value,pos); pos+=value.length;
  }
  if(pos!==raw.length) throw Error('Incomplete PNG.');
  const values=new Float32Array(w*h),alpha=stride===4?new Uint8Array(w*h):null;
  for(let y=0;y<h;y++){
    const start=y*row,filter=raw[start];
    if(filter>4) throw Error('Invalid PNG filter.');
    for(let j=1;j<row;j++){
      const off=start+j,a=j>stride?raw[off-stride]:0,b=y?raw[off-row]:0,c=y&&j>stride?raw[off-row-stride]:0;
      const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);
      if(filter) raw[off]+=filter===1?a:filter===2?b:filter===3?(a+b)>>1:pa<=pb&&pa<=pc?a:pb<=pc?b:c;
    }
    for(let x=0;x<w;x++){
      const j=start+1+x*stride;
      values[y*w+x]=(raw[j]*256+raw[j+1])/65535;
      if(alpha) alpha[y*w+x]=raw[j+2];
    }
  }
  return {values,w,h,alpha};
}
export async function readPhoto(file,mode) {
  if(!file||file.size>24000000) throw Error('Choose an image under 24 MB for each input.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const png=bytes.slice(0,8).join()==='137,80,78,71,13,10,26,10';
  if(!png&&!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255))
    throw Error('Choose a PNG or JPEG image.');
  if(png&&mode==='Heightmap'&&bytes[24]===16&&[0,4].includes(bytes[25])) return readGray16(bytes);
  const image=await createImageBitmap(new Blob([bytes],{type:png?'image/png':'image/jpeg'}));
  const scale=Math.min(1,(mode==='Four lights'?800:2048)/Math.max(image.width,image.height));
  const w=Math.round(image.width*scale),h=Math.round(image.height*scale);
  const canvas=document.createElement('canvas');
  try {
    mapSize(w,h);
    canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0,w,h);
    if(mode==='AI depth') return {canvas,w,h};
    const pixels=ctx.getImageData(0,0,w,h).data,values=new Float32Array(w*h),alpha=new Uint8Array(w*h);
    for(let i=0;i<values.length;i++) {
      const j=i*4;
      values[i]=(.2126*pixels[j]+.7152*pixels[j+1]+.0722*pixels[j+2])/255;
      alpha[i]=pixels[j+3];
    }
    return {w,h,values,alpha:alpha.every(v=>v===255)?null:alpha};
  } finally {image.close();}
}
