// Last pass for story actors. Restore it BEFORE the mixer/contact/face
// layers on the next frame, including a cut or a change of speaker.
import * as T from 'three';
import {ContactPose} from './leisure_pose.js';
const V=(...a)=>new T.Vector3(...a),cache=new WeakMap();
const counter={x:-.35,z:-2.72,w:.95,d:.375,top:.885,bottom:.775};
const hearing={x:0,z:1.89,w:2.26,d:.735,top:.836,bottom:.696};
const insert={x:0,z:0,w:.36,d:.20,top:0,bottom:-.065};
export function resetHands(ch){
  cache.get(ch)?.reset();ch.handGesture=null;
}

// Prevent tunnelling at either lip. A hand below a desk should withdraw
// towards the lap, not pop through the top. Work in table coordinates.
function clearTable(point,table,frame,delta,fromAbove){
  const p=frame?frame.worldToLocal(point.clone()):point;
  const {x,z,w,d,top,bottom}=table;
  const dx=w-Math.abs(p.x-x),dz=d-Math.abs(p.z-z);
  if(dx<=0||dz<=0||p.y>=top||p.y<=bottom)return;
  // Choose one side for the whole hand. Opposite corrections for
  // fingertips above and below the mid-plane used to cancel each other.
  if(fromAbove){
    if(top+.007-p.y>delta.y)delta.set(0,top+.007-p.y,0);
    return;
  }
  const dy=Math.min(top-p.y,p.y-bottom);
  const move=dy<Math.min(dx,dz)?V(0,top-p.y<p.y-bottom?dy+.005:-dy-.005,0):
    dx<dz?V(Math.sign(p.x-x)*(dx+.006),0,0):V(0,0,Math.sign(p.z-z)*(dz+.006));
  if(frame)move.applyQuaternion(frame.getWorldQuaternion(new T.Quaternion()));
  if(move.lengthSq()>delta.lengthSq())delta.copy(move);
}
export function finishHands(ch,surface=null,beat=null){
  let ik=cache.get(ch);
  if(!ik){ik=new ContactPose();ik.bind(ch);cache.set(ch,ik);}
  const b=ik.bones;
  if(!b.spine_03||!b.middle_01_r||!b.middle_01_l)return;
  ch.object.updateWorldMatrix(true,true);
  const pt=name=>V().setFromMatrixPosition(b[name].matrixWorld);
  const low=pt('spine_01'),up=pt('spine_03').sub(low),height=up.length();
  up.normalize();
  const right=pt('upperarm_r').sub(pt('upperarm_l')).normalize();
  const front=V().crossVectors(up,right).normalize();
  const frame=surface?.isObject3D?surface:null;
  const table=frame?insert:surface==='counter'?counter:surface==='hearing'?hearing:null;
  if(beat)accent(ch,ik,beat,low,right,front,up);
  for(const s of ['l','r']){
    ik.limit(s);
    const hand=b['hand_'+s],shoulder=pt('upperarm_'+s),sign=s==='r'?1:-1;
    const pole=shoulder.clone().addScaledVector(right,sign*.29).addScaledVector(front,-.32).addScaledVector(up,-.57);
    const elbow=pt('lowerarm_'+s);
    const extend=elbow.clone().sub(shoulder).angleTo(pt('hand_'+s).sub(elbow))<.25;
    hand.updateWorldMatrix(true,true);
    const wrist=pt('hand_'+s);
    const above=table&&(frame||wrist.y>table.bottom-.02);
    for(let i=0;i<5;i++){
      const delta=V();
      for(const {joints} of ik.gripDigits[s])for(const joint of joints){
        const p=V().setFromMatrixPosition(joint.matrixWorld);
        if(table)clearTable(p,table,frame,delta,above);
        const rel=p.sub(low),h=rel.dot(up),x=rel.dot(right),z=rel.dot(front);
        if(h<0||h>height+.078||Math.abs(x)>.128||Math.abs(z)>.08)continue;
        const outward=.135-Math.abs(x),ahead=.087-Math.abs(z);
        if(Math.min(outward,ahead)>delta.length()){
          if(outward<ahead)delta.copy(right).multiplyScalar((x<0?-1:1)*outward);
          else delta.copy(front).multiplyScalar((z<0?-1:1)*ahead);
        }
      }
      if(!delta.lengthSq()&&(!extend||i))break;
      const q=hand.getWorldQuaternion(new T.Quaternion());
      ik.solve(s,false,pt('hand_'+s).add(delta),pole);
      ik.orient(hand,q);
    }
  }
}

// Translate the parented prop by the actual hand displacement. The point
// returned by the solver lives in world space even for a rocking boat.
export function followGrip(prop,anchor,pad){
  if(!pad)return;
  const offset=pad.clone().sub(prop.localToWorld(anchor.clone()));
  const p=prop.getWorldPosition(V()).add(offset);
  prop.position.copy(prop.parent?prop.parent.worldToLocal(p):p);
  prop.updateWorldMatrix(false,true);
}

const styles={
  hero:['cuff','beat','settle','pocket'],victor:['settle','pocket','beat'],
  elsie:['beat','settle','cuff'],kid:['lift','beat','settle'],
  player:['settle','cuff','beat'],quiet:['settle','pocket','cuff']
};
export function delivery(last,id,text,emotion,seconds,emphasis=null){
  const choices=styles[id]||styles.quiet;
  const history=last.get(id)||[];
  const preferred=emphasis||(emotion==='angry'?'down':/[？?]/.test(text)?'lift':choices[(text.length+last.size)%choices.length]);
  const kind=[preferred,...choices].find(k=>!history.includes(k))||choices.find(k=>k!==history[0]);
  last.set(id,[kind,...history].slice(0,choices.length-1));
  return {id,kind,seconds,t:0,level:0};
}
export function speak(beat,t,opening,dt){
  if(!beat)return;
  beat.level+=(opening-beat.level)*(1-Math.exp(-dt*12));
  beat.t=t;return beat;
}
function accent(ch,ik,beat,low,right,front,up){
  const {kind,t,seconds,level}=beat;
  const amount=T.MathUtils.smoothstep(t,0,.33)*(1-T.MathUtils.smoothstep(t,Math.max(.34,seconds-.64),seconds))*
    Math.min(1,.38+.8*level);
  if(!amount)return;
  const side=kind==='cuff'||kind==='lift'?'l':'r',sign=side==='r'?1:-1;
  const wrist=ik.bones['hand_'+side],at=wrist.getWorldPosition(V());
  const pole=low.clone().addScaledVector(right,.44*sign).addScaledVector(front,-.22);
  const aim=low.clone();
  // Small directional beats, no palm-up loop. Keep long, quiet replies
  // close to the side. A question raises the forearm, not the shoulder.
  const [x,y,z]={offer:[.145,.019,.426],cuff:[.095,-.109,.219],pocket:[.18,-.16,.093],lift:[.27,.11,.34],
    indicate:[.157,.068,.404],down:[.225,-.094,.33],beat:[.2,.018,.256],settle:[.209,-.22,.044]}[kind];
  aim.addScaledVector(right,x*sign).addScaledVector(front,z).addScaledVector(up,y);
  if(kind==='offer'){
    ik.brace(side,aim,front,up.clone().negate(),pole,amount);
  }else ik.solve(side,false,at.lerp(aim,amount),pole);
  ik.shape(side,kind==='down'?'handle':kind==='indicate'?'point':'loose',amount);
  ch.handGesture='gesture_'+kind;
}
