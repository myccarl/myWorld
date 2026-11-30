// Run with node tools/check_touch_input.mjs. Browser pointer sequences are
// replayed here so the forward and steering axes can be checked independently.
import assert from 'node:assert/strict';
import { Input } from '../game/js/world/input.js';

globalThis.window = Object.assign(new EventTarget(), {innerWidth:844, innerHeight:390});
globalThis.document = new EventTarget();
function element(){
  return Object.assign(new EventTarget(), {
    style:{setProperty(){},removeProperty(){}}, classList:{add(){},remove(){}},
    setPointerCapture(){}, contains(node){return this===node;}
  });
}
const surface=element(),interactBtn=element();
document.elementFromPoint=()=>interactBtn;
let actions=0;
const input=new Input({surface,interactBtn,stickKnob:element(),stickBase:element(),onInteract:()=>actions++});
function touch(target,type,id,x,y,primary=true){
  const e=Object.assign(new Event(type),{pointerType:'touch',pointerId:id,clientX:x,clientY:y,isPrimary:primary});
  target.dispatchEvent(e);
  input.update();
}
function drag(dx,dy){touch(window,'pointermove',1,130+dx,260-dy);}
touch(surface,'pointerdown',1,130,260);
drag(0,6);assert.equal(input.move.y,0);
drag(0,10);assert.ok(input.move.y>0);
drag(0,6);assert.ok(input.move.y>0);
drag(0,4);assert.equal(input.move.y,0);

drag(0,42);
const throttle=input.drive.throttle;
drag(42,42);
assert.equal(input.runAmount,0,'turning sideways must not engage sprint');
assert.equal(input.drive.throttle,throttle,'turning must not release the pedals');
drag(0,82);drag(58,58);
assert.equal(input.runAmount,1,'maintain an established sprint around a forward arc');
drag(0,26);assert.equal(input.runAmount,0);
drag(0,-82);assert.equal(input.drive.throttle,-1);assert.equal(input.runAmount,0);

touch(surface,'pointerdown',2,190,260,false);
assert.equal(input.lookId,null);
touch(surface,'pointerdown',3,570,170,false);
assert.equal(input.lookId,3);
touch(interactBtn,'pointerdown',4,791,290,false);
touch(interactBtn,'pointerup',4,791,290,false);
interactBtn.dispatchEvent(Object.assign(new Event('click'),{detail:1}));
assert.equal(actions,1,'touch release and a compatibility click are a single action');
interactBtn.dispatchEvent(Object.assign(new Event('click'),{detail:0}));
assert.equal(actions,2,'keyboard activation remains available');

drag(0,82);
window.dispatchEvent(new Event('orientationchange'));
input.update();
assert.equal(input.lookId,null);assert.equal(input.stick.id,null);
assert.equal(input.runAmount,0);assert.equal(input.drive.throttle,0);
console.log('PASS: neutral zone, steering, forward effort, secondary touch, interruption');
