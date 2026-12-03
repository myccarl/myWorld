import * as T from 'three';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ease=T.MathUtils.smootherstep;
export const mealDuration=7.15, showerDuration=6.80, sleepDuration=6.60;
const bites=[[.024,.059],[-.015,.020],[0,-.026]];
function biteEdge(x,n){
  return (n===1?.020:-.026)+.007*Math.sin(77*x+n)+.003*Math.cos(156*x);
}
const bitesAt=[1.20,3.02,4.84];

// A sliced outline keeps the exposed edges closed through the bun,
// fish and lettuce. The same bites remove material from each layer.
export function makeSandwich(){
  const group=new T.Group(), states=[];
  const materials=new Map();
  function material(colour){
    if(!materials.has(colour))materials.set(colour,new T.MeshStandardMaterial({color:colour,roughness:.92,side:T.DoubleSide}));
    return materials.get(colour);
  }
  function slice(width,depth,y,height,cut,colour,bevel){
    const outline=new T.Shape();
    const front=[],back=[];
    for(let j=0;j<=64;j++){
      const a=Math.PI*j/64,x=-Math.cos(a)*width,r=Math.sin(a)*depth;
      const z=cut?Math.min(r,biteEdge(x,cut)):r;
      if(z< -r)continue;
      front.push([x,-z]);back.push([x,r]);
    }
    for(const [j,[x,z]] of [...front,...back.reverse()].entries()){
      if(j)outline.lineTo(x,z);else outline.moveTo(x,z);
    }
    outline.closePath();
    const geo=new T.ExtrudeGeometry(outline,{depth:height,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:bevel,bevelThickness:bevel});
    geo.rotateX(-Math.PI/2);geo.translate(0,y,0);
    return new T.Mesh(geo,material(colour));
  }
  for(let i=0;i<3;i++){
    const layer=new T.Group();
    layer.add(slice(.091,.063,-.043,.017,i,0xd4a369,.004),
      slice(.094,.060,-.021,.021,i,0x975e36,.004),slice(.097,.064,.002,.007,i,0x617e45,.002),
      slice(.089,.061,.012,.029,i,0xd79c56,.009));
    states.push(layer);group.add(layer);
  }
  const wrap=new T.Group();
  function fold(a,b,c,d,colour){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3));
    g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();wrap.add(new T.Mesh(g,material(colour)));
  }
  fold([-.102,-.050,-.069],[.102,-.050,-.070],[.102,-.042,.047],[-.102,-.044,.048],0xe1d5b9);
  fold([-.102,-.050,-.069],[-.102,-.044,.048],[-.092,-.005,.036],[-.097,.012,-.055],0xc7b699);
  fold([.102,-.042,.047],[.102,-.050,-.070],[.097,.015,-.054],[.092,-.004,.035],0xd2c4a8);
  fold([.102,-.050,-.070],[-.102,-.050,-.069],[-.094,.012,-.054],[.094,.017,-.054],0xe0d2b4);
  group.add(wrap);
  const ray=new T.Raycaster(),towardsBun=V(0,0,-1);
  group.biteEdges=states.map((state,i)=>{
    const [x,z]=bites[i];
    // Find the crust on the actual bevel; the scalloped edge changes depth
    // after each bite, so a fixed prop-local contact drifts inside the food.
    ray.set(V(x,.028,.20),towardsBun);
    return ray.intersectObject(state.children[3],false)[0]?.point ?? V(x,.028,z);
  });
  group.biteCount=0;
  group.showBites=n=>{
    group.biteCount=n;
    states.forEach((m,i)=>{m.visible=i===n;});
    wrap.scale.set(1,n===3?.64:1,n===3?.77:1);
  };
  group.showBites(0);return group;
}

