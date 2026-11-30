// One short mono sample per mechanical contact; cadence comes from the wheel
// and crank distances, so a frame-rate change does not change the gear ratio.
const sampleRate=22050;
const cache=new WeakMap();

function clips(ctx){
  let bank=cache.get(ctx);
  if(bank)return bank;
  bank={};
  let seed=16811;
  for(const [kind,seconds] of [['link',.075],['pawl',.023],['pad',.12]]){
    const buffer=ctx.createBuffer(1,Math.ceil(sampleRate*seconds),sampleRate);
    const data=buffer.getChannelData(0);let low=0;
    for(let i=0;i<data.length;i++){
      const t=i/sampleRate,w=2*Math.PI*t;
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const noise=seed/2147483648-1;
      low+=.24*(noise-low);
      let value;
      if(kind==='link'){
        const echo=Math.max(0,t-.017);
        value=.58*Math.exp(-t*103)*Math.sin(w*645)+.40*Math.exp(-t*153)*(noise-low);
        if(t>.017)value+=.26*Math.exp(-echo*136)*Math.sin(2*Math.PI*echo*1130);
      }else if(kind==='pawl'){
        value=Math.exp(-t*420)*(.55*Math.sin(w*1930)+.30*Math.sin(w*2790)+.21*(noise-low));
      }else{
        value=Math.sin(Math.PI*t/seconds)**1.35*(.65*low+.12*Math.sin(w*730+1.4*Math.sin(w*36)));
      }
      data[i]=value*Math.min(1,i/8,(data.length-i)/40);
    }
    bank[kind]=buffer;
  }
  cache.set(ctx,bank);
  return bank;
}

function play(a,kind,time,level,rate){
  const ctx=a.ctx,source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=clips(ctx)[kind];
  source.playbackRate.value=rate;
  gain.gain.value=level;
  source.connect(gain).connect(a.sfx);
  source.onended=()=>{source.disconnect();gain.disconnect();};
  source.start(time);
}

export function bicycleFoley(audio,dt,travel,along,crank,crankDelta,brake){
  if(!audio.enabled()||audio.ctx?.state!=='running'||along<=.0001||dt<=0)return;
  const speed=along/dt;
  if(speed<.12)return;
  const now=audio.ctx.currentTime+.006;
  const pedalling=Math.abs(crankDelta)/dt>.2;
  // Chain settles as each loaded pedal comes through. Coasting frees the rear hub.
  if(!brake && pedalling && Math.floor(crank/Math.PI)!==Math.floor((crank-crankDelta)/Math.PI)){
    play(audio,'link',now,.21+.10*Math.min(1,Math.abs(crankDelta)/(dt*6)),.92+.12*Math.random());
  }
  if(!brake && pedalling)return;
  const spacing=brake?.24:.12;
  const first=Math.floor((travel-along)/spacing)+1, last=Math.floor(travel/spacing);
  for(let n=first;n<=last;n++){
    const fraction=(n*spacing-(travel-along))/along;
    const level=brake?.27*Math.min(1,speed/2):.064+.078*Math.min(1,speed/5);
    play(audio,brake?'pad':'pawl',now+fraction*dt,level,.87+.08*Math.min(speed,5)+.05*Math.random());
  }
}
