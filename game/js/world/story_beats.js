// Named beats share rigs, but have independent timing. This file is also
// imported by the offline story checker, so it has no renderer dependencies.
const groups = [
  ['cutaway',3.3,'inquest hearingNotice alarmBell ripples bow'],
  ['cutaway',4.35,'shutters'],
  ['recovery', 2.7, 'removePage shiftCup envelope shut rail'],
  ['paper', 2.45, 'notice absence carbon compare estimates hours tide diagram evidence approved statement signature blue vale stopPen resumePen receipt letter map confession errors repair correction post'],
  ['paper', 3.2, 'keepsake signed'],
  ['bench', 1.75, 'fray stitch thread openBag chalk erase sign propSign rockSign tally sweet ledger net weave knot loose triple'],
  ['radio', 1.8, 'radio radioTap screws'],
  ['animal', 2.1, 'blink bowl water lap bowlName tail food peek eat'],
  ['meter', 1.8, 'meterUp meterDown meterDip steady'],
  ['box', 1.4, 'openBox'],
  ['box', 2.15, 'screw stain wires separate seal closeBox tool putTool'],
  ['tea', 2.2, 'whisky refill returnDrink tea cup'],
  ['canal', 2.6, 'flood lantern hook barge crates sink mast gap'],
  ['canal', 3.2, 'reflections sternLights'],
  ['vote', 2.2, 'packets signal lace flip keys sealCase lastPay coins stamp'],
  ['vote', 3.8, 'vote'],
  ['keys', 2.4, 'sort restart stopKeys typeBlue typePolice singleKey carbonStack fold empty holdPaper clock'],
  ['body', 1.75, 'glance point kneel lean depart outside shift cross sneeze turnAway rest wait catchUp pocket rise lookBack pocketLetter'],
  ['body', 2, 'pause'],
  ['body', 3.8, 'rescue'],
  ['body', 2.45, 'help'],
  ['canal', 2.52, 'ferry'],
  ['body', 2.65, 'carryLeft liftLoad takeLoad switchLoad slow ahead setDown'],
  ['body', 3.1, 'phoneLeft'],
  ['body', 4.25, 'phone phoneRight'],
  ['kite', 2, 'kiteUp kiteLift kiteFly'],
  ['bench', 2.6, 'joe']
];
export const storyBeats = Object.fromEntries(groups.flatMap(([rig, duration, names]) =>
  names.split(' ').map(name => [name, {rig, duration}])));

// Already driven by the node listener. Never stack a second pose on these.
const stagedNodes = {
  s02_town: ['shop','buy2','post_take','gletter1','gletter2','kite_see2'],
  s04_fix: ['n2'], s07_station: ['n3'], s08_night: ['night','night_shot','night_hand'],
  s09_daybreak: ['n1','sister']
};
export function stagedNode(scene, key) {
  return scene.id==='s01_dawn' || !!scene.nodes[key]?.fx3d?.weigh ||
    !!stagedNodes[scene.id]?.includes(key);
}
