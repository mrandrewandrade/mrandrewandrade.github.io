// MIT License. Copyright (c) 2026 Andrew Andrade.
// Artwork coordinates are mm from the top left. DXF uses a bottom-left origin.
const numberText=n=>String(+n.toFixed(5));

export function makePattern(model,base,options) {
  const {width:w,height:h,nx,ny,field,top}=model;
  const {mode,pitch,angle,minDot,maxDot,inset,invert,opening,rays}=options;
  const dots=mode==='dots',test=mode==='test',burst=mode==='burst';
  const marks=[],cx=w/2,cy=h/2;
  const valid=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
  if(!['dots','hatch','cross','burst','test'].includes(mode)) throw Error('Choose a pattern.');
  if(model.bounds) throw Error('Use a rectangular base for pattern exports. The pattern needs a flat blank.');
  if(!valid(inset,0,Math.min(cx,cy))||Math.min(cx,cy)-inset<.5)
    throw Error('Reduce the edge margin to leave room for artwork.');
  if(!burst&&!valid(pitch,.05,100)) throw Error('Set spacing between 0.05 and 100 mm.');
  if(!dots&&!test&&!valid(angle,0,360)) throw Error('Set the angle from 0 to 360 degrees.');
  if(dots&&(!valid(maxDot,.01,100)||(!options.fixed&&!valid(minDot,.01,maxDot))||maxDot>=pitch))
    throw Error('Use positive diameters, smallest first. Keep the largest below the spacing.');
  const tooMany='Pattern too dense. Increase spacing or reduce the model size.';
  function add(mark) {
    if(marks.length>=20000) throw Error(tooMany);
    marks.push(mark);
  }
  const span=top-Math.fround(base);
  // Sample the combined relief before display lighting, including all visible layers.
  function level(x,y) {
    const u=Math.min(nx,Math.max(0,x*nx/w)),v=Math.min(ny,Math.max(0,y*ny/h));
    const i=Math.min(nx-1,Math.floor(u)),j=Math.min(ny-1,Math.floor(v));
    const k=j*(nx+1)+i, f=u-i,g=v-j;
    const z=(field[k]*(1-f)+field[k+1]*f)*(1-g)+(field[k+nx+1]*(1-f)+field[k+nx+2]*f)*g;
    const a=Math.max(0,Math.min(1,(z-Math.fround(base))/span));
    return invert?1-a:a;
  }
  const rad=angle*Math.PI/180;
  let note='';
  if(burst) {
    const radius=Math.min(cx,cy)-inset;
    if(!Number.isInteger(rays)||!valid(rays,3,720)||!valid(opening,.1,2*radius-.1))
      throw Error('Use 3 to 720 rays and a centre diameter smaller than the ring.');
    for(let i=0;i<rays;i++) {
      const a=rad+i*2*Math.PI/rays,dx=Math.cos(a),dy=Math.sin(a);
      add([cx+opening*dx/2,cy+opening*dy/2,cx+radius*dx,cy+radius*dy]);
    }
    note='Inner spacing '+numberText(opening*Math.sin(Math.PI/rays))+' mm. Check for overlapping grooves.';
  } else if(test) {
    const gap=Math.min(2,(w-2*inset)/14),size=Math.min(h-2*inset,(w-2*inset-3*gap)/4);
    const steps=[1,1.5,2,3].map(f=>f*pitch);
    if(size<steps[3]*2) throw Error('Reduce spacing or edge margin to fit all four samples.');
    steps.forEach((step,i)=>{
      const x=cx+(i-1.5)*(size+gap),n=Math.floor(size/step);
      for(let j=0;j<n;j++) {
        const y=cy+(j-(n-1)/2)*step;
        add([x-size/2,y,x+size/2,y]);
      }
    });
    note='Left to right · '+steps.map(numberText).join(' / ')+' mm between lines.';
  } else if(span<=0) throw Error('Show a layer with some height to create a pattern.');
  else if(dots) {
    const cols=1+Math.floor((w-inset*2-maxDot)/pitch),rows=1+Math.floor((h-inset*2-maxDot)/pitch);
    if(cols<1||rows<1)throw Error('No marks fit. Reduce diameter or margin.');
    if(cols*rows>100000) throw Error(tooMany);
    const errors=options.fixed?new Float32Array(cols*rows):null;
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const x=cx+(i-(cols-1)/2)*pitch,y=cy+(j-(rows-1)/2)*pitch;
      const tone=level(x,y);
      if(errors) {
        // Floyd-Steinberg error diffusion preserves tones with one spot size.
        const idx=j*cols+i,value=tone+errors[idx],mark=value>=.5;
        if(mark)add([x,y,maxDot/2]);
        const residual=(value-Number(mark))/16;
        if(i+1<cols)errors[idx+1]+=7*residual;
        if(j+1<rows) {
          if(i>0)errors[idx+cols-1]+=3*residual;
          errors[idx+cols]+=5*residual;
          if(i+1<cols)errors[idx+cols+1]+=residual;
        }
      } else if(tone>.005) {
        // Circle area, rather than diameter, is linear in tone.
        const diameter=Math.sqrt(minDot**2+tone*(maxDot**2-minDot**2));
        add([x,y,diameter/2]);
      }
    }
    note='Minimum gap '+numberText(pitch-maxDot)+' mm. Check the smallest circle against your cutter.';
  } else {
    // Clip infinite parallel lines to the inset rectangle. Stagger the tone
    // thresholds across each group of four to vary density without tiny dots.
    const rx=cx-inset,ry=cy-inset,step=.5*Math.min(w/nx,h/ny);
    let budget=4000000;
    function hatch(a,second) {
      const u=Math.cos(a),v=Math.sin(a),n=Math.floor((rx*Math.abs(v)+ry*Math.abs(u))/pitch);
      for(let i=-n;i<=n;i++) {
        const x=-i*pitch*v,y=i*pitch*u;
        let lo=-Infinity,hi=Infinity;
        for(const [p,d,r] of [[x,u,rx],[y,v,ry]]) {
          if(Math.abs(d)<1e-10) {if(Math.abs(p)>r) hi=-Infinity; continue;}
          const a=(-r-p)/d,b=(r-p)/d;
          lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b));
        }
        if(hi-lo<.05) continue;
        const count=Math.ceil((hi-lo)/step);
        budget-=count;
        if(budget<0) throw Error(tooMany);
        const threshold=[.08,.6,.34,.85][(i%4+4)%4];
        const cut=mode==='cross'?(second ? .5+threshold/2 : threshold/2):threshold;
        let start=null;
        for(let j=0;j<=count;j++) {
          const t=lo+(hi-lo)*j/count;
          const on=j<count&&level(cx+x+u*(t+(hi-lo)/count/2),cy+y+v*(t+(hi-lo)/count/2))>=cut;
          if(on&&start===null) start=t;
          if(!on&&start!==null) {
            if(t-start>=.05) add([cx+x+u*start,cy+y+v*start,cx+x+u*t,cy+y+v*t]);
            start=null;
          }
        }
      }
    }
    hatch(rad,false);
    if(mode==='cross') hatch(rad+Math.PI/2,true);
    note='Smallest line spacing '+numberText(pitch)+' mm. Dark marks show engraving.';
  }
  if(!marks.length) throw Error('No marks fit. Reduce spacing or margin, or try inverting the tones.');
  return {width:w,height:h,mode,marks,note};
}

