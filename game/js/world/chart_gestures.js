const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

export function enableChartGestures(chart){
  const c=chart.canvas,pointers=new Map();
  let gesture;
  const local=e=>{const r=c.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
  function begin(moved=false){
    const [a,b]=pointers.values();
    if(!a){gesture=null;return;}
    const focus=b?midpoint(a,b):a;
    gesture={focus,anchor:chart.worldPoint(focus),scale:chart.scale,span:b?Math.max(4,span(a,b)):0,moved};
  }
  c.addEventListener('pointerdown',e=>{
    if(pointers.size===2||e.button!==0)return;
    pointers.set(e.pointerId,local(e));c.setPointerCapture(e.pointerId);begin(pointers.size===2);
  });
  c.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId)||!gesture)return;
    pointers.set(e.pointerId,local(e));
    const [a,b]=pointers.values(),focus=b?midpoint(a,b):a;
    if(!gesture.moved&&span(focus,gesture.focus)<=5)return;
    gesture.moved=true;
    chart.transformAt(gesture.anchor,focus,b?gesture.scale*span(a,b)/gesture.span:gesture.scale);
  });
  function finish(e,tap){
    if(!pointers.has(e.pointerId))return;
    const hit=tap&&gesture&&!gesture.moved&&span(local(e),gesture.focus)<=5;
    pointers.delete(e.pointerId);begin(true);
    if(hit)chart.pick(local(e));
  }
  c.addEventListener('pointerup',e=>finish(e,true));
  c.addEventListener('pointercancel',e=>finish(e,false));
  c.addEventListener('lostpointercapture',e=>finish(e,false));
  c.addEventListener('wheel',e=>{
    e.preventDefault();
    const focus=local(e),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?c.clientHeight:1);
    chart.transformAt(chart.worldPoint(focus),focus,chart.scale*Math.exp(-Math.max(-300,Math.min(300,delta))*.0028));
  },{passive:false});
  c.addEventListener('keydown',e=>{
    const focus={x:c.clientWidth/2,y:c.clientHeight/2},anchor=chart.worldPoint(focus);
    let scale=chart.scale;
    switch(e.key){
      case '+':case '=':scale*=1.35;break;
      case '-':scale/=1.35;break;
      case 'ArrowLeft':focus.x+=32;break;
      case 'ArrowRight':focus.x-=32;break;
      case 'ArrowUp':focus.y+=32;break;
      case 'ArrowDown':focus.y-=32;break;
      case 'Enter':chart.setPin(anchor);e.preventDefault();return;
      default:return;
    }
    e.preventDefault();chart.transformAt(anchor,focus,scale);
  });
  return ()=>{pointers.clear();gesture=null;};
}
