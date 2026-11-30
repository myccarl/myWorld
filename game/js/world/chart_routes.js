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
  shop:'旧街杂货店',bike:'海湾车棚',pier:'渔港栈桥',nets:'补网沙滩',kite:'风筝沙滩',cabin:'工作台小屋',lighthouse:'灯塔',grovePath:'北坡林道',cable:'旧缆线码头'
};
export const routes=chains.flatMap(chain=>chain.slice(1).map((end,i)=>[chain[i],end]));
export const pointOf=id=>places[id];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

export function chartPath(start,target){
  if(!Object.hasOwn(destinations,target))return null;
  // Enter at the closest point on an edge, not at its far end. This allows
  // taking a side street or coming back to the route after walking off it.
  let entry=null,nearest=Infinity,endpoints;
  for(const edge of routes){
    const [a,b]=edge.map(pointOf),dx=b[0]-a[0],dz=b[1]-a[1];
    const f=Math.max(0,Math.min(1,((start[0]-a[0])*dx+(start[1]-a[1])*dz)/(dx*dx+dz*dz)));
    const p=[a[0]+f*dx,a[1]+f*dz],gap=distance(start,p);
    if(gap<nearest){nearest=gap;entry=p;endpoints=edge;}
  }
  const costs=new Map(),previous=new Map(),pending=new Set(Object.keys(places));
  for(const k of endpoints)costs.set(k,distance(entry,places[k]));
  while(pending.size){
    let best,least=Infinity;
    for(const k of pending){const cost=costs.get(k)??Infinity;if(cost<least){best=k;least=cost;}}
    if(best===target||!best)break;
    pending.delete(best);
    for(const [a,b] of routes){
      const next=a===best?b:b===best?a:null;
      if(!pending.has(next))continue;
      const cost=least+distance(places[best],places[next]);
      if(cost<(costs.get(next)??Infinity)){costs.set(next,cost);previous.set(next,best);}
    }
  }
  const steps=[];
  for(let k=target;k;k=previous.get(k))steps.unshift(places[k]);
  const line=[entry,...steps].filter((p,i,all)=>i===0||distance(p,all[i-1])>.08);
  const aim=nearest>3 ? entry : line.find(p=>distance(start,p)>2.2)??places[target];
  return {line,aim,offRoute:nearest>4,metres:nearest+costs.get(target)};
}
