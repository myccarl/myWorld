import { destinations } from './chart_routes.js';

const pose=(p,heading)=>[p.x,p.y,p.z,heading];
const valid=p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)
  &&p[0]>=-170&&p[0]<=220&&p[2]>=-130&&p[2]<=179&&p[1]>=-3&&p[1]<=50;

export function captureRoam(l){
  const vehicles={};
  for(const [k,{root}] of Object.entries(l.rides))vehicles[k]=pose(root.position,root.rotation.y);
  return {version:1,map:l.map.name,player:pose(l.player.position,l.player.heading),vehicles,ride:l.ride,landed:l.landed,
    yaw:l.follow.yaw,pitch:l.follow.pitch,dayTrip:l.dayTrip,destination:l.chart.active,
    service:l.action==='shower'||l.action==='sleep'?l.action:null};
}

export function restoreRoam(l,saved){
  if(saved?.version!==1||saved.map!==l.map.name||!valid(saved.player))return false;
  // Recheck saved positions against the loaded map. Assets and saves can
  // come from different builds; a missing vehicle can stay at its home.
  const floor=(p)=>{
    const g=l.player.ground.probe(p[0],p[2],p[1]+.65,2.5);
    return g && Math.abs(g.y-p[1])<1.1 && g.ny>.65 ? g : null;
  };
  const riding=saved.ride!=null;
  if(riding&&!Object.hasOwn(l.rides,saved.ride))return false;
  const atService=saved.service==='shower'||saved.service==='sleep';
  let destination;
  if(!riding&&!atService){
    const p=saved.player,ground=floor(p);if(!ground)return false;
    destination=l.player.position.clone().set(p[0],ground.y,p[2]);
    l.player.collide(destination,l.map.colliders);
    if(Math.hypot(destination.x-p[0],destination.z-p[2])>.45)return false;
  }
  for(const [k,{root}] of Object.entries(l.rides)){
    const p=saved.vehicles?.[k];if(!valid(p))continue;
    let y=p[1];
    if(k==='boat'){
      if(!l.waterClear(p[0],p[2],p[3]))continue;
      y=l.surface(p[0],p[2]);
    }else if(k==='bike'||saved.ride!==k||saved.landed===true){
      const ground=floor(p);if(!ground)continue;
      y=ground.y;
    }
    root.position.set(p[0],y,p[2]);root.rotation.set(0,p[3],0);
  }
  if(riding){
    l.mount(saved.ride);
    if(saved.ride==='balloon'){
      l.alt=l.rides.balloon.root.position.y;l.landed=saved.landed===true;
    }
  }else if(atService){
    l.visitService(saved.service);
  }else{
    l.player.placeAt(destination);l.player.speed=0;l.player.grounded=true;
  }
  l.dayTrip=saved.dayTrip===true;
  l.chart.active=Object.hasOwn(destinations,saved.destination)?saved.destination:null;
  l.player.heading=saved.player[3];l.follow.yaw=Number.isFinite(saved.yaw)?saved.yaw:l.player.heading;
  l.follow.pitch=Number.isFinite(saved.pitch)?Math.max(.07,Math.min(1.05,saved.pitch)):.23;
  l.follow.yawTarget=null;l.follow.snap();l.draw();
  return true;
}
