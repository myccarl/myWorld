import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {paint} from './story_objects.js';
import {getConfig} from '../config.js';
import {playerVariants} from '../../story/cast.js';
import {Humanoid,loadGltfCharacter} from './character.js';
import {ContactPose} from './leisure_pose.js';
import {YardRecovery} from './yard_recovery.js';
import {followGrip} from './story_hands.js';
import {placeWeighActor} from './weigh_room_motion.js';
import {holdCounterfoil,pinchCounterfoilEdge} from './weigh_paper.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
const cast={
  joe:{model:'rb_work_joe',height:1.72,top:0x5c4a39,skin:0xbd8b76,hair:0x817264},
  clerk:{model:'rb_work_peake',height:1.69,top:0x776b59,skin:0xbb9274,hair:0x514138},
  victor:{model:'rb_suit_victor',height:1.76,top:0x262932,skin:0xdab59d,hair:0x312b25},
  slater:{model:'rb_work_slater',height:1.86,top:0x646562,skin:0xcaaa91,hair:0x453c33},
  elsie:{model:'rb_suit_elsie',height:1.65,top:0x743c39,skin:0xe0bda8,hair:0x443026},
  hero:{model:'rb_suit_hero',height:1.78,top:0x4b5149,skin:0xd7b39a,hair:0x403931},
  player:{height:1.81,top:0x494640,skin:0xc5a086,hair:0x392c24}
};

function paperCopy(){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=160;
  const c=canvas.getContext('2d');
  c.fillStyle='#86aabd';c.fillRect(0,0,256,160);
  c.fillStyle='#365563';c.font='bold 16px Georgia';c.fillText('GREY LOCK WHARF',16,25);
  c.font='11px monospace';c.fillText('WAGE COUNTERFOIL   No. 27',16,45);
  c.strokeStyle='#58798a';c.lineWidth=1;
  for(let y=57;y<142;y+=19){c.beginPath();c.moveTo(14,y);c.lineTo(240,y);c.stroke();}
  c.fillText('27 BAGS     3 / 4',18,72);c.fillText('86 POUNDS   8 SHILLINGS',18,92);
  c.font='italic 13px Georgia';c.fillText('Received',150,128);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const geo=new T.PlaneGeometry(.245,.154,8,6),p=geo.attributes.position;
  p.setUsage(T.DynamicDrawUsage);
  for(let i=0;i<p.count;i++)p.setZ(i,.008*(1-Math.abs(p.getX(i))/.1225));
  geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshStandardMaterial({map:tex,color:0xe0f5ff,roughness:.94,side:T.DoubleSide}));
}

// The upper edge is unsupported. It gives under its own weight, lags
// behind a lift, then settles. The crease, tracing row and pinches stay put.
function paperEdge(page){
  const previous=V(),lastNormal=V(),normal=V(),v=V();
  const pos=page.geometry.attributes.position;
  let visible=false,deflection=0;
  return (held,dt)=>{
    normal.set(0,0,1).applyQuaternion(page.quaternion);
    const speed=held&&visible&&dt>0?v.copy(page.position).sub(previous).dot(normal)/dt:0;
    const turn=held&&visible&&dt>0?(normal.y-lastNormal.y)/dt:0;
    const target=held?T.MathUtils.clamp(-.006*normal.y-.020*speed-.0035*turn,-.023,.023):0;
    const next=!held||!visible?target:T.MathUtils.damp(deflection,target,13,dt);
    visible=held;previous.copy(page.position);lastNormal.copy(normal);
    if(Math.abs(next-deflection)<.00008)return;
    deflection=next;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i)/.1225,free=T.MathUtils.smoothstep(pos.getY(i),.026,.077);
      pos.setZ(i,.008*(1-Math.abs(x))+free*free*deflection*(.72+.28*x));
    }
    pos.needsUpdate=true;page.geometry.computeVertexNormals();
  };
}

// 远景、近景与餐巾插镜共享同一份静态网格和材质。各场景只拥有自己的实例。
export async function roomCasting(){
  const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync('assets/props/weigh_casting.glb');
  gltf.scene.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=true;o.receiveShadow=true;
    const m=o.material;
    m.emissive.copy(m.color).multiplyScalar(m.map?.028:.15);
    if(m.map)m.emissiveMap=m.map;
  });
  return gltf.scene;
}

