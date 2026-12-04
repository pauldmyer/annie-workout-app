const {test}=require('node:test');
const assert=require('node:assert/strict');
const {route}=require('../dist/phone-audio');
test('iPhone Safari and its home-screen app use media playback when sound is on',()=>{
 for(const standalone of [false,true]){
   const phone={userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',standalone,audioSession:{type:'auto'}};
   assert.equal(route(phone,true),true);
   assert.equal(phone.audioSession.type,'playback');
   assert.equal(route(phone,false),true);
   assert.equal(phone.audioSession.type,'auto');
 }
});
test('desktop-mode iPad routes audio without changing desktop Safari',()=>{
 const iPad={platform:'MacIntel',maxTouchPoints:5,audioSession:{type:'auto'}};
 const Mac={platform:'MacIntel',maxTouchPoints:0,audioSession:{type:'auto'}};
 assert.equal(route(iPad,true),true);assert.equal(iPad.audioSession.type,'playback');
 assert.equal(route(Mac,true),false);assert.equal(Mac.audioSession.type,'auto');
});
test('older browsers and unavailable audio-session permissions are safe',()=>{
 assert.equal(route({userAgent:'iPhone'},true),false);
 assert.equal(route({userAgent:'iPhone',get audioSession(){throw Error('Blocked');}},true),false);
});
