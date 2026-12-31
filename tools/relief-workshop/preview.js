// MIT License. Copyright (c) 2026 Andrew Andrade.
// Orthographic software renderer. The depth buffer also records the visible region for picking.
export function makePreview(grid, field, layers) {
  const {nx,ny,width,height} = grid, stride = nx+1, count = field.length;
  const palette = layers.map(layer=>layer.rgb);
  const owners = new Int16Array(count).fill(-1);
  layers.forEach(({visible,mask},id) => {
    if (visible) for (let i=0;i<count;i++) if (mask[i]>=128) owners[i]=id;
  });
  if (grid.bounds) {
    for (let i=0;i<count;i++) {
      const x=i%stride,y=Math.floor(i/stride);
      if (y<Math.round(grid.bounds.first[x])||y>Math.round(grid.bounds.last[x])) {
        owners[i]=-1;
        field[i]=0;
      }
    }
  }
  const occlusion = new Float32Array(count);
  const dx=width/nx, dy=height/ny;
  for (let y=0;y<=ny;y++) for (let x=0;x<=nx;x++) {
    const i=y*stride+x;
    let shadow=0;
    for (let d=1;d<=8;d*=2) {
      const left=x>=d ? field[i-d] : 0;
      const back=y>=d ? field[i-stride*d] : 0;
      shadow+= Math.max(0,Math.min(1,(Math.max(left,back)-field[i])/(d*dx)));
    }
    occlusion[i]=shadow*.084;
  }
  return {...grid,field,owners,palette,occlusion,tones:layers.map(l=>l.tone),dx,dy,top:field.reduce((a,b)=>Math.max(a,b),0)};
}

