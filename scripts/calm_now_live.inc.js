  // In the browser: read the alerts and the waves again and write the answer afresh. The words written by the daily
  // job stay up until the alerts have answered. Alerts come from the copy on our server, never from the weather
  // service directly. A failed check, or a copy over 45 minutes old, is said on the page and picks no beach. The State's water
  // advisories and the river gauges come the same way, every 15 minutes. When that fails the ones the page came with stay.
  var box=document.getElementById('calm-now'),list=document.getElementById('calm-list'),rec=document.getElementById('calm-data');
  if(!box||!list||!rec||!window.fetch)return;
  var D=JSON.parse(rec.textContent),al=D.al||[],fl=[],wa=null,fresh=null,busy=false,readAt=0,MAX=27e5;
  function draw(){
    if(fresh===null)return;
    var now=Date.now(),r=calmNow(D,al,fresh&&now-readAt<=MAX,now,fl,wa);
    if(box.innerHTML!==r.top)box.innerHTML=r.top;
    if(list.innerHTML!==r.list)list.innerHTML=r.list;
  }
  function getAlerts(){
    if(busy)return;
    busy=true;
    var o={cache:'no-store'},t=0;
    try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},6000);}catch(e){}
    fetch('/api/wx?k=alerts',o).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){
      clearTimeout(t);busy=false;
      var l=nwsRead(j),at=j?Math.min(Date.now(),Date.parse(j.at)||0):0;
      fresh=!!(l&&at&&Date.now()-at<=MAX);
      if(fresh){al=l;fl=nwsFloods(j)||[];readAt=at;}
      draw();
    });
  }
  function getWater(){
    fetch('/api/water?island='+D.k).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){if(j&&j.island===D.k){wa=j;draw();}});
  }
  // Waves and wind for every beach here, in one answer from our own server. Without both, what the page says stays.
  function getWaves(){
    fetch('/api/wx?k=beaches&island='+D.k).then(function(r){return r.ok?r.json():null;}).then(function(j){
      var R=j&&j.time&&j.b,got=function(f){return D.b.some(function(b){return R[b.i]&&R[b.i][f]!=null;});};
      if(!R||!got('wave')||!got('wind'))return;
      D.b.forEach(function(b){var r=R[b.i]||{};b.v=r.wave==null?null:r.wave;b.d=r.wind==null?null:r.wind;});
      D.at=Date.parse(j.time+':00-10:00')||Date.now();
      draw();
    }).catch(function(){});
  }
  getAlerts();getWater();getWaves();
  setInterval(getAlerts,3e5);
  setInterval(function(){if(!document.hidden)getWater();},9e5);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-readAt>3e5)getAlerts();});
