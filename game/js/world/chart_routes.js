export const CHART={left:-164,right:216,top:-100,bottom:180};

// Coordinates are world X/Z metres. Each chain follows the walkable street,
// beach or boardwalk and meets neighbouring chains at a named junction.
const places={
  west:[-69,0], mid:[-34,0], alley:[-14,0], centre:[0,0], shopTurn:[10,0], east:[28,0],
  shop:[10,5.48], eastBend:[34,7], hutLane:[38,17], porch:[45,22], door:[45,25.5], cabin:[45,28.4],
  bikeLane:[-14,16], bike:[-14,24.5], beachTurn:[-13,25], ramp:[-10,36], pier:[-10,53.5],
  shoreEast:[0,32], quay:[-10,34], netsApproach:[-28,31.1], nets:[-26.35,36.0],
  grove:[-35,28.2], strand:[-47,28.2], kite:[-52,33.15],
  northGate:[-2.4,0], northGap:[-2.4,-15], northPath:[-16,-24], field:[-19,-48], grovePath:[-16,-56],
  eastTrack:[57,18], headland:[76,24], quayTrack:[91,30], cable:[94.5,31.6],
  westFork:[-78,0], dunes:[-89,9], causeway:[-99.65,19.91], bend:[-100.35,20.44], mole:[-106,31], lamp:[-106,44], point:[-110,54], lighthouse:[-110,57.7]
};
const chains=[
  ['west','mid','alley','northGate','centre','shopTurn','east','eastBend','hutLane','porch','door','cabin'],
  ['northGate','northGap','northPath','field','grovePath'],['porch','eastTrack','headland','quayTrack','cable'],
  ['shopTurn','shop'],['centre','shoreEast','quay','ramp','pier'],
  ['alley','bikeLane','bike','beachTurn','ramp'],['beachTurn','netsApproach','nets'],
  ['netsApproach','grove','strand','kite'],['west','westFork','dunes','causeway','bend','mole','lamp','point','lighthouse']
];
export const destinations={
  shop:'玛莎杂货铺',bikeLane:'货场拳场',bike:'煤栈车棚',pier:'灰闸货埠',nets:'驳船工棚',kite:'砖场空地',cabin:'修线工小屋',lighthouse:'信号塔',grovePath:'北坡林道',cable:'旧电缆货栈'
};
export const routes=chains.flatMap(chain=>chain.slice(1).map((end,i)=>[chain[i],end]));
export const pointOf=id=>places[id];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

export function insideChart(p){
  return Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
    p[0]>=CHART.left&&p[0]<=CHART.right&&p[1]>=CHART.top&&p[1]<=CHART.bottom;
}

function projectToRoad(point){
  let best;
  for(const edge of routes){
    const [a,b]=edge.map(pointOf),dx=b[0]-a[0],dz=b[1]-a[1];
    const f=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dz)/(dx*dx+dz*dz)));
    const projected=[a[0]+f*dx,a[1]+f*dz],gap=distance(point,projected);
    if(!best||gap<best.gap)best={edge,point:projected,gap};
  }
  return best;
}

export function chartPath(start,target){
  const custom=Array.isArray(target);
  if(custom ? !insideChart(target) : !Object.hasOwn(destinations,target))return null;
  const end=custom?target:places[target],entry=projectToRoad(start);
  const exit=custom?projectToRoad(end):{edge:[target],point:end,gap:0};
  const costs=new Map(),previous=new Map(),pending=new Set(Object.keys(places));
  for(const k of entry.edge)costs.set(k,distance(entry.point,places[k]));
  while(pending.size){
    let best,least=Infinity;
    for(const k of pending){const cost=costs.get(k)??Infinity;if(cost<least){best=k;least=cost;}}
    if(!best)break;
    pending.delete(best);
    for(const [a,b] of routes){
      const next=a===best?b:b===best?a:null;
      if(!pending.has(next))continue;
      const cost=least+distance(places[best],places[next]);
      if(cost<(costs.get(next)??Infinity)){costs.set(next,cost);previous.set(next,best);}
    }
  }
  let last=null,onRoad=Infinity;
  for(const k of exit.edge){
    const cost=costs.get(k)+distance(places[k],exit.point);
    if(cost<onRoad){onRoad=cost;last=k;}
  }
  const steps=[];
  if(entry.edge===exit.edge)onRoad=distance(entry.point,exit.point);
  else for(let k=last;k;k=previous.get(k))steps.unshift(places[k]);
  const line=[entry.point,...steps,exit.point].filter((p,i,all)=>i===0||distance(p,all[i-1])>.08);
  const lastLeg=exit.gap>.5&&distance(start,end)<=exit.gap+2.2&&distance(start,exit.point)<=exit.gap+2.2;
  const aim=lastLeg?end:entry.gap>3?entry.point:line.find(p=>distance(start,p)>2.2)??end;
  return {line,aim,tail:exit.gap>.5?[exit.point,end]:null,offRoute:entry.gap>4&&!lastLeg,lastLeg,
    metres:lastLeg?distance(start,end):entry.gap+onRoad+exit.gap};
}
