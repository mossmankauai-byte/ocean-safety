(function(){
  var B={};
/*__NWS_MATCH__*/
  var body=document.getElementById('cond-body');
  var tz='Pacific/Honolulu';
  function metric(label,val,cls){return '<div class="metric '+(cls||'')+'"><div class="m-val">'+val+'</div><div class="m-lbl">'+label+'</div></div>';}
  function lean(txt,cls){return '<div class="lean '+cls+'">'+txt+'</div>';}

  // SURF AND FLOOD ALERTS. The matchers above are scripts/nws_surf.inc.js and nws_flood.inc.js, the text the
  // app carries, and the sentences are the app's own. Alerts come from the copy on our server, never from the
  // weather service directly. A failed check, or a copy over 45 minutes old, never reads as "no alert".
  // B.nws is this beach and B.alt the beach the page suggests: {id, zone, facing, isl, lat, lon, km, wet, hz}. wet: a stream reaches the sea there. hz: the app names dangers here on any day.
  var MAX=27e5,EVERY=3e5,DAY=864e5,KEY='os_nws_v1',N={list:null,floods:[],at:0,failed:false,busy:false},timer=0,retry=0,W=null;
  var LINK='<a href="https://www.weather.gov/hfo/" rel="noopener" style="color:inherit;font-weight:700">weather.gov/hfo</a>';
  // Alerts the app or another page already read on this phone. An alert with time left stays up.
  try{var s0=JSON.parse(localStorage.getItem(KEY)||'null');if(s0&&Array.isArray(s0.list)&&s0.at<=Date.now()){N.list=s0.list.filter(function(a){return a&&a.ev&&Array.isArray(a.zones)&&typeof a.tx==='string'&&a.to>Date.now();});N.floods=nwsKept(s0.floods);N.at=+s0.at||0;}}catch(e){}
  function state(){return N.failed?'down':N.list&&Date.now()-N.at<=MAX?'ok':N.busy?'wait':'down';}
  // Midnight reads as either night, so an end (end) at midnight is 11:59 PM of the day before, and a start is 12:01 AM.
  function when(t,end){var d=new Date(t%864e5===36e6?t+(end?-6e4:6e4):t);return d.toLocaleDateString('en-US',{timeZone:tz,weekday:'short',month:'short',day:'numeric'}).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US',{timeZone:tz,hour:'numeric',minute:'2-digit'}).replace(':00','').replace(/\s/g,' ');}
  function on(b){return nwsFind(N.list,b,Date.now());}
  // An alert that covers the beach and starts in the next 24 hours.
  function soon(b){var t=Date.now();return nwsSoon(N.list,b,t,t+DAY);}
  // The flood alert that speaks of the beach, now or within 24 hours. risen: it is a warning or an advisory, not a watch.
  function flood(b){var t=Date.now();return nwsFlood(N.floods,b,t)||nwsFlood(N.floods,b,t,t+DAY);}
  function risen(b){var f=flood(b);return !!f&&nwsFloodRank(f)>0;}
  function till(a){return a.end?' until '+when(a.to,1):'';}
  // A tsunami or a storm alert brings its own words (NWS_WORDS in the matcher). more: where to look next.
  function says(x,z){return 'A National Weather Service '+x.ev+' is in effect'+till(z||x)+'. ';}
  function more(x){return /^Tsunami/.test(x.ev)?'Map of the evacuation zones: <a href="https://tsunami.coast.noaa.gov/" rel="noopener" style="color:inherit;font-weight:700">tsunami.coast.noaa.gov</a>.':'The latest from the Weather Service: '+LINK+'.';}
  function unchecked(){return 'Surf advisories could not be checked. '+(N.at?'Last checked '+when(N.at)+'. ':'')+'Before you go in, look at '+LINK+'.';}
  function getAlerts(){
    if(N.busy)return;
    N.busy=true;clearTimeout(retry);
    var o={cache:'no-store'},t=0;
    try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},6000);}catch(e){}
    fetch('/api/wx?k=alerts',o).then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(j){
      clearTimeout(t);N.busy=false;
      var l=nwsRead(j),at=j?Math.min(Date.now(),Date.parse(j.at)||0):0;
      if(l&&at&&Date.now()-at<=MAX&&at>=N.at){N.list=l;N.floods=nwsFloods(j)||[];N.at=at;N.failed=false;try{localStorage.setItem(KEY,JSON.stringify({at:at,list:l,floods:N.floods}));}catch(e){}}
      else{N.failed=true;retry=setTimeout(getAlerts,6e4);}
      draw();
    });
  }
  // THE STATE'S WATER ADVISORIES AND THE RIVER, by the rule in scripts/state_water.inc.js, which stands above with the matchers. S is the
  // answer of our server for this island, the one the app reads. A failed check adds nothing here, and the suggested beach stays hidden.
  var S=null,DOH=' <a href="'+DOH_URL+'" rel="noopener" style="color:inherit;font-weight:700">Hawaiʻi Department of Health</a>';
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');}
  function getWater(){
    fetch('/api/water?island='+B.nws.isl).then(function(r){return r.ok?r.json():null}).catch(function(){return null}).then(function(j){
      if(j&&j.island===B.nws.isl&&isFinite(Date.parse(j.at))){S=j;draw();}
    });
  }
  function closed(b){return dohStop(dohFor(dohRead(S,b.isl,Date.now()),b.id),b.wet);}
  var slot=document.createElement('div');slot.id='nws-today';slot.setAttribute('role','status');body.parentNode.insertBefore(slot,body);
  var alt=document.querySelector('a.alt');
  // The alert line in the "Today at a glance" box was written when the page was built. Keep it in step.
  var glance=[].filter.call(document.querySelectorAll('#tldr p'),function(p){return /^(No )?NWS (surf )?alert/.test(p.textContent);})[0],wrote=glance?glance.innerHTML:'',box=document.querySelector('#tldr p');
  if(!glance&&box){glance=box.cloneNode(false);box.parentNode.insertBefore(glance,box.nextSibling);}
  var SRC=' (official: <a href="https://www.weather.gov/hfo/" rel="noopener">National Weather Service Honolulu</a>).';
  // The line on the State's advisories in that box. The daily job writes it only when there is one.
  var wline=document.getElementById('water-line');
  function draw(){
    // f: the alert that follows the one in force. Two of one kind in a row read as one that lasts longer.
    // big: the one in force is a tsunami or a storm alert. w: a storm watch. Beside big only a Hurricane Watch still says more.
    var st=state(),now=Date.now(),a=on(B.nws),f=a&&nwsNext(N.list,a,B.nws),one=f&&f.ev===a.ev,big=a&&NWS_WORDS[a.ev],n=f||big?null:soon(B.nws),w=nwsWatch(N.list,B.nws,now),h='';
    if(big&&w&&(w.ev!=='Hurricane Watch'||!/^Tropical/.test(a.ev)))w=null;
    var ww=w&&NWS_WORDS[w.ev];
    if(w&&!a)h+=lean('<b>'+w.ev+'</b> '+ww.call+'.<br>'+says(w)+ww.why+' '+ww.act+' '+more(w),'warn');
    if(a)h+=lean('<b>'+a.ev+'</b>'+(big?' '+big.call+'.':'')+'<br>'+says(a,one&&f)+(f&&!one?'A '+f.ev+' follows'+till(f)+'. ':'')
      +(big?big.why+' '+big.act+' '+more(a):(B.nws.reef?'The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.':a.warn?'Expect very strong breaking waves and powerful currents.':'Strong breaking waves and strong currents make swimming dangerous.')
      +' Stay out of the water, even if it looks calm.')+(w?' '+says(w)+ww.why:''),'bad');
    if(n)h+=lean('A National Weather Service '+n.ev+' starts '+when(n.from)+'. Surf can build before then.','warn');
    // fl: the flood alert here, or the one to come. up: a warning or an advisory is in force, so nothing here reads calm, and where a stream
    // reaches the sea the water counts as brown. flash: a Flash Flood Warning on another part of the island, for the drive there.
    var fl=flood(B.nws),fw=fl&&NWS_FLOOD[fl.ev],in1=fl&&fl.from<=now,up=in1&&fw.rank>0,flash=fw&&fw.rank>2?null:nwsFlood(N.floods.filter(function(x){return nwsFloodRank(x)>2;}),{isl:B.nws.isl},now),xw=flash&&NWS_FLOOD[flash.ev];
    if(fl)h+=lean('<b>'+fl.ev+'</b> '+fw.call+'.<br>'+(in1?says(fl):'A National Weather Service '+fl.ev+' starts '+when(fl.from)+'. ')+nwsFloodSays(fl,'beach',B.nws.wet).join(' ')+' '+more(fl),fw.rank>1?'bad':'warn');
    if(flash)h+=lean('<b>'+flash.ev+'</b> '+xw.call+'.<br>It covers part of this island'+till(flash)+'. '+xw.why+' '+xw.act+' '+more(flash),'bad');
    // adv: the State's advisories here. foul: the one that closes the beach for swimming. river: the gauge on the stream here runs high.
    // kept: the State's list cannot be read, and the line from the last time it was still names one. Nothing beside that line reads calm.
    var got=dohRead(S,B.nws.isl,now),adv=dohFor(got,B.nws.id),foul=dohStop(adv,B.nws.wet),river=got&&S.rivers&&S.rivers[B.nws.id],kept=!got&&wline&&wline.textContent;
    if(!river||!river.high)river=null;
    adv.forEach(function(x){h+=lean('<b>'+DOH_WORDS[x.type][0]+'.</b><br>'+esc(dohSays(x,now).join(' '))+DOH+'.',dohStop([x],B.nws.wet)?'bad':'warn');});
    if(river)h+=lean('Runoff likely. Bacteria may be higher near the river mouth. River gauge running high: '+esc(river.name)+'. That is above the daily average on 95 of 100 days (USGS).','warn');
    // For the message of the Text your group button: what it is, or the dated line that was kept, and whether it takes the place of the
    // beach's own line. Nothing of it under a tsunami or a storm alert, where the message has to come to what to do.
    slot.setAttribute('data-water',big?'':kept?kept.trim():adv.map(function(x){return DOH_WORDS[x.type][0]+'. '+dohSays(x,now).join(' ');}).join(' '));
    slot.setAttribute('data-out',foul||kept?'1':'');
    if(st==='down')h+=lean(unchecked(),'warn');
    else if(st==='wait')h+=lean('Checking for surf advisories.','warn');
    if(slot.innerHTML!==h){slot.innerHTML=h;slot.style.marginBottom=h?'11px':'';}
    // What to do under a tsunami, a storm or a flood alert, for the message of the Text your group button (convert.js).
    // A flood watch hands over nothing. A flood closes the water where a stream reaches the sea, and beside a surf alert.
    var act=big||up&&fw||!a&&ww;slot.setAttribute('data-do',act?(act===fw&&(a||B.nws.wet)?'Stay out of the water, even if it looks calm. ':'')+act.call+'. '+act.act:'');
    // The suggested beach shows only when a good check finds no alert, now or in the next 24 hours, at either beach.
    if(alt)alt.style.display=st==='ok'&&!a&&!n&&!w&&!risen(B.nws)&&B.alt&&!on(B.alt)&&!soon(B.alt)&&!risen(B.alt)&&got&&!closed(B.alt)?'':'none';
    if(got&&box){
      if(!wline){wline=box.cloneNode(false);wline.id='water-line';wline.style.fontWeight='600';box.parentNode.insertBefore(wline,box.nextSibling);}
      wline.innerHTML=adv.map(function(x){return esc(dohLine(x,Date.parse(S.at)))+' (official:'+DOH.replace(' style="color:inherit;font-weight:700"','')+').';}).join(' ');
      wline.style.display=adv.length?'':'none';
    }
    if(glance&&st!=='wait'){
      var g=w?'NWS alert: '+w.ev+' in effect'+till(w)+(a||n?'. ':SRC+' '+ww.call+'.'):'';
      if(big)glance.innerHTML=g+'NWS alert: '+a.ev+' in effect'+till(one?f:a)+SRC+' '+big.call+'.';
      else if(a)glance.innerHTML=g+'NWS surf alert: '+a.ev+' in effect'+till(one?f:a)+(f&&!one?', then '+f.ev+till(f):'')+SRC;
      else if(n)glance.innerHTML=g+'NWS surf alert: '+n.ev+' starts '+when(n.from)+SRC;
      else if(w)glance.innerHTML=g;
      else if(st==='ok')glance.innerHTML='No NWS surf alert in effect for this beach, checked '+when(N.at)+SRC;
      else glance.innerHTML='Surf advisories could not be checked. '+(/^NWS/.test(wrote)?'Written earlier: '+wrote:'');
      // The flood alert stands before the line on surf, and after a tsunami or a storm alert.
      var fg=fl?'NWS alert: '+fl.ev+(in1?' in effect'+till(fl)+'. '+fw.call:' starts '+when(fl.from))+'.':'';
      if(fl)glance.innerHTML=big?glance.innerHTML+' '+fg:fg+' '+glance.innerHTML;
      // An alert goes first in the box, above the forecast and our own reading.
      var tl=document.getElementById('tldr');
      if((a||n||w||fl)&&tl.firstChild!==glance)tl.insertBefore(glance,tl.firstChild);
      glance.style.fontWeight=a||n||w||fl?'600':'';
    }
    // The snorkel section some pages have takes its numbers down when this says on or soon.
    document.documentElement.setAttribute('data-surf',a||up||foul?'on':n?'soon':w?'watch':st);
    if(W)weather(st,a,n||w||up||foul||river||kept,up&&B.nws.wet||river||foul&&foul.type==='brown',foul,river||foul);
    // Draw again at the next moment an alert starts, ends or comes within 24 hours, or the check gets too old.
    var next=Math.min.apply(null,(N.list||[]).concat(N.floods).reduce(function(l,x){return l.concat(x.from-DAY,x.from,x.to);},[N.at+MAX+1000,got?Date.parse(S.at)+108e5+1000:0]).filter(function(t){return t>now;}).concat(now+36e5));
    clearTimeout(timer);timer=setTimeout(draw,next-now+250);
  }

  // n: nothing here reads calm. runoff: the water counts as brown. foul: a State advisory closes the beach. told: the box above says why.
  function weather(st,a,n,runoff,foul,told){
    var f=W.f,wave=W.wave,out=W.out>=3;
    if(!f){body.innerHTML='<div class="cond-fail">Conditions are unavailable right now. Treat the ocean as hazardous until you can confirm with a lifeguard or weather.gov.</div>';return;}
    var wind=Math.round(f.wind_speed_10m), air=Math.round(f.temperature_2m), uv=Math.round(f.uv_index), precip=Number(f.precipitation);
    var html='';
    // Under an alert the alert stands where the model's wave height would be. Nothing is green without a good check.
    var big=a&&NWS_WORDS[a.ev];
    if(a){html+=metric(big?a.ev.replace(/ \w+$/,''):'Surf','<span style="font-size:14px">'+a.ev.split(' ').pop()+'</span>','bad');}
    // The surf at this beach, the number on its card in the app, with the app's limits for every beach: 2 feet for snorkeling and 3 for
    // swimming. The reef in front is in the number already. Never green where the app names dangers on any day, nor behind a reef with 3 feet
    // or more outside it (out): the currents at its edge and in the channels go by that sea, however small the surf inside.
    else if(wave==null){html+=W.none?'':metric('Surf','n/a');}
    else{var sc=wave<2?(st==='ok'&&!n&&!out&&!B.nws.hz&&B.category!=='noswim'?'good':'warn'):(wave<3?'warn':'bad');html+=metric('Surf',wave.toFixed(1)+' ft',sc);}
    html+=metric('Wind',wind+' mph',wind>22?'warn':'');
    html+=metric('Air',air+'°','');
    html+=metric('UV',uv,uv>=8?'bad':(uv>=6?'warn':''));
    html+=metric('Water','~'+B.waterTemp+'°','');
    var brown=runoff||(B.brown&&precip>0.08)||precip>0.25;
    if(brown){html+=metric('Runoff','Brown','bad');}
    html='<div class="metrics">'+html+'</div>';
    if(big){body.innerHTML=html;return;}
    if(B.category==='noswim'){
      body.innerHTML=html+lean('These numbers are for context only. '+B.short+' is not a swimming beach, and that does not change no matter how calm it looks.','bad');
      return;
    }
    if(a){}
    else if(W.none){
      html+=lean('We give no surf for a harbor: its breakwaters stand between it and the open sea.','warn');
    }else if(wave==null){
      html+=lean('Surf data is unavailable right now, check with a lifeguard before going in.','warn');
    }else if(wave>=3){
      html+=lean('The surf is too high for swimming here right now. Stay out of the water unless lifeguards say otherwise.','bad');
    }else if(foul){
    }else if(wave>=2){
      html+=lean('Surf is elevated today. Watch the water for ten minutes, keep kids close, and ask a lifeguard if one is on duty.','warn');
    }else if(B.nws.hz){
      html+=lean('The dangers named on this page are there on any day, even when the surf is small.','warn');
    }else if(out){
      html+=lean('The surf is small near shore, but the sea outside the reef or breakwater is about '+W.out.toFixed(1)+' ft. Currents can run strong at its edge and in the channels. Watch the water for ten minutes, keep kids close, and ask a lifeguard if one is on duty.','warn');
    }else if(st==='ok'&&!n){
      html+=lean('The surf is small right now. It can change fast, so check the full beach score in the app and watch the water before you get in.','good');
    }
    var mo=parseInt(new Date().toLocaleString('en-US',{timeZone:tz,month:'numeric'}),10);
    var winter=(mo>=11||mo<=3);
    if(winter&&B.winter){html+=lean(B.nws.isl==='kauai'?'It’s the winter swell season on the north shore. Large surf is common from November through March, and on many days the County advises no swimming on north facing shores.':'It is winter swell season. North- and west-facing shores can see large surf and strong currents November through March.','warn');}
    if(brown&&!told){html+=lean('Recent rain may be pushing brown water from a nearby stream mouth. Avoid murky water, lower visibility and higher bacteria.','warn');}
    body.innerHTML=html;
  }
  var fc='https://api.open-meteo.com/v1/forecast?latitude='+B.lat+'&longitude='+B.lon+'&current=temperature_2m,precipitation,wind_speed_10m,uv_index&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone='+tz;
  getAlerts();getWater();draw();
  setInterval(getAlerts,EVERY);setInterval(getWater,9e5);
  document.addEventListener('visibilitychange',function(){if(!document.hidden){draw();if(N.failed||Date.now()-N.at>EVERY)getAlerts();}});
  addEventListener('online',getAlerts);
  Promise.all([
    fetch(fc).then(function(r){return r.ok?r.json():null}),
    // The surf comes from our own server, for the whole island in one answer. One read more than two hours ago is no reading.
    fetch('/api/wx?k=surf&island='+B.nws.isl).then(function(r){return r.ok?r.json():null}).catch(function(){return null})
  ]).then(function(res){
    var s=res[1],v=s&&s.b&&s.b[B.nws.id];
    // none: the server leaves this place out, because it is a harbor.
    // out: the sea outside the reef, where the beach has one.
    W={f:res[0]&&res[0].current,wave:v&&v[0]!=null&&Date.now()-Date.parse(s.time+':00-10:00')<=72e5?v[0]:null,out:v&&v[4]||0,none:!!(s&&s.b&&!v)};
  }).catch(function(){W={f:null};}).then(draw);
})();
