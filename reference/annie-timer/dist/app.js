(()=>{"use strict";
  const $=id=>document.getElementById(id);
  const fmt=s=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
  let options; try{options=TimerCore.sanitize(JSON.parse(localStorage.getItem("timer-options"))||{});}catch{options={...TimerCore.defaults};}
  let sound=true;try{sound=localStorage.getItem("timer-sound")!=="false";}catch{}
  let machine,steps,loopId=null,announced="",ctx,voice,wake=null,wakePending=false,wakeGeneration=0,pausedByHide=false;
  const fields=["work","rest","rounds","countdown"];
  let audioEpoch=0, opening=false, retryAudioContext=false;
  function status(text){$("wake").textContent=text;}
  function stopLoop(){if(loopId!==null){clearInterval(loopId);loopId=null;}}
  function store(key,value){try{localStorage.setItem(key,value);}catch{}}
  function syncSound(){
    $("timerSound").checked=sound;
    $("soundValue").textContent=sound?"On":"Off";
    $("testAudio").disabled=!sound||machine?.view().phase==="running";
  }
  async function audio(){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return false;
    PhoneAudio.route(navigator,true);
    let timeout;
    try{
      if(!ctx||ctx.state==="closed"||(retryAudioContext&&ctx.state!=="running")){
        voice?.stop();
        if(ctx&&ctx.state!=="closed")void ctx.close().catch(()=>{});
        ctx=new AC({latencyHint:"playback"});voice=TimerVoice.create(ctx,TimerVoiceAssets);
      }
      // Invoke resume directly in the tap handler, before the first await.
      const active=ctx;
      const resume=active.state!=="running"?active.resume():Promise.resolve();
      const ready=Promise.all([resume,voice.load()]).then(([,loaded])=>loaded&&active.state==="running");
      const ok=await Promise.race([ready,new Promise(resolve=>{timeout=setTimeout(()=>resolve(false),2500);})]);
      if(active===ctx)retryAudioContext=!ok;
      return ok&&active===ctx;
    }catch{retryAudioContext=true;return false;}
    finally{clearTimeout(timeout);}
  }
  function audioFailure(){
    return PhoneAudio.isAppleMobile(navigator)
      ?"No sound? Turn off Silent Mode, raise media volume, then tap Preview countdown again."
      :"Couldn’t start audio. Try Preview countdown again.";
  }
  function joinCountdown(){
    const v=machine.view();
    if(sound&&!opening&&v.phase==="running"&&v.left<=options.countdown*1000)voice?.countdown(v.left);
  }
  function stopVoice(){
    ++audioEpoch;
    opening=false;
    voice?.stop();
  }
  function announce(event,view){
    if(sound)voice?.announce(TimerVoice.cuesFor(event,view.current,TimerVoiceAssets));
  }
  function releaseWake(){wakeGeneration++;const active=wake;wake=null;if(active&&!active.released)active.release().catch(()=>{});}
  async function acquireWake(){
    if(wake||wakePending||document.hidden||machine.view().phase!=="running")return;
    if(!navigator.wakeLock){status("Screen-awake isn’t available here. Keep the screen visible.");return;}
    const generation=wakeGeneration;wakePending=true;
    try{
      const lock=await navigator.wakeLock.request("screen");
      if(generation!==wakeGeneration||document.hidden||machine.view().phase!=="running"){await lock.release().catch(()=>{});return;}
      wake=lock;
      const show=()=>status("Screen-awake lock is active.");
      lock.addEventListener("release",()=>{if(wake===lock){wake=null;if(machine.view().phase==="running")status("Screen-awake lock was released. Keep the screen visible.");}});
      show();
    }catch{if(generation===wakeGeneration)status("Couldn’t keep the screen awake. Keep the screen visible.");}
    finally{wakePending=false;if(generation!==wakeGeneration&&!document.hidden&&machine.view().phase==="running")void acquireWake();}
  }
  function draw(){
    const v=machine.view(), running=v.phase==="running", paused=v.phase==="paused", done=v.phase==="done", ready=v.phase==="ready", resting=v.current?.kind==="rest";
    $("testAudio").disabled=!sound||running;
    $("player").classList.toggle("rest",resting&&!ready);
    $("phase").textContent=done?"Complete":ready?"Ready":paused?"Paused":resting?"Rest":"Work";
    $("step").textContent=done?options.rounds+" round"+(options.rounds===1?"":"s"):("Round "+v.current.round+" of "+options.rounds+" · "+(v.index+1)+"/"+steps.length);
    const time=fmt(Math.ceil(v.left/1000));if($("clock").textContent!==time)$("clock").textContent=time;
    $("progress").style.width=(done?100:Math.max(0,100*(1-v.left/v.length)))+"%";
    $("move").textContent=done?"Workout complete":v.current.name;
    $("cue").textContent=done?"You finished the sample circuit.":v.current.cue;
    $("next").textContent=done?"All done":v.next?(v.next.kind==="rest"?"Rest":v.next.name)+" · "+fmt(v.next.seconds):"Finish circuit";
    $("toggle").textContent=done?"Start again":ready?"Start workout":running?"Pause":"Resume";
    $("skip").hidden=!(running||paused); $("extra").hidden=!(resting&&(running||paused)); $("reset").hidden=ready;
    const index=String(v.index); for(const li of $("list").children){const current=li.dataset.index===index;li.classList.toggle("current",current&&!ready&&!done);if(current&&!ready&&!done)li.setAttribute("aria-current","step");else li.removeAttribute("aria-current");}
    const key=v.phase+" "+v.index;if(key!==announced){announced=key;$("announce").textContent=done?"Workout complete":ready?"Ready for Narrow Squat":(paused?"Paused at ":resting?"Rest. ":"Work. ")+v.current.name;}
    if(done){stopLoop();releaseWake();status("Workout finished.");}
  }
  function tick(){
    const event=machine.tick(),view=machine.view();
    if(sound&&!opening&&event==="count")voice?.countdown(view.left);
    if(event==="done"||event==="intervalEnd"){opening=false;announce(event,view);}
    draw();
  }
  function reset(ask=false){
    if(ask&&["paused","running"].includes(machine.view().phase)&&!window.confirm("Reset this workout?"))return;
    releaseWake();stopLoop();stopVoice();pausedByHide=false;machine=TimerCore.timer(steps,()=>performance.now(),options.countdown);status("Screen-awake request starts with the workout.");draw();
  }
  function rebuild(){
    for(const k of fields)$(k).value=options[k];steps=TimerCore.build(options); $("totals").replaceChildren();
    for(const label of [fmt(steps.reduce((t,s)=>t+s.seconds,0))+" total",options.work+"s work",options.rest+"s rest",options.countdown+"s countdown"]){const span=document.createElement("span"); span.textContent=label;$("totals").append(span);}
    $("list").replaceChildren();steps.forEach((entry,index)=>{
      const li=document.createElement("li");li.dataset.index=index;
      const a=document.createElement("strong"),b=document.createElement("span");
      a.textContent=entry.kind==="rest"?"Rest":entry.name;b.textContent=fmt(entry.seconds);
      if(options.rounds>1)a.setAttribute("aria-label","Round "+entry.round+", "+a.textContent);
      li.append(a,b);$("list").append(li);
    });
    reset();
  }
  function apply(values){
    if(["running","paused"].includes(machine.view().phase)){$("settingsMsg").textContent="Reset or finish this workout before changing timings.";return;}
    options=TimerCore.sanitize(values);store("timer-options",JSON.stringify(options));rebuild();$("settingsMsg").textContent="Timings applied on this device.";
  }
  $("apply").onclick=()=>apply(Object.fromEntries(fields.map(k=>[k,$(k).value])));
  $("quick").onclick=()=>apply({work:6,rest:1,rounds:1,countdown:$("countdown").value});
  $("toggle").onclick=()=>{
    const phase=machine.view().phase;
    if(phase==="running"){machine.pause();stopVoice();releaseWake();stopLoop();status("Paused. Tap Resume when you’re ready.");draw();return;}
    if(phase==="done")reset();
    else if(phase==="ready")$("tuning").open=false;
    pausedByHide=false;
    stopVoice();
    const fresh=phase==="ready"||phase==="done", stamp=audioEpoch;
    const index=machine.view().index;
    opening=sound&&fresh;
    if(sound){
      $("audioMsg").textContent="";
      void audio().then(ok=>{
        if(stamp!==audioEpoch||!sound)return;
        opening=false;
        const v=machine.view();
        if(ok){
          if(fresh&&v.phase==="running"&&v.index===index)announce("start",v);
          joinCountdown();
        }else $("audioMsg").textContent=audioFailure();
      });
    }
    machine.start();status("Requesting screen-awake lock…");void acquireWake();
    if(loopId===null)loopId=setInterval(tick,100);tick();
  };
  $("skip").onclick=()=>{
    stopVoice();machine.skip();const view=machine.view();
    if(view.phase==="running")announce("start",view);
    tick();
  };
  $("extra").onclick=()=>{voice?.clearCountdown();machine.addRest();tick();};
  $("reset").onclick=()=>reset(true);
  $("timerSound").onchange=()=>{
    sound=$("timerSound").checked;
    store("timer-sound",String(sound));syncSound();
    if(sound){$("audioMsg").textContent="";void audio().then(ok=>{if(ok)joinCountdown();});}
    else{stopVoice();PhoneAudio.route(navigator,false);$("audioMsg").textContent="Timer sound is off.";}
  };
  $("testAudio").onclick=async()=>{
    if(!sound||machine.view().phase==="running")return;
    const ok=await audio();
    if(!sound||machine.view().phase==="running")return;
    $("audioMsg").textContent=ok&&voice?.preview(options.countdown)?"Playing the "+options.countdown+"-second countdown with sample exercise and rest cues.":audioFailure();
  };
  function suspend(){if(machine.view().phase!=="running")return;machine.pause();stopVoice();pausedByHide=true;releaseWake();stopLoop();status("Paused when the timer went out of view.");draw();}
  function leavePage(){
    suspend();
    stopVoice();
    PhoneAudio.route(navigator,false);
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)leavePage();else if(pausedByHide)status("Paused while away. Tap Resume to continue.");});
  window.addEventListener("pagehide",leavePage);
  PhoneAudio.route(navigator,sound);
  syncSound();rebuild();
})();
