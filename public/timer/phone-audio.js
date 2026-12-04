(function(root){
  "use strict";
  function isAppleMobile(device){
    return /iPhone|iPad|iPod/i.test(device.userAgent||"")||
      ((device.platform==="MacIntel"||device.platform==="MacPPC")&&device.maxTouchPoints>1);
  }
  function route(device,enabled){
    if(!isAppleMobile(device))return false;
    try{
      const session=device.audioSession;
      if(!session)return false;
      const type=enabled?"playback":"auto";
      if(session.type!==type)session.type=type;
      return session.type===type;
    }catch{return false;}
  }
  const api={isAppleMobile,route};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.PhoneAudio=api;
})(globalThis);
