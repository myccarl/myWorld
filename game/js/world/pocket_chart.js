import {showMoments} from './town_journal.js';
import { enableChartGestures } from './chart_gestures.js';
import { CHART, chartPath, destinations, pointOf, insideChart } from './chart_routes.js';

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const boatLandings={nets:[-26.65,44.8],kite:[-26.65,44.8]};
const defaultBerth=[-12.9,53.7];
const transport={myBike:['bike','我的自行车'],myBoat:['boat','我的手划艇'],myBalloon:['balloon','我的热气球']};
const labels={...destinations,...Object.fromEntries(Object.entries(transport).map(([id,v])=>[id,v[1]])),pin:'我的标点'};

export class PocketChart {
  constructor(leisure){
    this.l=leisure;
    this.dialog=document.getElementById('pocketChart');
    this.canvas=this.dialog.querySelector('canvas');this.ctx=this.canvas.getContext('2d');
    this.select=this.dialog.querySelector('select');this.summary=this.dialog.querySelector('output');
    this.zoom=this.dialog.querySelector('[data-chart=zoom]');
    this.guide=this.dialog.querySelector('[data-chart=guide]');
    this.cancel=this.dialog.querySelector('[data-chart=cancel]');
    this.help=this.dialog.querySelector('#chartHelp');
    this.notes=this.dialog.querySelector('#townJournal');
    for(const [id,label] of Object.entries(labels))this.select.add(new Option(label,id));
    this.image=new Image();this.image.onload=()=>{if(this.isOpen)this.paint();};
    this.active=null;this.overview=false;this.markers=[];
    this.select.addEventListener('change',()=>{this.frameRoute();this.paint();});
    this.dialog.addEventListener('click',e=>{
      const revisit=e.target.closest('[data-journal-guide]')?.dataset.journalGuide;
      if(revisit){this.active=revisit;this.activePin=null;this.select.value=revisit;this.close();return;}
      const place=e.target.closest('[data-journal-place]')?.dataset.journalPlace;
      if(place){
        this.setJournal(false);this.select.value=place;this.frameRoute();this.paint();return;
      }
      switch(e.target.closest('button')?.dataset.chart){
        case 'close':this.close();break;
        case 'zoom':this.overview=!this.overview;this.recentre();this.paint();break;
        case 'locate':this.overview=false;this.recentre();this.paint();break;
        case 'guide':this.active=this.select.value;this.activePin=this.active==='pin'?this.pin.slice():null;this.close();break;
        case 'cancel':this.active=null;this.close();break;
      }
    });
    this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close();});
    this.dialog.addEventListener('close',()=>{
      if(this.dialog.open)return;
      this.clearGestures();leisure.input.reset();leisure.input.keys.clear();leisure.world.setSuspended('chart',false);leisure.audio.setVoicePaused(false,'roamChart');leisure.draw();
      if(leisure.active)leisure.panel.querySelector('[data-do=menu]').focus({preventScroll:true});
    });
    new ResizeObserver(()=>{if(this.isOpen)this.paint();}).observe(this.canvas);
    this.clearGestures=enableChartGestures(this);
  }
  worldPoint({x,y}){
    return [this.cx+(x-this.canvas.clientWidth/2)/this.scale,this.cz+(y-this.canvas.clientHeight/2)/this.scale];
  }
  transformAt(anchor,focus,scale){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    this.usedGestures=true;this.help.hidden=true;
    this.overview=false;this.routeScale=clamp(scale,Math.min(w/334,h/130),Math.max(12,w/33,h/25));
    this.cx=anchor[0]-(focus.x-w/2)/this.routeScale;
    this.cz=anchor[1]-(focus.y-h/2)/this.routeScale;
    this.paint();
  }
  pick({x,y}){
    const hit=this.markers.find(({label})=>label&&x>=label.x&&x<=label.x+label.w&&y>=label.y&&y<=label.y+17)
      ||this.markers.filter(m=>dist([x,y],m.xy)<16).sort((a,b)=>dist(a.xy,[x,y])-dist(b.xy,[x,y]))[0];
    if(hit){this.select.value=hit.id;this.paint();}
    else this.setPin(this.worldPoint({x,y}));
  }
  setPin(point){
    if(!insideChart(point))return;
    this.usedGestures=true;this.help.hidden=true;
    this.pin=point;this.syncOptions();this.select.value='pin';this.paint();
  }
  syncOptions(){
    for(const option of this.select.options){
      const hide=(option.value==='pin'&&!this.pin)||transport[option.value]?.[0]===this.l.ride;
      option.disabled=option.hidden=!!hide;
    }
    if(this.select.selectedOptions[0]?.disabled)this.select.value='shop';
  }
  target(id,pin=this.pin){
    if(id==='pin')return pin;
    if(transport[id]){
      const p=this.l.rides[transport[id][0]].root.position;
      return [p.x,p.z];
    }
    return pointOf(id);
  }
  restoreGuide(id,pin){
    this.active=Object.hasOwn(labels,id)&&(id!=='pin'||insideChart(pin))?id:null;
    this.activePin=this.active==='pin'?pin.slice():null;this.pin=this.activePin;
  }
  get isOpen(){return this.dialog.open;}
  position(){const p=this.l.player.position;return [p.x,p.z];}
  recentre(){
    this.routeScale=null;
    [this.cx,this.cz]=this.overview?[37,14]:this.position();
  }
  frameRoute(){
    this.overview=false;
    const r=this.course(this.select.value),points=[this.position(),r.aim,...r.line,this.target(this.select.value)];
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
    this.cx=(x0+x1)*.5;this.cz=(z0+z1)*.5;
    this.routeScale=Math.min(this.canvas.clientWidth/Math.max(74,x1-x0+28),this.canvas.clientHeight/Math.max(45,z1-z0+18));
  }
  setJournal(on){
    this.canvas.hidden=on;this.help.hidden=on||!!this.usedGestures;this.dialog.querySelector('footer').hidden=on;
    this.zoom.hidden=on;this.dialog.querySelector('[data-chart=locate]').hidden=on;
    this.notes.hidden=!on;this.dialog.querySelector('h2').textContent=on?'灰闸见闻':'灰闸街区图';
    if(on)showMoments(this.notes,this.l);
  }
  open(notes=false){
    if(this.isOpen)return;
    if(!this.image.src)this.image.src='assets/shore/town_chart.webp';
    if(this.active==='pin')this.pin=this.activePin.slice();
    this.select.value=this.active||this.select.value;this.syncOptions();
    this.recentre();this.l.setMenu(false);this.setJournal(notes);this.dialog.showModal();this.paint();
    this.l.world.setSuspended('chart',true);this.l.audio.setVoicePaused(true,'roamChart');
  }
  close(){if(this.isOpen)this.dialog.close();}
  atSea(target){
    if(this.terrainSample&&dist(target,this.terrainSample.point)<.08)return this.terrainSample.water;
    const g=this.l.player.ground.probe(target[0],target[1],54,75);
    const water=!g||g.y<this.l.sea+.1;
    this.terrainSample={point:target.slice(),water};return water;
  }
  boardingPoint(){
    const boat=this.l.rides.boat.root.position;
    if(this.boardSample&&Math.hypot(boat.x-this.boardSample.x,boat.z-this.boardSample.z)<.20)return this.boardSample.land;
    const p=this.l.findLand(boat.clone().setY(this.l.sea));
    const land=p?[p.x,p.z]:null;this.boardSample={x:boat.x,z:boat.z,land};return land;
  }
  course(id,pin=this.pin){
    const p=this.position(),l=this.l,target=this.target(id,pin);
    const water=id==='myBoat'||id==='pin'&&this.atSea(target);
    if(l.ride==='balloon'||l.ride==='boat'&&water){
      return {line:[p,target],aim:target,metres:dist(p,target),bearingOnly:true};
    }
    const pathTarget=Object.hasOwn(destinations,id)?id:target;
    if(l.ride==='boat'){
      const choices=[{aim:defaultBerth,land:'pier'},{aim:boatLandings.nets,land:'nets'}];
      let best;
      for(const {aim,land} of choices){
        const ashore=chartPath(pointOf(land),pathTarget),metres=dist(p,aim)+ashore.metres;
        if(!best||metres<best.metres)best={...ashore,aim,metres,berth:true};
      }
      return best;
    }
    if(water){
      const landing=this.boardingPoint(),route=chartPath(p,landing??'pier');
      const boat=l.rides.boat.root.position,origin=landing?[boat.x,boat.z]:defaultBerth;
      return {...route,boarding:landing?'前往停船处':'到栈桥取船',
        voyage:id==='pin'?[origin,target]:null,metres:route.metres+(id==='pin'?dist(origin,target):0)};
    }
    return chartPath(p,pathTarget);
  }
  hint(){
    const id=this.active;if(!id)return '';
    const p=this.position(),target=this.target(id,this.activePin),r=this.course(id,this.activePin);
    const recovered=transport[id]&&this.l.ride===transport[id][0];
    const canArrive=!transport[id]&&!r.boarding&&(!this.l.ride||this.l.ride==='boat'&&r.bearingOnly||
      this.l.ride==='bike'&&Math.abs(this.l.speed)<.8||this.l.ride==='balloon'&&this.l.landed);
    if(recovered||canArrive&&dist(p,target)<2.2){
      this.active=null;this.l.ui.toast((recovered?'已找到':'已到达')+labels[id]);return '';
    }
    if(transport[id]&&!this.l.ride&&dist(p,target)<3.7&&this.l.nearest()===transport[id][0]){
      return labels[id]+'就在旁边，'+({myBike:'可以骑车',myBoat:'可以上船',myBalloon:'可以登篮'}[id]);
    }
    const angle=Math.atan2(p[0]-r.aim[0],p[1]-r.aim[1])-this.l.follow.yaw;
    const arrow=['↑','↖','←','↙','↓','↘','→','↗'][((Math.round(angle/(Math.PI/4))%8)+8)%8];
    const step=r.berth?(dist(p,r.aim)<4?'靠岸下船':'先靠岸'):r.boarding?r.boarding:
      r.bearingOnly?(this.l.ride==='boat'?'航道方位':'空中方位'):r.offRoute?'先回到路线':r.lastLeg?'最后一段按方位前往':'';
    return labels[id]+'　'+(step?step+' ':'')+arrow+' '+Math.ceil(r.metres)+' 米';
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
    if(r.voyage)line(r.voyage,'#11616a',2,[5,4]);
    if(r.tail)line(r.tail,'#813d22',2,[3,4]);
    if(r.berth||r.bearingOnly)line([p,r.aim],'#11616a',2,[5,4]);
    else if(dist(p,r.line[0])>.5)line([p,r.line[0]],'#813d22',2,[3,4]);
    if(!r.bearingOnly){line(r.line,'#f5e7cb',5);line(r.line,'#a44829',2.6);}
    const occupied=[];
    this.markers=[];
    const ids=[id,...Object.keys(labels).filter(k=>k!==id&&(k!=='pin'||this.pin)&&transport[k]?.[0]!==this.l.ride)];
    for(const k of ids){
      const [x,y]=xy(this.target(k));
      if(x<2||x>w-2||y<2||y>h-2)continue;
      const marker={id:k,xy:[x,y]};this.markers.push(marker);
      g.fillStyle=k===id?'#a44829':transport[k]?'#9e762e':'#38483b';g.strokeStyle='#fff2d0';g.lineWidth=1.6;
      g.beginPath();g.arc(x,y,k===id?6:4,0,2*Math.PI);g.fill();g.stroke();
      g.font=(k===id?'bold ':'')+'12px system-ui,sans-serif';
      const label=labels[k],lw=g.measureText(label).width+8;
      const lx=clamp(x+8,3,w-lw-2);
      for(const ly of [y-17,y+6,y-34]){
        if(ly<2||ly+17>h||occupied.some(a=>lx<a.x+a.w&&lx+lw>a.x&&ly<a.y+17&&ly+17>a.y))continue;
        g.fillStyle='#fff4dcde';g.fillRect(lx,ly,lw,17);g.fillStyle='#303b30';g.fillText(label,lx+4,ly+13);
        marker.label={x:lx,y:ly,w:lw};occupied.push(marker.label);break;
      }
    }
    const [px,py]=xy(p);
    g.save();g.translate(px,py);
    const yaw=this.l.ride?this.l.rides[this.l.ride].root.rotation.y:this.l.player.heading;
    g.rotate(-yaw);g.beginPath();g.moveTo(0,-9);g.lineTo(6,7);g.lineTo(0,4);g.lineTo(-6,7);g.closePath();
    g.fillStyle='#145276';g.strokeStyle='#fff9e9';g.lineWidth=2;g.stroke();g.fill();g.restore();
    const metres=[1,2,5,10,20,50].filter(m=>m*scale<=85).at(-1)??1;
    g.font='11px system-ui,sans-serif';g.fillStyle='#f7f0dfdf';g.fillRect(8,h-27,metres*scale+14,23);
    g.fillStyle='#273e40';g.fillText(metres+' 米',14,h-13);g.fillRect(14,h-9,metres*scale,2);
    g.fillStyle='#203e42';g.fillText('↑ 北',10,17);
    this.zoom.textContent=this.overview?'附近':'全区';
    this.cancel.hidden=!this.active;
    this.summary.textContent=(r.berth||r.voyage?'水陆合计约':r.bearingOnly?'直线距离':'沿路约')+' '+Math.ceil(r.metres)+' 米';
    this.guide.textContent=id===this.active?'继续引路':'设为目的地';
  }
}
