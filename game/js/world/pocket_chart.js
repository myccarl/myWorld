import { CHART, chartPath, destinations, pointOf } from './chart_routes.js';

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const boatLandings={nets:[-26.65,44.8],kite:[-26.65,44.8]};
const defaultBerth=[-12.9,53.7];

export class PocketChart {
  constructor(leisure){
    this.l=leisure;
    this.dialog=document.getElementById('pocketChart');
    this.canvas=this.dialog.querySelector('canvas');this.ctx=this.canvas.getContext('2d');
    this.select=this.dialog.querySelector('select');this.summary=this.dialog.querySelector('output');
    this.zoom=this.dialog.querySelector('[data-chart=zoom]');
    this.guide=this.dialog.querySelector('[data-chart=guide]');
    this.cancel=this.dialog.querySelector('[data-chart=cancel]');
    for(const [id,label] of Object.entries(destinations))this.select.add(new Option(label,id));
    this.image=new Image();this.image.onload=()=>{if(this.isOpen)this.paint();};
    this.active=null;this.overview=false;this.markers=[];
    this.select.addEventListener('change',()=>{this.frameRoute();this.paint();});
    this.dialog.addEventListener('click',e=>{
      switch(e.target.closest('button')?.dataset.chart){
        case 'close':this.close();break;
        case 'zoom':this.overview=!this.overview;this.recentre();this.paint();break;
        case 'locate':this.overview=false;this.recentre();this.paint();break;
        case 'guide':this.active=this.select.value;this.close();break;
        case 'cancel':this.active=null;this.close();break;
      }
    });
    this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close();});
    this.dialog.addEventListener('close',()=>{
      if(this.dialog.open)return;
      this.drag=null;leisure.input.reset();leisure.input.keys.clear();leisure.world.start();leisure.draw();
      if(leisure.active)leisure.panel.querySelector('[data-do=menu]').focus({preventScroll:true});
    });
    new ResizeObserver(()=>{if(this.isOpen)this.paint();}).observe(this.canvas);
    this.canvas.addEventListener('pointerdown',e=>{
      if(this.drag)return;
      this.canvas.setPointerCapture(e.pointerId);
      this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:this.cx,cz:this.cz,moved:false};
    });
    this.canvas.addEventListener('pointermove',e=>{
      const d=this.drag;if(!d||e.pointerId!==d.id)return;
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(Math.hypot(dx,dy)>5)d.moved=true;
      if(d.moved){this.cx=d.cx-dx/this.scale;this.cz=d.cz-dy/this.scale;this.paint();}
    });
    this.canvas.addEventListener('pointerup',e=>{
      const d=this.drag;if(!d||e.pointerId!==d.id)return;
      this.drag=null;if(d.moved)return;
      const box=this.canvas.getBoundingClientRect(),p=[e.clientX-box.left,e.clientY-box.top];
      const near=this.markers.find(({label})=>label&&p[0]>=label.x&&p[0]<=label.x+label.w&&p[1]>=label.y&&p[1]<=label.y+17)
        || this.markers.filter(m=>dist(p,m.xy)<19).sort((a,b)=>dist(a.xy,p)-dist(b.xy,p))[0];
      if(near){this.select.value=near.id;this.paint();}
    });
    this.canvas.addEventListener('lostpointercapture',()=>{this.drag=null;});
  }
  get isOpen(){return this.dialog.open;}
  position(){const p=this.l.player.position;return [p.x,p.z];}
  recentre(){
    this.routeScale=null;
    [this.cx,this.cz]=this.overview?[37,14]:this.position();
  }
  frameRoute(){
    this.overview=false;
    const r=this.course(this.select.value),points=[this.position(),r.aim,...r.line];
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
    this.cx=(x0+x1)*.5;this.cz=(z0+z1)*.5;
    this.routeScale=Math.min(this.canvas.clientWidth/Math.max(74,x1-x0+28),this.canvas.clientHeight/Math.max(45,z1-z0+18));
  }
  open(){
    if(this.isOpen)return;
    if(!this.image.src)this.image.src='assets/shore/town_chart.webp';
    this.select.value=this.active||this.select.value;
    this.recentre();this.l.setMenu(false);this.dialog.showModal();this.paint();
    this.l.world.stop(); // The chart is event-driven; the covered 3D view can sleep.
  }
  close(){if(this.isOpen)this.dialog.close();}
  course(id){
    const p=this.position(),l=this.l;
    if(l.ride==='balloon'){
      const aim=pointOf(id);return {line:[p,aim],aim,metres:dist(p,aim),bearingOnly:true};
    }
    if(l.ride==='boat'){
      const aim=boatLandings[id]??defaultBerth;
      const ashore=chartPath(boatLandings[id]?pointOf('nets'):pointOf('pier'),id);
      return {line:ashore.line,aim,metres:dist(p,aim)+ashore.metres,berth:true};
    }
    return chartPath(p,id);
  }
  hint(){
    const id=this.active;if(!id)return '';
    const p=this.position(),target=pointOf(id),r=this.course(id);
    if((!this.l.ride||this.l.ride==='bike'&&Math.abs(this.l.speed)<.8)&&dist(p,target)<2.2){
      this.active=null;this.l.ui.toast('已到达'+destinations[id]);return '';
    }
    const angle=Math.atan2(p[0]-r.aim[0],p[1]-r.aim[1])-this.l.follow.yaw;
    const arrow=['↑','↖','←','↙','↓','↘','→','↗'][((Math.round(angle/(Math.PI/4))%8)+8)%8];
    const step=r.berth?(dist(p,r.aim)<4?'靠岸下船':'先靠岸'):r.bearingOnly?'飞往目的地':r.offRoute?'先回到路线':'';
    return destinations[id]+'　'+(step?step+' ':'')+arrow+' '+Math.ceil(r.metres)+' 米';
  }
  paint(){
    const c=this.canvas,g=this.ctx,w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
    g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#78a6a5';g.fillRect(0,0,w,h);
    const scale=this.scale=this.overview?Math.min(w/334,h/130):(this.routeScale??Math.max(w/155,h/100));
    const halfX=w/(2*scale),halfZ=h/(2*scale);
    const centre=(n,min,max,half)=>max-min<half*2?(min+max)/2:clamp(n,min+half,max-half);
    this.cx=centre(this.cx,CHART.left,CHART.right,halfX);this.cz=centre(this.cz,CHART.top,CHART.bottom,halfZ);
    const xy=([x,z])=>[(x-this.cx)*scale+w/2,(z-this.cz)*scale+h/2];
    const [left,top]=xy([CHART.left,CHART.top]);
    if(this.image.naturalWidth)g.drawImage(this.image,left,top,(CHART.right-CHART.left)*scale,(CHART.bottom-CHART.top)*scale);
    const id=this.select.value,p=this.position(),r=this.course(id);
    function line(points,color,width,dash=[]){
      if(points.length<2)return;
      g.beginPath();g.setLineDash(dash);g.strokeStyle=color;g.lineWidth=width;g.lineJoin='round';
      points.forEach((point,i)=>{const [x,y]=xy(point);if(i)g.lineTo(x,y);else g.moveTo(x,y);});
      g.stroke();g.setLineDash([]);
    }
    if(r.berth||r.bearingOnly)line([p,r.aim],'#11616a',2,[5,4]);
    else if(dist(p,r.line[0])>.5)line([p,r.line[0]],'#813d22',2,[3,4]);
    if(!r.bearingOnly){line(r.line,'#f5e7cb',5);line(r.line,'#a44829',2.6);}
    const occupied=[];
    this.markers=[];
    const ids=[id,...Object.keys(destinations).filter(k=>k!==id)];
    for(const k of ids){
      const [x,y]=xy(pointOf(k));
      if(x<2||x>w-2||y<2||y>h-2)continue;
      const marker={id:k,xy:[x,y]};this.markers.push(marker);
      g.fillStyle=k===id?'#a44829':'#38483b';g.strokeStyle='#fff2d0';g.lineWidth=1.6;
      g.beginPath();g.arc(x,y,k===id?6:4,0,2*Math.PI);g.fill();g.stroke();
      g.font=(k===id?'bold ':'')+'12px system-ui,sans-serif';
      const label=destinations[k],lw=g.measureText(label).width+8;
      const lx=clamp(x+8,3,w-lw-2);
      for(const ly of [y-17,y+6,y-34]){
        if(ly<2||ly+17>h||occupied.some(a=>lx<a.x+a.w&&lx+lw>a.x&&ly<a.y+17&&ly+17>a.y))continue;
        g.fillStyle='#fff4dcde';g.fillRect(lx,ly,lw,17);g.fillStyle='#303b30';g.fillText(label,lx+4,ly+13);
        marker.label={x:lx,y:ly,w:lw};occupied.push(marker.label);break;
      }
    }
    // Parked vehicles can be away from the marked shelter or berth after
    // returning to a save. Keep their actual positions visible on the chart.
    for(const [k,label,home] of [['bike','停车处',[-13.8,22.5]],['boat','泊船处',[-12.9,53.7]]]){
      const v=this.l.rides[k].root.position,park=[v.x,v.z];
      if(this.l.ride===k||dist(park,home)<5)continue;
      const [x,y]=xy(park);
      if(x<5||x>w-5||y<7||y>h-8)continue;
      g.strokeStyle='#563f33';g.fillStyle='#f2d798';g.lineWidth=1.5;
      g.fillRect(x-3,y-3,6,6);g.strokeRect(x-3,y-3,6,6);
      g.font='11px system-ui,sans-serif';g.lineWidth=3;g.strokeStyle='#f5edd8';
      const lx=clamp(x+6,3,w-39);g.strokeText(label,lx,y+4);g.fillStyle='#4a392a';g.fillText(label,lx,y+4);
    }
    const [px,py]=xy(p);
    g.save();g.translate(px,py);
    const yaw=this.l.ride?this.l.rides[this.l.ride].root.rotation.y:this.l.player.heading;
    g.rotate(-yaw);g.beginPath();g.moveTo(0,-9);g.lineTo(6,7);g.lineTo(0,4);g.lineTo(-6,7);g.closePath();
    g.fillStyle='#145276';g.strokeStyle='#fff9e9';g.lineWidth=2;g.stroke();g.fill();g.restore();
    const metres=this.overview?50:20;
    g.font='11px system-ui,sans-serif';g.fillStyle='#f7f0dfdf';g.fillRect(8,h-27,metres*scale+14,23);
    g.fillStyle='#273e40';g.fillText(metres+' 米',14,h-13);g.fillRect(14,h-9,metres*scale,2);
    g.fillStyle='#203e42';g.fillText('↑ 北',10,17);
    this.zoom.textContent=this.overview?'附近':'全镇';
    this.cancel.hidden=!this.active;
    this.summary.textContent=(r.berth?'水陆合计约':r.bearingOnly?'直线距离':'沿路约')+' '+Math.ceil(r.metres)+' 米';
    this.guide.textContent=id===this.active?'继续引路':'设为目的地';
  }
}
