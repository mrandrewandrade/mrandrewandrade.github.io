// MIT License. Copyright (c) 2026 Andrew Andrade.
import {normalize} from './depth.js';

// Run only after explicit opt-in. No network calls during project load.
// Load immutable, digest-checked inputs before sending any pixels to the worker.
const ortBase='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const depthAssets=[
  [ortBase+'ort.wasm.min.js','65e09376df69107e881b5c34d2d37aed333a366b6d941073ec518168e269b87d'],
  [ortBase+'ort-wasm-simd-threaded.mjs','30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8'],
  [ortBase+'ort-wasm-simd-threaded.wasm','71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4'],
  ['https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx',
    'fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d']
];
async function depthWorker() {
  self.onmessage=async ({data:{mjs,wasm,weights,input,width,height}})=>{
    try {
      ort.env.wasm.numThreads=1;
      ort.env.wasm.wasmPaths={
        mjs:URL.createObjectURL(new Blob([mjs],{type:'text/javascript'})),
        wasm:URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))
      };
      const session=await ort.InferenceSession.create(weights,{executionProviders:['wasm']});
      const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,height,width])});
      const prediction=out[session.outputNames[0]];
      self.postMessage({values:prediction.data,w:prediction.dims.at(-1),h:prediction.dims.at(-2)});
    } catch(e) { self.postMessage({error:String(e.message||e)}); }
  };
}
export async function estimateDepth(canvas,signal,onReady) {
  if(!globalThis.crypto?.subtle) throw Error('Use HTTPS or the offline HTML in a current browser for AI depth.');
  const assets=await Promise.all(depthAssets.map(async ([url,expected])=>{
    const res=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache'});
    if(!res.ok) throw Error('Model download failed. Try Photo for offline use.');
    const data=await res.arrayBuffer();
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    if(Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')!==expected)
      throw Error('The model or runtime did not match the expected version.');
    return data;
  }));
  signal.throwIfAborted();
  onReady();
  const w=canvas.width,h=canvas.height,scale=518/Math.max(w,h);
  const width=14*Math.round(w*scale/14),height=14*Math.round(h*scale/14);
  const small=document.createElement('canvas');
  small.width=width;small.height=height;
  const ctx=small.getContext('2d');
  ctx.drawImage(canvas,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height).data,n=width*height,input=new Float32Array(n*3);
  for(let c=0;c<3;c++) for(let i=0;i<n;i++)
    input[c*n+i]=(pixels[4*i+c]/255-[.485,.456,.406][c])/[.229,.224,.225][c];
  const url=URL.createObjectURL(new Blob([assets[0],'\n;('+depthWorker.toString()+')()'],{type:'text/javascript'}));
  let worker,timer;
  try {
    worker=new Worker(url);
    const depth=await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('Estimation timed out. Try a faster device or Photo.')),150000);
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      worker.onerror=()=>reject(Error('The browser could not start the local AI worker.'));
      worker.postMessage({mjs:assets[1],wasm:assets[2],weights:assets[3],input,width,height},[...assets.slice(1),input.buffer]);
    });
    if(depth.values.length!==depth.w*depth.h) throw Error('Unexpected depth dimensions.');
    // Undo the multiple-of-14 sizing used by the vision transformer.
    const W=Math.round(w*scale),H=Math.round(h*scale),values=normalize(depth.values);
    const result=new Float32Array(W*H);
    for(let i=0;i<result.length;i++){
      const x=Math.round(i%W*(depth.w-1)/(W-1)),y=Math.round(Math.floor(i/W)*(depth.h-1)/(H-1));
      result[i]=values[y*depth.w+x];
    }
    return {w:W,h:H,values:result};
  } finally {
    clearTimeout(timer);
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}
