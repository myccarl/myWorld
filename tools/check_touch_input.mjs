// Run with node tools/check_touch_input.mjs. Browser pointer sequences are
// replayed here so the forward and steering axes can be checked independently.
import assert from 'node:assert/strict';
import { Input,bindHoldButton } from '../game/js/world/input.js';

const insets={paddingLeft:'0px',paddingRight:'0px',paddingTop:'0px',paddingBottom:'0px'};
globalThis.window = Object.assign(new EventTarget(), {innerWidth:844, innerHeight:390,getComputedStyle:()=>insets});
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

// Touch pointer capture can deliver the compatibility click to the button
// even when a finger slid off, or an interruption cleared the original press.
document.elementFromPoint=()=>surface;
touch(interactBtn,'pointerdown',21,791,290);
touch(interactBtn,'pointerup',21,620,220);
interactBtn.dispatchEvent(Object.assign(new Event('click'),{detail:1,pointerType:'touch'}));
assert.equal(actions,2,'sliding off the interaction button still boarded the vehicle');
document.elementFromPoint=()=>interactBtn;
touch(interactBtn,'pointerdown',22,791,290);
window.dispatchEvent(new Event('blur'));
touch(interactBtn,'pointerup',22,791,290);
interactBtn.dispatchEvent(Object.assign(new Event('click'),{detail:1}));
assert.equal(actions,2,'the pre-interruption touch activated after focus returned');
touch(interactBtn,'pointerdown',23,791,290);
touch(interactBtn,'pointerup',23,791,290);
interactBtn.dispatchEvent(Object.assign(new Event('click'),{detail:1}));
assert.equal(actions,3,'new primary touch must activate exactly once after interruption');
const brake=element();let brakeDown=0,brakeUp=0;
const releaseBrake=bindHoldButton(brake,()=>{brakeDown++;},()=>{brakeUp++;});
touch(brake,'pointerdown',31,700,280);
touch(brake,'pointerdown',32,705,285,false);
touch(brake,'pointercancel',32,705,285,false);
touch(brake,'lostpointercapture',32,705,285,false);
assert.deepEqual([brakeDown,brakeUp],[1,0],'a cancelled second finger released a held brake');
touch(brake,'pointerup',31,700,280);
assert.deepEqual([brakeDown,brakeUp],[1,1]);
touch(brake,'pointerdown',33,700,280);releaseBrake();
touch(brake,'pointerup',33,700,280);assert.deepEqual([brakeDown,brakeUp],[2,2]);
insets.paddingLeft='48px';window.dispatchEvent(new Event('resize'));
touch(surface,'pointerdown',41,38,200);
touch(surface,'pointerdown',42,570,12);
assert.equal(input.stick.id,null);assert.equal(input.lookId,null,'notification pull-down started the camera');
touch(surface,'pointerdown',43,75,200);
touch(surface,'pointerdown',44,570,140,false);
touch(window,'pointermove',44,626,150,false);
touch(window,'pointercancel',44,626,150,false);
assert.equal(input.stick.id,43,'losing camera touch also cancelled the steering thumb');
assert.deepEqual(input.takeLook(),{dx:0,dy:0},'cancelled look still moved the camera next frame');
touch(surface,'pointerdown',45,570,140,false);
touch(window,'pointermove',45,599,144,false);touch(window,'pointerup',45,599,144,false);
assert.deepEqual(input.takeLook(),{dx:29,dy:4},'normal release must retain the final drag');
console.log('PASS: neutral zone, steering, forward effort, secondary touch, interruption');
