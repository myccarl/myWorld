// A slow window must repeat before we lower resolution. The next two windows
// verify that fewer pixels actually helped (CPU stalls and refresh caps won't).
const WINDOW = 1.6;
const LADDER = [.70, .80, .90, 1];

export class ResolutionBudget {
  constructor() { this.intervals=[];this.reset(); }
  reset() {
    this.intervals.length=0;this.elapsed=0;this.slow=0;this.fast=0;
    this.trial=null;this.blocked=null;this.upLock=0;this.ignore=0;this.detailWindows=0;
  }
  sample(dt,scale,gpuMs,canRefine=false) {
    if(dt<=0||dt>.2)return scale;
    if(this.ignore>0){this.ignore-=dt;return scale;}
    this.intervals.push(dt);this.elapsed+=dt;
    if(this.elapsed<WINDOW)return scale;
    const frames=this.intervals.sort((a,b)=>a-b),n=frames.length;
    const median=frames[Math.floor(n*.5)],p90=frames[Math.floor(n*.90)];
    const regular=p90-frames[Math.floor(n*.10)]<.0016;
    const mean=this.elapsed/n;
    this.elapsed=0;frames.length=0;
    // Sustained 24, 25, 30 or 40 Hz with spare GPU time is a presentation cap.
    // Without timer support leave clean, uniformly paced animation alone.
    const capped=regular && [24,25,30,40].some(hz=>Math.abs(median-1/hz)<.0009)
      && (!gpuMs||gpuMs<16.5);
    const overloaded=!capped && (mean>.0245 || mean>.020 && p90>.031)
      && (!gpuMs || gpuMs>11.5);
    const headroom=(p90<.019 || capped && (!gpuMs || gpuMs<12)) && (!gpuMs || gpuMs<14);
    const step=LADDER.reduce((best,x,i)=>Math.abs(x-scale)<Math.abs(LADDER[best]-scale)?i:best,0);
    if(this.upLock>0)this.upLock--;
    if(scale>1){
      // Leave the extra detail tier as soon as an entire measurement window
      // loses headroom. The usual sub-native ladder then handles further load.
      if(!gpuMs||gpuMs>12.5||mean>.019||p90>.022){
        this.upLock=12;this.detailWindows=0;return this.change(1);
      }
      return scale;
    }

    if(this.trial){
      const trial=this.trial;
      trial.windows++;
      if(trial.windows<2)return scale;
      this.trial=null;
      // A reduction which fails to accelerate delivery is rolled back. Also
      // accept near-vsync pacing where the slow tail, not the median, improved.
      if(trial.down && !(mean<trial.mean*.92 || p90<trial.p90*.89)){
        // A GPU-bound device can stay in the same vsync bucket after the
        // first step. Probe one more rung only when the timer confirms a win.
        if(!trial.extended && step>0 && overloaded && gpuMs>16.5 && gpuMs<trial.gpuMs*.87){
          this.trial={...trial,extended:true,windows:0};
          return this.change(LADDER[step-1]);
        }
        this.blocked={mean:trial.mean,p90:trial.p90,gpuMs:trial.gpuMs};
        return this.change(trial.from);
      }
      if(!trial.down && overloaded){
        this.upLock=12;
        return this.change(trial.from);
      }
    }
    if(this.blocked){
      if(Math.abs(mean-this.blocked.mean)>=.005 || Math.abs(p90-this.blocked.p90)>=.009
        || Math.abs((gpuMs||0)-this.blocked.gpuMs)>=4)this.blocked=null;
    }
    this.slow=overloaded&&!this.blocked?this.slow+1:0;
    this.fast=headroom?this.fast+1:0;
    const spare=canRefine&&scale===1&&!this.trial&&!this.upLock&&gpuMs>0&&gpuMs<8.5&&mean<.0179&&p90<.019;
    this.detailWindows=spare?this.detailWindows+1:0;
    if(this.detailWindows>=6){
      this.detailWindows=0;return this.change(1.12);
    }
    if(this.slow>=2 && step>0){
      this.trial={down:true,mean,p90,gpuMs:gpuMs||0,from:scale,windows:0};
      return this.change(LADDER[step-1]);
    }
    if(this.fast>=5 && !this.upLock && step<LADDER.length-1){
      this.trial={down:false,mean,p90,from:scale,windows:0};
      return this.change(LADDER[step+1]);
    }
    return scale;
  }
  change(next){
    this.slow=this.fast=0;this.ignore=.40;
    return next;
  }
}

// Optional GPU timing is sampled rather than synchronised to the CPU. Keep at
// most one outstanding query and discard it when the driver reports a disjoint.
export class FrameTimer {
  constructor(gl){
    this.gl=gl;this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.frames=0;this.ms=0;this.pending=null;this.measuring=false;
    gl.canvas.addEventListener('webglcontextrestored',()=>{
      this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
      this.pending=null;this.measuring=false;this.ms=0;
    });
  }
  begin(){
    if(!this.ext || ++this.frames%20)return;
    const gl=this.gl,ext=this.ext;
    if(gl.isContextLost()){this.pending=null;this.ms=0;return;}
    if(this.pending){
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
        gl.deleteQuery(this.pending);this.pending=null;this.ms=0;
      }else if(gl.getQueryParameter(this.pending,gl.QUERY_RESULT_AVAILABLE)){
        const ms=gl.getQueryParameter(this.pending,gl.QUERY_RESULT)*.000001;
        this.ms=this.ms?this.ms*.58+ms*.42:ms;
        gl.deleteQuery(this.pending);this.pending=null;
      }
    }
    if(!this.pending && !gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
      const query=gl.createQuery();
      if(query){gl.beginQuery(ext.TIME_ELAPSED_EXT,query);this.pending=query;this.measuring=true;}
    }
  }
  end(){
    if(this.measuring){this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);this.measuring=false;}
  }
}
