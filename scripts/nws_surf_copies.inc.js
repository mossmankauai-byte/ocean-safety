// SURF, TSUNAMI, STORM AND FLOOD ALERTS ON THIS OLDER COPY, THE STATE'S WATER ADVISORIES AND CLOSURES. steward.html and p/demo.html carry
// their own older version of the app, so all of it is added around its functions and not inside each screen. A beach under a surf alert
// has no surf number here (it reads as unknown), gate() stops it, and the card opens with the alert.
// Written by scripts/sync_nws_copies.py. Change scripts/nws_surf_copies.inc.js, not this text.
{
  const g0=gate, k0=kidOK, c0=getCond, f0=fetchLive, r0=rescore, o0=openSheet, t0=bestTime, p0=pushItemRoute, s0=score,
    i0=condIcons, h0=outlookChipsHtml, w0=weatherBar, q0=regionStatus, n0=nwsPaint, v0=savedVerdict,
    g1=getRegionConditions, d0=getDayConditions, b0=bestTrailsForRegion, u0=renderToursSheetContent, a0=pickFeaturedTour, m0=matchTour, w1=bw;
  gate=(b,c)=>c.nws?'Surf Too High':g0(b,c);   // the reason that makes a pin red here, whatever the alert. openSheet puts its name on the card.
  // Floods, as in index.html: no beach in the area is green, and one by a stream reads brown water.
  bw=(b,c)=>!!(b.stream&&c&&c.flood)||w1(b,c);
  const rising=a=>a&&nwsFloodRank(a)>0;
  // The State's open water advisories (scripts/state_water.inc.js stands in front of this). One that closes a beach takes away its green, its
  // place in a plan and its good time in the water, and the card opens with it. An island that could not be read says nothing.
  let doh=null, dohAt=0;
  const dohGet=()=>{ dohAt=Date.now(); return fetch('/api/water?k=adv').then(r=>r.ok?r.json():null).then(j=>{ if(j) doh=j; }).catch(()=>{}); };
  const advOf=b=>dohFor(dohRead(doh,(window.ACTIVE||{slug:'kauai'}).slug,Date.now()),b.id), shutBy=b=>dohStop(advOf(b),b.stream);
  const dohNote=b=>nwsHalt()?'':advOf(b).map(a=>`<div data-doh="${a.type}" style="margin:0 0 10px;padding:10px 12px;background:#fef3c7;border-left:3px solid #d97706;border-radius:8px;color:#78530a;font-size:13px;line-height:1.45"><b>${DOH_WORDS[a.type][0]}</b> ${dohSays(a,Date.now()).map(s=>`<span>${s}</span>`).join(' ')} <a href="${DOH_URL}" target="_blank" rel="noopener" style="color:#78530a">State water advisories</a></div>`).join('');
  // Green needs a working alert check, and no alert that starts within 24 hours (nwsHold).
  score=(b,c,i)=>{ const r=s0(b,c,i); if(r.status==='green'&&(nwsHold(c)||c.flood||c.doh)) r.status='yellow'; return r; };
  regionStatus=r=>{ const s=q0(r); return nwsHalt()?'poor':s==='good'&&(nwsUn()||nwsArea(r,Date.now())||nwsAreaAhead(r)||rising(nwsFloodArea(r)))?'ok':s; };
  getRegionConditions=r=>{ const c=g1(r); if(c) c.nws_soon=nwsAreaAhead(r); return c; };
  getDayConditions=i=>{ const c=d0(i); if(c){ c.nws_soon=i===0?nwsAreaAhead(null):null; c.day_idx=i; } return c; };
  const plain=(h,c)=>nwsHold(c)?h.replace(/Calm water|Flat surf/,'Small surf').replace(/Calm( · [\d.]+ ft)/,'Small$1'):h;
  condIcons=(c,b)=>plain(i0(c,b),c);
  weatherBar=c=>plain(w0(c),c);
  outlookChipsHtml=c=>plain(h0(c),c);
  // The tours and the rules of their days are the map's own (scripts/build_dashboard_places.mjs), and so is what an alert does to them. They
  // ask for the hour in Hawaiʻi, which this copy has no function for.
  window.pcHnow=window.pcHnow||(()=>{ const d=new Date(Date.now()-36e6); return d.getUTCHours()+d.getUTCMinutes()/60; });
  // On a day with a tsunami or a storm alert: no trail, no tour and no plan, and the sheet says why. A flood alert, or one that starts within 24
  // hours, takes out the trails in its area and, wherever on the island it is, those by a stream.
  // A trail by the sea is no pick under a surf alert on its shore.
  bestTrailsForRegion=r=>{ const t=Date.now(), any=nwsFloodArea(null,t,t+NWS_AHEAD); return nwsHalt()?[]:b0(r).filter(h=>!(h.sea&&(nwsUn()||nwsPlace(h)))&&!(h.stream&&(any||nwsUn(h)))&&!nwsFloodFor(h,t,t+NWS_AHEAD)); };
  pickFeaturedTour=c=>nwsHalt((c&&c.day_idx)||0)?null:a0(c);
  // The day strip shows no surf number on a day with an alert on any shore (rescore below). A tour gets that number back, and the alert with it: a
  // boat goes by the sea and by the alerts of its own shores, as on the map.
  matchTour=(t,c)=>{
    const i=(c&&c.day_idx)||0, f=c&&Array.isArray(FORECAST)&&FORECAST[i], d=_nwsDay(i);
    return m0(t,f&&f.held&&(i||!surfDataStale())?{...c,...f.held,nws:nwsArea(null,d[0],d[1])}:c);
  };
  renderToursSheetContent=()=>{
    const h=nwsHalt(Array.isArray(FORECAST)&&FORECAST[_selectedDayIdx]?_selectedDayIdx:0), sc=document.getElementById('sc'); if(!h) return u0();
    const back=nwsHalt()?'':' <span role="button" tabindex="0" onclick="selectTourDate(0)" style="color:var(--ocean);font-weight:700;cursor:pointer">Today</span>';
    sc.style.display=''; sc.innerHTML=`<div data-tours="${h.ev}"></div>${nwsBigNote(h)}<div style="margin-top:12px;font-size:12.5px;line-height:1.5;color:var(--mute)">No tours are listed for this day while it is in effect.${back}</div>`;
  };
  if(typeof buildPlanDay==='function'){
    const l0=buildPlanDay, y0=_planWhy, z0=renderPlanDay, j0=planSwap;
    // Kept off by a flood alert on that day, as in _planFlood on the map: every trail, beach and outdoor place in its area, and wherever it is
    // on the island what lies by a stream, beaches apart. at: where a walk runs that has no pin.
    const wet=()=>{ const d=_nwsDay(_planDay); return nwsFloodArea(_planArea,d[0],d[1]); };
    const roof=x=>(x.tags||[]).some(k=>k==='rain_ok'||k==='indoor');
    const flooded=x=>{
      const d=_nwsDay(_planDay), f=nwsFloodFor(x.at?{lat:x.at[0],lon:x.at[1],length_mi:x.length_mi,stream:x.stream}:x,d[0],d[1]);
      return f?!!x.stream||nwsFloodRank(f)>1||!roof(x):!!x.stream&&!x.intents&&!!nwsFloodArea(null,d[0],d[1]);
    };
    const dry=x=>/^(food|drink)$/.test(x.kind)||!x.ref||!flooded(x.ref);
    // The walks in this copy are all on Kauaʻi. A place that is closed for now is no stop, nor is a trail with a closure notice.
    const own=x=>(!/^(walk|bike)$/.test(x.kind)||!window.ACTIVE||ACTIVE.slug==='kauai')&&!(x.ref&&(x.ref.status||/^closed for now/i.test(x.ref.hours||'')));
    buildPlanDay=()=>nwsHalt(_planDay)?[]:l0().filter(x=>own(x)&&dry(x)&&!(x.kind==='beach'&&x.ref&&shutBy(x.ref)));
    _planWhy=()=>{ const h=nwsHalt(_planDay), f=h?null:wet(); return h?`${nwsBigNote(h)} <span>We make no plan for this day while it is in effect.</span>`:y0()+(f?` ${_floodWhen(f)} <span>We left out the trails and beaches ${rising(f)?'in its area':'by a stream'}.</span>${nwsFloodRank(f)>1?` <span>${NWS_FLOOD[f.ev].act}</span>`:''}`:''); };
    // A Swap list offers only what the plan itself may hold, and no beach under a surf alert that day.
    planSwap=i=>{
      j0(i); const d=_nwsDay(_planDay), of={beach:B,hike:HIKES,walk:WALKS,bike:PLAN_BIKE};
      document.querySelectorAll('#sc .plan-opt').forEach(e=>{
        const m=/planApply\(\d+,'(\w+)','(.+?)'\)/.exec(e.getAttribute('onclick')), x=m&&{kind:m[1],ref:(of[m[1]]||[]).find(y=>y.id===m[2])};
        if(x&&x.ref&&!(own(x)&&dry(x)&&!(x.kind==='beach'&&(nwsFor(x.ref,d[0],d[1])||shutBy(x.ref))))) e.remove();
      });
    };
    renderPlanDay=()=>{ z0(); if(nwsHalt(_planDay)){ const f=document.querySelector('#sc .plan-foot'); if(f) f.remove(); } };
  }
  // The notice of such an alert on top of every other card and of the Outlook, where no activity is called good under one.
  // While it keeps people from the shore, no card of a beach, a trail, an activity or a rip current gives the way there.
  const noWay=sc=>{ if(nwsHalt()) sc.querySelectorAll('a[href^="https://maps.google.com/"]').forEach(e=>e.remove()); };
  const top=(n,html)=>{ const f=window[n]; if(f) window[n]=(...a)=>{ const out=f(...a), sc=document.getElementById('sc'); if(sc){ sc.insertAdjacentHTML('afterbegin',html(...a)); if(/Hike|Act|Channel/.test(n)) noWay(sc); } return out; }; };
  // The card of a trail or an activity also names a flood alert there, and changes with it while it is open (nwsRedraw).
  window._stateAdvNotice=(b,c)=>dohNote(b); window.waterFor=window.waterFor||(()=>null);   // nwsPlaceNote asks both for an activity at one of our beaches
  const place=(kind,list)=>id=>{ const x=list().find(y=>y.id===id); return x?`<div data-nws-place="${kind}:${id}">${nwsPlaceNote(kind,x)}</div>`:''; };
  top('openHikeSheet',place('hike',()=>HIKES)); top('openActSheet',place('act',()=>ACTS));
  // The closure notice of a trail comes first on its card, in the words of the map. A closed one has no way there.
  const HEAD={closed:'Closed',partial:'Partly closed',check:'Check before you go'}, state=id=>(HIKES.find(x=>x.id===id)||{}).status;
  top('openHikeSheet',id=>{ const s=state(id); return s?`<div data-status="${s.k}" class="poi-local-tip" style="margin:0 0 10px;background:#fff7e0;border-left-color:#e2a332;color:#5a4217"><span><b>${HEAD[s.k]}.</b> ${s.t} <a href="${s.u}" target="_blank" rel="noopener" style="color:var(--ocean);font-weight:600">See the latest notice</a></span></div>`:''; });
  const h1=window.openHikeSheet;
  window.openHikeSheet=id=>{ const out=h1(id), s=state(id); if(s&&s.k==='closed') document.querySelectorAll('#sc .poi-cta-row a').forEach(e=>e.remove()); return out; };
  // A park that the agency running it has closed is not on this map at all. On the map itself it has a grey pin.
  const shut=()=>[B,ACTS].forEach(l=>{ for(let i=l.length;i--;) if(l[i].park_closed) l.splice(i,1); }); shut();
  if(typeof repointIslandGlobals==='function'){ const r1=repointIslandGlobals; repointIslandGlobals=d=>{ const out=r1(d); shut(); return out; }; }
  ['openStaySheet','openMarketSheet','openFoodSheet','openGrocerySheet','openGasSheet','openCraftSheet','openDrinkSheet','openVenueSheet','openTownList','openSavedSheet','openChannelSheet','openPoiSheet'].forEach(n=>top(n,nwsBigHere));
  let calls=null;
  const x0=renderOutlookSheet;
  renderOutlookSheet=()=>{
    if(!calls) calls=ACTIVITY_OUTLOOKS.map(a=>{ const s=a.score; a.score=c=>{ const r=s(c), w=nwsBig(); return w&&(nwsRank(w)>0||r.level==='good')?{...r,level:nwsRank(w)>0?'poor':'ok',why:w.ev+' in effect'}:r; }; return s; });
    return x0();
  };
  top('renderOutlookSheet',()=>(nwsBig()?nwsBigNote(nwsBig()):'')+nwsFloodAreaNote((OUTLOOK_REGIONS.find(g=>g.key===window._outlookRegion)||{}).r));
  kidOK=(b,c)=>!c.nws&&!c.nws_soon&&!c.flood&&!c.doh&&k0(b,c);
  // A saved beach under an alert is red and names it, as in index.html, not yellow with a made up height. One with an alert
  // within 24 hours is not green, and one that a State advisory closes is red.
  savedVerdict=c=>{
    const v=v0(c), a=v&&v.status!=='warning'&&nwsFor(c.item), w=v&&v.status!=='warning'&&c.kind==='beach'&&shutBy(c.item), n=v&&v.status==='green'&&nwsAhead(c.item);
    return a?{status:'red',color:OS_VERDICT_COL.red,reason:a.ev+' in effect'}:w?{status:'red',color:OS_VERDICT_COL.red,reason:DOH_WORDS[w.type][0]}:n?{status:'yellow',color:OS_VERDICT_COL.yellow,reason:nwsStarts(n)}:v;
  };
  getCond=async b=>{ const c=await c0(b); c.nws=nwsFor(b); c.nws_soon=nwsAhead(b,c.nws); c.flood=nwsFloodOn(b); c.doh=shutBy(b); if(c.nws){ c.es=SURF_UNAVAILABLE; c.surf_unknown=true; } return c; };
  fetchLive=async()=>{ await Promise.all([f0(),nwsFetch(),dohGet()]); };
  // The rental car map is older still. It asks for the waves at one point, so its four sides all had the sea off Līhuʻe, and it reads the waves and
  // the wind without the corrections of the map (FEED_CAL). Here it gets what the map reads, from our own feed: that point with its swell and its
  // wind waves apart, and one off each side (LIVE.shores, and shores of each day for the boats). With no answer it keeps what its own fetch brought. Its west side shows its most
  // exposed beach, as on the map, and a bigger number there never makes the side greener.
  if(!/_px\.sm/.test(f0)){
    const fin=v=>Number.isFinite(v)?v:null, f1=fetchLive, g2=getRegionConditions, q2=regionStatus, RANK={neutral:0,good:0,ok:1,poor:2};
    const sea=m=>m&&Number.isFinite(m.wave_height)?{surf:+hCal(m.wave_height).toFixed(1),swell_dir:Math.round(m.wave_direction??0),period:Math.round(m.wave_period??0),
      sw_h:fin(m.swell_wave_height),sw_t:fin(m.swell_wave_period),sw_d:fin(m.swell_wave_direction),ww_h:fin(m.wind_wave_height),ww_t:fin(m.wind_wave_period),ww_d:fin(m.wind_wave_direction)}:null;
    fetchLive=async()=>{
      const was=LIVE, days=FORECAST, ctrl=new AbortController(), t=setTimeout(()=>ctrl.abort(),8000);
      const px=fetch('/api/wx?k=live&lat=21.98&lon=-159.37&island=kauai',{signal:ctrl.signal}).then(r=>r.ok?r.json():null).catch(()=>null).finally(()=>clearTimeout(t));
      await f1();
      const j=await px, one=j&&j.s&&sea(j.s.current);
      if(LIVE&&LIVE!==was){
        LIVE.wind+=FEED_CAL.wind.addMph;
        if(one) Object.assign(LIVE,one,{surf_unknown:false,shores:Object.fromEntries(Object.entries(j.sm||{}).map(([r,m])=>[r,sea(m)]).filter(x=>x[1]))});
        else if(Number.isFinite(LIVE.surf)) LIVE.surf=+hCal(LIVE.surf).toFixed(1);
      }
      if(FORECAST&&FORECAST!==days) FORECAST.forEach(f=>{ f.wind+=FEED_CAL.wind.addMph; if(!f.surf_unknown) f.es=+hCal(f.es).toFixed(1); f.shores=j&&shoreDay(j.smd,f.date); });
    };
    let flat=false;
    getRegionConditions=r=>{
      const c=g2(r);
      if(c&&!c.surf_unknown&&shoreShowsTop(r)) c.es=flat?0:Math.max(c.es,...B.filter(b=>b.r===r).map(b=>(scored[b.id]||{})._c).filter(x=>x&&!x.surf_unknown).map(x=>x.es));
      return c;
    };
    regionStatus=r=>{ const now=q2(r); if(!shoreShowsTop(r)) return now; flat=true; const calm=q2(r); flat=false; return RANK[calm]>RANK[now]?calm:now; };
  }
  rescore=async()=>{
    // A forecast day with an alert on any shore shows no surf number and no water call.
    (Array.isArray(FORECAST)?FORECAST:[]).forEach((f,i)=>{
      const d=_nwsDay(i), on=nwsArea(null,d[0],d[1]);
      if(on&&!f.held){ f.held={es:f.es,surf_unknown:!!f.surf_unknown}; f.es=SURF_UNAVAILABLE; f.surf_unknown=true; }
      if(!on&&f.held){ Object.assign(f,f.held); delete f.held; }   // the alert is over
    });
    await r0(); nwsPaint();
  };
  bestTime=(b,r,c)=>{
    const say=t=>`<div class="best-time"><div class="best-time-txt">${t}</div></div>`;
    if(c&&c.nws) return say(`No good time in the water while the ${c.nws.ev} is in effect`);
    if(nwsUn()&&!['sunset','photography','walk'].includes(r.top[0])) return say(nwsDown()?'Surf advisories could not be checked. Look at weather.gov/hfo first':'Checking for surf advisories');
    if(!r.top[0]) return say('No good time in the water today');
    if(c&&c.doh&&!['sunset','photography','walk'].includes(r.top[0])) return say(`No good time in the water while the ${DOH_WORDS[c.doh.type][0]} is open`);
    if(c&&c.nws_soon&&!['sunset','photography','walk'].includes(r.top[0])) return say(`<span>Look again just before you go in.</span> ${nwsSayAhead(c.nws_soon)}`);
    return t0(b,r,c);
  };
  pushItemRoute=(...a)=>{ if(!window._nwsQuiet) p0(...a); };
  openSheet=id=>{
    const out=o0(id), b=B.find(x=>x.id===id), sc=document.getElementById('sc'); if(!b||!sc) return out;
    sc.insertAdjacentHTML('afterbegin',`<div data-nws-beach="${b.id}" style="margin-bottom:12px">${nwsNote(b)}${nwsFloodNote('beach',b)}${dohNote(b)}</div>`);
    const a=nwsFor(b), w=a&&NWS_WORDS[a.ev]&&document.createTreeWalker(sc,4);
    while(w&&w.nextNode()) if(/Surf Too High/.test(w.currentNode.data)) w.currentNode.data=w.currentNode.data.replace('Surf Too High',a.ev);
    // Under an advisory that closes the beach the call is not to be careful but to stay out, as on the map.
    const v=!a&&shutBy(b)&&document.createTreeWalker(sc,4);
    while(v&&v.nextNode()) if(v.currentNode.data.trim()==='Use caution') v.currentNode.data='Stay out of the water today';
    if(a||shutBy(b)) sc.querySelectorAll('.ib-hero').forEach(e=>e.classList.replace('green','red')||e.classList.replace('amber','red'));
    else if(nwsAhead(b)||nwsFloodOn(b)) sc.querySelectorAll('.ib-hero').forEach(e=>e.classList.replace('green','amber'));
    noWay(sc); return out;
  };
  // The map buttons sit at fixed heights here. The notice bar pushes the rest of the page down, so
  // move them down by its height too, or further when that still leaves one on the notice. One style
  // rule does it, so the wave button, which is made later, moves as well. layoutOutlookChip already
  // places the list button and the North chip where it exists.
  const fixed='#satToggle,#rainToggle,#locateBtn,#os-swell-badge,#savedChip,#fcBar'+(typeof layoutOutlookChip==='function'?'':',#liveNow,.shore-n');
  document.head.insertAdjacentHTML('beforeend','<style>'+fixed.replace(/,/g,',body ').replace(/^/,'body ')+'{margin-top:var(--nws-shift,0px)}</style>');
  const clearBar=()=>{
    const bar=document.getElementById('nws-bar');
    // Read each top without the shift it already has: the buttons animate to their place.
    const tops=[...document.querySelectorAll(fixed)].map(e=>[e.getBoundingClientRect(),parseFloat(getComputedStyle(e).marginTop)||0]).filter(x=>x[0].height).map(x=>x[0].top-x[1]);
    const d=bar&&!bar.hidden&&tops.length?Math.ceil(Math.max(bar.offsetHeight,bar.getBoundingClientRect().bottom+8-Math.min(...tops))):0;
    document.body.style.setProperty('--nws-shift',d+'px');
  };
  nwsPaint=()=>{ n0(); clearBar(); if(typeof layoutOutlookChip==='function') layoutOutlookChip(); };
  addEventListener('resize',()=>requestAnimationFrame(clearBar));
  // Their fixed height differs by tab, and they slide to it. Measure again once they stop.
  document.addEventListener('transitionend',e=>{ if(e.propertyName==='top'&&e.target.id==='satToggle') clearBar(); });
  if(window.ResizeObserver){ const ro=new ResizeObserver(()=>requestAnimationFrame(clearBar)); ['topbar','nws-bar'].forEach(i=>{ const e=document.getElementById(i); if(e) ro.observe(e); }); }
  setInterval(nwsRefresh,NWS_EVERY);
  // The State posts and lifts its advisories by hand: read them again every half hour.
  setInterval(()=>{ if(!document.hidden&&Date.now()-dohAt>18e5) dohGet().then(rescore); },3e5);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&(NWS.failed||Date.now()-NWS.at>NWS_EVERY)) nwsRefresh(); });
  addEventListener('online',nwsRefresh);
}
