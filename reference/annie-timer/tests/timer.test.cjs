const {test}=require('node:test');
const assert=require('node:assert/strict');
const {build,timer,sanitize}=require('../dist/engine.js');
const fresh=(options={work:5,rest:2,rounds:1})=>{
 let t=0;const m=timer(build(options),()=>t,options.countdown);
 return {m,at(v){t=v;return m.tick();},view(){return m.view();}};
};
test('sample yields 2:45, with rests only between work steps',()=>{
 const c=build({});assert.deepEqual(c.map(x=>x.kind),['work','rest','work','rest','work']);
 assert.equal(c.reduce((n,x)=>n+x.seconds,0),165);
 assert.equal(c[4].name,'Overhead Tricep Extensions');
});
test('round transitions, no trailing rest and quick test',()=>{
 let c=build({work:6,rest:1,rounds:2});assert.equal(c[6].round,2);assert.equal(c.length,11);
 assert.equal(build({work:6,rest:1,rounds:1}).reduce((n,x)=>n+x.seconds,0),20);
 assert.equal(build({work:5,rest:0,rounds:2}).length,6);
});
test('inputs normalize blanks, malformed values and bounds',()=>{
 assert.deepEqual(sanitize({work:'',rest:'broken',rounds:99}),{work:45,rest:15,rounds:10,countdown:10});
 assert.deepEqual(sanitize({work:-1,rest:0,rounds:2.5}),{work:5,rest:0,rounds:3,countdown:10});
});
test('count from ten exactly once per second; signal Done at interval end',()=>{
 const x=fresh({work:12,rest:2,rounds:1});x.m.start();assert.equal(x.at(1999),null);
 for(let ms=2000;ms<=11000;ms+=1000){
   assert.equal(x.at(ms),'count');assert.equal(Math.ceil(x.view().left/1000),12-ms/1000);
   assert.equal(x.at(ms+50),null);
 }
 assert.equal(x.at(12000),'intervalEnd');assert.equal(x.view().current.kind,'rest');assert.equal(x.view().left,2000);
 assert.equal(x.at(12100),'count');assert.equal(Math.ceil(x.view().left/1000),2);
});
test('pause preserves remaining time, resume uses new deadline',()=>{
 const x=fresh();x.m.start();x.at(1500);x.m.pause();x.at(11000);
 assert.equal(x.view().left,3500);x.m.start();x.at(14499);assert.equal(x.view().index,0);x.at(14500);assert.equal(x.view().index,1);
});
test('skip while paused and extend rest without losing elapsed time',()=>{
 const x=fresh();x.m.start();x.at(1200);x.m.pause();x.m.skip();x.m.addRest();
 assert.equal(x.view().phase,'paused');assert.equal(x.view().left,32000);
 x.m.start();x.at(33000);assert.equal(x.view().left,200);x.at(33200);assert.equal(x.view().index,2);
});
test('clock catches up across late ticks and finishes',()=>{
 const x=fresh();x.m.start();x.at(8500);assert.equal(x.view().index,2);assert.equal(x.view().left,3500);
 assert.equal(x.at(19000),'done');assert.equal(x.view().phase,'done');assert.equal(x.at(20000),null);
});

test('five-second option counts 5 through 1 and older settings default to 10',()=>{
 assert.equal(sanitize({countdown:'5'}).countdown,5);
 assert.equal(sanitize({}).countdown,10);
 assert.equal(sanitize({countdown:'7'}).countdown,10);
 const x=fresh({work:12,rest:5,rounds:1,countdown:5});x.m.start();
 assert.equal(x.at(2000),null);
 assert.equal(x.at(6999),null);
 for(let ms=7000;ms<=11000;ms+=1000){
   assert.equal(x.at(ms),'count');
   assert.equal(x.view().left/1000,12-ms/1000);
 }
 assert.equal(x.at(12000),'intervalEnd');
});
