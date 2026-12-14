import {finishHands,resetHands,delivery,speak} from './story_hands.js';
// 两处实景共用一台摄影机和演出时钟。时间是台词内的绝对秒数，定帧不重放音效。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import cast,{playerVariants} from '../../story/cast.js';
import {getConfig} from '../config.js';
import {getFlag,getSetting} from '../state.js';
import {audio} from '../audio/audio.js';
import {voiceOf} from '../voice.js';
import {loadGltfCharacter} from './character.js';
import {ContactPose} from './leisure_pose.js';
import {MailPerformance} from './mail_performance.js';
import {releaseObject} from './weigh_room_cast.js';
import {sceneFinishes} from './scene_finishes.js';
import {V,add,group} from './story_objects.js';

export const PI=Math.PI,up=V(0,1,0);
export const at=(obj,x=0,y=0,z=0)=>obj.localToWorld(V(x,y,z));
export const head=a=>a.ik.bones.head.getWorldPosition(V()).addScaledVector(up,.06);
export const hand=(a,s)=>a.ik.bones['middle_01_'+s].getWorldPosition(V());
export const yaw=(from,to)=>Math.atan2(from.x-to.x,from.z-to.z);
export function seedRandom(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}

// Collapse only the immobile set dressing. Leave joints, papers and other
// moving objects under their own pivots.
export function batch(root){
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert(),buckets=new Map();
  root.traverse(o=>{
    if(!o.isMesh||!o.visible)return;
    const m=o.material;
    if(m.transparent||m.map&&!m.userData.finish)return;
    const key=m.uuid+(o.geometry.index?'i':'');
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(o);
  });
  for(const list of buckets.values()){
    if(list.length<2)continue;
    const pieces=list.map(o=>o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld)));
    const geometry=mergeGeometries(pieces);
    for(const p of pieces)p.dispose();
    if(!geometry)continue;
    const merged=add(root,new T.Mesh(geometry,list[0].material));
    merged.castShadow=list.some(o=>o.castShadow);merged.receiveShadow=true;
    for(const o of list){o.removeFromParent();o.geometry.dispose();}
  }
  return root;
}

