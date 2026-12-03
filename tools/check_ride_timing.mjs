import assert from 'node:assert/strict';
import {advanceDrive,BicycleDrive,RowboatDrive} from '../game/js/world/ride_controls.js';

// Same stick, brake and reverse commands on the calibrated flat 60 Hz route.
// Each command changes at the same simulation time, including between frames.
const route=[
  [3,1,0,false],[2,1,-.85,false],[1.5,0,.25,false],[1,0,0,true],
  [2.4,-.85,-.6,false],[1.05,0,0,true],[2.6,.85,.75,false],[2,0,0,false]
];
function replay(Driver,frameTimes,reference=false){
  const drive=new Driver(),limit=Driver===BicycleDrive?8:3;
  const points=[];let x=0,z=0,yaw=0,frame=0,catches=0;
  for(const [duration,throttle,steer,brake] of route){
    let remaining=duration;
    while(remaining>1e-8){
      const dt=Math.min(remaining,frameTimes[frame++%frameTimes.length]);remaining-=dt;
      if(reference){
        drive.step(dt,throttle,steer,brake,limit,.7,0);
        yaw+=dt*drive.yawRate;x-=Math.sin(yaw)*dt*drive.speed;z-=Math.cos(yaw)*dt*drive.speed;
      }else{
        advanceDrive(drive,dt,yaw,throttle,steer,brake,limit,.7,0);
        yaw=drive.heading;x+=drive.dx;z+=drive.dz;
      }
      if(drive.catchStroke)catches++;
    }
    points.push({x,z,yaw,speed:drive.speed});
  }
  return {points,catches};
}
for(const Driver of [BicycleDrive,RowboatDrive]){
  const reference=replay(Driver,[1/60],true);
  if(Driver===RowboatDrive)assert(reference.catches>0);
  for(const [name,pattern,posTol,yawTol] of [
    ['60 Hz',[1/60],1e-8,1e-8],['30 Hz',[1/30],1e-8,1e-8],['20 Hz',[1/20],1e-8,1e-8],
    ['variable',[.016,.033,.015,.050,.032,.014],.04,.003]
  ]){
    const result=replay(Driver,pattern);
    let distance=0,heading=0;
    for(const [i,p] of result.points.entries()){
      const r=reference.points[i];
      distance=Math.max(distance,Math.hypot(p.x-r.x,p.z-r.z));
      heading=Math.max(heading,Math.abs(p.yaw-r.yaw));
      assert(Math.abs(p.speed-r.speed)<.01);
    }
    assert(distance<posTol && heading<yawTol,Driver.name+' '+name);
    assert.equal(result.catches,reference.catches);
    console.log(`${Driver.name} ${name}: max ${distance.toFixed(4)} m, ${(heading*180/Math.PI).toFixed(3)} degrees`);
  }
}