// 右手动画用局部空间接触点。每根手指只转动原骨骼，不平移关节。
const propFingers={
  index:[[-.018,-.012,.013],[.003,-.012,.017],[.017,-.011,.007]],
  middle:[[-.017,-.033,-.009],[.003,-.034,-.009],[.018,-.033,-.024]],
  ring:[[-.017,-.052,-.015],[.003,-.052,-.017],[.018,-.051,-.032]],
  pinky:[[-.016,-.069,-.024],[.002,-.07,-.025],[.015,-.07,-.041]],
  thumb:[[.016,.002,-.054],[.023,.001,-.034],[.018,.001,-.012]]
};
const palm=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V(0,0,1),V(1,0,0),V(0,1,0)));
function fitHand(ik,prop,point,pole){
  const bone=ik.bones.index_01_r,frame=ik.handFrames?.r;
  if(!bone||!frame)return;
  const q=prop.getWorldQuaternion(new T.Quaternion()).multiply(palm).multiply(frame);
  const local=V(-.024,-.009,-.024);
  ik.placePalm('r',bone,prop.localToWorld(point.copy(local)),q,pole,1);
  followGrip(prop,local,bone.getWorldPosition(point));
  for(const [name,targets] of Object.entries(propFingers)){
    const joints=ik.digits.r[name];
    for(let i=0;i<3;i++){
      const b=joints[i];if(!b)continue;
      const start=b.getWorldPosition(V()),world=b.getWorldQuaternion(new T.Quaternion());
      const axis=i===2?ik.tipAxes[b.name].clone().applyQuaternion(world):joints[i+1].getWorldPosition(V()).sub(start);
      const ray=prop.localToWorld(V().fromArray(targets[i])).sub(start);
      ik.orient(b,world.premultiply(new T.Quaternion().setFromUnitVectors(axis.normalize(),ray.normalize())));
    }
  }
}

export function releaseObject(obj){
  obj.removeFromParent();
  const materials=new Set(),geometry=new Set(),textures=new Set(),skeletons=new Set();
  obj.traverse(o=>{
    if(!o.isMesh)return;
    geometry.add(o.geometry);
    for(const m of [].concat(o.material))materials.add(m);
    if(o.skeleton)skeletons.add(o.skeleton);
  });
  for(const m of materials){for(const v of Object.values(m))if(v?.isTexture)textures.add(v);m.dispose();}
  for(const tex of textures)tex.dispose();
  for(const g of geometry)g.dispose();
  for(const s of skeletons)s.dispose();
}

// Extend the original jacket at its side seams. Two open fronts and a walking
// vent let the trousers show through; both panels sample the jacket's own UVs.
function coatHem(body){
  const sk=body.skeleton,idx=name=>sk.bones.findIndex(b=>b.name.toLowerCase()===name);
  const pelvis=idx('pelvis'),left=idx('thigh_l'),right=idx('thigh_r');
  if([pelvis,left,right].some(i=>i<0)||!body.geometry.attributes.uv)return;
  const source=body.geometry,section=new T.BufferGeometry(),subset=[];
  const pos=source.attributes.position,ix=source.index;
  for(let i=0;i<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    const y0=pos.getY(a),y1=pos.getY(b),y2=pos.getY(c);
    if(Math.min(y0,y1,y2)<1.18 && Math.max(y0,y1,y2)>.94)subset.push(a,b,c);
  }
  section.setAttribute('position',pos);section.setAttribute('uv',source.attributes.uv);section.setIndex(subset);
  const probe=new T.Mesh(section,new T.MeshBasicMaterial({side:T.DoubleSide}));
  const ray=new T.Raycaster(),origin=V(),dir=V();ray.near=.045;ray.far=.34;
  const surface=(a,y)=>{
    ray.set(origin.set(0,y,0),dir.set(Math.sin(a),0,Math.cos(a)));
    return ray.intersectObject(probe,false).at(-1);
  };
  const xyz=[],uv=[],joints=[],weights=[],indices=[],segments=15,rows=4;
  for(const side of [-1,1]){
    const base=xyz.length/3;
    for(let j=0;j<=rows;j++)for(let i=0;i<=segments;i++){
      const t=j/rows,u=i/segments;
      const opening=.13+.70*t,vent=.016+.12*t;
      const a=side*T.MathUtils.lerp(opening,Math.PI-vent,u);
      const waist=surface(a,.987-.036*t),cloth=surface(a,1.015+.153*t);
      const r=(waist?.distance??.176)+.004+t*(.012+.007*Math.cos(5*a));
      const y=1.012-t*(.281+.073*Math.sin(u*Math.PI*.84))+.015*t*Math.cos(a*2);
      xyz.push(Math.sin(a)*r,y,Math.cos(a)*r);
      const p=cloth?.uv??waist?.uv;uv.push(p?.x??u,p?.y??t);
      const follow=.54*t,lateral=T.MathUtils.smoothstep(Math.sin(a),-.22,.22);
      joints.push(pelvis,left,right,0);weights.push(1-follow,lateral*follow,(1-lateral)*follow,0);
      if(i&&j){
        const k=base+j*(segments+1)+i,v=k-segments-1;
        if(side>0)indices.push(v-1,k-1,k,v-1,k,v);
        else indices.push(v-1,k,k-1,v-1,v,k);
      }
    }
  }
  probe.material.dispose();section.dispose();
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  g.setIndex(indices);g.computeVertexNormals();
  const m=body.material.clone();m.side=T.DoubleSide;m.onBeforeCompile=body.material.onBeforeCompile;
  m.customProgramCacheKey=body.material.customProgramCacheKey;
  const hem=new T.SkinnedMesh(g,m);hem.name='Weigh room vented coat tails';
  hem.position.copy(body.position);hem.quaternion.copy(body.quaternion);hem.scale.copy(body.scale);
  body.parent.add(hem);hem.bind(body.skeleton,body.bindMatrix);hem.frustumCulled=false;hem.castShadow=body.castShadow;
}

