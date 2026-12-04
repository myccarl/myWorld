import * as T from 'three';

const done=new WeakMap();
const fitted=new WeakMap();
const digit=/^(thumb|index|middle|ring|pinky)_/i;
const bonesFor=/^(hand|lowerarm|thumb|index|middle|ring|pinky)_/i;
const V=()=>new T.Vector3();
const key=(a,b)=>a<b?a+':'+b:b+':'+a;
const pointKey=(p)=>[p.x,p.y,p.z].map(x=>Math.round(x*1e6)).join('/');

function jointLocation(mesh,name){
  const i=mesh.skeleton.bones.findIndex(b=>b.name.toLowerCase()===name);
  if(i<0)return null;
  return V().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrix.clone().invert());
}

function shapeEdges(mesh,mask){
  const g=mesh.geometry,{position,normal,uv,skinIndex,skinWeight}=g.attributes;
  const elsie=mesh.material.name==='Female_Adult_14 body',joints=new Map(),hands=new Map();
  const p=V(),n=V(),d=V(),radial=V();
  for(const side of ['l','r']){
    const at=name=>jointLocation(mesh,name+'_'+side);
    const w=at('hand'),elbow=at('lowerarm'),index=at('index_01'),middle=at('middle_01'),pinky=at('pinky_01');
    if(!w||!elbow||!index||!middle||!pinky)continue;
    const across=index.clone().sub(pinky),along=middle.clone().sub(w);
    const back=across.cross(along).normalize().multiplyScalar(side==='l'?1:-1);
    hands.set(side,{w,axis:w.clone().sub(elbow).normalize()});
    for(const finger of ['index','middle','ring','pinky','thumb']){
      const base=at(finger+'_01'),joint=at(finger+'_02'),tip=at(finger+'_03');
      if(!base||!joint||!tip)continue;
      const axis=tip.clone().sub(base).normalize(),out=back.clone().addScaledVector(axis,-back.dot(axis)).normalize();
      // Find the convex (outer) side of the bent joint in this hand's actual
      // rest pose. Thumb flexion uses a different plane from the other digits.
      const a=joint.clone().sub(base).normalize(),b=tip.clone().sub(joint).normalize();
      const bend=a.clone().sub(b).addScaledVector(axis,b.dot(axis)-a.dot(axis));
      if(bend.lengthSq()>.015 && finger==='thumb')out.copy(bend).normalize();
      else if(bend.lengthSq()>.015&&out.dot(bend)<0)out.negate();
      joints.set(finger+'_'+side,{joint,tip,axis,out});
    }
  }
  for(let i=0;i<position.count;i++){
    if(mask[i]<.35)continue;
    let slot=0;for(let j=1;j<4;j++)if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,slot))slot=j;
    const name=mesh.skeleton.bones[skinIndex.getComponent(i,slot)].name.toLowerCase(),side=name.slice(-1);
    p.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i).normalize();
    const art=joints.get(name.split('_')[0]+'_'+side);
    if(art){
      // Give the dorsal knuckle a soft crown and let its distal fold return
      // into the finger. Palmar pads keep their fitted edge against the paper.
      const facing=T.MathUtils.smoothstep(n.dot(art.out),.12,.85);
      if(!facing)continue;
      let depth=0;
      for(const [centre,gain,width] of [[art.joint,.00125,.0060],[art.tip,.00072,.0047]]){
        d.subVectors(p,centre);const x=d.dot(art.axis);
        depth+=gain*Math.exp(-(x*x)/(width*width))-.00034*Math.exp(-((x-width*.95)**2)/(.0022**2));
      }
      p.addScaledVector(n,depth*facing);
    }else if(elsie && uv && hands.has(side)){
      // Elsie's original sleeve turns back between U .957 and .979. The
      // folded lip and recess below it use its own painted wool throughout.
      const u=side==='l'?uv.getX(i):1-uv.getX(i),v=uv.getY(i);
      if(v<.32||v>.47||u<.94||u>.975)continue;
      const {w,axis}=hands.get(side);
      radial.subVectors(p,w);radial.addScaledVector(axis,-radial.dot(axis)).normalize();
      const lip=(u-.9579)/.0038,recess=(u-.9502)/.0029;
      const rim=.0023*Math.exp(-lip*lip)-.00065*Math.exp(-recess*recess);
      p.addScaledVector(radial,rim);
    }else continue;
    position.setXYZ(i,p.x,p.y,p.z);
  }
  position.needsUpdate=true;
  // Only the altered hands and cuffs receive the new surface normals. Keep
  // the authored torso normals, hard garment breaks and painted seams.
  const old=normal.clone();
  g.computeVertexNormals();
  for(let i=0;i<position.count;i++){
    if(!mask[i]){normal.setXYZ(i,old.getX(i),old.getY(i),old.getZ(i));continue;}
    n.fromBufferAttribute(normal,i);
    d.fromBufferAttribute(old,i).lerp(n,.60*mask[i]).normalize();
    normal.setXYZ(i,d.x,d.y,d.z);
  }
  normal.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
}

