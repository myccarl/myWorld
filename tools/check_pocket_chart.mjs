import assert from 'node:assert/strict';
import {chartPath, insideChart, pointOf} from '../game/js/world/chart_routes.js';
import {RoamVitals,PERIOD,DAY_PHASES} from '../game/js/world/roam_vitals.js';

// Two taps on the same street must not send the player to the junction and back.
const short=chartPath([-19,0],[-16,0]);
assert.equal(short.metres,3);
assert.deepEqual(short.line,[[-19,0],[-16,0]]);
assert.deepEqual(chartPath([-16,0],[-19,0]).line,[...short.line].reverse());
assert.equal(chartPath([0,0],[Infinity,4]),null);
assert.equal(insideChart([null,0]),false);
const route=chartPath(pointOf('cabin'),'shop');
assert.ok(route.line.length>4 && route.metres>55 && route.metres<65);
const parked=chartPath([-21,0],[10,3.7]);
assert.deepEqual(parked.line.at(-1),[10,3.7]);

const legacy=new RoamVitals({day:2,letterDeliveredDay:1,netHelpedAt:PERIOD*DAY_PHASES.length+7,kiteProgress:'fixed'});
const ids=legacy.moments.map(e=>e.id);
assert.ok(ids.includes('mailGive') && ids.includes('netHelp') && ids.includes('kiteFix'));
assert.ok(!ids.includes('mailRead') && !ids.includes('netReturn') && !ids.includes('kiteFly'));
assert.equal(legacy.moments.find(e=>e.id==='netHelp').day,1);
assert.equal(legacy.moments.find(e=>e.id==='kiteFix').day,null);
assert.equal(legacy.remember('mailRead'),true);
assert.equal(legacy.remember('mailRead'),false);
assert.equal(legacy.remember('yardWin'),true);
assert.equal(legacy.remember('yardWin'),false);
assert.deepEqual(chartPath(pointOf('pier'),'bikeLane').line.at(-1),[-14,16]);
assert.deepEqual(new RoamVitals(JSON.parse(JSON.stringify(legacy))).moments,legacy.moments);
assert.deepEqual(new RoamVitals({netHelpedAt:-2,letterDeliveredDay:-1}).moments,[]);
console.log('PASS: free pin routing, saved encounter evidence, chronology, and idempotent revisits');
