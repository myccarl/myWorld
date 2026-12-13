// Executed inside the visible game frame. All distances in metres.
// The review script observes a completed native render before its drawing
// buffer is discarded. It never advances the animation or changes its clock.
export async function monitor({live,tag,view}){
  const T=await import('three'),{cueLines}=await import('/js/world/street_direction.js');
  const {world:w,player}=window.__world3d,d=w.storyDirector;
  const {voiceOf}=await import('/js/voice.js'),{audio}=await import('/js/audio/audio.js');
  const V=(...x)=>new T.Vector3(...x),deg=180/Math.PI,src=w.renderer.domElement;
  const axes=['index','middle','ring','pinky','thumb'],sides=['l','r'];
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const actors=new WeakMap(),shown=(o,root)=>{
    for(let a=o;a;a=a.parent){if(!a.visible)return false;if(a===root)return true}return false;
  };
  const idOf=url=>url.split('/').pop().replace(/^rb_(work|suit)_/,'').replace('.glb','').replace('female','player');
  const loc=(obj,...p)=>V(...p).applyMatrix4(obj.matrixWorld);
  const known={me:'player',hero:'hero','埃尔西':'elsie','劳森':'lawson','斯拉特':'slater','卡弗':'carver','布朗太太':'brown','莫里斯':'postman','玛莎太太':'martha','老乔':'joe','维克托':'victor','匹克':'peake','内尔':'nell','丹':'dan'};
  const names={player:'player',hero:'hero',fisherman:'joe',granny:'martha',kid:'nell',clerk:'peake'};
  let row,photos,next,order,lastGesture={},cam,scene,stage,now,liveQueue=[],pending=[];
  const maxDuration=200;
  function jpg(point,whole=false){
    const W=src.width,H=src.height;
    const edge=Math.min(W,H),size=whole?Math.min(520,W):304;
    const x=whole?0:Math.min(W-edge,Math.max(0,point.x*W-edge*.5));
    const y=whole?0:Math.min(H-edge,Math.max(0,point.y*H-edge*.5));
    canvas.width=size;canvas.height=whole?Math.round(size*H/W):size;
    ctx.drawImage(src,x,y,whole?W:edge,whole?H:edge,0,0,size,canvas.height);
    return canvas.toDataURL('image/jpeg',.84).split(',')[1];
  }
  function project(p){
    const v=p.clone().project(cam);
    return {x:(1+v.x)*.5,y:(1-v.y)*.5,ok:Math.abs(v.z)<=1&&Math.abs(v.x)<=1&&Math.abs(v.y)<=1};
  }
  function flag(type,role,side,point,amount,which){
    const label=role+'-'+side+'-'+type;
    let issue=row.issues.find(v=>v.label===label);
    if(!issue){
      const file=row.id+'-'+label+(tag==='after'?'-residual':'')+'.jpg';
      issue={label,type,role,side,which,file,at:now,peak:0,frames:0};row.issues.push(issue);
    }
    if(issue.last!==now)issue.frames++;
    issue.last=now;
    if(amount>issue.peak){
      if(amount>issue.peak*1.14||!photos[issue.file]){
        photos[issue.file]=jpg(point);issue.at=now;
      }
      issue.peak=+amount.toFixed(5);issue.which=which;
    }
  }
  function begin(info,line){
    row={seen:{},id:info.id,who:line[0],voice:voiceOf(line[0],line[1])?.ms||0,samples:0,visibleHands:0,
      actors:{},issues:[],frames:0,spokenFrames:0,cuts:[],contacts:{},worstFrame:0};
    pending=info.targets?.map(a=>({...a}))||[];
    next=0;order=performance.now();photos={};
  }
  async function end(){
    if(!row)return;
    row.playedMs=Math.round(performance.now()-order);
    const data=row;row=null;
    for(const t of pending)if(!photos[t.file]&&data.lastImage){
      (data.contextOnly??=[]).push(t.file);
      photos[t.file]=photos[data.lastImage];
    }

    await window.storeHands(data,photos);
  }
  function desk(p){
    if(stage?.papers&&Math.abs(p.x)<2.256&&Math.abs(p.z-1.89)<.729&&p.y>.697&&p.y<.829)return 'green';
    if(w.storyStage&&Math.abs(p.x+.35)<.944&&Math.abs(p.z+2.72)<.367&&p.y>.776&&p.y<.878)return 'counter';
    const detail=window.handDetail;
    if(!stage&&detail?.table&&detail.root.parent){
      const v=detail.root.worldToLocal(p.clone());
      if(Math.abs(v.x)<.352&&Math.abs(v.z)<.194&&v.y<-.008&&v.y>-.064)return 'insert';
    }
  }
  function targets(){
    const a=[];
    const grip=(role,side,kind,obj,local,rad=.012)=>{
      if(obj&&shown(obj,scene))a.push({role:names[role]||role,side,kind,p:loc(obj,...local),rad});
    };
    if(stage?.battery?.visible&&stage.people.hero.root.visible&&row.id!=='s06-barge_save-0'){
      // Nearest point of the physical handle axis, chosen per hand below.
      grip('hero','either','case',stage.battery,[0,.27,0],.023);
      a.at(-1).bar=[loc(stage.battery,-.115,.27,0),loc(stage.battery,.115,.27,0)];
    }
    if(stage?.boat&&['barge','barge_leave','barge_save'].includes(stage.key)){
      if(stage.key==='barge'||stage.key==='barge_leave'&&!stage.i||stage.key==='barge_save'&&!stage.i&&stage.t<3.25){
        for(const actor of ['slater','carver']){
          const f=stage.victim===actor,x=f?-1.05:4.17;
          if(!stage.people[actor].root.visible)continue;
          grip(actor,f?'l':'r','mast',stage.boat,[x,1.43,0],f?.079:.06);
          a.at(-1).bar=[loc(stage.boat,x,.84,0),loc(stage.boat,x,1.79,0)];
        }
      }
    }
    if(stage?.receiver&&stage.key==='n2'&&stage.i>=2){
      const s=stage.i===3?'l':'r';
      if(stage.t>=1.15&&stage.t<=2.46)grip('hero',s,'receiver',stage.receiver,[0,-.045,0],.033);
      if(stage.t>=2.15)grip('player','r','receiver',stage.receiver,[0,.045,0],.033);
    }
    if(stage?.papers){
      const k=stage.key,i=stage.i;
      if(k==='top'||k==='n1'&&!i&&stage.t<1.57||k==='dock_witness'&&i===3)
        grip('elsie','l','packet',stage.packets[0],[.042,.016,0],.052);
      if(k==='n3'&&i===11&&stage.t<1.9)for(const s of sides)grip('carver',s,'book',stage.ledger,[s==='r'?-.13:.13,.027,-.116],.028);
      if(k==='n3'&&i===8)grip('peake','l','hat',stage.peakeCap,[0,0,0],.07);
      if(k==='n3'&&(i===5||i===7)||k==='n3'&&i===8&&stage.t>4.06||k==='v_sign'&&i===0&&stage.t>2.16)
        grip(k==='v_sign'?'victor':i===8?'peake':'dan','r','pen',stage.pen,[0,.02,0],.008);
      if(k==='n4'&&!i)for(const s of sides)grip('postman',s,'chair',stage.chair,[s==='r'?.175:-.175,.919,.209],.031);
      if(k==='n5'&&i===4)grip('player','r','chair',stage.spare,[.11,.914,.211],.032);
    }
    const detail=window.handDetail;
    if(!stage&&detail?.root.parent){
      const tea=detail.root.reviewTea;
      if(tea){
        const {jug,cup}=tea,role=detail.actor?.id||'player';
        if(detail.kind==='tea'&&(!detail.sips||detail.elapsed<detail.duration*.39))
          grip(role,'l','jug',jug,[-.122,.074,0],.008);
        if(detail.kind==='cup'||detail.sips&&detail.elapsed>detail.duration*.45)
          grip(detail.sips?'player':role,'r','cup',cup,[.083,.052,0],.009);
      }
    }
    const blue=window.handBlue;
    if(blue&&['ledger','paper','threat'].includes(w.storyStage?.cue))grip(blue.show?'hero':'elsie',blue.show?'r':'l','counterfoil',blue.page,[-(blue.half-.009),blue.show?-.019:-.053,0],.007);
    const counter=window.handCounter;
    if(counter&&w.storyStage&&/^s01-n4/.test(row.id)){
      grip(row.id.includes('receipt')||now>900?'player':'victor',row.id.includes('receipt')||now>900?'l':'r','pen',counter.pen,[0,0,0],.008);
    }
    const m=window.handMail;
    if(m&&shown(m.letter,scene)){
      for(const [pose,side,sign,y] of [[m.gp,m.giverSide,-1,.015],[m.rp,'r',1,-.002]]){
        if(!pose.ch||(sign===1?m.t<1.64:m.t>1.94))continue;
        const rig=handRigs.get(pose.ch.object);
        if(rig)grip(idOf(rig.url),side,'letter',m.letter,[sign*.101,y,-.002],.005);
      }
    }
    return a;
  }
  function check(actor,refs){
    const {role,b,clip}=actor;
    const pt=name=>V().setFromMatrixPosition(b[name].matrixWorld);
    if(!b.hand_r||!b.spine_03)return;
    const mid=pt('spine_03'),low=pt('spine_01'),chest=mid.clone().sub(low),height=chest.length();
    const right=pt('upperarm_r').sub(pt('upperarm_l')).normalize(),forward=V().crossVectors(chest,right).normalize();
    const sidesVisible=[],contacts=[];
    for(const side of sides){
      const pos=k=>pt(k+'_'+side),palm=pos('middle_01'),wrist=pos('hand');
      const dots=[],thumb=pos('thumb_03'),tip=pos('index_03');
      for(const name of axes)for(let i=1;i<=3;i++)dots.push(pos(name+'_0'+i));
      const projected=[palm,wrist,tip,thumb,...dots].map(project).find(q=>q.ok);
      for(const o of pending){
        if(o.role===role&&(side===o.side||o.side==='both')&&projected&&now>=o.at-80&&!photos[o.file])photos[o.file]=jpg(projected);
      }
      // A framed empty hand does not imply a dropped case. Check both
      // physical grips, even when the loaded shoulder is slightly offscreen.
      if(!projected&&!refs.some(r=>r.role===role&&r.side==='either'))continue;

      const sample=[palm,...dots,tip.clone().lerp(thumb,.5)];
      let hit=false;
      for(const target of refs.filter(r=>r.role===role&&(r.side===side||r.side==='either'))){
        const gap=Math.min(...sample.map(p=>{
          const nearest=target.bar?new T.Line3(...target.bar).closestPointToPoint(p,true,V()):target.p;
          return Math.max(0,p.distanceTo(nearest)-target.rad-.008);
        }));
        contacts.push({gap,target,projected,side});
        hit||=gap<=.02;
      }
      if(!projected)continue;
      row.visibleHands++;sidesVisible.push(projected);
      row.actors[role]=(row.actors[role]||0)+1;
      const elbow=pos('lowerarm'),arm=elbow.clone().sub(pos('upperarm'));
      const bend=arm.angleTo(wrist.clone().sub(elbow))*deg;
      if(bend<8&&!hit)flag('straight',role,side,projected,8-bend,'elbow');
      let index=0;
      for(const name of axes)for(let i=1;i<=3;i++){
        const key=name+'_0'+i+'_'+side,p=dots[index++],q=b[key].quaternion;
        const axis=V(1,0,0).applyQuaternion(q);
        const flex=Math.atan2(axis.y,axis.x)*deg,splay=Math.asin(T.MathUtils.clamp(axis.z,-1,1))*deg;
        // The base of the opposed thumb has its own tilted rest axis.
        const thumbRoot=name==='thumb'&&i===1;
        const limit=thumbRoot?71:i===1?22:9;
        const over=Math.max(Math.abs(splay)-limit,flex-(thumbRoot?97:i===2?110:96),(thumbRoot?-54:i===1?-15:-6)-flex);
        if(over>.001)flag('joint',role,side,projected,over,key);
        const rel=p.clone().sub(low),y=rel.dot(chest)/height;
        const table=desk(p),body=y>.014&&y<height+.073&&Math.abs(rel.dot(right))<.122&&Math.abs(rel.dot(forward))<.073;
        if(table||body)flag('inside',role,side,projected,1,table||'torso');
      }
    }
    for(const {gap,target,projected,side} of contacts){
      if(target.side==='either'&&contacts.some(v=>v.target===target&&v.gap<gap))continue;
      const label=role+'-'+target.kind;
      if(live)(row.trace??=[]).push([now,role,side,target.kind,+gap.toFixed(5)]);
      row.contacts[label]=Math.max(row.contacts[label]||0,+gap.toFixed(4));
      if(gap>.02&&projected)flag('grip',role,side,projected,gap,target.kind);
    }
    if(sidesVisible.length&&!row.seen[role]&&clip&&/talk_|argue|gesture|accent|pocket|cuff|open|cross|listen|fold|nod|shift|ponder|glance/.test(clip)){
      row.seen[role]=true;
      if(known[row.who]===role){
        const previous=lastGesture[role];
        if(previous?.clip===clip&&previous.id!==row.id&&previous.scene===row.id.slice(0,3))
          flag('repeat',role,'both',sidesVisible[0],1,clip);
        lastGesture[role]={clip,id:row.id,scene:row.id.slice(0,3)};
      }
      if(row.pose[clip]&&row.pose[clip]!==role)flag('repeat',role,'both',sidesVisible[0],1,clip);
      row.pose[clip]=role;
    }
  }
  function snapshot(){
    const set=d.sequence?.active?d.sequence:w.storyStage;
    stage=set;scene=set?.scene||w.scene;cam=set?.cam||set?.camera||w.camera;
    const refs=targets(),found=[];
    scene.traverseVisible(obj=>{
      if(!obj.isSkinnedMesh||!obj.skeleton)return;
      const sk=obj.skeleton;if(found.includes(sk))return;
      found.push(sk);
      let actor=actors.get(sk);
      if(!actor){
        let rig;
        for(let a=obj;a&&!rig;a=a.parent)rig=window.handRigs?.get(a);
        if(!rig)return;
        actor={role:idOf(rig.url),ch:rig.ch,b:Object.fromEntries(sk.bones.map(b=>[b.name,b]))};
        actors.set(sk,actor);
      }
      actor.clip=actor.ch.handGesture||actor.ch.handClip;
      check(actor,refs);
    });

    if(stage?.papers&&window.lastBaked){
      const seen=new Set(),m=new T.Matrix4();
      scene.traverseVisible(obj=>{
        if(!obj.isInstancedMesh)return;
        const k=obj.material.customProgramCacheKey().match(/^workers-(\d+)-/)?.[1],bones=window.lastBaked[k];
        if(!bones||seen.has(k))return;
        seen.add(k);
        for(let j=0;j<obj.count;j++){
          obj.getMatrixAt(j,m);m.premultiply(obj.matrixWorld);
          if(!sides.some(s=>project(loc(bones['hand_'+s]).applyMatrix4(m)).ok))continue;
          const b={};
          for(const [name,bone] of Object.entries(bones))b[name]={matrixWorld:bone.matrixWorld.clone().premultiply(m),quaternion:bone.quaternion};
          check({role:'extra'+k+'x'+j,b},refs);
        }
      });
    }
    for(const o of pending)if(!photos[o.file]&&now>=o.at+150){
      (row.contextOnly??=[]).push(o.file);
      photos[o.file]=jpg(null,true);
    }
    if(!row.lastImage||now>=row.nextImage){
      const file=row.id+'-wide-'+row.cuts.length+'.jpg';photos[file]=jpg(null,true);
      if(live)window.showLiveHand(file,photos[file]);
      row.cuts.push([now,file]);row.lastImage=file;row.nextImage=live?now+150:now+Math.max(650,row.voice/6);
    }
    row.samples++;
  }
  // A baked audience shares identical articulation per source pose.
  // Cache its joint transforms before instancing; validate each template in camera space.
  window.bakedPose=(a,k)=>{
    window.lastBaked??={};
    const b={};
    for(const [name,bone] of Object.entries(a.ik.bones))b[name]={matrixWorld:bone.matrixWorld.clone(),quaternion:bone.quaternion.clone()};
    window.lastBaked[k]=b;
  };
  const clock=w.tick.bind(w);
  w.tick=function(...args){
    const result=clock(...args);
    if(row){
      now=Math.round(performance.now()-order);row.frames++;
      if(audio.voiceHandle)row.spokenFrames++;
      if(document.hidden)window.handReview.hidden++;
      if(row.stamp)row.worstFrame=Math.max(row.worstFrame,now-row.stamp);
      row.stamp=now;
      if(now>=next){next=now+maxDuration;row.pose??={};snapshot()}
    }
    return result;
  };
  window.handReview={begin,end,hidden:0,async live(e,ui){
    const state=await import('/js/state.js');
    let done,active,seq=0;

    ui.setChooser((choices,_hotspots,{nodeId})=>{
      const index=Math.max(0,choices.findIndex(c=>c.goto===({collect:'struck',barge:'barge_save',n3:'mirror_receipt',mirror_receipt:'seat_record',reckon:'v_police'})[nodeId]));
      return Promise.resolve({kind:'choice',index});
    });
    e.addListener('line',(line,node,s)=>{
      const key=Object.keys(s.nodes).find(k=>s.nodes[k]===node),idx=cueLines(node).indexOf(line);
      if(row)liveQueue.push(end());
      if(active&&!line[2]?.cut)begin({id:s.id.slice(0,3)+'-'+key+'-'+(idx<0?'reply'+seq++:idx)},line);
    });
    e.addListener('node',(node,s)=>{
      const k=Object.keys(s.nodes).find(k=>s.nodes[k]===node);
      if(active&&active.stop.includes(k)){active=null;e.stop();done();}
    });
    const revisit=tag==='review';
    const routes=[
      ['s01_dawn',revisit?'struck':'collect',['n5']],
      ['s01_dawn','paid',['n5']],
      ...(revisit?[['s05_warning','n1',['n2_refuse','n2_ask','n2_elsie']]]:[]),
      ['s06_storm','barge',['outer','sneeze']],
      ['s07_station',revisit?'n2':'n1',revisit?['mirror_receipt','dock_witness']:['n5']],
      ...(revisit?[['s09_daybreak','n1',['end_seat','end_public','end_pay','end_legacy']]]:[]),
      ['s09_daybreak','sister',['district']]
    ];
    for(const [chapter,start,stop] of routes){
      const run={stop};active=run;
      state.setFlags({brum_deal:true,brum_saved:true,brum_seat:true,brum_hero_hand:chapter==='s07_station',
        lost_left_eye:chapter==='s06_storm',brum_killed:false,brum_public:false,brum_pay:false});
      const wait=new Promise(r=>done=r);
      const boundary=(s)=>{if(active===run&&s.id!==chapter){active=null;e.stop();done()}};
      e.addListener('scene',boundary);
      await Promise.race([wait,e.startScene(chapter,start)]);
      if(row)liveQueue.push(end());active=null;
    }
    await Promise.all(liveQueue);
  }};
}