export function eatPose(l,t,injured=false){
  const food=l.props.meal,ch=l.player.ch,bones=l.pose.bones;
  const biteIndex=t>=bitesAt[2]?2:t>=bitesAt[1]?1:0;
  const phase=t-bitesAt[biteIndex];
  const lift=ease(phase,0,.67)*(1-ease(phase,1.02,1.68));
  const count=bitesAt.filter(start=>t>=start+.84).length;
  food.showBites(count);
  const take=ease(t,.10,.95),finish=ease(t,6.47,mealDuration);
  const mouth=bones.bip01_mupperlip||bones.head;
  const lip=mouth?mouth.getWorldPosition(V()):l.point(0,1.54,.10).clone();
  if(mouth===bones.head)lip.addScaledVector(l.fwd,.105);
  if(injured)lip.addScaledVector(l.right,.022);
  const q=new T.Quaternion().setFromEuler(new T.Euler(-.24*lift,ch.heading,.075-.075*take,'YXZ'));
  const edge=food.biteEdges[biteIndex].clone().applyQuaternion(q);
  const resting=l.point(-.085+.07*take,1.00+.13*take-.15*finish,.25).clone();
  food.position.copy(resting).lerp(lip.sub(edge).addScaledVector(l.fwd,.0015),lift);
  const supporting=bones.middle_01_l;
  if(supporting){
    const offset=V(-.080,-.018,-.013).applyQuaternion(q)
      .addScaledVector(l.fwd,.018).addScaledVector(T.Object3D.DEFAULT_UP,.030);
    const palmCentre=supporting.getWorldPosition(V()).sub(offset);
    food.position.lerp(palmCentre,Math.max(1-take,finish));
  }
  food.quaternion.copy(q);food.updateWorldMatrix(true,false);
  for(const [side,sign] of [['l',-1],['r',1]]){
    const grip=food.localToWorld(V(sign*.080,-.018,-.013));
    // The right hand joins the wrapped sandwich already resting on the left.
    const w=(side==='r'?ease(t,.04,.80):ease(t,0,.30))*(1-.9*finish);
    const hand=bones['middle_01_'+side];
    if(hand)grip.lerp(hand.getWorldPosition(V()),1-w);
    l.pole.copy(l.point(sign*.46,1.01+.17*lift,.015));
    l.pose.gripBar(side,grip,l.fwd,l.right,l.pole);
  }
}

export function washPose(l,t){
  const b=l.pose.bones,p=l.player.position;
  const open=ease(t,.1,.62)*(1-ease(t,.85,1.5));
  const closing=ease(t,4.86,5.45)*(1-ease(t,5.79,6.55));
  const scrub=ease(t,1.08,1.84)*(1-ease(t,4.57,5.35));
  const pulse=Math.sin(t*5.0);
  for(const [side,s] of [['r',1],['l',-1]]){
    const hand=b['hand_'+side];if(!hand)continue;
    const target=hand.getWorldPosition(V());
    const crown=b.head?.getWorldPosition(V())??p.clone().add(V(0,1.55,0));
    const shoulder=b['upperarm_'+(s>0?'l':'r')]?.getWorldPosition(V())??p.clone().add(V(0,1.29,0));
    const wet=s>0?shoulder.addScaledVector(l.fwd,.075):crown.addScaledVector(l.right,-.075).addScaledVector(l.fwd,.025);
    wet.y+=s>0?.024+.027*pulse:.045+.029*Math.cos(t*4.6);
    target.lerp(wet,scrub);
    if(s>0)target.lerp(l.services.shower.clone().add(V(.34,1.02,.52)),Math.max(open,closing));
    l.pole.copy(l.point(s*.49,1.11+.28*scrub,.02));l.pose.solve(side,false,target,l.pole);
  }
  const head=b.head?.getWorldPosition(V())??p.clone().add(V(0,1.56,0));
  const chest=b.spine_03?.getWorldPosition(V())??p.clone().add(V(0,1.34,0));
  head.sub(l.services.shower);chest.sub(l.services.shower);
  l.stall.flow(t,head,chest,ease(t,.58,1.03)*(1-ease(t,5.37,6.28)));
}

// Cache the extremal vertices of each rig in bone space. The pillow and quilt
// support the outside of the hair and boots, rather than the joint origins.
const bedContacts=new WeakMap();
function contactHull(ch,bones){
  if(bedContacts.has(ch))return bedContacts.get(ch);
  // SkinnedMesh updates its attached bind inverse in updateMatrixWorld.
  ch.object.updateMatrixWorld(true);
  const dirs=[];
  for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
    if(x||y||z)dirs.push(V(x,y,z).normalize());
  }
  const samples={},support={},inverse={};
  for(const name of ['head','foot_l','foot_r']){
    if(!bones[name])continue;
    inverse[name]=bones[name].matrixWorld.clone().invert();
    samples[name]=dirs.map(()=>({min:Infinity,point:V()}));
  }
  const v=V();
  ch.object.traverse(mesh=>{
    if(!mesh.isSkinnedMesh||mesh.userData.tailoring)return;
    const g=mesh.geometry,skin=g.attributes.skinIndex;
    const boneNames=mesh.skeleton.bones.map(b=>b.name.toLowerCase());
    for(let i=0;i<skin.count;i++){
      const name=boneNames[skin.getX(i)], cloud=samples[name];
      if(!cloud)continue;
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse[name]);
      for(let d=0;d<dirs.length;d++){
        const dot=v.dot(dirs[d]);
        if(dot<cloud[d].min){cloud[d].min=dot;cloud[d].point.copy(v);}
      }
    }
  });
  for(const [name,cloud] of Object.entries(samples))support[name]=cloud.filter(h=>Number.isFinite(h.min)).map(h=>h.point);
  bedContacts.set(ch,support);return support;
}
function lowest(bone,samples){
  if(!samples?.length)return null;
  const m=bone.matrixWorld.elements;let min=Infinity,point;
  for(const p of samples){
    const y=m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13];
    if(y<min){min=y;point=p;}
  }
  return point.clone().applyMatrix4(bone.matrixWorld);
}

