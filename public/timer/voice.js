(function(root){
  "use strict";
  const clipKey="countdown";
  const previewExercise="start:Hammer Curl";
  function openingCue(step,assets){
    if(!step)return null;
    if(step.kind==="rest")return "rest";
    const key="start:"+step.name;
    return Object.hasOwn(assets,key)?key:"start";
  }
  function cuesFor(event,step,assets){
    if(event==="done")return ["time","done"];
    const next=openingCue(step,assets);
    if(!next)return [];
    if(event==="intervalEnd")return ["time",next];
    if(event==="start")return [next];
    return [];
  }
  // Pick a whole-word entry point. A delayed tab or a long exercise prompt
  // should never seek into the middle of a spoken number.
  function countdownPlan(milliseconds,blockedSeconds=0){
    const remaining=Math.min(10,milliseconds/1000);
    if(!(remaining>0))return null;
    for(let n=Math.ceil(remaining);n>=1;n--){
      const time=remaining-n;
      if(time>=-.14&&(blockedSeconds<=0||time>=blockedSeconds)){
        return {delay:Math.max(0,time),offset:10-n};
      }
    }
    return null;
  }
  function create(ctx,assets){
    const clips=new Map(), active=new Set();
    let loading,countdownSource=null,countdownPlanned=false,cueUntil=0;
    function load(){
      if(!loading)loading=Promise.all(Object.keys(assets).map(async key=>{
        const bytes=Uint8Array.from(atob(assets[key]),c=>c.charCodeAt(0));
        return [key,await ctx.decodeAudioData(bytes.buffer)];
      })).then(results=>{for(const [key,clip] of results)clips.set(key,clip);return true;})
        .catch(()=>{loading=null;return false;});
      return loading;
    }
    function play(key,{delay=0,offset=0}={}){
      const clip=clips.get(key);
      if(ctx.state!=="running"||!clip||offset>=clip.duration)return null;
      try{
        const start=ctx.currentTime+Math.max(0,delay);
        const source=ctx.createBufferSource(), gain=ctx.createGain();
        const voice={source,gain,start,end:start+clip.duration-offset};
        source.buffer=clip;gain.gain.value=.85;source.connect(gain);gain.connect(ctx.destination);
        source.onended=()=>{active.delete(voice);source.disconnect();gain.disconnect();};
        source.start(start,offset);active.add(voice);
        return voice;
      }catch{return null;}
    }
    function silence(voice){
      if(!voice||!active.delete(voice))return;
      try{
        const now=ctx.currentTime, fade=.025;
        if(voice.start<=now&&voice.end>now){
          voice.gain.gain.cancelScheduledValues(now);
          voice.gain.gain.setValueAtTime(.85,now);
          voice.gain.gain.linearRampToValueAtTime(0,now+fade);
          voice.source.stop(now+fade);
        }else voice.source.stop(now);
      }catch{}
    }
    function clearCountdown(){
      silence(countdownSource);
      countdownSource=null;
      countdownPlanned=false;
    }
    function stop(){
      for(const voice of active)silence(voice);
      countdownSource=null;countdownPlanned=false;cueUntil=0;
    }
    function countdown(milliseconds){
      if(countdownPlanned)return false;
      const plan=countdownPlan(milliseconds,Math.max(0,cueUntil-ctx.currentTime));
      if(!plan)return false;
      countdownSource=play(clipKey,plan);
      countdownPlanned=Boolean(countdownSource);
      return countdownPlanned;
    }
    function announce(keys){
      if(!keys.length)return false;
      // Natural transitions leave the previous countdown's quiet tail alone.
      countdownSource=null;countdownPlanned=false;
      let played=true;
      for(const key of keys){
        const voice=play(key,{delay:Math.max(0,cueUntil-ctx.currentTime)});
        if(voice)cueUntil=voice.end+.035;
        else played=false;
      }
      return played;
    }
    function preview(seconds){
      stop();
      const limit=seconds===5?5:10;
      const first=play("start:Narrow Squat");
      if(!first)return false;
      const track=play(clipKey,{delay:first.end-ctx.currentTime+.25,offset:10-limit});
      if(!track)return false;
      const time=play("time",{delay:track.end-ctx.currentTime});
      if(!time)return false;
      const rest=play("rest",{delay:time.end-ctx.currentTime+.035});
      if(!rest)return false;
      const nextTime=play("time",{delay:rest.end-ctx.currentTime+.65});
      return Boolean(nextTime&&play(previewExercise,{delay:nextTime.end-ctx.currentTime+.035}));
    }
    return {load,countdown,clearCountdown,announce,stop,preview};
  }
  const api={create,countdownPlan,cuesFor};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.TimerVoice=api;
})(globalThis);