export class LockStage{
  constructor(world){
    this.world=world;this.scene=new T.Scene();this.cam=new T.PerspectiveCamera(38,1,.035,95);
    this.low=world.qualityName==='low';this.mobile=world.qualityName==='medium';
    this.people={};this.faces=new MailPerformance();this.finishes=sceneFinishes(world);
    this.materials=new Map();this.shake=.002;this.t=0;this.clock=0;
  }
  // Material views share immutable pixel sources with the town, never its sampler state.
  mat(kind,c,rough=.39,u=1,v=1){
    const key=[kind,c,rough,u,v].join();
    if(this.materials.has(key))return this.materials.get(key);
    const src=this.finishes[kind],m=new T.MeshStandardMaterial({color:c,roughness:rough,metalness:kind==='iron'?.46:0});
    if(src){
      for(const slot of ['map','normalMap']){
        if(!src[slot])continue;
        const tex=m[slot]=src[slot].clone();
        tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(u,v);tex.needsUpdate=true;
      }
      m.normalScale.setScalar(.52);
    }else if(kind)m.color.multiplyScalar(kind==='brick'?.3:.38);
    m.userData.finish=true;
    this.materials.set(key,m);return m;
  }
  solid(root,geo,m,x=0,y=0,z=0){
    const o=add(root,new T.Mesh(geo,m),x,y,z);
    o.castShadow=o.receiveShadow=true;return o;
  }
  block(root,m,w,h,d,...p){return this.solid(root,new T.BoxGeometry(w,h,d),m,...p);}
  post(root,m,r,h,...p){return this.solid(root,new T.CylinderGeometry(r,r,h,14),m,...p);}
  light(col,intensity,pos,target,size){
    const sun=add(this.scene,new T.DirectionalLight(col,intensity),...pos);
    sun.target=group(this.scene,...target);
    if(size&&!this.low){
      const s=sun.shadow;sun.castShadow=true;
      Object.assign(s.camera,{left:-size,right:size,top:size,bottom:-size,far:45,near:.1});
      s.mapSize.setScalar(this.mobile?1024:2048);s.bias=-.00025;s.normalBias=.015;s.camera.updateProjectionMatrix();
    }
    return sun;
  }
  async actors(ids){
    const player=playerVariants[getConfig()?.player]||playerVariants.m;
    await Promise.all(ids.map(async id=>{
      const def=id==='player'?player:cast[id];
      const ch=await loadGltfCharacter('assets/'+def.model,{height:def.height,faceFix:PI,castShadow:!this.low,
        world:this.world,stage:true,role:id,viewCamera:this.cam});
      const root=group(this.scene),ik=new ContactPose();root.add(ch.object);ik.bind(ch);
      this.people[id]={id,ch,root,ik,h:def.height};
      ch.object.traverse(o=>{
        if(!o.isMesh)return;
        for(const m of [].concat(o.material)){
          if(m.isMeshStandardMaterial&&!m.userData.wetCostume){
            m.userData.wetCostume=true;
            m.roughness=Math.min(m.roughness,.48);
            m.color.multiplyScalar(.84);
            if(/ body$/.test(m.name)){
              const grey=['slater','carver'].includes(id);
              const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
              m.customProgramCacheKey=()=>key+'-weathered-'+grey;
              m.onBeforeCompile=(shader,renderer)=>{
                compile.call(m,shader,renderer);
                shader.vertexShader='varying vec3 coatPt;\n'+shader.vertexShader.replace('#include <begin_vertex>',
                  '#include <begin_vertex>\ncoatPt=position;');
                shader.fragmentShader='varying vec3 coatPt;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
                  float streak=sin(91.*coatPt.x+44.*coatPt.z+sin(14.*coatPt.y));
                  float damp=smoothstep(.41,.96,streak)*.24+.69;
                  float tone=dot(diffuseColor.rgb,vec3(.28,.56,.16));
                  ${grey?'float coat=smoothstep(.65,.94,coatPt.y)*(1.-smoothstep(1.46,1.56,coatPt.y)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.948,1.)*(.048+.245*tone),coat*.94);':''}
                  diffuseColor.rgb*=1.-damp*.22;
                  roughnessFactor=mix(roughnessFactor,.388,damp);
                `);
              };
            }
          }
        }
      });
    }));
  }
  pose(id,pos,heading,clip='idle_breathing',time=this.t,weight=1,pitch=0,lean=0,look=0){
    const a=this.people[id],{ch,root,ik}=a;
    root.visible=true;root.position.copy(pos);root.rotation.set(pitch,heading,-lean,'YXZ');
    const d=ch.clipLength(clip),breath=ch.clipLength('idle_breathing')||3;
    // Line time restarts at 0 on every line. Ambient loops keep running on
    // the stage clock instead, or every new line snaps the whole body back.
    if(time===this.t&&/^(idle|look_|talk_|sit$|seated|box_hold|desk_write|nod_|shake_|folded)/.test(clip))time=this.clock;
    const b=['idle_breathing',(this.clock+a.h*11)%breath,d?1-weight:1];
    ch.lookYaw=look;
    ch.pose(d?[b,[clip,time%d,weight]]:[b]);ch.update(0);
    root.updateWorldMatrix(true,false);
    return a;
  }
  face(a,target,shout=0){
    const speaking=this.who===(a.id==='player'?'me':cast[a.id]?.speaker);
    const opening=shout|| (speaking?audio.voiceHandle?.opening?.()??0:0);
    this.faces.apply(a.ch,{role:'player',dt:this.faceStep,listener:target,opening,
      squint:this.squint||0,emotion:speaking?this.world.film.emotion:null});
  }
  grip(a,s,p,axis=V(1,0,0),forward=V(0,0,-1),weight=1,radius=.022){
    const pole=at(a.root,s==='r'?.72:-.72,.7,.12);
    return a.ik.gripBar(s,p,forward,axis,pole,new T.Vector3().crossVectors(axis,forward).normalize(),weight,radius);
  }
  // Folded arms, built from the actual chest rather than the feet, so a
  // turned or leaning torso keeps both forearms across it. The elbows
  // point forward and down; the right forearm lies over the left.
  fold(a){
    const b=a.ik.bones;
    if(!b.spine_03||!b.spine_01||!b.upperarm_r||!b.upperarm_l)return;
    const P=n=>b[n].getWorldPosition(V());
    const chest=P('spine_03'),up=chest.clone().sub(P('spine_01')).normalize();
    const right=P('upperarm_r').sub(P('upperarm_l')).normalize();
    const front=V().crossVectors(up,right).normalize();
    for(const s of ['l','r']){
      const sign=s==='r'?1:-1,top=s==='r';
      const goal=chest.clone().addScaledVector(right,-sign*.045)
        .addScaledVector(up,top?-.085:-.12).addScaledVector(front,top?.185:.15);
      const pole=chest.clone().addScaledVector(right,sign*.6)
        .addScaledVector(front,.3).addScaledVector(up,-.45);
      a.ik.solve(s,false,goal,pole);
      // Fingers turn back round the opposite upper arm, not out past it.
      const hand=b['hand_'+s];
      const turn=new T.Quaternion().setFromAxisAngle(up,sign*.9);
      a.ik.orient(hand,turn.multiply(hand.getWorldQuaternion(new T.Quaternion())));
      a.ik.shape(s,'handle',.7);
    }
  }
  reach(a,s,p,weight=1,shape='loose'){
    const hand=a.ik.bones['hand_'+s];
    if(!hand||weight<=0)return;
    const goal=hand.getWorldPosition(V()).lerp(p,weight);
    a.ik.solve(s,false,goal,at(a.root,s==='r'?.54:-.54,.72,.16));
    a.ik.shape(s,shape,weight);
    return hand.getWorldPosition(V());
  }
  shot(target,offset,height,raise=.15,focus=target){
    // Height is the vertical field at the subject in metres. Positive
    // headroom correction leaves the dialogue area below the composition.
    const c=this.cam,k=getSetting('shake')?this.shake:0,t=this.t;
    c.position.copy(target).add(offset);
    c.fov=360/PI*Math.atan(.5*height/offset.length());
    c.updateProjectionMatrix();c.clearViewOffset();c.lookAt(target);
    c.rotateX(k*Math.sin(t*7.2));c.rotateY(k*.8*Math.sin(t*5.4));
    c.rotateZ(k*Math.sin(t*3.2));
    c.projectionMatrix.elements[9]=-2*raise;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.focus=c.position.distanceTo(focus);
  }
  line(key,i,[who,text,meta={}]){
    this.key=key;this.i=i;this.who=who;this.t=0;this.prev=-1;this.active=true;
    this.people.player.ch.setLeftEyeCovered(!!getFlag('lost_left_eye'));
    const ms=voiceOf(who,text)?.ms;
    const speaker=Object.keys(this.people).find(id=>(id==='player'?'me':cast[id]?.speaker)===who);
    this.accent=speaker?delivery(this.lastBeats??=new Map(),speaker,text,this.world.film.emotion,ms/1000||3):null;
    this.duration=this.durationFor(key,i);
    this.length=ms&&(meta.vo||!meta.act)?Math.min(this.duration,Math.max(.1,ms/1000-.6)):this.duration;
  }
  action(seconds){
    this.length=Math.min(this.length,Math.max(.1,seconds-.6));
    const key=this.key,i=this.i;
    return {done:()=>this.t>=this.length+.6||key!==this.key||i!==this.i,
      finish:()=>{if(key===this.key&&i===this.i)this.seek(Math.max(this.t,this.length));}};
  }
  seek(t){this.t=this.prev=t;this.freeze=this.freezeFace=true;return true;}
  sound(atTime,name){
    if(this.prev<atTime&&this.t>=atTime&&audio.ctx)audio.play(name);
  }
  inspect(){
    const project=p=>p.project(this.cam).toArray().slice(0,2).map(v=>+v.toFixed(3));
    const faces={};
    for(const a of Object.values(this.people))if(a.root.visible)faces[a.id]=project(head(a));
    return {faces,length:this.length,focus:this.focus,...this.stats};
  }
  render(dt){
    if(this.freeze){dt=0;this.freeze=false;}
    this.faceStep=this.freezeFace ? .54 : dt;this.freezeFace=false;this.t+=dt;this.clock+=dt;
    const w=this.world,c=this.cam,r=w.renderer,g=w.grade?.uniforms;
    c.aspect=w.camera.aspect;this.phone=c.aspect<.86;
    for(const a of Object.values(this.people))resetHands(a.ch);
    this.faces.restore();
    for(const a of Object.values(this.people)){a.ik.reset();a.root.visible=false;}
    const u=this.duration*Math.min(1,this.t/this.length);
    this.play(this.key,this.i,this.t,u);
    for(const a of Object.values(this.people))if(a.root.visible){
      // A loaded arm has a stronger claim than a speech accent.
      const free=this.accent?.id===a.id&&!['l','r'].some(s=>a.ik.saved.has(a.ik.bones['upperarm_'+s]));
      finishHands(a.ch,this.papers?'hearing':null,free?speak(this.accent,this.t,audio.voiceHandle?.opening?.()||0,dt):null);
    }
    const view=this.inserts?.frame(u)||this.scene;
    this.prev=this.t;
    if(!w.composer){r.render(view,c);return;}
    const passes=[w.composer.passes[0],w.ao,w.bokeh].filter(Boolean);
    const dof=w.bokeh?.enabled,shadow=r.shadowMap,auto=shadow.autoUpdate;
    for(const pass of passes){pass.scene=view;pass.camera=c;}
    if(w.bokeh){w.bokeh.enabled=this.focus<7;w.bokeh.uniforms.focus.value=this.focus;}
    g.time.value=this.t;
    if(g.sceneDepth){
      g.sceneDepth.value=w.composer.readBuffer.depthTexture;g.clipRange.value.set(c.near,c.far);
      g.storyFocus.value=this.focus<7?this.focus:0;
    }
    if(g.bloomGain)g.bloomGain.value=w.bloom.enabled?w.bloom.strength:0;
    shadow.autoUpdate=false;shadow.needsUpdate=true;
    w.film.begin(c,dt);
    try{w.composer.render(dt);}
    finally{
      w.film.end(c);shadow.autoUpdate=auto;
      for(const pass of passes){pass.scene=w.scene;pass.camera=w.camera;}
      if(w.bokeh)w.bokeh.enabled=dof;
    }
  }
  dispose(){
    this.inserts?.dispose();
    this.faces.clear();
    for(const a of Object.values(this.people))a.ch.appearance?.dispose();
    this.scene.traverse(o=>{
      o.shadow?.dispose();
      if(o.isInstancedMesh)o.dispose();
      if(o.isLine||o.isPoints){o.geometry.dispose();o.material.dispose();}
    });
    releaseObject(this.scene);
  }
}