export function sleepPose(l,t,dt){
  const ch=l.player.ch,b=l.pose.bones,bed=l.services.sleep,body=ch.object;
  const seated=ease(t,0,1.28)*(1-ease(t,5.19,sleepDuration));
  const recline=ease(t,1.08,2.63)*(1-ease(t,4.05,5.45));
  const rocking=Math.sin(t*1.46)*.009*recline;
  ch.heading=Math.PI/2-Math.PI*ease(t,0,.92);
  ch.play((t>.50&&t<2.00)||(t>4.61&&t<5.89)?'sit':'idle');
  body.position.set(0,0,0);ch.update(dt);
  const supine=new T.Quaternion().setFromEuler(new T.Euler(1.33,.28+rocking,0,'XYZ'));
  body.quaternion.slerp(supine,recline);
  body.updateWorldMatrix(true,true);
  const hip=b.pelvis?.getWorldPosition(V())??l.player.position.clone().add(V(0,.90,0));
  const aligned=hip.clone().lerp(bed.clone().add(V(.43-.44*recline,.108+.037*recline,-.10+.18*recline)),seated);
  body.position.add(aligned.clone().sub(hip));body.updateWorldMatrix(true,true);
  const support=contactHull(ch,b);
  if(recline>.72 && b.head && b.neck_01 && b.pelvis){
    // Tilt about the hips until the back of the head meets the pillow. The
    // head-bone origin is inside the skull and differs between the two rigs.
    const head=lowest(b.head,support.head)??b.head.getWorldPosition(V()).sub(V(0,.1,0));
    const span=Math.hypot(head.z-aligned.z,head.y-aligned.y);
    const target=bed.y+.087;
    const correction=Math.atan2(head.y-aligned.y,head.z-aligned.z)-
      Math.asin(T.MathUtils.clamp((target-aligned.y)/Math.max(.15,span),-.8,.8));
    body.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),
      T.MathUtils.clamp(correction,-.21,.21)*ease(recline,.72,1)));
    body.updateWorldMatrix(true,true);
    body.position.add(aligned.clone().sub(b.pelvis.getWorldPosition(V())));
    body.updateWorldMatrix(true,true);
  }
  // The knees fold at different depths. The lower hand lies beside the
  // pillow and the upper arm rests across the ribcage.
  if(recline>0)for(const [side,sign] of [['r',1],['l',-1]]){
    const foot=b['foot_'+side],hand=b['hand_'+side];
    if(foot){
      const to=bed.clone().add(V(sign*.115+(sign>0?.062:0),.029+(sign>0?.028:0),sign>0?-.59:-.76));
      const pole=bed.clone().add(V(sign*.24,.40,-.40));
      l.pose.solve(side,true,foot.getWorldPosition(V()).lerp(to,recline),pole);
      if(recline>.85){
        const heel=lowest(foot,support['foot_'+side]);
        if(heel){
          const lift=T.MathUtils.clamp(bed.y-.003-heel.y,-.075,.075)*ease(recline,.85,1);
          const ankle=foot.getWorldPosition(V());ankle.y+=lift;
          l.pose.solve(side,true,ankle,pole);
        }
      }
    }
    if(hand){
      const to=bed.clone().add(sign>0?V(-.09,.294,.19):V(-.18,.116,.49));
      const pole=bed.clone().add(V(sign*.39,.12,.27));
      l.pose.solve(side,false,hand.getWorldPosition(V()).lerp(to,recline),pole);
      const middle=b['middle_01_'+side];
      if(middle){
        const wrist=hand.getWorldPosition(V());
        const rest=wrist.add(sign>0?V(-.10,-.018,.046):V(-.04,-.012,.098));
        l.pose.turn(hand,middle,middle.getWorldPosition(V()).lerp(rest,recline));
      }
    }
  }
}
