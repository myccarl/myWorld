import * as T from 'three';

export const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const ease = (u,start=0,end=1)=>T.MathUtils.smootherstep(u,start,end);
export const brass=0xb88b46, iron=0x293533, wood=0x764733, cream=0xf0dda9, ink=0x1d343b;
export function add(root,obj,x=0,y=0,z=0){
  root.add(obj);obj.position.set(x,y,z);return obj;
}
export function group(root,...pos){return add(root,new T.Group(),...pos);}
export function mesh(root,geo,tint,...pos){
  // A soft bounce on the unlit side keeps small marks legible in the storm.
  const tex=tint?.isTexture,colour=tex?0xffffff:tint;
  const mat=new T.MeshStandardMaterial({color:colour,emissive:colour,emissiveIntensity:tex ? .44:.21,
    roughness:tint===brass ? .4:.82,metalness:tint===brass ? .3:0});
  if(tex){mat.map=mat.emissiveMap=tint;mat.side=T.DoubleSide;}
  const m=add(root,new T.Mesh(geo,mat),...pos);m.receiveShadow=true;return m;
}
export function box(root,c,w,h,d,...pos){return mesh(root,new T.BoxGeometry(w,h,d),c,...pos);}
export function cyl(root,c,r,h,...pos){return mesh(root,new T.CylinderGeometry(r,r,h,24),c,...pos);}
export function ring(root,c,r,thick,...pos){
  const m=mesh(root,new T.TorusGeometry(r,thick,6,36),c,...pos);m.rotation.x=Math.PI/2;return m;
}
export function cord(root,c,r,pts){
  return mesh(root,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>V(...p))),Math.max(8,pts.length*3),r,6),c);
}
export function paint(draw,width=512,height=320){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;return texture;
}
export function plane(root,map,w,h,...pos){
  const m=mesh(root,new T.PlaneGeometry(w,h),map,...pos);m.rotation.x=-Math.PI/2;return m;
}
export function label(root,text,w,h,bg,fg,...pos){
  return plane(root,paint((c,W,H)=>{
    c.fillStyle=bg;c.fillRect(0,0,W,H);c.strokeStyle=c.fillStyle=fg;c.lineWidth=4;
    c.strokeRect(9,9,W-18,H-18);c.textAlign='center';c.textBaseline='middle';
    c.font='bold '+Math.floor(H*.54)+'px Georgia,serif';c.fillText(text,W/2,H*.53,W-45);
  },512,Math.min(512,Math.max(80,Math.round(512*h/w)))),w,h,...pos);
}
// Each insert owns its GPU handle. Draw the same 1,900 grain strokes just
// once, and let the next counter use the retained canvas.
let grain,contact;
export function surface(root){
  grain??=paint((c,w,h)=>{
    c.fillStyle='#77513a';c.fillRect(0,0,w,h);
    // Seeded grain: consecutive shots of the same counter line up.
    let seed=413;
    const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
    for(let i=0;i<1900;i++){
      const x=random()*w,y=random()*h;
      c.strokeStyle=i%2?'#2a181023':'#ffc48f21';c.lineWidth=random()*1.8;c.beginPath();c.moveTo(x,y);
      c.quadraticCurveTo(x-80,y+random()*5,x-random()*240,y);c.stroke();
    }
    for(let y=42;y<h;y+=103){
      c.fillStyle='#371e15';c.fillRect(0,y,w,2);c.fillStyle='#af8766';c.fillRect(0,y+2,w,1);
      for(const x of [65,w-73]){c.beginPath();c.arc(x,y+14,3,0,Math.PI*2);c.fillStyle='#38251b';c.fill();}
    }
  },512,512);
  plane(root,grain.clone(),1.65,1.45,0,-.001,0).material.name='Story counter';
}
export function shadow(root,w,d,x=0,y=0,z=0){
  contact??=paint(c=>{
    const g=c.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'#1c100dbb');g.addColorStop(1,'#1c100d00');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  },64,64);
  const m=plane(root,contact.clone(),w,d,x,y,z);
  m.material.transparent=true;m.material.depthWrite=false;return m;
}
