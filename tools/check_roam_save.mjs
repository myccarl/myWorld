import assert from 'node:assert/strict';
import {init,loadRoamVitals,saveRoamVitals,clearRoamVitals} from '../game/js/state.js';
import {RoamVitals} from '../game/js/world/roam_vitals.js';
import {registerHooks} from 'node:module';
registerHooks({resolve(id,ctx,next){
  if(id==='three')return {url:new URL('../game/vendor/three/three.module.min.js',import.meta.url).href,shortCircuit:true};
  if(id.startsWith('three/addons/'))return {url:new URL('../game/vendor/'+id,import.meta.url).href,shortCircuit:true};
  return next(id,ctx);
}});
const {Vector3}=await import('three');
const {StreetMail}=await import('../game/js/world/street_mail.js');
const {RoamSpeech}=await import('../game/js/world/roam_speech.js');
const {FreeRoam}=await import('../game/js/world/free_roam.js');

const records=new Map();
let full=false;
globalThis.localStorage={
  getItem:key=>records.get(key)??null,
  setItem(key,value){if(full)throw new DOMException('Full','QuotaExceededError');records.set(key,value);},
  removeItem(key){if(full)throw new DOMException('Unavailable','SecurityError');records.delete(key);}
};
init('save-route');
const evening=new RoamVitals({phase:3,elapsed:41,day:4,letterDeliveredDay:4,coastTrip:'home'});
saveRoamVitals(evening);
full=true;evening.restInBed();evening.coastTrip='visit';
evening.checkpoint={version:1,map:'town',dayTrip:true,service:'sleep'};
saveRoamVitals(evening);
init('other-save');
assert.equal(loadRoamVitals(),null);
init('save-route');
const morning=new RoamVitals(loadRoamVitals());
assert.equal(morning.day,5,'old persistent day replaced the new in-memory morning');
assert.equal(morning.phase,5);assert.equal(morning.capacity,100);
assert.equal(morning.checkpoint.service,'sleep');assert.equal(morning.coastTrip,'visit');
assert.equal(morning.letterDeliveredDay,4);
assert(morning.remember('mailRead'));morning.coastTrip='done';
full=false;saveRoamVitals(morning);
const disk=JSON.parse(records.get('fengting:save-route:vitals'));
assert.equal(disk.day,5);assert.equal(disk.coastTrip,'done');
assert(!new RoamVitals(disk).remember('mailRead'),'next-day memory must be idempotent');
full=true;clearRoamVitals();assert.equal(loadRoamVitals(),null,'failed delete resurrected the old trip');
full=false;clearRoamVitals();assert(!records.has('fengting:save-route:vitals'));
// A mobile OS can discard a page without delivering pagehide. Inspect the
// real encounter's commit before an autosave tick or the next animation frame.
const l=Object.assign(Object.create(FreeRoam.prototype),{
  vitals:new RoamVitals({day:5,letterDeliveredDay:4,coastTrip:'visit'}),
  time:0,action:null,dayTrip:true,rememberLocation:true,map:{name:'town'},rides:{},ride:null,
  player:{position:new Vector3(42.09,.013,29.5),heading:0},chart:{},follow:{
    yaw:0,pitch:.2,shotLook:new Vector3(),camera:{position:new Vector3()},setShot(from,look){this.shot={from,look};}
  }
});
l.save(); // last regular save was by the bed
l.player.position.set(12,.09,5.5);
const mail=Object.assign(Object.create(StreetMail.prototype),{speech:new RoamSpeech(),cast:{
  actors:new Map([['granny',{ch:{object:{position:l.player.position.clone(),visible:true}}}]]),gesture(){}
}});
mail.begin(l);
const committed=loadRoamVitals();
assert.deepEqual(committed.checkpoint.player,[12,.09,5.5,0],'mail was read by the radio but saved at the bed');
assert.equal(committed.coastTrip,'done');
assert(committed.moments.some(m=>m.id==='mailRead' && m.day===5));
console.log('PASS: bedtime, morning, revisit, isolated saves, read-only storage and recovered writes');
