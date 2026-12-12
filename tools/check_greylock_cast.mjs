// Check the shipped assets without requiring local copies of the FBX sources.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const dir=process.argv[2]||'game/assets/characters';
const lines=execFileSync('sh',['tools/build_greylock_cast.sh'],{
  encoding:'utf8',env:{...process.env,RB_PLAN_ONLY:'1'}
}).trim().split('\n');
const union=new Set();
let total=0;
for(const line of lines){
  const [actor,clips]=line.split(' ');
  const b=fs.readFileSync(path.join(dir,actor+'.glb'));
  assert.equal(b.toString('ascii',0,4),'glTF');
  assert.equal(b.readUInt32LE(8),b.length);
  const doc=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  const anim=new Set(doc.animations.map(a=>a.name));
  assert.equal(anim.size,doc.animations.length,actor+' duplicate actions');
  for(const name of clips.split(','))union.add(name);
  for(const name of ['idle','walk','walk_start','walk_stop','reach','sit','talk',...clips.split(',')]){
    assert(anim.has(name),actor+' missing '+name);
  }
  for(const a of doc.animations)assert(a.channels.length && a.samplers.every(s=>doc.accessors[s.input].count>0),actor+' '+a.name);
  assert(doc.skins.some(s=>s.joints.length>50)&&doc.images.length,actor);
  total+=b.length;
  console.log(actor,anim.size,b.length);
}
assert.equal(lines.length,15);
console.log(lines.length+' actors',union.size+' selected motions',total+' bytes');
assert(total<=40_000_000,'Cast exceeds 40 MB');
