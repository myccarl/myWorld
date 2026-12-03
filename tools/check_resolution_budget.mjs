import assert from 'node:assert/strict';
import { ResolutionBudget } from '../game/js/world/resolution_budget.js';

// Use wall-clock intervals, including the presentation quantisation seen on
// phones. Run without WebGL as well as with delayed GPU timing available.
function drive(budget,scale,seconds,sample) {
  const changes=[];let t=0,i=0;
  while(t<seconds){
    const [dt,ms,detail]=sample(scale,i++,t);
    const next=budget.sample(dt,scale,ms,detail);t+=dt;
    if(next!==scale){changes.push([+t.toFixed(2),next]);scale=next;}
  }
  return {scale,changes};
}
for(const ms of [0,8]){
  const test=drive(new ResolutionBudget(),1,45,()=>[1/30,ms]);
  assert.deepEqual(test.changes,[]);
}
const budget=new ResolutionBudget();
const busy=drive(budget,1,20,(s,i)=>[s>.85?(i%4?1/30:1/20):1/60,s>.95?32:s>.85?23:13]);
assert.ok(busy.scale<1);
const clear=drive(budget,busy.scale,55,()=>[1/60,8]);
assert.equal(clear.scale,1);
const noTimer=drive(new ResolutionBudget(),.7,55,()=>[1/30,0]);
assert.equal(noTimer.scale,1);
const cpu=drive(new ResolutionBudget(),1,40,(s,i)=>[i%4?1/30:1/20,s*s*38]);
assert.equal(cpu.scale,1);
assert.equal(cpu.changes.length,3,'A reduction which did not improve CPU-limited pacing is tried only once');
const blip=drive(new ResolutionBudget(),1,20,(_s,_i,t)=>[t>5&&t<5.35?.10:1/60,0]);
assert.deepEqual(blip.changes,[]);
const crisp=new ResolutionBudget();
const fine=drive(crisp,1,15,()=>[1/60,7,true]);
assert.equal(fine.scale,1.12);assert.equal(fine.changes.length,1);
const retreat=drive(crisp,fine.scale,7,()=>[1/50,13,true]);
assert.equal(retreat.scale,1);assert.ok(retreat.changes[0][0]<2.1);
for(const sample of [()=>[1/60,0,true],()=>[1/30,7,true],()=>[1/60,10,true],()=>[1/60,6,false]]){
  assert.equal(drive(new ResolutionBudget(),1,22,sample).scale,1);
}
console.log('PASS',JSON.stringify({locked30:0,busy:busy.changes,clear:clear.changes,locked30Recovery:noTimer.changes,cpu:cpu.changes,transient:0}));
