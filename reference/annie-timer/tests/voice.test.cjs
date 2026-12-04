const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create,countdownPlan,cuesFor}=require('../dist/voice');
const {build,moves,timer}=require('../dist/engine');
require('../dist/voice-track-time');
const assets=global.TimerVoiceAssets;
function fake(state='running'){
 let i=0;const starts=[],stops=[],ramps=[],keys=Object.keys(assets);
 const ctx={state,currentTime:4,destination:{},decodeAudioData:async bytes=>{
   const d=Buffer.from(bytes);
   assert.equal(d.subarray(0,4).toString(),'RIFF');assert.equal(d.subarray(8,12).toString(),'WAVE');
   return {duration:d.readUInt32LE(40)/d.readUInt32LE(28),key:keys[i++]};
 },createBufferSource(){return {connect(){},disconnect(){},
   start(t,offset){starts.push([this.buffer.key,t,offset]);},stop(t){stops.push([this.buffer.key,t]);}};},
 createGain(){return {gain:{value:0,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(value,when){ramps.push([value,when]);}},connect(){},disconnect(){}};}};
 return {ctx,starts,stops,ramps};
}
test('both previews use the identical track with the correct offset',async()=>{
 for(const seconds of [5,10]){
   const {ctx,starts,stops,ramps}=fake();const v=create(ctx,assets);
   assert.equal(await v.load(),true);assert.equal(v.preview(seconds),true);
   assert.deepEqual(starts.map(x=>x[0]),['start:Narrow Squat','countdown','time','rest','time','start:Hammer Curl']);
   const trackStart=starts[1][1];
   assert.equal(starts[1][2],10-seconds);
   assert.ok(Math.abs(starts[2][1]-trackStart-seconds)<1e-9);
   assert.ok(starts[3][1]>starts[2][1]);
   ctx.currentTime=trackStart+.2;v.stop();
   assert.deepEqual(ramps,[[0,ctx.currentTime+.025]]);
   assert.deepEqual(stops.find(([key])=>key==='countdown'),['countdown',ctx.currentTime+.025]);
 }
});
test('starts at whole numbers rather than seeking into a word',()=>{
 assert.deepEqual(countdownPlan(10000),{delay:0,offset:0});
 assert.deepEqual(countdownPlan(6900),{delay:0,offset:3});
 assert.deepEqual(countdownPlan(7750),{delay:.75,offset:3});
 assert.deepEqual(countdownPlan(8000,.5),{delay:1,offset:3});
 assert.equal(countdownPlan(1000,.5),null);
});
test('boundary cues play in sequence without stopping the countdown',async()=>{
 const {ctx,starts,stops}=fake();const v=create(ctx,assets);await v.load();
 v.countdown(10000);ctx.currentTime=5;assert.equal(v.countdown(9000),false);
 ctx.currentTime=14;v.announce(['time','rest']);assert.equal(stops.length,0);
 ctx.currentTime=14.1;assert.equal(v.countdown(900),false);
 ctx.currentTime=15;v.announce(['time','start:Hammer Curl']);
 assert.deepEqual(starts.map(x=>x[0]),['countdown','time','rest','time','start:Hammer Curl']);
 assert.equal(starts[1][1],14);
 for(let i=2;i<starts.length;i++){
   const prev=Buffer.from(assets[starts[i-1][0]],'base64');
   assert.ok(starts[i][1]>=starts[i-1][1]+prev.readUInt32LE(40)/prev.readUInt32LE(28));
 }
});
test('rest extension fades the active track and allows a fresh countdown',async()=>{
 const {ctx,starts,stops}=fake();const v=create(ctx,assets);await v.load();v.countdown(10000);
 ctx.currentTime=7;v.clearCountdown();
 assert.deepEqual(stops,[['countdown',7.025]]);
 ctx.currentTime=36;v.countdown(10000);assert.deepEqual(starts,[['countdown',4,0],['countdown',36,0]]);
});
test('initial exercises and new rounds have opening cues, with Time at each natural finish',()=>{
 for(const rest of [0,2]){
   const steps=build({work:5,rest,rounds:2});let elapsed=0;const t=timer(steps,()=>elapsed);
   t.start();
   assert.deepEqual(cuesFor('start',t.view().current,assets),['start:Narrow Squat']);
   const heard=steps.map(s=>{elapsed+=s.seconds*1000;return cuesFor(t.tick(),t.view().current,assets);});
   assert.deepEqual(heard,steps.slice(1).map(s=>['time',s.kind==='rest'?'rest':'start:'+s.name]).concat([['time','done']]));
   assert.deepEqual(cuesFor(t.tick(),null,assets),[]);
 }
 for(const {name} of moves)assert.ok(assets['start:'+name]);
 assert.ok(assets.start);
});
test('no speech with a suspended audio context',async()=>{
 const {ctx,starts}=fake('suspended');const v=create(ctx,assets);await v.load();assert.equal(v.preview(),false);assert.equal(starts.length,0);
});
test('the ten-second track has ten voiced slots and a quiet tail in each',()=>{
 for(const [key,data] of Object.entries(assets)){
   const d=Buffer.from(data,'base64'),rate=d.readUInt32LE(24), frames=d.readUInt32LE(40)/2;
   assert.equal(d.readUInt16LE(20),1);
   assert.equal(d.readUInt16LE(22),1);
   assert.equal(d.readUInt16LE(34),16);
   assert.equal(d.length,44+frames*2);
   const peak=(a,b)=>{let max=0;for(let i=a;i<b;i++)max=Math.max(max,Math.abs(d.readInt16LE(44+i*2)));return max;};
   if(key==='countdown'){
     assert.equal(frames/rate,10);
     for(let i=0;i<10;i++){
       const top=peak(i*rate,(i+1)*rate);
       assert.ok(top>16000&&top<28000);
       assert.equal(peak(Math.ceil((i+.82)*rate),(i+1)*rate),0);
     }
   }else{
     assert.ok(frames/rate>.2&&frames/rate<3);
     assert.ok(peak(0,frames)>16000&&peak(0,frames)<28000);
   }
 }
});