function region(mesh){
  const g=mesh.geometry,{position,skinIndex,skinWeight}=g.attributes;
  const selected=new Float32Array(position.count),sk=mesh.skeleton,meshFromBind=mesh.bindMatrix.clone().invert();
  const p=V(),arm=[];
  for(const side of ['l','r']){
    const ix=n=>sk.bones.findIndex(b=>b.name.toLowerCase()===n+'_'+side);
    const hand=ix('hand'),lower=ix('lowerarm');if(Math.min(hand,lower)<0)continue;
    const at=i=>V().setFromMatrixPosition(sk.boneInverses[i].clone().invert()).applyMatrix4(meshFromBind);
    const wrist=at(hand),axis=wrist.clone().sub(at(lower)).normalize();
    arm.push({side,wrist,axis});
  }
  if(!arm.length)return selected;
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i);
    let main='',max=0;
    for(let j=0;j<4;j++){const w=skinWeight.getComponent(i,j);if(w>max){main=sk.bones[skinIndex.getComponent(i,j)].name.toLowerCase();max=w;}}
    if(!bonesFor.test(main))continue;
    const a=arm.find(o=>main.endsWith('_'+o.side));if(!a)continue;
    const distance=p.clone().sub(a.wrist).dot(a.axis);
    // Smooth the sleeve up to 8 cm behind the wrist. More proximal jacket
    // triangles are left intact; all other meshes keep their original UVs.
    selected[i]=digit.test(main)?1:main.startsWith('hand_')?.9:T.MathUtils.smoothstep(distance,-.105,-.058);
  }
  return selected;
}

function refineGeometry(g,selected){
  const attributes=g.attributes,vertexCount=attributes.position.count;
  const positions=attributes.position,normals=attributes.normal,ix=g.index;
  if(!ix||!normals||!attributes.skinWeight)return;
  const rows={},names=Object.keys(attributes);
  for(const name of names){
    const attr=attributes[name],out=rows[name]=[];
    for(let i=0;i<attr.count;i++)for(let c=0;c<attr.itemSize;c++)out.push(attr.getComponent(i,c));
  }
  const mask=Array.from(selected),mean=new Map(),weld=[],P=V(),Q=V(),N=V(),edge=V(),curve=V(),M=V();
  for(let i=0;i<vertexCount;i++){
    P.fromBufferAttribute(positions,i);const id=pointKey(P);let n=mean.get(id);
    if(!n){n=V();mean.set(id,n);}n.add(N.fromBufferAttribute(normals,i));weld[i]=n;
  }
  for(const n of mean.values())n.normalize();
  const ids=[],midpoints=new Map();
  function middle(a,b){
    if(Math.min(mask[a],mask[b])<.02)return -1;
    const id=key(a,b);if(midpoints.has(id))return midpoints.get(id);
    const out=mask.length,amount=(mask[a]+mask[b])*.5;
    mask.push(amount);midpoints.set(id,out);
    P.fromBufferAttribute(positions,a);Q.fromBufferAttribute(positions,b);edge.subVectors(Q,P);
    // Midpoint of the Hermite edge with tangents projected onto both original
    // surface planes. The cap prevents changing the fitted grasp or cuff size.
    curve.copy(weld[b]).multiplyScalar(edge.dot(weld[b])).addScaledVector(weld[a],-edge.dot(weld[a])).multiplyScalar(.125*amount);
    curve.clampLength(0,Math.min(.0028,edge.length()*.16));M.addVectors(P,Q).multiplyScalar(.5).add(curve);
    rows.position.push(M.x,M.y,M.z);
    const aN=N.fromBufferAttribute(normals,a);aN.add(Q.fromBufferAttribute(normals,b)).normalize();
    rows.normal.push(aN.x,aN.y,aN.z);
    const weights=new Map();
    for(const i of [a,b])for(let c=0;c<4;c++){
      const joint=attributes.skinIndex.getComponent(i,c),w=attributes.skinWeight.getComponent(i,c);
      if(w)weights.set(joint,(weights.get(joint)||0)+w);
    }
    const top=[...weights].sort((l,r)=>r[1]-l[1]).slice(0,4),sum=top.reduce((s,v)=>s+v[1],0)||1;
    for(let c=0;c<4;c++){rows.skinIndex.push(top[c]?.[0]??0);rows.skinWeight.push((top[c]?.[1]??0)/sum);}
    for(const name of names){
      if(['position','normal','skinIndex','skinWeight'].includes(name))continue;
      const attr=attributes[name];for(let c=0;c<attr.itemSize;c++)rows[name].push((attr.getComponent(a,c)+attr.getComponent(b,c))*.5);
    }
    return out;
  }
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2),ab=middle(a,b),bc=middle(b,c),ca=middle(c,a);
    if(ab<0&&bc<0&&ca<0){ids.push(a,b,c);continue;}
    if(ab>=0&&bc>=0&&ca>=0){ids.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);continue;}
    // An edge is split when both endpoints are selected, so a boundary
    // triangle can only have a single split edge.
    if(ab>=0)ids.push(a,ab,c,ab,b,c);
    else if(bc>=0)ids.push(b,bc,a,bc,c,a);
    else ids.push(c,ca,b,ca,a,b);
  }
  const geom=new T.BufferGeometry();
  for(const name of names){
    const Attr=name==='skinIndex'?T.Uint16BufferAttribute:T.Float32BufferAttribute;
    geom.setAttribute(name,new Attr(rows[name],attributes[name].itemSize));
  }
  geom.setIndex(ids);geom.computeBoundingBox();geom.computeBoundingSphere();
  return {geometry:geom,mask};
}

