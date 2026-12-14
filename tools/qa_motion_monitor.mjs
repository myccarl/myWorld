// Executed inside the game frame. Watches every rendered frame of real
// playback and flags motion a viewer would notice: pops, teleports, head
// snaps, sliding feet, jitter, frozen actors, bind poses and long frames.
// Distances in metres, speeds in metres (or radians) per second.
export async function motionMonitor({tag}){
  const T=await import('three');
  const {world:w}=window.__world3d,d=w.storyDirector;
  const {audio}=await import('/js/audio/audio.js');
  const V=()=>new T.Vector3(),Q=()=>new T.Quaternion(),src=w.renderer.domElement;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const idOf=url=>url.split('/').pop().replace(/^rb_(work|suit)_/,'').replace('.glb','');
  const actors=new WeakMap();
  const limbs=['hand_l','hand_r','head','lowerarm_l','lowerarm_r','foot_l','foot_r'];
  const LIMIT={hand_l:4.2,hand_r:4.2,lowerarm_l:3.2,lowerarm_r:3.2,head:2.2,foot_l:3.5,foot_r:3.5};
  let row=null,photos={},frame=0,last=0,cam=null,camPos=V(),camQ=Q(),cut=false,t0=0;

  // Keep the previous rendered frame so a flagged jump is saved as a
  // before | after pair at the moment it happens.
  const SW=440;let prev=document.createElement('canvas'),cur=document.createElement('canvas');
  function keep(){
    const t=prev;prev=cur;cur=t;
    cur.width=SW;cur.height=Math.round(SW*src.height/src.width);
    cur.getContext('2d').drawImage(src,0,0,cur.width,cur.height);
  }
  function jpg(){
    canvas.width=SW*2+6;canvas.height=cur.height;
    ctx.fillStyle='#f0f';ctx.fillRect(0,0,canvas.width,canvas.height);
    if(prev.width)ctx.drawImage(prev,0,0);ctx.drawImage(cur,SW+6,0);
    return canvas.toDataURL('image/jpeg',.8).split(',')[1];
  }
  function onScreen(p){
    const v=p.clone().project(cam);
    return Math.abs(v.z)<=1&&Math.abs(v.x)<=1.02&&Math.abs(v.y)<=1.02;
  }
  function flag(type,role,part,amount,extra){
    const label=role+'-'+part+'-'+type;
    let f=row.issues.find(i=>i.label===label);
    if(!f){
      f={label,type,role,part,peak:0,frames:0,at:row.now,file:row.id+'-'+label+'.jpg'};
      row.issues.push(f);photos[f.file]=jpg();
    }
    f.frames++;
    if((f.times??=[]).length<12&&(!f.times.length||row.now-f.times.at(-1)>120))f.times.push(row.now);
    if(amount>f.peak){
      if(amount>f.peak*1.3&&f.peak)photos[f.file]=jpg();
      f.peak=+amount.toFixed(3);f.at=row.now;if(extra)f.extra=extra;
    }
  }
  function begin(info,line){
    row={id:info.id,who:line[0],text:line[1].slice(0,40),issues:[],frames:0,hitches:[],now:0,actors:{}};
    photos={};t0=performance.now();last=0;
  }
  async function end(){
    if(!row)return;
    const r=row;row=null;
    r.ms=Math.round(performance.now()-t0);
    // Frozen: on screen most of a line of 2 s or more and barely moving.
    for(const [role,a] of Object.entries(r.actors)){
      if(r.ms<2000||a.seen<r.frames*.7||a.seen<30)continue;
      const rate=a.path/(a.seenMs/1000||1);
      if(rate<.012)r.issues.push({label:role+'-body-frozen',type:'frozen',role,part:'body',peak:+rate.toFixed(4),frames:a.seen,at:0,file:null});
    }
    await window.storeMotion(r,photos);
  }
  function check(a,now,dt){
    const b=a.b,root=a.ch.object,inv=root.matrixWorld.clone().invert();
    const pos={},loc={};
    for(const n of limbs){if(!b[n])continue;pos[n]=b[n].getWorldPosition(V());loc[n]=pos[n].clone().applyMatrix4(inv);}
    const pelvis=b.pelvis.getWorldPosition(V()),headQ=b.head.getWorldQuaternion(Q());
    const visible=onScreen(pos.head)||onScreen(pelvis);
    for(const p of Object.values(pos))if(!Number.isFinite(p.x)){flag('nan',a.role,'bones',1);return;}
    const stat=row.actors[a.role]??={seen:0,seenMs:0,path:0};
    const p=a.prev;
    a.prev={frame,loc,pos,pelvis,headQ,visible,vel:a.prev?.vel};
    if(!visible){a.prev.vel=null;return;}
    stat.seen++;stat.seenMs+=dt*1000;
    // T-pose / bind pose: both upper arms horizontal and straight out.
    const right=b.upperarm_r.getWorldPosition(V()).sub(b.upperarm_l.getWorldPosition(V())).normalize();
    let out=0;
    for(const s of ['l','r']){
      const dir=pos['hand_'+s].clone().sub(b['upperarm_'+s].getWorldPosition(V()));
      const len=dir.length();dir.normalize();
      if(Math.abs(dir.y)<.25&&Math.abs(dir.dot(right))>.85&&len>.45)out++;
    }
    if(out===2)flag('tpose',a.role,'arms',1);
    if(!p||p.frame!==frame-1||!p.visible||cut||dt<=0)return;
    const vel={};
    for(const n of limbs){
      if(!loc[n]||!p.loc[n])continue;
      const step=loc[n].distanceTo(p.loc[n]);
      stat.path+=n==='head'||n.startsWith('hand')?step:0;
      const v=step/dt;vel[n]=loc[n].clone().sub(p.loc[n]).divideScalar(dt);
      if(v>LIMIT[n]&&step>.035)flag('pop',a.role,n,v,{step:+step.toFixed(3)});
      // Jitter: fast reversal of direction on consecutive frames.
      const pv=p.vel?.[n];
      if(pv&&pv.length()>.7&&vel[n].length()>.7&&pv.angleTo(vel[n])>2.6){
        a.jit??={};const j=a.jit[n]??=[];j.push(now);while(j.length&&now-j[0]>600)j.shift();
        if(j.length>=3)flag('jitter',a.role,n,j.length);
      }
    }
    a.prev.vel=vel;
    const move=pelvis.distanceTo(p.pelvis);
    if(move>.22)flag('teleport',a.role,'root',move);
    const ang=headQ.angleTo(p.headQ)/dt;
    if(ang>7&&headQ.angleTo(p.headQ)>.12)flag('snap',a.role,'head',ang);
    // Sliding: the lower foot is planted unless the body travels with it.
    for(const s of ['l','r']){
      const f=pos['foot_'+s],o=pos['foot_'+(s==='l'?'r':'l')];
      if(!f||!o||f.y>o.y+.02||f.y-root.getWorldPosition(V()).y>.14)continue;
      const fp=p.pos['foot_'+s];if(!fp)continue;
      const h=Math.hypot(f.x-fp.x,f.z-fp.z)/dt,body=Math.hypot(pelvis.x-p.pelvis.x,pelvis.z-p.pelvis.z)/dt;
      if(h>.45&&body<.25){
        a.slide??={};a.slide[s]=(a.slide[s]||0)+1;
        if(a.slide[s]>=4)flag('slide',a.role,'foot_'+s,h);
      }else if(a.slide)a.slide[s]=0;
    }
  }
  function snapshot(now,dt){
    const set=d.sequence?.active?d.sequence:w.storyStage;
    const scene=set?.scene||w.scene;cam=set?.cam||set?.camera||w.camera;
    const cp=cam.getWorldPosition(V()),cq=cam.getWorldQuaternion(Q());
    cut=cp.distanceTo(camPos)>.35||cq.angleTo(camQ)>.3;
    camPos.copy(cp);camQ.copy(cq);
    const found=new Set();
    scene.traverseVisible(obj=>{
      if(!obj.isSkinnedMesh||!obj.skeleton||found.has(obj.skeleton))return;
      found.add(obj.skeleton);
      let a=actors.get(obj.skeleton);
      if(!a){
        let rig;for(let o=obj;o&&!rig;o=o.parent)rig=window.handRigs?.get(o);
        if(!rig)return;
        const b=Object.fromEntries(obj.skeleton.bones.map(x=>[x.name,x]));
        if(!b.pelvis||!b.head||!b.hand_l||!b.upperarm_l)return;
        a={role:idOf(rig.url),ch:rig.ch,b};actors.set(obj.skeleton,a);
      }
      check(a,now,dt);
    });
  }
  const clock=w.tick.bind(w);
  w.tick=function(...args){
    const result=clock(...args);
    frame++;
    if(row){
      const now=performance.now()-t0,dt=last?(now-last)/1000:0;
      if(last&&now-last>90)row.hitches.push(Math.round(now-last));
      last=now;row.now=Math.round(now);row.frames++;
      keep();
      try{snapshot(now,dt);}catch(e){(row.errors??=[]).push(String(e).slice(0,200));}
    }
    return result;
  };
  window.motionReview={begin,end};
}
