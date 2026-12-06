(function(root){
  "use strict";
  const moves = [
    {name:"Narrow Squat",cue:"Stand with feet close and toes forward. Sit your hips back, then stand tall."},
    {name:"Hammer Curl",cue:"Keep your palms facing in and elbows close. Curl the weights, then lower slowly."},
    {name:"Overhead Tricep Extensions",cue:"Hold a weight overhead. Bend at the elbows, then straighten without arching your back."}
  ];
  const defaults={work:45,rest:15,rounds:1,countdown:10};
  const limits={work:[5,300],rest:[0,300],rounds:[1,10]};
  function sanitize(input={}){
    const values=Object.fromEntries(Object.entries(limits).map(([key,[min,max]])=>{
      const v=input[key], n=Number(v);
      return [key,v!==null&&v!==undefined&&String(v).trim()!==""&&Number.isFinite(n)?Math.min(max,Math.max(min,Math.round(n))):defaults[key]];
    }));
    return {...values,countdown:Number(input.countdown)===5?5:10};
  }
  function build(input){
    const o=sanitize(input), result=[];
    for(let round=1;round<=o.rounds;round++){
      moves.forEach((move,i)=>{
        result.push({kind:"work",...move,seconds:o.work,round});
        if(o.rest&&(round<o.rounds||i<moves.length-1)){
          const next=moves[(i+1)%moves.length];
          result.push({kind:"rest",name:"Catch your breath",cue:"Get ready for "+next.name+".",seconds:o.rest,round});
        }
      });
    }
    return result;
  }
  function timer(steps,now,countdown=10){
    countdown=countdown===5?5:10;
    let index=0, phase="ready", end=0, left=steps[0].seconds*1000, length=left, count=-1;
    function advance(anchor){
      index++;
      if(index===steps.length){phase="done"; left=0; return;}
      length=left=steps[index].seconds*1000; end=anchor+left; count=-1;
    }
    function update(){
      if(phase!=="running")return null;
      const t=now(), previousIndex=index;
      while(phase==="running"&&t>=end)advance(end);
      if(phase==="done")return "done";
      left=end-t;
      if(index!==previousIndex)return "intervalEnd";
      const second=Math.ceil(left/1000);
      if(second<=countdown&&second>0&&count!==second){count=second;return "count";}
      return null;
    }
    return {
      start(){if(phase!=="ready"&&phase!=="paused")return;end=now()+left;phase="running";},
      pause(){if(phase!=="running")return;update();if(phase==="running")phase="paused";},
      skip(){if(phase!=="running"&&phase!=="paused")return;advance(now());},
      addRest(){if((phase==="running"||phase==="paused")&&steps[index].kind==="rest"){left+=30000;length+=30000;end+=30000;count=-1;}},
      tick:update,
      view(){return {phase,index,left,length,current:steps[index]||null,next:steps[index+1]||null};}
    };
  }
  const api={moves,defaults,sanitize,build,timer};
  if(typeof module!=="undefined"&&module.exports)module.exports=api; else root.TimerCore=api;
})(globalThis);
