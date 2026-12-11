import * as T from 'three';

export function paySlip(){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=300;
  const c=canvas.getContext('2d');c.fillStyle='#c7cbb3';c.fillRect(0,0,512,300);
  c.strokeStyle='#687568';c.strokeRect(12,12,488,276);c.lineWidth=2;
  for(const y of [65,139,203,253]){c.beginPath();c.moveTo(20,y);c.lineTo(492,y);c.stroke();}
  c.fillStyle='#42493b';c.font='bold 23px Georgia';c.fillText('GREY LOCK • PAY OFFICE',28,49);
  c.font='18px Georgia';c.fillText('HOURS ENTERED',28,103);c.fillText('WAGES PAID',280,103);
  c.font='italic 35px Georgia';c.fillText('17',93,181);c.fillText('0 s.',321,181);
  c.font='17px Georgia';c.fillText('RECEIVED BY',29,236);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const geo=new T.PlaneGeometry(.236,.139,8,4),p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setZ(i,.004*(1-Math.abs(p.getX(i))/.118));
  geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,roughness:.97}));
}
