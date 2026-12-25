  // READINGS: everything on the card comes from our own server, so no weather service sees the
  // visitor. Two requests, each for the whole island: /api/wx?k=live is the app's feed, for the surf
  // number. /api/wx?k=cards is wind, UV and the open ocean wave at each beach. An answer that failed
  // or cannot be read is null, and the card then prints n/a and never a calm reading.
  function feed(q){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},8000);}catch(e){}
    return fetch(SITE+'/api/wx?'+q+'&island='+ik,o).then(function(r){return r.ok?r.json():null}).then(function(j){clearTimeout(t);return j;}).catch(function(){clearTimeout(t);return null;});
  }
  function young(at,min){return at>0&&Date.now()-at<=min*6e4;}
  // The server keeps a cards copy for an hour at most, so 90 minutes means something is stuck, or
  // this device's clock is wrong. Either way the reading is old: it is never shown as a number and
  // never as calm, but if it is high it still raises the warning. The same goes for the app's feed,
  // which carries the time of its reading in Hawaii time and is kept for up to 70 minutes.
  function cardsGet(){return feed('k=cards').then(function(j){return j&&j.b?{b:j.b,ok:young(Date.parse(j.at),90)}:null;});}
  function seaGet(){return feed('k=live').then(function(j){var c=j&&j.s&&j.s.current;return c?{px:j,ok:young(Date.parse(c.time+':00-10:00'),120)}:null;});}
  // One place. wind, uv and wave are what may be shown, null when missing or old. lv is the higher
  // of the app's surf number and the open ocean wave, old or not, and -1 when there is neither.
  // calm is true only when both of those loaded and are fresh.
  function reading(C,S,id,b){
    var r=(C&&C.b[id])||[],raw=num(r[2]),app=S?surfFor(S.px,b):null,f=!!(C&&C.ok),g=!!(S&&S.ok);
    return {wind:f?num(r[0]):null,uv:f?num(r[1]):null,wave:g?app:null,lv:Math.max(app==null?-1:app,raw==null?-1:raw),calm:f&&g&&raw!=null&&app!=null};
  }
