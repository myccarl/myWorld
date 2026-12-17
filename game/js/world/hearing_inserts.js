// 近景沿用听证会的演员、材质和台词时钟。桌面局部坐标与 Blender 烘焙一致。
// 只在插镜期间借用演员，正场继续走位、转灯、触发声音，不在切回时快进。
import * as T from 'three';
import {handTakes} from './hand_take.js';
import {resetHands} from './story_hands.js';
import {releaseObject} from './weigh_room_cast.js';

export class HearingInserts {
  constructor(stage){
    const scene=this.scene=new T.Scene(),desk=this.desk=new T.Group();
    scene.add(desk);
    this.stage=stage;
    this.used=new Set();
    scene.background=new T.Color(0x231e19);
    const oak=stage.mat('oak',0x88462a,.36,1.8,1),brass=stage.mat('iron',0xb19169,.36);
    stage.block(desk,oak,3.8,.115,.85,0,1.012,-.51);
    stage.block(desk,stage.mat('cloth',0x77c886,.78,5,1.2),3.7,.016,.79,0,1.078,-.51);
    for(const d of [-1,1]){
      stage.block(desk,brass,3.702,.003,.006,0,1.086,-.51+d*.38);
      stage.block(scene,oak,5,1.55,.09,0,.7,-.51+2*d);
      stage.block(scene,stage.mat('paint',0xb6b8a4,.83,3,1),5,1.9,.09,0,2.4,-.51+2*d);
      stage.block(scene,oak,5,.06,.147,0,1.44,-.51+2*d);
      stage.block(scene,oak,.08,4,5,d*2,1.5,-.51);
    }
    stage.block(scene,stage.mat('wood',0x744832,.49,4,4),5,.05,5,0,0,0).receiveShadow=false;
    const key=this.key=new T.DirectionalLight(0xffdaa1,2.68),fill=new T.DirectionalLight(0xb5d9ff,1.54);
    scene.add(new T.HemisphereLight(0xbedcff,0xdeaa7c,1.19),key,key.target,fill);
    key.position.set(1.14,3,-.88);key.target.position.set(0,1.1,-.51);
    fill.position.set(-2,1,1);
    key.castShadow=!stage.low;
    const s=key.shadow;
    Object.assign(s.camera,{left:-.65,right:.65,top:.65,bottom:-.65,far:4,near:.1});
    s.camera.updateProjectionMatrix();s.mapSize.setScalar(1024);
    s.bias=-.00016;s.normalBias=.001;
  }
  clear(){
    const stage=this.stage;
    for(const t of this.current||[]){
      t.root.removeFromParent();
      stage.scene.add(stage.people[t.actor].root);
    }
    this.current=null;
  }
  // 在本句开头确认能播的片段，正场切镜与插镜使用同一份时间表。
  plan(){
    const stage=this.stage,scene=stage.world.storyDirector.scene;
    const get=k=>scene&&handTakes.takes.get(scene.id+'/'+k);
    const base=stage.handKind&&get(stage.handKind);
    const fits=t=>t&&(!t.nodes||t.nodes.includes(stage.key))&&stage.people[t.actor]?.ch.object.getObjectByName(t.rig);
    this.parts=[];
    if(!base)return;
    // 镜像收条只重用街头喇叭这一段，后面的翻袋仍属于公开证词。
    const more=stage.key==='mirror_receipt'?[]:base.more||[];
    for(const take of [base,...more.map(get)]){
      const peer=take?.peer&&get(take.peer);
      if(take?.span&&fits(take)&&(!take.peer||fits(peer)))this.parts.push({take,peer});
    }
  }
  span(name){
    return this.parts.find(p=>p.take.name===name)?.take.span;
  }
  frame(u){
    const stage=this.stage;
    // 半开区间允许一句内无缝换手。覆盖到台词末尾的段落停在最后一帧。
    const part=this.parts.find(({take:t})=>u>=t.span[0]&&(u<t.span[1]||t.span[1]>=stage.duration));
    if(!part){
      if(this.current)this.clear();
      stage.handInsert=null;
      return;
    }
    const {take,peer}=part;
    if(stage.handInsert!==part){
      this.clear();
      this.current=peer?[take,peer]:[take];
      this.desk.visible=!take.body;
      for(const t of this.current){
        this.used.add(t);
        t.dress(stage.world);
        this.scene.add(t.root,stage.people[t.actor].root);
      }
      stage.handInsert=part;
    }
    const seconds=(u-take.span[0])/(take.span[1]-take.span[0])*take.seconds;
    stage.faces.restore();
    for(const t of this.current){
      const {ch,ik,root}=stage.people[t.actor];
      resetHands(ch);ik.reset();
      const [x,y,z,heading]=t===take?[0,0,0,0]:(take.peerPose||[0,0,-1.02,Math.PI]);
      root.visible=!t.hideActor;
      root.position.set(x,y,z);root.rotation.set(0,heading,0);
      t.root.position.copy(root.position);t.root.quaternion.copy(root.quaternion);
      t.pose(ch,seconds);t.seek(seconds);
    }
    const target=new T.Vector3(...take.look);
    const offset=new T.Vector3(...(stage.phone&&take.eyePortrait||take.eye)).sub(target);
    stage.shot(target,offset,2*offset.length()*Math.tan(21*Math.PI/180),stage.phone?.055:.035);
    return this.scene;
  }
  dispose(){
    this.clear();
    this.key.shadow.dispose();
    for(const t of this.used)releaseObject(t.root);
    releaseObject(this.scene);
  }
}
