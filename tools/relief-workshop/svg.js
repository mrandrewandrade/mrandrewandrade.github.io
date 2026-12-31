// MIT License. Copyright (c) 2026 Andrew Andrade.
import {sampleMap} from './depth.js';
const NS = 'http://www.w3.org/2000/svg';
const shapes = new Set(['path','rect','circle','ellipse','polygon','polyline']);
const geometry = ['d','x','y','width','height','rx','ry','cx','cy','r','points','transform'];
const presentation = ['fill','fill-rule','fill-opacity','opacity','display','visibility','color'];
const element = name => document.createElementNS(NS, name);
const serialize = root => new XMLSerializer().serializeToString(root);

function lengthInPixels(text) {
  const match = /^([\d.]+)(px|mm|cm|in|pt|pc)?$/i.exec(text?.trim());
  if (!match) return NaN;
  const units = {px:1, mm:96/25.4, cm:96/2.54, in:96, pt:96/72, pc:16};
  return Number(match[1]) * units[match[2]?.toLowerCase() || 'px'];
}

export function cleanSVG(source, legacy = false) {
  if (source.length > 2000000 || /<!ENTITY/i.test(source))
    throw Error('Use a plain SVG under 2 MB without entity declarations.');
  const doc = new DOMParser().parseFromString(source,'image/svg+xml');
  const original = doc.documentElement;
  if (doc.querySelector('parsererror') || original.localName !== 'svg')
    throw Error('Choose a valid SVG file.');
  let box = (original.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4)
    box = [0,0,...['width','height'].map(k => lengthInPixels(original.getAttribute(k)))];
  if (!box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0)
    throw Error('Provide a valid SVG viewBox or absolute width and height.');
  const aspect = box[3]/box[2];
  if (aspect < .1 || aspect > 10) throw Error('Use proportions between 1:10 and 10:1.');

  const root = element('svg'), leaves = [];
  root.setAttribute('viewBox', box.join(' '));
  const paint = document.createElement('canvas');
  paint.width=paint.height=1;
  const probe=paint.getContext('2d',{willReadFrequently:true});
  let skipped = false;
  function copy(node, parent, inherited, depth) {
    if (depth > 64) throw Error('Simplify nested SVG groups before import.');
    const tag = node.localName, isRoot = node === original;
    if (['title','desc','metadata','defs'].includes(tag)) return;
    if (!isRoot && tag !== 'g' && !shapes.has(tag)) { skipped = true; return; }
    const attrs = Object.fromEntries(presentation.map(k => [k,node.getAttribute(k)]));
    for (const pair of (node.getAttribute('style') || '').split(';')) {
      const [key,value] = pair.split(':').map(s => s.trim());
      if (presentation.includes(key) && value) attrs[key] = value.replace(/\s*!important$/i,'');
      else if (['mask','clip-path','filter','transform','stroke'].includes(key)) skipped = true;
    }
    if (['mask','clip-path','filter','stroke'].some(k => node.hasAttribute(k) && node.getAttribute(k)!=='none'))
      skipped = true;
    const prop = (k, fallback) => attrs[k]?.trim() && attrs[k].trim() !== 'inherit' ? attrs[k].trim() : fallback;
    const color = prop('color',inherited.color);
    let fill = prop('fill',inherited.fill);
    if (fill.toLowerCase() === 'currentcolor') fill = color;
    const rule = prop('fill-rule',inherited.rule);
    const visibility = prop('visibility',inherited.visibility);
    const opacity = prop('fill-opacity',inherited.opacity);
    const hidden = inherited.hidden || attrs.display === 'none' || parseFloat(attrs.opacity) <= 0;
    const out = isRoot ? root : element(tag);
    for (const attr of geometry) {
      if (!shapes.has(tag) && attr !== 'transform') continue;
      const value = node.getAttribute(attr);
      if (value && !/[<>\\]|url\s*\(/i.test(value)) out.setAttribute(attr,value);
    }
    const label = node.getAttribute('data-name') || node.getAttribute('inkscape:label') ||
      node.getAttribute('aria-label') || node.getAttribute('id') || node.querySelector(':scope > title')?.textContent;
    if (!shapes.has(tag)) {
      if (!isRoot && label) out.setAttribute('data-name',label.slice(0,100));
      if (!isRoot) parent.append(out);
      for (const child of node.children) copy(child,out,{color,fill,rule,visibility,opacity,hidden},depth+1);
      return;
    }
    // Only solid colours reach the image renderer or a region swatch.
    const solid = CSS.supports('color',fill) && !/var\(|[\\;]/i.test(fill);
    if (!solid && fill !== 'none') skipped = true;
    probe.clearRect(0,0,1,1);
    probe.fillStyle=solid ? fill : 'transparent';
    probe.fillRect(0,0,1,1);
    const rgba=probe.getImageData(0,0,1,1).data;
    const empty = hidden || visibility !== 'visible' || parseFloat(opacity) <= 0 || !rgba[3];
    if (empty && !legacy) return;
    if (leaves.length >= 160) throw Error('Combine shapes to keep the SVG at 160 regions or fewer.');
    out.setAttribute('fill',empty ? 'none' : fill);
    out.setAttribute('fill-rule',rule === 'evenodd' ? 'evenodd' : 'nonzero');
    out.setAttribute('data-region',leaves.length);
    parent.append(out);
    const groupNode=parent.closest('g[data-name]');
    const group=groupNode?.getAttribute('data-name');
    const name = (label || (group||tag) + ' ' + (leaves.length+1)).slice(0,100);
    out.setAttribute('data-name',name);
    leaves.push({name,group,groupNode,color:solid ? fill : '#555', rgb:rgba.slice(0,3)});
  }
  copy(original,null,{color:'black',fill:'black',rule:'nonzero',visibility:'visible',opacity:'1',hidden:false},0);
  if (!leaves.length) throw Error('No visible fills. Convert strokes and text to filled paths first.');
  const safe = serialize(root);
  if (safe.length > 2000000) throw Error('Simplify this SVG to fit the project file.');
  return {root, leaves, aspect, source:safe, skipped};
}

async function drawSVG(svg, ctx) {
  const url = URL.createObjectURL(new Blob([serialize(svg)],{type:'image/svg+xml'}));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    ctx.drawImage(image,0,0);
  } finally { URL.revokeObjectURL(url); }
}

export async function rasterize(art, {nx,ny,width,height,margin}, cancelled, consume, order) {
  const canvas = document.createElement('canvas');
  canvas.width = nx+1;
  canvas.height = ny+1;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  const outer = element('svg');
  outer.setAttribute('width',nx+1);
  outer.setAttribute('height',ny+1);
  const masks = [];
  // One path and its ancestors per pass. Pixel centres coincide with STL vertices.
  const nodes=art.root?.querySelectorAll('[data-region]');
  for (const index of order || art.leaves.keys()) {
    if (art.leaves[index].map) {
      const {tone,mask}=sampleMap(art.leaves[index].map,{nx,ny,width,height,margin});
      if (consume) consume(mask,index,tone);
      else masks.push({tone,mask});
      continue;
    }
    const leaf=nodes[index];
    let clone = leaf.cloneNode(false);
    clone.setAttribute('fill','none' === leaf.getAttribute('fill') ? 'none' : 'black');
    for (let node=leaf.parentNode; node; node=node.parentNode) {
      const parent = node.cloneNode(false);
      parent.append(clone);
      clone = parent;
    }
    clone.setAttribute('preserveAspectRatio','none');
    clone.setAttribute('x',.5+margin*nx/width);
    clone.setAttribute('y',.5+margin*ny/height);
    clone.setAttribute('width',nx*(1-2*margin/width));
    clone.setAttribute('height',ny*(1-2*margin/height));
    outer.replaceChildren(clone);
    ctx.clearRect(0,0,nx+1,ny+1);
    const png=art.leaves[index].png;
    if (png) {
      const image=new Image();
      image.src=png;
      await image.decode();
      ctx.drawImage(image,.5+margin*nx/width,.5+margin*ny/height,nx*(1-2*margin/width),ny*(1-2*margin/height));
    } else await drawSVG(outer,ctx);
    if (cancelled()) return null;
    const pixels = ctx.getImageData(0,0,nx+1,ny+1).data;
    const mask = new Uint8Array((nx+1)*(ny+1));
    for (let i=0; i<mask.length; i++) {
      const x=i%(nx+1), y=Math.floor(i/(nx+1));
      const boundary = margin === 0 && (x===0 || x===nx || y===0 || y===ny);
      const alpha=pixels[4*i+3];
      const factor=boundary ? (x===0||x===nx?2:1)*(y===0||y===ny?2:1) : 1;
      mask[i]=Math.min(255,alpha*factor);
    }
    if (consume) consume(mask,index);
    else masks.push(mask);
  }
  return masks;
}
