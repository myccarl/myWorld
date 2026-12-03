import {getFlag} from '../state.js';
const moments={
  yardWin:['货场的第一回合','我在煤栈边拿下了第一场切磋。沙袋还吊在原处，下次经过可以再练。','bikeLane'],
  mailTake:['邮递员的托付','邮递员把玛莎太太的信交给了我。收信人在玛莎杂货铺。','shop'],
  mailGive:['杂货店的柜台','玛莎太太把信接过去，想等找到眼镜再慢慢读。','shop'],
  mailRead:['收音机旁的信','再去杂货店，拆开的信放在收音机旁。玛莎太太还记得是我送来的。','shop'],
  netHelp:['一起拉过的网','我握着浮子绳，把网的一头铺平在缠红绳的系缆石上。','nets'],
  netReturn:['老乔记得','在旧街碰到老乔。他说，那天一起拉平的网一撒就开了。','shop'],
  kiteBreak:['断线的风筝','河滩上的风筝断了线，小孩追着它落下的方向跑。','kite'],
  kiteFix:['接好的线','断线接好了，小孩正等一个人帮忙举起风筝。','kite'],
  kiteFly:['松手那一刻','听见小孩喊，我松开了手。风筝从河滩上升了起来。','kite'],
  lampHelp:['堤上的灯罩','我扶着灯罩，他把扣子扣紧了。','lighthouse'],
  lampReturn:['再走一次闸堤','三盏引路灯都装好了，堤上的工具箱也收走了。','lighthouse']
};

export function addMoment(entries,id,day){
  if(typeof id!=='string'||!Object.hasOwn(moments,id)||entries.some(e=>e.id===id))return false;
  entries.push({id,day:Number.isSafeInteger(day)&&day>=0?day:null});
  return true;
}

export function loadMoments(saved,dayLength){
  const entries=[];
  if(Array.isArray(saved?.moments)){
    for(const e of saved.moments)if(e)addMoment(entries,e.id,e.day);
  }
  // Older saves prove the outcomes, but not always when they were seen.
  const delivered=Number.isSafeInteger(saved?.letterDeliveredDay)&&saved.letterDeliveredDay>=0;
  if(saved?.carryingLetter||delivered)addMoment(entries,'mailTake',null);
  if(delivered)addMoment(entries,'mailGive',saved.letterDeliveredDay);
  if(Number.isFinite(saved?.netHelpedAt)&&saved.netHelpedAt>=0)addMoment(entries,'netHelp',Math.floor(saved.netHelpedAt/dayLength));
  if(['broken','fixed','flown'].includes(saved?.kiteProgress))addMoment(entries,'kiteBreak',null);
  if(['fixed','flown'].includes(saved?.kiteProgress))addMoment(entries,'kiteFix',null);
  if(saved?.kiteProgress==='flown')addMoment(entries,'kiteFly',null);
  if(Number.isFinite(saved?.lampFixedAt)&&saved.lampFixedAt>=0)addMoment(entries,'lampHelp',Math.floor(saved.lampFixedAt/dayLength));
  return entries;
}

function unfinishedVisits(l){
  const v=l.vitals;
  const seen=id=>v.moments.some(e=>e.id===id);
  const visits=[];
  if(v.carryingLetter)visits.push(['信还在行囊里。','送去杂货店','shop']);
  else if(v.letterDeliveredDay!==null&&v.day>v.letterDeliveredDay&&!seen('mailRead')){
    visits.push(['送信过去一夜了，可以再去看看玛莎太太。','回访玛莎太太','shop']);
  }
  if(l.net.status(v)==='remember' && !seen('netReturn')){
    visits.push(['补过网后又过了一夜，老乔常在旧街歇脚。','去旧街找老乔','shop']);
  }
  if(v.kiteProgress==='fixed')visits.push(['风筝的线已经接好，小孩还在河滩。','陪小孩放风筝','kite']);
  if(l.beacon.finished(l)&&!seen('lampReturn')){
    visits.push(['修过灯的堤上过了一阵子，可以回去看看。','回闸堤','lighthouse']);
  }
  return visits;
}

export function showMoments(panel,l){
  const entries=l.vitals.moments;
  panel.replaceChildren();
  // What was won at the hearing is still posted when the player goes back
  // into the district. Each ruling leaves a different debt outstanding.
  const notice=getFlag('brum_published')?'更正栏撤掉了「卷逃」二字。二十七份工钱仍待支付，玛莎的赊账簿还开着。':
    getFlag('brum_repaid')?'二十七只薪袋已签收。工价处还挂着旧告示，领到钱的人知道另一本账该怎么算。':
    getFlag('brum_elected')?'工人轮值持钥匙。你的合伙股仍抵押在账柜里，十一周后才轮到解押。':null;
  if(notice){
    const entry=document.createElement('article'),head=document.createElement('h3'),body=document.createElement('p');
    head.textContent='灰闸工价处 · 听证后通告';body.textContent=notice;entry.append(head,body);panel.append(entry);
  }
  if(!entries.length){
    if(notice)return;
    const empty=document.createElement('p');empty.className='journal-empty';
    empty.textContent='这页还是空的。路过旧街或河滩时，留意身边正在做事的人。';
    panel.append(empty);return;
  }
  for(const [text,button,target] of unfinishedVisits(l)){
    const card=document.createElement('aside'),note=document.createElement('p'),action=document.createElement('button');
    note.textContent=text;action.type='button';action.dataset.journalGuide=target;action.textContent=button+' →';
    card.append(note,action);panel.append(card);
  }
  const sorted=[...entries].reverse().sort((a,b)=>(b.day??-1)-(a.day??-1));
  for(const {id,day} of sorted){
    const [title,line,destination]=moments[id];
    const article=document.createElement('article'),date=document.createElement('small'),
      heading=document.createElement('h3'),body=document.createElement('p'),map=document.createElement('button');
    date.textContent=day===null?'此前':'第 '+(day+1)+' 天';
    heading.textContent=title;body.textContent=line;map.type='button';
    map.dataset.journalPlace=destination;map.textContent='地图上看';map.setAttribute('aria-label',title+' · 地图上看');
    article.append(date,heading,body,map);panel.append(article);
  }
}
