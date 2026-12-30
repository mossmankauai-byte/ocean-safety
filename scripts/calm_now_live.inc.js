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
  // The surf at each beach is the number of the app, from our own server (k=surf). Without it and the wind the answer the page came with stays.
  function getWaves(){
    var q=function(k){return D.b.map(function(b){return b[k];}).join(',');},base='latitude='+q('la')+'&longitude='+q('lo')+'&timezone=Pacific%2FHonolulu&forecast_days=1';
    var ask=function(u){return fetch(u).then(function(r){return r.ok?r.json():null;});};
    Promise.all([ask('https://api.open-meteo.com/v1/forecast?'+base+'&current=wind_speed_10m&wind_speed_unit=mph'),
      ask('/api/wx?k=surf&island='+D.k)]).then(function(d){
      var w=[].concat(d[0]||[]),m=d[1]&&d[1].b,at=m?Date.parse(d[1].time+':00-10:00'):0;
      if(w.length!==D.b.length||!(Date.now()-at<=72e5)||!D.b.some(function(b){return m[b.i]&&m[b.i][0]!=null;}))return;
      D.b.forEach(function(b,i){
        var v=m[b.i]&&m[b.i][0],s=w[i].current&&w[i].current.wind_speed_10m;
        b.v=v==null?null:v;b.d=s==null?null:s;
      });
      D.at=at;
      draw();
    }).catch(function(){});
  }
  getAlerts();getWater();getWaves();
  setInterval(getAlerts,3e5);
  setInterval(function(){if(!document.hidden)getWater();},9e5);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-readAt>3e5)getAlerts();});
