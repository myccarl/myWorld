import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(id, context, next){
  if(id==='three')return {url:new URL('../game/vendor/three/three.module.min.js',import.meta.url).href,shortCircuit:true};
  if(id.startsWith('three/addons/'))return {url:new URL('../game/vendor/'+id,import.meta.url).href,shortCircuit:true};
  return next(id,context);
}});
const T=await import('three');
const {YardSparring}=await import('../game/js/world/yard_sparring.js');

const buttons=['strike','block','dodge','leave'].map(fight=>Object.assign(new EventTarget(),{
  dataset:{fight},setPointerCapture(){},setAttribute(){}
}));
const [strike,block]=buttons;
const controls={querySelector:()=>block,querySelectorAll:()=>buttons};
globalThis.document={querySelector:()=>controls,hidden:false};
const leisure={root:new T.Group(),player:{ground:{probe:()=>null}},follow:{},available:()=>true,menu:{hidden:true},chart:{isOpen:false},time:1};
const yard=new YardSparring(leisure);
yard.duel=yard.stance=true;
function pointer(button,type,id,stamp){
  const e=Object.assign(new Event(type),{pointerId:id,pointerType:'touch'});
  Object.defineProperty(e,'timeStamp',{value:stamp});button.dispatchEvent(e);
}
const down=(id,t)=>pointer(strike,'pointerdown',id,t);
const up=(id,t)=>pointer(strike,'pointerup',id,t);
// These two events can be delivered back-to-back after a busy frame. The
// native stamps still say how long the finger was actually touching glass.
down(11,1000);up(11,1280);
assert.equal(yard.strike?.duration,.59,'a 280 ms physical hold was shortened to a tap');
yard.strike=null;
down(12,1400);up(13,1460);
assert.equal(yard.pressId,12,'another finger released the active punch');
up(12,1490);assert.equal(yard.strike.heavy,false,'a short tap was promoted to a heavy');

yard.strike=null;
down(14,1510);pointer(strike,'pointercancel',14,1750);up(14,1840);
assert.equal(yard.strike,null,'cancelled touch punched after release');
pointer(block,'pointerdown',15,2000);pointer(block,'pointerup',16,2040);
assert.equal(yard.blockInput,15);
pointer(block,'lostpointercapture',15,2080);assert.equal(yard.blockInput,null);

yard.command('strike');yard.strike.t=yard.strike.duration*.55;
down(17,2200);up(17,2260);assert.equal(yard.queued,'strike');
yard.interruptInput();
assert.equal(yard.queued,false,'a queued follow-up survived a pause or focus loss');
assert(yard.strike,'interruption must not cancel the animation already playing');
yard.strike=null;
down(18,3000);
await new Promise(done=>setTimeout(done,310));
assert.equal(yard.strike?.duration,.59,'a sustained hold must fire before release');
yard.strike.t=.4;up(18,3350);
assert.equal(yard.queued,false,'release fired a second heavy after the timer');
console.log('PASS: delayed heavy release, distinct fingers, cancelled touches, interrupting buffered punches');