export function costume(id,ch){
  if(id==='victor'||id==='elsie')ch.setCapVisible?.(false);
  if(!['victor','slater','elsie'].includes(id))return;
  const body=[],tint={victor:[.40,.48,.60],slater:[.48,.48,.46],elsie:[1.45,.56,.54]}[id];
  // 斯拉特的大衣到膝盖为止，下面还是工装裤和靴子
  const hem=id==='slater'?'*smoothstep(.50,.60,position.y)':'';
  // 他的大衣扣到领口（近景能看到肩膀和上胸），其余人只染到胸口
  const top=id==='slater'?'1.52,1.58':'1.43,1.53';
  ch.object.traverse(o=>{if(o.isSkinnedMesh&&/ body$/i.test(o.material?.name))body.push(o);});
  for(const o of body){
    const m=o.material,compile=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.onBeforeCompile=(shader,renderer)=>{
      compile.call(m,shader,renderer);
      shader.uniforms.weighDye={value:new T.Vector3(...tint)};
      shader.vertexShader='varying float weighCloth;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nweighCloth=(1.-smoothstep(.50,.57,abs(position.x)))*(1.-smoothstep('+top+',position.y))'+hem+';');
      // 染成一件外套：只留一点原贴图的明暗当织物纹理，不然底下白衬衫、黑马甲的图案会透出来成一块块黑白斑
      shader.fragmentShader='varying float weighCloth;uniform vec3 weighDye;\n'+shader.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\nfloat wool=dot(diffuseColor.rgb,vec3(.25,.63,.12));diffuseColor.rgb=mix(diffuseColor.rgb,(.024+mix(.25,wool,.3))*weighDye,weighCloth);');
    };
    m.customProgramCacheKey=()=>key+'|weigh-room-dye';
    m.needsUpdate=true;
  }

  ch.object.traverse(o=>{
    if(o.material?.name==='Grey Lock tailoring'){

      o.material.color.setHex(id==='elsie'?0xd9a29d:id==='victor'?0xa1a9b0:0xdddddc);
    }
  });
  if(id==='slater'&&body[0])coatHem(body[0]);
}

