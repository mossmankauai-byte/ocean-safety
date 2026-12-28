// SURF, TSUNAMI, STORM AND FLOOD ALERTS ON THIS OLDER COPY. steward.html and p/demo.html carry their own older version of the
// app, so the alert is added around its functions and not inside each screen. A covered beach
// has no surf number here (it reads as unknown), gate() stops it, and the card opens with the alert.
// Written by scripts/sync_nws_copies.py. Change scripts/nws_surf_copies.inc.js, not this text.
{
  const g0=gate, k0=kidOK, c0=getCond, f0=fetchLive, r0=rescore, o0=openSheet, t0=bestTime, p0=pushItemRoute, s0=score,
    m0=matchTour, i0=condIcons, h0=outlookChipsHtml, w0=weatherBar, q0=regionStatus, n0=nwsPaint, v0=savedVerdict,
    g1=getRegionConditions, d0=getDayConditions, b0=bestTrailsForRegion, u0=renderToursSheetContent, a0=pickFeaturedTour, w1=bw;
  gate=(b,c)=>c.nws?'Surf Too High':g0(b,c);   // the reason that makes a pin red here, whatever the alert. openSheet puts its name on the card.
  // Floods, as in index.html: no beach in the area is green, and one by a stream reads brown water. The trails and activities here have no
  // stream on their records, so a flood watch shows on beaches alone.
  bw=(b,c)=>!!(b.stream&&c&&c.flood)||w1(b,c);
  const rising=a=>a&&nwsFloodRank(a)>0;
  // Green needs a working alert check, and no alert that starts within 24 hours (nwsHold).
  score=(b,c,i)=>{ const r=s0(b,c,i); if(r.status==='green'&&(nwsHold(c)||c.flood)) r.status='yellow'; return r; };
  regionStatus=r=>{ const s=q0(r); return nwsHalt()?'poor':s==='good'&&(nwsUn()||nwsArea(r,Date.now())||nwsAreaAhead(r)||rising(nwsFloodArea(r)))?'ok':s; };
  getRegionConditions=r=>{ const c=g1(r); if(c) c.nws_soon=nwsAreaAhead(r); return c; };
  getDayConditions=i=>{ const c=d0(i); if(c){ c.nws_soon=i===0?nwsAreaAhead(null):null; c.day_idx=i; } return c; };
  const plain=(h,c)=>nwsHold(c)?h.replace(/Calm water|Flat surf/,'Small surf').replace(/Calm( · [\d.]+ ft)/,'Small$1'):h;
  condIcons=(c,b)=>plain(i0(c,b),c);
  weatherBar=c=>plain(w0(c),c);
  outlookChipsHtml=c=>plain(h0(c),c);
  matchTour=(t,c)=>{
    const m=m0(t,c), n=c&&c.nws_soon, day=(c&&c.day_idx)||0, h=nwsHalt(day), w=day||h?null:nwsBig(), d=_nwsDay(day);
    if(h) return {level:'no',reason:h.ev+' in effect'};
    if(w&&m.level==='yes') return {level:'maybe',reason:nwsStarts(w)+'. Ask the operator before you book'};
    // Tours have no meeting place here: a flood warning anywhere on the island counts for those on land and for the river kayak.
    const f=m.level==='yes'&&t&&(t.category!=='water'||t.id==='726812')&&nwsFloodArea(null,d[0],d[1]);
    if(f&&nwsFloodRank(f)>1) return {level:'maybe',reason:f.ev+' in effect. Ask the operator before you book'};
    if(!t||t.category!=='water'||m.level!=='yes'||!nwsHold(c)) return m;
    return {level:'maybe',reason:(n?nwsStarts(n)+'.':'Surf advisories are not checked yet.')+' Ask the operator before you book'};
  };
  // On a day with a tsunami or a storm alert: no trail, no tour and no plan, and the sheet says why. A flood alert, or one that starts within 24
  // hours, takes out the trails in its area and, wherever on the island it is, those by a stream.
  bestTrailsForRegion=r=>{ const t=Date.now(), any=nwsFloodArea(null,t,t+NWS_AHEAD); return nwsHalt()?[]:b0(r).filter(h=>!(h.stream&&(any||nwsUn(h)))&&!nwsFloodFor(h,t,t+NWS_AHEAD)); };
  pickFeaturedTour=c=>nwsHalt((c&&c.day_idx)||0)?null:a0(c);
  renderToursSheetContent=()=>{
    const h=nwsHalt(Array.isArray(FORECAST)&&FORECAST[_selectedDayIdx]?_selectedDayIdx:0), sc=document.getElementById('sc'); if(!h) return u0();
    const back=nwsHalt()?'':' <span role="button" tabindex="0" onclick="selectTourDate(0)" style="color:var(--ocean);font-weight:700;cursor:pointer">Today</span>';
    sc.style.display=''; sc.innerHTML=`<div data-tours="${h.ev}"></div>${nwsBigNote(h)}<div style="margin-top:12px;font-size:12.5px;line-height:1.5;color:var(--mute)">No tours are listed for this day while it is in effect.${back}</div>`;
  };
  if(typeof buildPlanDay==='function'){
    const l0=buildPlanDay, y0=_planWhy, z0=renderPlanDay, j0=planSwap;
    // No stop outdoors in the area of a flood alert. The walks here have no place on the map, so they go with their side of the island.
    const wet=()=>{ const d=_nwsDay(_planDay); return nwsFloodArea(_planArea,d[0],d[1]); };
    const dry=x=>{ const d=_nwsDay(_planDay); return /^(food|drink)$/.test(x.kind)||!x.ref||!(x.ref.lat?nwsFloodFor(x.ref,d[0],d[1]):rising(wet())); };
    const own=x=>!/^(walk|bike)$/.test(x.kind)||!window.ACTIVE||ACTIVE.slug==='kauai';   // the walks in this copy are all on Kauaʻi
    buildPlanDay=()=>nwsHalt(_planDay)?[]:l0().filter(x=>own(x)&&dry(x));
    _planWhy=()=>{ const h=nwsHalt(_planDay), f=h?null:wet(); return h?`${nwsBigNote(h)} <span>We make no plan for this day while it is in effect.</span>`:y0()+(rising(f)?` ${_floodWhen(f)} <span>We left out the trails and beaches in its area.</span>`:''); };
    // A Swap list offers only what the plan itself may hold, and no beach under a surf alert that day.
    planSwap=i=>{
      j0(i); const d=_nwsDay(_planDay), of={beach:B,hike:HIKES,walk:WALKS,bike:PLAN_BIKE};
      document.querySelectorAll('#sc .plan-opt').forEach(e=>{
        const m=/planApply\(\d+,'(\w+)','(.+?)'\)/.exec(e.getAttribute('onclick')), x=m&&{kind:m[1],ref:(of[m[1]]||[]).find(y=>y.id===m[2])};
        if(x&&x.ref&&!(own(x)&&dry(x)&&!(x.kind==='beach'&&nwsFor(x.ref,d[0],d[1])))) e.remove();
      });
    };
    renderPlanDay=()=>{ z0(); if(nwsHalt(_planDay)){ const f=document.querySelector('#sc .plan-foot'); if(f) f.remove(); } };
  }
  // The notice of such an alert on top of every other card and of the Outlook, where no activity is called good under one.
  // While it keeps people from the shore, no card of a beach, a trail, an activity or a rip current gives the way there.
  const noWay=sc=>{ if(nwsHalt()) sc.querySelectorAll('a[href^="https://maps.google.com/"]').forEach(e=>e.remove()); };
  const top=(n,html)=>{ const f=window[n]; if(f) window[n]=(...a)=>{ const out=f(...a), sc=document.getElementById('sc'); if(sc){ sc.insertAdjacentHTML('afterbegin',html(...a)); if(/Hike|Act|Channel/.test(n)) noWay(sc); } return out; }; };
  // The card of a trail or an activity also names a flood alert there, and changes with it while it is open (nwsRedraw).
  window._stateAdvNotice=window._stateAdvNotice||(()=>''); window.waterFor=window.waterFor||(()=>null);   // the State's water advisories are not read here
  const place=(kind,list)=>id=>{ const x=list().find(y=>y.id===id); return x?`<div data-nws-place="${kind}:${id}">${nwsPlaceNote(kind,x)}</div>`:''; };
  top('openHikeSheet',place('hike',()=>HIKES)); top('openActSheet',place('act',()=>ACTS));
  ['openStaySheet','openMarketSheet','openFoodSheet','openGrocerySheet','openGasSheet','openCraftSheet','openDrinkSheet','openVenueSheet','openTownList','openSavedSheet','openChannelSheet','openPoiSheet'].forEach(n=>top(n,nwsBigHere));
  let calls=null;
  const x0=renderOutlookSheet;
  renderOutlookSheet=()=>{
    if(!calls) calls=ACTIVITY_OUTLOOKS.map(a=>{ const s=a.score; a.score=c=>{ const r=s(c), w=nwsBig(); return w&&(nwsRank(w)>0||r.level==='good')?{...r,level:nwsRank(w)>0?'poor':'ok',why:w.ev+' in effect'}:r; }; return s; });
    return x0();
  };
  top('renderOutlookSheet',()=>(nwsBig()?nwsBigNote(nwsBig()):'')+nwsFloodAreaNote((OUTLOOK_REGIONS.find(g=>g.key===window._outlookRegion)||{}).r));
  kidOK=(b,c)=>!c.nws&&!c.nws_soon&&!c.flood&&k0(b,c);
  // A saved beach under an alert is red and names it, as in index.html, not yellow with a made up height. One with an alert
  // within 24 hours is not green.
  savedVerdict=c=>{
    const v=v0(c), a=v&&v.status!=='warning'&&nwsFor(c.item), n=v&&v.status==='green'&&nwsAhead(c.item);
    return a?{status:'red',color:OS_VERDICT_COL.red,reason:a.ev+' in effect'}:n?{status:'yellow',color:OS_VERDICT_COL.yellow,reason:nwsStarts(n)}:v;
  };
  getCond=async b=>{ const c=await c0(b); c.nws=nwsFor(b); c.nws_soon=nwsAhead(b,c.nws); c.flood=nwsFloodOn(b); if(c.nws){ c.es=SURF_UNAVAILABLE; c.surf_unknown=true; } return c; };
  fetchLive=async()=>{ await Promise.all([f0(),nwsFetch()]); };
  rescore=async()=>{
    // A forecast day with an alert on any shore shows no surf number and no water call.
    (Array.isArray(FORECAST)?FORECAST:[]).forEach((f,i)=>{ const d=_nwsDay(i); if(nwsArea(null,d[0],d[1])){ f.es=SURF_UNAVAILABLE; f.surf_unknown=true; } });
    await r0(); nwsPaint();
  };
  bestTime=(b,r,c)=>{
    const say=t=>`<div class="best-time"><div class="best-time-txt">${t}</div></div>`;
    if(c&&c.nws) return say(`No good time in the water while the ${c.nws.ev} is in effect`);
    if(nwsUn()&&!['sunset','photography','walk'].includes(r.top[0])) return say(nwsDown()?'Surf advisories could not be checked. Look at weather.gov/hfo first':'Checking for surf advisories');
    if(!r.top[0]) return say('No good time in the water today');
    if(c&&c.nws_soon&&!['sunset','photography','walk'].includes(r.top[0])) return say(`<span>Look again just before you go in.</span> ${nwsSayAhead(c.nws_soon)}`);
    return t0(b,r,c);
  };
  pushItemRoute=(...a)=>{ if(!window._nwsQuiet) p0(...a); };
  openSheet=id=>{
    const out=o0(id), b=B.find(x=>x.id===id), sc=document.getElementById('sc'); if(!b||!sc) return out;
    sc.insertAdjacentHTML('afterbegin',`<div data-nws-beach="${b.id}" style="margin-bottom:12px">${nwsNote(b)}${nwsFloodNote('beach',b)}</div>`);
    const a=nwsFor(b), w=a&&NWS_WORDS[a.ev]&&document.createTreeWalker(sc,4);
    while(w&&w.nextNode()) if(/Surf Too High/.test(w.currentNode.data)) w.currentNode.data=w.currentNode.data.replace('Surf Too High',a.ev);
    if(a) sc.querySelectorAll('.ib-hero').forEach(e=>e.classList.replace('green','red')||e.classList.replace('amber','red'));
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
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&(NWS.failed||Date.now()-NWS.at>NWS_EVERY)) nwsRefresh(); });
  addEventListener('online',nwsRefresh);
}
