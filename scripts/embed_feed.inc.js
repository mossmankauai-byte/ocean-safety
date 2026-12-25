  // READINGS: everything on the card comes from our own server, so no weather service sees the
  // visitor. Two requests, each for the whole island: /api/wx?k=live is the app's feed, for the surf
  // number. /api/wx?k=cards is wind, UV and the open ocean wave at each beach. An answer that failed,
  // cannot be read or is too old is null, and the card then prints n/a and never a calm reading.
  function feed(q){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},8000);}catch(e){}
    return fetch(SITE+'/api/wx?'+q+'&island='+ik,o).then(function(r){return r.ok?r.json():null}).then(function(j){clearTimeout(t);return j;}).catch(function(){clearTimeout(t);return null;});
  }
  function young(at,min){return at>0&&Date.now()-at<=min*6e4;}
  // The server keeps a cards copy for an hour at most, so 90 minutes means something is stuck.
  function cardsGet(){return feed('k=cards').then(function(j){return j&&j.b&&young(Date.parse(j.at),90)?j.b:null;});}
  // The app's feed carries the time of its reading in Hawaii time. It is kept for up to 70 minutes.
  function seaGet(){return feed('k=live').then(function(j){var c=j&&j.s&&j.s.current;return c&&young(Date.parse(c.time+':00-10:00'),120)?j:null;});}
  // One place: wind, UV and open ocean wave. A reading that is missing stays null.
  function reading(B,id){var r=(B&&B[id])||[];return {wind:num(r[0]),uv:num(r[1]),raw:num(r[2])};}