export function drawModel(canvas, model, camera, selection, flat) {
  const {nx,ny,width,height,field,owners,occlusion,dx,dy,top}=model;
  const ratio=Math.min(devicePixelRatio||1,2,1400/Math.max(1,canvas.clientWidth,canvas.clientHeight));
  const w=canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio));
  const h=canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
  const ctx=canvas.getContext('2d'), frame=ctx.createImageData(w,h), pixels=frame.data;
  const picks=new Int16Array(w*h).fill(-1);
  const yaw=flat?0:camera.yaw, tilt=flat?0:camera.tilt;
  const ca=Math.cos(yaw),sa=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
  const spanX=width*Math.abs(ca)+height*Math.abs(sa);
  const spanY=(height*Math.abs(ca)+width*Math.abs(sa))*ct+top*st;
  const scale=.9*Math.min(w/spanX,h/spanY)*(flat?1:camera.zoom);
  const count=field.length, stride=nx+1;
  const X=new Float32Array(count*2),Y=new Float32Array(count*2),Z=new Float32Array(count*2);
  const depth=new Float32Array(w*h).fill(-Infinity);
  for (let i=0;i<count;i++) {
    const x=(i%stride)*dx-width/2, y=Math.floor(i/stride)*dy-height/2;
    const a=x*ca-y*sa, b=x*sa+y*ca;
    for (const j of [i,i+count]) {
      const z=(j===i?field[i]:0)-top/2;
      X[j]=w/2+a*scale;
      Y[j]=h/2+(b*ct-z*st)*scale;
      Z[j]=b*st+z*ct;
    }
  }

  function triangle(a,b,c,light,side=false) {
    const ax=X[a],ay=Y[a],u=X[b]-ax,v=Y[b]-ay,r=X[c]-ax,s=Y[c]-ay;
    const det=u*s-v*r;
    if (Math.abs(det)<1e-7) return;
    const x0=Math.max(0,Math.ceil(Math.min(ax,X[b],X[c]))),x1=Math.min(w-1,Math.max(ax,X[b],X[c]));
    const y0=Math.max(0,Math.ceil(Math.min(ay,Y[b],Y[c]))),y1=Math.min(h-1,Math.max(ay,Y[b],Y[c]));
    for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) {
      const B=((x-ax)*s-(y-ay)*r)/det, C=((y-ay)*u-(x-ax)*v)/det, A=1-B-C;
      if (A<-.00001 || B<-.00001 || C<-.00001) continue;
      const p=y*w+x, z=A*Z[a]+B*Z[b]+C*Z[c];
      if (depth[p]>=z) continue;
      depth[p]=z;
      const id=side ? -1 : owners[A>B && A>C?a:B>C?b:c];
      picks[p]=id;
      const k=p*4;
      if (flat) {
        if (id<0) {
          pixels[k]=251; pixels[k+1]=250; pixels[k+2]=243;
        } else if (model.tones[id]) {
          const tone=model.tones[id];
          pixels[k]=pixels[k+1]=pixels[k+2]=255*(A*tone[a]+B*tone[b]+C*tone[c]);
        } else {
          pixels.set(model.palette[id],k);
        }
      } else {
        const row=(y-h/2)/scale, col=(x-w/2)/scale;
        const along=row*ct+z*st;
        const grain=(along*ca-col*sa)*2.4 + 1.3*Math.sin(col*.09+along*.11)+.4*Math.sin(along*.8);
        const texture=3*Math.sin(grain)+2*Math.sin(grain*2.3)+1.8*Math.sin(grain*5.9);
        const shade=side ? light : light*(1-A*occlusion[a]-B*occlusion[b]-C*occlusion[c]);
        pixels[k]=235*shade+texture;
        pixels[k+1]=183*shade+texture-6;
        pixels[k+2]=124*shade+texture-9;
      }
      pixels[k+3]=255;
    }
  }
  // Same diagonal as the STL. A light from the upper left reveals each edge profile.
  function light(x,y,i) {
    if (flat) return 1;
    return .52+.43*(.85+.5*x+.48*y)/Math.hypot(1,x,y)+.12*field[i]/top;
  }
  for (let y=0;y<ny;y++) for (let x=0;x<nx;x++) {
    const i=y*stride+x, j=i+stride;
    if (model.bounds) continue;
    triangle(i,i+1,j,light((field[i+1]-field[i])/dx,(field[j]-field[i])/dy,i));
    triangle(j,j+1,i+1,light((field[j+1]-field[j])/dx,(field[j+1]-field[i+1])/dy,j+1));
  }
  function wall(a,b,l) {
    triangle(a,b,b+count,l,true);
    triangle(a,b+count,a+count,l,true);
  }
  if (model.bounds) {
    const {first,last}=model.bounds;
    for (let x=0;x<nx;x++) {
      let a=Math.round(first[x]),b=Math.round(first[x+1]);
      const end=Math.round(last[x]),stop=Math.round(last[x+1]);
      if (!flat) {
        wall(a*stride+x,b*stride+x+1,.66);
        wall(end*stride+x,stop*stride+x+1,.61);
      }
      while (a<end||b<stop) {
        const i=a*stride+x,j=b*stride+x+1;
        if (b===stop || (a<end && a<=b)) {
          const slope=(field[i+stride]-field[i])/dy;
          triangle(i,i+stride,j,light((field[j]-field[i]-slope*(b-a)*dy)/dx,slope,i));
          a++;
        } else {
          const slope=(field[j+stride]-field[j])/dy;
          triangle(i,j+stride,j,light((field[j]-field[i]-slope*(b-a)*dy)/dx,slope,j));
          b++;
        }
      }
    }
    if (!flat) for (const x of [0,nx]) {
      for (let y=Math.round(first[x]);y<Math.round(last[x]);y++)
        wall(y*stride+x,(y+1)*stride+x,.56);
    }
  } else if (!flat) {
    for (let x=0;x<nx;x++) {
      wall(x,x+1,.66);
      wall(ny*stride+x,ny*stride+x+1,.61);
    }
    for (let i=0;i<ny*stride;i+=stride) {
      wall(i,i+stride,.77);
      wall(i+nx,i+nx+stride,.48);
    }
  }
  // Outline the selected fill without replacing the artwork colours.
  if (flat) {
    const radius=Math.max(2,Math.round(2*ratio));
    for (let p=0;p<picks.length;p++) {
      if (picks[p]!==selection) continue;
      if (picks[p-radius]!==selection || picks[p+radius]!==selection ||
          picks[p-w*radius]!==selection || picks[p+w*radius]!==selection) {
        const outer=picks[p-1]!==selection || picks[p+1]!==selection ||
          picks[p-w]!==selection || picks[p+w]!==selection;
        pixels.set(outer?[17,24,47]:[255,255,255],p*4);
      }
    }
  }
  ctx.putImageData(frame,0,0);
  return (x,y) => {
    const rect=canvas.getBoundingClientRect();
    return picks[Math.floor((y-rect.top)*h/rect.height)*w+Math.floor((x-rect.left)*w/rect.width)];
  };
}