export function drillCentres({height,marks,mode}) {
  if(mode!=='dots')throw Error('Choose halftone dots for drill centres.');
  // Match the DXF bottom-left origin. Diameter describes the artwork only.
  return ['x_from_left_mm,y_from_bottom_mm,target_diameter_mm',
    ...marks.map(([x,y,r])=>[x,height-y,2*r].map(numberText).join(','))].join('\r\n')+'\r\n';
}

export function patternSVG({width,height,marks}) {
  const w=numberText(width),h=numberText(height);
  const shapes=marks.map(m=>{
    const [x,y,a,b]=m.map(numberText);
    return m.length===3?'<circle cx="'+x+'" cy="'+y+'" r="'+a+'"/>':
      '<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" stroke="black" stroke-width="0.1"/>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'mm" height="'+h+'mm" viewBox="0 0 '+w+' '+h+'">\n'+shapes.join('\n')+'\n</svg>\n';
}

export function patternDXF({height,marks}) {
  // R2000, millimetres. No frame entities or implicit perimeter operation.
  const data=[0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',
    0,'SECTION',2,'ENTITIES'];
  let id=256;
  for(const mark of marks) {
    const [x,y,a,b]=mark,dot=mark.length===3;
    data.push(0,dot?'CIRCLE':'LINE',5,(id++).toString(16).toUpperCase(),100,'AcDbEntity',8,'0',
      100,dot?'AcDbCircle':'AcDbLine',10,numberText(x),20,numberText(height-y),30,0);
    if(dot) data.push(40,numberText(a));
    else data.push(11,numberText(a),21,numberText(height-b),31,0);
  }
  return data.concat([0,'ENDSEC',0,'EOF','']).join('\r\n');
}
