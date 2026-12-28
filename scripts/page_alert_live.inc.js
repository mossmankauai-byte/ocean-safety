  // IN THE BROWSER: what this page is about, the alerts from the copy on our server (never from the weather service directly), and
  // the box right under the title. The last good answer stays on the phone, where the app and the beach pages keep it too, so
  // a reader who looked at one of them before sees the box with the first paint. A failed check changes nothing.
  var title=document.querySelector('h1'),map=document.getElementById('live-map'),now0=document.getElementById('alerts-now');
  if(!title||!window.fetch)return;
  var path=location.pathname.replace(/(\/index)?\.html$/,'').replace(/(.)\/$/,'$1'),KEY='os_nws_v1',MAX=27e5,EVERY=3e5,N={list:null,floods:[],at:0,busy:false},timer=0;

  // The key in T of a link to one of our places: its page in any language, or its card in the app. null for any other link.
  function key(dir,t,id){var k=dir==='big-island'?'hawaii':dir,x=t+':'+id.replace(/_/g,'-'),r=T[k]&&T[k][x];return r?[k,typeof r==='string'?r:x]:null;}
  function place(p,search){
    var m,i;
    p=p.replace(/\.html$/,'');
    if((m=/^\/(?:(maui|oahu|big-island)\/)?today\/([\w-]+)$/.exec(p)))return key(m[1]||'kauai','b',m[2]);
    if((m=/^\/(?:ja|hi)\/(kauai|maui|oahu|big-island)\/([\w-]+)$/.exec(p)))return key(m[1],'b',m[2]);
    if((m=/^\/(kauai|maui|oahu|big-island)\/(trails|activities)\/([\w-]+)$/.exec(p)))return key(m[1],m[2].charAt(0),m[3]);
    if(p==='/'&&(m=/[?&](beach|hike|act)=([\w-]+)/.exec(search)))return (i=/[?&]island=(\w+)/.exec(search))&&key(i[1],{beach:'b',hike:'t',act:'a'}[m[1]],m[2]);
    return null;
  }
  // The places the page sends its readers to: the links in its text, not those in the menus around it.
  function named(){
    var seen={};
    return [].map.call(document.querySelectorAll('.wrap a[href]'),function(a){
      return a.closest('footer,nav,header,.crosslinks,.cta,#live-map,#page-alert,#island-summary')||!/(^|\.)oceansafety\.app$/.test(a.hostname)&&a.host!==location.host?null:place(a.pathname,a.search);
    }).filter(function(x){return x&&!seen[x]&&(seen[x]=1);});
  }
  function about(){
    var view=map?map.getAttribute('data-view'):'',kind=map?map.getAttribute('data-kind'):'',own=place(path,''),m=+new Date(Date.now()-36e6).getUTCMonth(),q,x,
      isl=/^\/(?:(?:ja|hi)\/)?(kauai|maui|oahu|big-island)(\/|$)/.exec(path)||/^\/hawaii\/(?!.*-vs-).*-(kauai|maui|oahu|big-island)$/.exec(path);
    q={isl:isl?[isl[1]==='big-island'?'hawaii':isl[1]]:map&&!/^(statewide|map)$/.test(kind)&&path!=='/seasons'?[(/island=(\w+)/.exec(view)||[0,'kauai'])[1]]:ISLES};
    // A page about one place names its own shore and no other. A list of restaurants or markets names none.
    if(own){q.own=own;return q;}
    if(kind==='place'||/tab=food/.test(view))return q;
    // A page about a month or a season is read ahead of the trip, except in that month or season.
    if((x=/-in-(january|february|march|april|may|june|july|august|september|october|november|december)$/.exec(path))){
      q.sea=new Date(Date.UTC(2026,m,1)).toLocaleDateString('en-US',{timeZone:'UTC',month:'long'}).toLowerCase()===x[1];
      return q;
    }
    if((x=/-in-(winter|summer)$/.exec(path))&&(x[1]==='winter'?m>3&&m<9:m<3||m>9))return q;
    q.hub=/^(hub|map)$/.test(kind)||path==='/hawaii';
    q.sea=/^(hub|map|shore|season)$/.test(kind)||/^\/(hawaii|ja|hi|hi\/beaches)$/.test(path)
      ||/beach|surf|snorkel|tide|jelly|turtle|seal|swim|wave|rip-|shark|\d-days?-on|first-time|na-pali|kalalau|haena|brown-water/.test(path);
    q.named=named();
    return q;
  }

  // The page on high surf warnings gives its answer in the text (alertsNow), and so do the four on closed beaches, for their own island
  // (one): their box holds the flash flood warnings alone. The pages on brown water and those four have the State's list in their text
  // (#water-now). Its advisories are asked for only where one can be said.
  var Q=about(),one=Q.isl.length===1&&Q.isl[0],slot=null,STATE='os_doh_v1',doh=null,dohAt=0,
    wet=!now0&&!document.getElementById('water-now')&&(Q.own?Q.own[1].charAt(0)==='b':Q.sea||!W&&(Q.named||[]).some(function(p){return p[1].charAt(0)==='b';}));
  if(now0)Q={isl:Q.isl};
  function draw(){
    var t=Date.now(),left=function(a){return a.to>t;},al=(N.list||[]).filter(left),fl=N.floods.filter(left),wa={},h;
    if(wet)ISLES.forEach(function(k){wa[k]=dohRead(doh,k,t);});
    h=pageAlert(Q,now0?[]:al,fl,t,wa);
    clearTimeout(timer);
    if(now0&&N.at&&t-N.at<=MAX)now0.innerHTML=alertsNow(al,t,N.at,true,one);
    if(h&&!slot){
      slot=document.createElement('div');slot.id='page-alert';slot.setAttribute('role','status');slot.setAttribute('data-nosnippet','');
      var under=title.nextElementSibling&&title.nextElementSibling.matches('.sub')?title.nextElementSibling:title;
      under.parentNode.insertBefore(slot,under.nextSibling);
    }
    if(slot&&slot.innerHTML!==h)slot.innerHTML=h;
    // The answer on an island's landing page was written by the daily job. Its alerts give way to these, and the State's advisories
    // (the box with the link to their page) once the State's list was read.
    [].forEach.call(document.querySelectorAll('#island-summary .cn-alert'),function(x){
      if(x.innerHTML.indexOf(WATERS)<0?N.at&&t-N.at<=MAX:wa[Q.isl[0]])x.parentNode.removeChild(x);
    });
    // Again at the next moment an alert starts, ends or comes within 24 hours.
    var next=Math.min.apply(null,al.concat(fl).reduce(function(l,a){return l.concat(a.from-DAY,a.from,a.to);},[]).filter(function(x){return x>t;}).concat(t+36e5));
    timer=setTimeout(draw,next-t+250);
  }
  function getAlerts(){
    if(N.busy)return;
    N.busy=true;
    var o={cache:'no-store'},t=0;
    try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},6000);}catch(e){}
    fetch('/api/wx?k=alerts',o).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){
      clearTimeout(t);N.busy=false;
      var l=nwsRead(j),at=j?Math.min(Date.now(),Date.parse(j.at)||0):0;
      if(l&&at&&Date.now()-at<=MAX&&at>=N.at){N.list=l;N.floods=nwsFloods(j);N.at=at;try{localStorage.setItem(KEY,JSON.stringify({at:at,list:l,floods:N.floods}));}catch(e){}}
      draw();
    });
  }
  // The State's list changes by the day, so once every 15 minutes is enough. An answer without it changes nothing, and neither does one
  // more than three hours old (dohRead).
  function getWater(){
    dohAt=Date.now();
    fetch('/api/water?k=adv').then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){
      if(!j||!j.adv)return;
      doh={at:j.at,adv:j.adv};try{localStorage.setItem(STATE,JSON.stringify(doh));}catch(e){}
      draw();
    });
  }
  if(wet)try{doh=JSON.parse(localStorage.getItem(STATE)||'null');if(doh)draw();}catch(e){}
  try{var s0=JSON.parse(localStorage.getItem(KEY)||'null');if(s0&&Array.isArray(s0.list)&&s0.at<=Date.now()){N.list=s0.list.filter(function(a){return a&&a.ev&&Array.isArray(a.zones)&&typeof a.tx==='string'&&a.to>Date.now();});
    N.floods=nwsKept(s0.floods);N.at=+s0.at||0;draw();}}catch(e){}
  function water(){if(wet&&!document.hidden&&Date.now()-dohAt>=9e5)getWater();}
  getAlerts();water();
  setInterval(function(){if(!document.hidden)getAlerts();water();},EVERY);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-N.at>EVERY)getAlerts();water();});