export function makeWeighRoomCast(root,world,initialVariant=getConfig()?.player,viewCamera=null){
  const group=new T.Group();group.name='Weigh room cast';root.add(group);
  const shadows=world?.castsShadow?.('player')??true;
  const actors={},requests=new Map(),pending=new Map();
  let disposed=false,previous='',previousTime=-1,variant,serial=0,lastSerial=-1,paperTimeAtThreat=2;
  let readingAge=0,pointWeight=0,lastExpression=null;
  const point=V(),pole=V(),local=V(),hand=V(),contact=V();
  const floor={probe(x,z){return {y:x>.91&&x<2.19&&z> -1.94&&z< -.95?.12:0};}};
  const wrists={gloves:[new T.Object3D(),new T.Object3D()]};
  const blue=paperCopy(),sidearm=new T.Group(),playerProp=new T.Group();
  const flexPage=paperEdge(blue),dropNormal=V(),dropRight=V(),releaseRotation=new T.Quaternion(),releasing=[],releaseHands=[];
  const receivedLocal=new T.Matrix4(),receivedWorld=new T.Matrix4(),receivedParent=new T.Matrix4(),unit=V();
  let receivedAt=-1;
  const dropFrom=V(),dropTo=V(),dropQ=new T.Quaternion(),floorQ=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI*.5,0,.34));
  blue.name='Weigh room blue counterfoil';sidearm.name='Slater stage prop';playerProp.name='Player stage prop';
  group.add(blue,sidearm,playerProp);
  pending.set('casting',roomCasting().then(model=>{
    if(disposed){releaseObject(model);return;}
    sidearm.add(model);playerProp.add(model.clone());
  }));
  for(const [id,spec] of Object.entries(cast)){
    const stage=new T.Group();stage.name='weigh_actor_'+id;group.add(stage);
    const ch=new Humanoid({height:spec.height,colors:spec,castShadow:shadows});stage.add(ch.object);
    actors[id]={stage,ch,ik:new ContactPose({chainOnly:!['hero','elsie','clerk'].includes(id)}),bones:{},height:spec.height};
  }

  function request(id,path,height){
    const a=actors[id],token={};requests.set(id,token);
    const work=loadGltfCharacter('assets/'+path,{height,faceFix:Math.PI,castShadow:shadows,world,stage:true,role:id,viewCamera,
      costume:ch=>{costume(id,ch);ch.setLeftEyeCovered?.(false);}}).then(ch=>{
      if(disposed||requests.get(id)!==token){ch.appearance?.dispose();releaseObject(ch.object);return;}
      a.ik.reset();a.ch.appearance?.dispose();releaseObject(a.ch.object);a.stage.add(ch.object);a.ch=ch;a.height=height;
      a.ik.bind(ch);a.bones=a.ik.bones;serial++;
      if(previous)pose(previous,previousTime,undefined,lastExpression?.speaker,lastExpression);
    }).catch(error=>{if(!disposed)console.warn('[秤房] 演员使用替身',id,error);});
    pending.set(id,work);return work;
  }
  function choosePlayer(value){
    const next=value==='f'?'f':'m';if(variant===next)return;
    variant=next;const def=playerVariants[next];request('player',def.model,def.height);
  }
  choosePlayer(initialVariant);
  for(const [id,s] of Object.entries(cast))if(s.model)request(id,'characters/'+s.model+'.glb',s.height);

  const pen=new T.Mesh(new T.CylinderGeometry(.005,.007,.16,9),new T.MeshStandardMaterial({color:0x291e15}));
  const register=new T.Mesh(new T.BoxGeometry(.265,.003,.15),new T.MeshStandardMaterial({color:0xcfbb95}));
  register.material.map=paint(c=>{
    c.fillStyle='#fffbec';c.fillRect(0,0,512,320);
    c.fillStyle='#443829';c.font='bold 31px Georgia';c.fillText('ATTENDANCE',27,51);
    c.font='21px Georgia';c.fillText('EARLY  /  LEFT',316,52);
    for(let i=0;i<9;i++)c.fillRect(22,70+i*27,468,1);
    for(const x of [22,110,282,403,489])c.fillRect(x,70,1,216);
  });
  register.position.set(.13,.93,-2.61);group.add(pen,register);
  const mark=new T.MeshStandardMaterial({color:0x2d3f61});
  const strokes=Array.from({length:6},(_,i)=>{
    const row=new T.Mesh(new T.BoxGeometry(.14,.001,.003),mark);group.add(row);
    row.position.set(.033,.933,-2.55-i*.022);return row;
  });
  let addressing,delivery,playerTookSeat=false;
  function witnesses(cue,t){
    const joe=actors.joe,clerk=actors.clerk;
    joe.stage.position.set(-2.87,0,-.55);joe.ch.heading=-1.24;
    if(joe.ch.pose)joe.ch.pose([['idle_breathing',addressing==='joe'?(delivery?.since??0)%3.74:(t+2)%9.8]]);
    joe.ch.update(0);
    clerk.stage.position.set(.12,.225,-3.03);clerk.ch.heading=Math.PI;
    clerk.ik.reset();clerk.ch.pose?.([['desk_write',t%5.0]]);clerk.ch.update(0);
    pen.visible=!!clerk.ik.bones?.hand_r;
    if(!pen.visible)return;
    const writing=cue==='door'&&delivery?.lineIndex===4;
    const amount=writing?Math.min(6,delivery.since*1.48):['paper','threat','shot','gunshot','froze'].includes(cue)?6:0;
    for(const [i,row] of strokes.entries()){
      const q=T.MathUtils.clamp(amount-i,0,1);row.scale.x=q;row.visible=q>0;row.position.x=.033+.07*q;
    }
    const p=local.set(.033+.14*(amount===6?1:amount%1),.934,-2.55-.022*Math.min(5,Math.floor(amount)));
    if(!writing)p.set(.18,.94,-2.68);
    const pad=clerk.ik.pinchPaper('r',point.copy(p).add(pole.set(.017,.041,-.028)),V(-.5,-.4,.77),V(0,1,0),pole.set(.44,1.18,-2.95),1);
    pen.position.copy(pad);pen.lookAt(p);pen.rotateX(Math.PI/2);
    pen.position.copy(p).lerp(pad,.08/Math.max(.001,pad.distanceTo(p)));
  }
  function place(id,clip,x,z,yaw,dt,y=0){
    placeWeighActor(actors[id],id,actors,previous,addressing,clip,x,z,yaw,dt,y,delivery);
  }
  // Stop the existing contact animation at the landing. The actor's pelvis,
  // shoes and bracing wrist retain separate targets while the upper body falls.
  function land(id,phase){
    const a=actors[id];a.fall??=new YardRecovery();
    if(a.fallCue!==previous||a.fallRig!==a.ch){
      a.fall.capture(a.ch,a.stage.getWorldPosition(local),wrists);
      a.fallCue=previous;a.fallRig=a.ch;
    }
    a.fall.frame(a.ch,floor,a.ch.heading,phase,wrists,a.stage.getWorldPosition(local));
  }
  function reach(id,side,x,y,z){
    const a=actors[id];if(!a.bones['hand_'+side])return;
    group.localToWorld(point.set(x,y,z));
    group.localToWorld(pole.set(a.stage.position.x+(side==='r'?-1:1)*.44,.86,a.stage.position.z+.17));
    a.ik.solve(side,false,point,pole);
  }
  function atHand(prop,id,side,fallback,angle){
    const a=actors[id],bone=a.bones['middle_01_'+side]??a.bones['hand_'+side];
    if(bone){bone.getWorldPosition(hand);prop.position.copy(group.worldToLocal(hand));}
    else prop.position.set(...fallback);
    prop.rotation.set(...angle,'YXZ');prop.visible=true;
    prop.userData.performer=id;
  }
  function pose(cue,t,playerVariant,speaker,speechTiming){
    if(disposed)return;
    if(playerVariant!==undefined)choosePlayer(playerVariant);
    t=Number.isFinite(t)?Math.max(0,t):0;
    if(previous===cue&&previousTime===t&&lastSerial===serial&&cue!=='shot')return;
    const changed=cue!==previous,dt=changed?Math.min(t,1/30):Math.max(0,Math.min(t-previousTime,.18));
    lastExpression=speechTiming;
    if(changed&&cue==='threat')paperTimeAtThreat=previous==='paper'?previousTime:3.25;
    const result=['shot','gunshot','froze'].includes(cue);
    const releaseAtCut=result&&changed&&blue.visible&&(previous==='paper'||previous==='threat');
    if(result&&changed){
      releasing.length=0;releaseHands.length=0;receivedAt=-1;
      if(releaseAtCut){
        dropFrom.copy(blue.position);dropQ.copy(blue.quaternion);
        for(const [bone] of actors.hero.ik.saved){
          if(/^(?:upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/.test(bone.name.toLowerCase()))
            releasing.push([bone,bone.quaternion.clone()]);
        }
        for(const side of ['l','r']){
          const hand=actors.hero.bones['hand_'+side],arm=actors.hero.bones['lowerarm_'+side];
          if(hand&&arm&&actors.hero.ik.saved.has(hand))releaseHands.push({side,hand,arm,
            at:hand.getWorldPosition(V()),elbow:arm.getWorldPosition(V()),rotation:hand.getWorldQuaternion(new T.Quaternion())});
        }
      }else{dropFrom.set(.2,1.28,.15);dropQ.identity();}
      dropNormal.set(0,0,1).applyQuaternion(dropQ);
      dropRight.set(1,0,0).applyQuaternion(dropQ);
      dropTo.set(cue==='froze'?-.28:.40,.012,cue==='froze'?.43:.18);
    }
    delivery=speechTiming;
    addressing=speaker??({entry:'victor',greet:'victor',stand:'player',sit:'victor',ledger:'elsie',door:'slater',paper:'hero',threat:'slater',shot:'slater',gunshot:'player',froze:'hero'})[cue];
    witnesses(cue,t);
    if(cue==='sit'||cue==='stand')playerTookSeat=cue==='sit';
    previous=cue;previousTime=t;lastSerial=serial;
    if(releaseAtCut&&t===0)return; // The camera can cut before any simulation time passes.
    blue.visible=sidearm.visible=playerProp.visible=false;
    const paper=cue==='paper'||cue==='threat';
    const crossing=cue==='door',onScale=crossing||paper||result;
    const advance=crossing?ease(t,0,2.45):onScale?1:0;
    const greeting=cue==='greet',isSeated=cue==='entry'||cue==='sit';
    const rise=isSeated?0:greeting?ease(t,0,.7):1;
    // Nobody takes his hand. He holds it out through the narration, then lets it drop.
    const handDown=greeting?ease(t,7.5,8.4):0;
    place('victor',isSeated?'sit':greeting&&handDown<1?'reach':'idle',-1.30-.13*rise,-1.70+.52*rise,2.91,dt);
    if(greeting&&t>.25&&handDown<1){
      const offer=ease(t,.25,.85)*(1-handDown);
      reach('victor','r',-1.64-.12*offer,.97+.10*offer,-.96+.22*offer);
    }
    const fall=ease(t,0,.68);
    place('slater',crossing&&advance<1?'walk':onScale?'idle':'lean',
      T.MathUtils.lerp(3.70,1.55,advance)+(cue==='shot'?-.201*fall:0),
      T.MathUtils.lerp(-3.50,-1.45,advance)-(cue==='shot'?-.24*fall:0),
      2.30,dt,.12*advance);
    if(cue==='shot')land('slater',Math.min(.83,t*1.26));
    const step=cue==='paper'?T.MathUtils.smootherstep(t,.42,1.61):paper||result?1:0;
    place('hero',cue==='gunshot'?'crouch':cue==='shot'?'idle':cue==='paper'&&step<1?'walk':'idle',
      .05+(cue==='gunshot'?.31*fall:0),-.59+.64*step-(cue==='gunshot'?.66*fall:0),
      cue==='shot'?1.86:cue==='paper'?.98:cue==='threat'?-.58:result?-.98:cue==='door'?2.16:1.97,dt);
    if(cue==='froze')land('hero',Math.min(.83,t*1.26)+.49*ease(t,1.0,2.2));
    const rush=cue==='gunshot';
    const seated=cue==='sit'||(cue==='ledger'&&playerTookSeat);
    const forward=cue==='threat'||result;
    place('player',seated?'sit':cue==='shot'?'reach':rush&&t<.27?'walk':'idle',
      rush?-.18+.33*fall:seated?-2.10:forward?-.98:-1.99,rush?.90-.15*fall:seated?1.30:forward?.62:.78,
      cue==='shot'?-.95:-.58,dt);
    if(cue==='entry'){
      const a=actors.player,b=a.bones.upperarm_r;
      if(b){
        b.getWorldPosition(point);
        const hip=a.stage.position;
        const press=ease(t,.06,.65);
        point.lerp(local.set(hip.x-.058,hip.y+1.037,hip.z-.211),press);
        point.y-=(1-press)*.421;
        pole.copy(point).add(local.set(-.42,.215,.34));
        a.ik.solve('r',false,point,pole);
      }
    }
    if(rush&&t>=.27)land('player',Math.min(.83,(t-.27)*1.24));
    const collect=cue==='shot'?ease(t,.75,2.15):0,help=cue==='froze'?ease(t,1.1,2.4):0;
    place('elsie',rush||help===1?'crouch':collect>0&&collect<1||help>0?'walk':collect===1?'reach':'idle',
      rush?.76:-1.83-.42*collect+1.23*help,rush?1.03:.05+.88*collect+.38*help,
      rush?1.24:collect>0?-2.53:-1.93,dt);

    if(cue==='ledger'){
      if(changed){readingAge=0;pointWeight=0;}
      if(speechTiming?.readingAccount){
        const {since,signAt,amountAt,answerAt}=speechTiming;
        // Find the entry with the line, even when a title card precedes it.
        if(since<signAt)readingAge=1.08*since/signAt;
        else if(since<amountAt)readingAge=1.08+.93*(since-signAt)/(amountAt-signAt);
        else if(since<answerAt)readingAge=2.01+1.29*(since-amountAt)/(answerAt-amountAt);
        else readingAge=3.30+since-answerAt;
        pointWeight=1;
      }else if(speechTiming)pointWeight=Math.max(0,pointWeight-dt/.42);
      else{readingAge=t;pointWeight=1;}
      holdCounterfoil(blue,actors.elsie,false,readingAge,pointWeight);
    }
    if(paper)holdCounterfoil(blue,actors.hero,true,cue==='threat'?paperTimeAtThreat+t:t,1,
      actors.victor.bones.spine_03??actors.victor.stage,cue==='threat'?ease(t,.015,.55):0);
    if(cue==='threat'){
      reach('slater','r',1.17,1.39,-1.09);
      atHand(sidearm,'slater','r',[1.17,1.39,-1.09],[.04,-.81,0]);

    }
    if(cue==='shot'){
      reach('hero','r',-.282,1.078,.294);
      actors.hero.ik.shape('r','loose');
      reach('player','r',-.51,1.135,.418);
      if(delivery?.lineIndex<5||collect<1)atHand(playerProp,'player','r',[-.51,1.135,.418],[.35,2.24,0]);
      else{
        reach('elsie','r',-1.98,1.0,.98);
        atHand(playerProp,'elsie','r',[-1.98,1.0,.98],[.98,.0,.15]);
      }
    }
    if(rush){
      reach('elsie','r',.41,.40,.93);
      const head=actors.player.bones.head;
      if(head){group.worldToLocal(head.getWorldPosition(contact));reach('player','l',contact.x-.045,contact.y+.01,contact.z+.06);}
      if(delivery?.lineIndex>=2){
        const helper=actors.elsie,recipient=actors.player;
        const fingers=helper.bones.middle_02_r;
        if(fingers){
          const q=delivery.lineIndex===2?ease(delivery.since,0,1.08):1;
          const wrist=recipient.bones.hand_l.getWorldPosition(point);
          const midpoint=helper.bones.upperarm_r.getWorldPosition(contact).lerp(
            recipient.bones.upperarm_l.getWorldPosition(local),.5);
          midpoint.y-=.10;midpoint.z+=.088;
          helper.ik.solve('r',false,midpoint,pole.set(.71,.34,1.18));
          fingers.getWorldPosition(contact);
          recipient.ik.solve('l',false,wrist.lerp(contact,q),pole.set(.04,.31,1.06));
          if(delivery.lineIndex===3){
            for(const name of ['index','middle','ring','pinky']){
              const b=recipient.bones[name+'_02_l'];if(!b)continue;
              recipient.ik.remember(b);b.rotateZ(.44*ease(delivery.since,.09,.55));
            }
          }
        }
      }
    }
    if(result){
      const drop=ease(t,0,.78);
      blue.visible=true;blue.position.lerpVectors(dropFrom,dropTo,drop);
      const slip=Math.sin(Math.min(1,t/.78)*Math.PI);
      blue.position.addScaledVector(dropNormal,.075*slip).addScaledVector(dropRight,.122*slip);
      blue.position.z+=.030*Math.sin(2*Math.PI*drop);
      blue.quaternion.copy(dropQ).slerp(floorQ,drop);blue.rotateY(.28*Math.sin(drop*2*Math.PI));
      if(releasing.length){
        const retain=1-ease(t,.12,.53);
        if(retain>0){
          const ik=actors.hero.ik;
          for(const [bone,pose] of releasing){ik.remember(bone);bone.quaternion.slerp(pose,retain);}
          for(const h of releaseHands){
            const arc=Math.sin(Math.PI*retain);
            h.hand.getWorldPosition(point).lerp(h.at,retain).addScaledVector(dropNormal,-.075*arc)
              .addScaledVector(dropRight,(h.side==='r'?-.12:.12)*arc);
            h.arm.getWorldPosition(pole).lerp(h.elbow,retain);
            h.hand.getWorldQuaternion(releaseRotation).slerp(h.rotation,retain);
            ik.solve(h.side,false,point,pole);ik.orient(h.hand,releaseRotation);
          }
        }else{releasing.length=0;releaseHands.length=0;}
      }
      if(cue==='froze'&&t>1.16){
        const lift=ease(t,1.43,2.52);
        blue.position.lerpVectors(dropTo,local.set(-.22,.76,.51),lift);
        const tip=.38*ease(t,1.16,1.44)*(1-ease(t,1.45,2));
        blue.position.y+=.1225*Math.sin(tip);
        blue.rotateY(-tip);blue.rotateX(1.17*lift);blue.updateWorldMatrix(true,false);
        const recipient=actors.elsie.bones.spine_03??actors.elsie.stage;
        if(receivedAt<0){
          pinchCounterfoilEdge(blue,actors.hero,'l',1,t>1.43,ease(t,1.16,1.43));
        }else{
          // Elsie now owns the sheet. Keep its exact pose at contact, then
          // draw it toward her chest while the donor lets go around his edge.
          recipient.updateWorldMatrix(true,false);
          receivedWorld.copy(recipient.matrixWorld).multiply(receivedLocal);
          receivedWorld.premultiply(receivedParent.copy(blue.parent.matrixWorld).invert());
          receivedWorld.decompose(blue.position,blue.quaternion,unit);
          const gather=ease(t,receivedAt+.10,receivedAt+.90),heading=actors.elsie.ch.heading;
          blue.position.lerp(blue.parent.worldToLocal(recipient.getWorldPosition(local)),.10*gather);
          blue.position.x-=Math.cos(heading)*.055*gather;blue.position.z+=Math.sin(heading)*.055*gather;
          blue.updateWorldMatrix(true,false);
          const holding=1-T.MathUtils.clamp((t-receivedAt-.10)/.90,0,1);
          if(holding>0)pinchCounterfoilEdge(blue,actors.hero,'l',1,true,holding,true);
          const donor=actors.hero,knee=donor.bones.calf_l;
          if(holding<1&&knee){
            const mix=ease(1-holding,0,1);
            donor.bones.hand_l.getWorldPosition(point).lerp(knee.getWorldPosition(contact).add(local.set(0,.08,.035)),mix);
            point.addScaledVector(local.set(1,0,0).applyQuaternion(blue.getWorldQuaternion(releaseRotation)),.095*Math.sin(Math.PI*mix));
            donor.bones.lowerarm_l.getWorldPosition(pole);donor.ik.solve('l',false,point,pole);
          }
        }
        if(t>2.12){
          const caught=pinchCounterfoilEdge(blue,actors.elsie,'l',-1,false,ease(t,2.12,2.58));
          if(receivedAt<0&&t>=2.74&&caught){
            recipient.updateWorldMatrix(true,false);blue.updateWorldMatrix(true,false);
            receivedLocal.copy(recipient.matrixWorld).invert().multiply(blue.matrixWorld);
            receivedAt=t;
          }
          const knee=actors.elsie.bones.calf_r;
          if(knee){
            group.worldToLocal(knee.getWorldPosition(contact));
            contact.addScaledVector(local.set(1,0,0).applyQuaternion(blue.quaternion),-.14*ease(t,2.65,3.13));
            reach('elsie','r',contact.x-.035,Math.min(contact.y+.055,blue.position.y-.20),contact.z+.035);
          }
        }
      }
    }
    flexPage(blue.visible&&(cue==='ledger'||paper),dt);
  }
  pose('entry',0);
  function impact(cue,t){
    // Hold on the instigator and the witness before cutting to the person hurt.
    // This runs over the threat pose. The next pose rebuilds the skeleton.
    if(cue==='shot'){
      reach('player','r',-.51,1.18,.39);
      atHand(playerProp,'player','r',[-.51,1.18,.39],[.05,2.21,0]);

    }else if(cue==='gunshot'){
      const body=actors.player.stage,k=ease(t,0,.45);
      body.position.x=T.MathUtils.lerp(-.98,.52,k);
      body.position.z=T.MathUtils.lerp(.62,-.39,k);body.updateMatrixWorld(true);
    }
    const prop=cue==='shot'?playerProp:sidearm;
    return prop;
  }
  function seatPaper(){
    if(!blue.visible||!['ledger','paper','threat'].includes(previous))return;
    const show=previous!=='ledger',a=actors[show?'hero':'elsie'],s=show?'r':'l';
    const index=a.bones['index_03_'+s],thumb=a.bones['thumb_03_'+s];
    if(!index||!thumb)return;
    const pad=index.getWorldPosition(V()).lerp(thumb.getWorldPosition(V()),.5);
    followGrip(blue,V(-.1135,show?-.019:-.053,0),pad);
  }
  function poseProps(){
    // Hold the empty palm out through the two replies, after the dropping
    // counterfoil has released the wrist and the hand pass has run.
    if(previous==='shot'&&[3,4].includes(delivery?.lineIndex)){
      const a=actors.hero;
      const arm=a.ik.bones;
      if(arm?.hand_r){
        const x=-.325-.041*ease(delivery.since,.04,.55);
        a.ik.brace('r',group.localToWorld(point.set(x,1.146,.351)),V(-1,0,.23),V(0,-1,0),group.localToWorld(pole.set(.16,.88,.44)));
        a.ik.shape('r','support');
      }
    }
    for(const obj of [sidearm,playerProp])if(obj.visible&&obj.userData.performer){
      const a=actors[obj.userData.performer];
      const contact=a.propIK??=new ContactPose();
      if(contact.ch!==a.ch)contact.bind(a.ch);
      const s=a.stage.position;
      fitHand(contact,obj,point,pole.set(s.x-.11,s.y+.86,s.z+.39));
    }
  }
  return {actors,seatPaper,poseProps,invalidate(){lastSerial=-1;},get ready(){return Promise.all([...pending.values()]);},pose,impact,dispose(){
    if(disposed)return;disposed=true;for(const a of Object.values(actors))a.ch.appearance?.dispose();releaseObject(group);
  }};
}