// Portrait proposal only. Operate on the real bind-space glove/skin/sleeve
// triangles so existing animation, paper contacts, dyes and texture seams follow.
export function refinePortraitHands(root,levels=2){
  if(!root)return;
  if(done.has(root))return done.get(root);
  const changed=[];
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||!/(?:^|\s)body$/i.test(mesh.material?.name||'')||!mesh.geometry.index||mesh.geometry.userData.portraitHands)return;
    let mask=region(mesh);if(!mask.some(x=>x>.1))return;
    const original=mesh.geometry;
    for(let i=0;i<(levels===1?1:2);i++){
      const next=refineGeometry(mesh.geometry,mask);if(!next)break;
      const old=mesh.geometry;mesh.geometry=next.geometry;mask=next.mask;
      if(i)old.dispose();
    }
    if(mesh.geometry===original)return;
    shapeEdges(mesh,mask);
    mesh.geometry.userData.portraitHands=true;
    changed.push({mesh,original,refined:mesh.geometry});
  });
  const restore=()=>{
    for(const {mesh,original,refined} of changed){
      if(mesh.geometry===refined)mesh.geometry=original;
      refined.dispose();
    }
    changed.length=0;done.delete(root);
  };
  done.set(root,restore);return restore;
}

// Fit the frozen reading pose against the actual bowed sheet. Positive Z is
// the printed face. Leave one thumb/index pinch at its lower-left margin.
export async function fixLedgerGrip(scene){
  const root=scene.getObjectByName('weigh_actor_elsie'),sheet=scene.getObjectByName('Weigh room blue counterfoil');
  if(!root||!sheet?.visible)return;
  if(fitted.has(root))return fitted.get(root);
  const {ContactPose}=await import(new URL('js/world/leisure_pose.js',document.baseURI).href);
  const pose=new ContactPose({chainOnly:true});pose.bind({object:root});
  let skin;root.traverse(o=>{if(o.isSkinnedMesh&&o.material?.name==='Female_Adult_14 body')skin=o;});
  if(!skin)return;
  const b=pose.bones,attr=skin.geometry.attributes,parts=new Map(),normal=new T.Vector3(0,0,1);
  const world=p=>p.applyMatrix4(sheet.matrixWorld),toPaper=sheet.matrixWorld.clone().invert();
  const local=o=>o.getWorldPosition(V()).applyMatrix4(toPaper);
  const vertex=(i,p)=>skin.getVertexPosition(i,p).applyMatrix4(skin.matrixWorld).applyMatrix4(toPaper);
  const P=V(),Q=V(),fold=x=>.008*Math.max(0,1-Math.abs(x)/.1225);
  scene.updateMatrixWorld(true);
  for(let i=0;i<attr.position.count;i++){
    let j=0;for(let k=1;k<4;k++)if(attr.skinWeight.getComponent(i,k)>attr.skinWeight.getComponent(i,j))j=k;
    const name=skin.skeleton.bones[attr.skinIndex.getComponent(i,j)].name.toLowerCase();
    if(!bonesFor.test(name))continue;
    if(!parts.has(name))parts.set(name,[]);parts.get(name).push(i);
  }
  const surfaceGap=(indices,side)=>{
    scene.updateMatrixWorld(true);
    let gap=Infinity;
    for(const i of indices){
      vertex(i,P);if(Math.abs(P.x)>.1225||Math.abs(P.y)>.077)continue;
      gap=Math.min(gap,side*(P.z-fold(P.x)));
    }
    return gap;
  };
  function shiftWrist(side,offset,roll=0){
    const wrist=b['hand_'+side],rotation=wrist.getWorldQuaternion(new T.Quaternion());
    const elbow=b['lowerarm_'+side].getWorldPosition(V());
    pose.solve(side,false,world(local(wrist).add(offset)),elbow);
    if(roll)rotation.premultiply(new T.Quaternion().setFromAxisAngle(normal.clone().transformDirection(sheet.matrixWorld),roll));
    pose.orient(wrist,rotation);
  }
  const tracing=local(b.index_03_r);
  const right=[...parts].filter(([n])=>n.endsWith('_r')).flatMap(([,indices])=>indices);
  const collision=surfaceGap(right,1);
  shiftWrist('r',normal.clone().multiplyScalar(T.MathUtils.clamp(.006-collision,0,.065)));
  // Turn the supporting palm to run along the margin. This takes the three
  // loose fingers out of the sheet without forcing them into a closed fist.
  shiftWrist('l',new T.Vector3(-.015,.021,.002),.48);
  function finger(side,name,anchor,into,pole,contact=0){
    const bones=[1,2,3].map(i=>b[name+'_0'+i+'_'+side]),end=bones[2],indices=parts.get(end.name.toLowerCase());
    if(!indices?.length)return;
    scene.updateMatrixWorld(true);
    const start=end.getWorldPosition(V()),dir=V();let length=0;
    for(const i of indices){
      skin.getVertexPosition(i,P).applyMatrix4(skin.matrixWorld).sub(start);
      if(P.lengthSq()>length){length=P.lengthSq();dir.copy(P);}
    }
    length=Math.sqrt(length);
    dir.normalize().applyQuaternion(end.getWorldQuaternion(new T.Quaternion()).invert());
    const aim=into.normalize().transformDirection(sheet.matrixWorld);
    const bend=world(pole);
    for(let attempt=0;attempt<(contact?3:1);attempt++){
      const pad=world(anchor.clone()),goal=pad.clone().addScaledVector(aim,-length);
      pose.solveChain(...bones,goal,bend);
      const rotation=end.getWorldQuaternion(new T.Quaternion());
      const rotationToPad=new T.Quaternion().setFromUnitVectors(P.copy(dir).applyQuaternion(rotation).normalize(),
        Q.copy(pad).sub(end.getWorldPosition(V())).normalize());
      pose.orient(end,rotation.premultiply(rotationToPad));
      if(!contact)break;
      const gap=surfaceGap(indices,contact);
      if(!Number.isFinite(gap)||Math.abs(.001-gap)<.00075)break;
      anchor.z+=contact*T.MathUtils.clamp(.001-gap,-.008,.008);
    }
  }
  // Keep the tracing fingertip on the printed line; its sleeve, palm and
  // inactive fingers stay clear when viewed from the reverse.
  const traceX=T.MathUtils.clamp(tracing.x+.015,-.070,.065),traceY=T.MathUtils.clamp(tracing.y,-.040,.040);
  finger('r','index',new T.Vector3(traceX,traceY,fold(traceX)+.002),
    new T.Vector3(-.78,.12,-.61),new T.Vector3(traceX+.055,traceY-.022,.080),1);
  // Curl the unladen fingers loosely along the margin. Preserve the actual
  // knuckle spacing; the successive fingertips fall at different heights.
  for(const [name,extension] of [['middle',.047],['ring',.039],['pinky',.031]]){
    const base=local(b[name+'_01_l']);
    const tip=base.clone().add(new T.Vector3(-.008,extension,-.016));
    finger('l',name,tip,new T.Vector3(-.38,.25,.89),base.clone().add(new T.Vector3(-.012,.035,-.046)));
  }
  const x=-.117,y=-.055;
  finger('l','index',new T.Vector3(x,y,fold(x)-.002),new T.Vector3(.28,.17,.95),new T.Vector3(-.146,-.040,-.054),-1);
  finger('l','thumb',new T.Vector3(x-.001,y+.003,fold(x)+.002),new T.Vector3(.23,.21,-.95),new T.Vector3(-.161,-.069,.045),1);
  scene.updateMatrixWorld(true);
  const restore=()=>{pose.reset();scene.updateMatrixWorld(true);fitted.delete(root);};
  fitted.set(root,restore);return restore;
}
