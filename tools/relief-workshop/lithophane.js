// MIT License. Copyright (c) 2026 Andrew Andrade.
// Work from the visible artwork without lighting or height-dependent shadows.
export function artworkInk(layers,size,alphaHeight=false) {
  const ink=new Float32Array(size);
  for(const {visible,rgb,mask,tone} of layers) {
    if(!visible)continue;
    const grey=tone?0:(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2])/255;
    for(let i=0;i<size;i++){
      const a=mask[i];
      if(!a)continue;
      const dark=1-(tone?tone[i]:grey);
      ink[i]=alphaHeight&&tone&&a<255?a/254:ink[i]+(dark-ink[i])*a/255;
    }
  }
  return ink;
}

export function readLitho(s) {
  if(!s||!['min','max','cell','step'].every(k=>Number.isFinite(s[k]))||
    s.min<.1||s.max>100||s.max<=s.min||s.cell<0||s.cell>100||
    s.step<0||s.step>s.max-s.min+1e-8||typeof s.invert!=='boolean'||typeof s.alpha!=='boolean')return;
  const {min,max,cell,step,invert,alpha}=s;
  return {min,max,cell,step,invert,alpha};
}

export function flatLitho(model,settings) {
  if(model.bounds)throw Error('Choose a rectangular base for a flat lithophane.');
  if(!readLitho(settings))throw Error('Check thickness limits. Layer height must fit within the thickness range.');
  const {min,max,cell,step,invert,alpha}=settings;
  const {width,height,nx,ny,ink,alphaInk}=model;
  const input=alpha?alphaInk:ink;
  // Group grid samples into non-overlapping cells of similar physical size.
  // Keep the image footprint fixed and never invent extra source detail.
  const cols=cell?Math.min(nx,Math.round(width/cell)):nx;
  const rows=cell?Math.min(ny,Math.round(height/cell)):ny;
  if(cols<1||rows<1)throw Error('Use a smaller averaging width for this panel.');
  const field=new Float32Array((cols+1)*(rows+1));
  let low=Infinity,high=-Infinity;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const x0=Math.floor(i*(nx+1)/(cols+1)),x1=Math.floor((i+1)*(nx+1)/(cols+1));
    const y0=Math.floor(j*(ny+1)/(rows+1)),y1=Math.floor((j+1)*(ny+1)/(rows+1));
    let total=0;
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)total+=input[y*(nx+1)+x];
    const a=total/((x1-x0)*(y1-y0));
    const z=min+(max-min)*(invert?1-a:a);
    const thickness=Math.max(min,Math.min(max,step?Math.round(z/step)*step:z));
    field[j*(cols+1)+i]=thickness;
    low=Math.min(low,thickness);
    high=Math.max(high,thickness);
  }
  return {field,nx:cols,ny:rows,width,height,low,high};
}
