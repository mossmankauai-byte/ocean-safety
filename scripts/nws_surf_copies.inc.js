// SURF ALERTS ON THIS OLDER COPY. steward.html and p/demo.html carry their own older version of the
// app, so the alert is added around its functions and not inside each screen. A covered beach
// has no surf number here (it reads as unknown), gate() stops it, and the card opens with the alert.
// Written by scripts/sync_nws_copies.py. Change scripts/nws_surf_copies.inc.js, not this text.
{
  const g0=gate, k0=kidOK, c0=getCond, f0=fetchLive, r0=rescore, o0=openSheet, t0=bestTime, p0=pushItemRoute, s0=score,
    m0=matchTour, i0=condIcons, h0=outlookChipsHtml, w0=weatherBar, q0=regionStatus, n0=nwsPaint, v0=savedVerdict,
    g1=getRegionConditions, d0=getDayConditions;
  gate=(b,c)=>c.nws?'Surf Too High':g0(b,c);
  // Green needs a working alert check, and no alert that starts within 24 hours (nwsHold).
  score=(b,c,i)=>{ const r=s0(b,c,i); if(r.status==='green'&&nwsHold(c)) r.status='yellow'; return r; };
  regionStatus=r=>{ const s=q0(r); return s==='good'&&(nwsUn()||nwsAreaAhead(r))?'ok':s; };
  getRegionConditions=r=>{ const c=g1(r); if(c) c.nws_soon=nwsAreaAhead(r); return c; };
  getDayConditions=i=>{ const c=d0(i); if(c) c.nws_soon=i===0?nwsAreaAhead(null):null; return c; };
  const plain=(h,c)=>nwsHold(c)?h.replace(/Calm water|Flat surf/,'Small surf').replace(/Calm( · [\d.]+ ft)/,'Small$1'):h;
  condIcons=(c,b)=>plain(i0(c,b),c);
  weatherBar=c=>plain(w0(c),c);
  outlookChipsHtml=c=>plain(h0(c),c);
  matchTour=(t,c)=>{
    const m=m0(t,c), n=c&&c.nws_soon;
    if(!t||t.category!=='water'||m.level!=='yes'||!nwsHold(c)) return m;
    return {level:'maybe',reason:(n?nwsStarts(n)+'.':'Surf advisories are not checked yet.')+' Ask the operator before you book'};
  };
  kidOK=(b,c)=>!c.nws&&!c.nws_soon&&k0(b,c);
  // A saved beach under an alert is red and names it, as in index.html, not yellow with a made up height. One with an alert
  // within 24 hours is not green.
  savedVerdict=c=>{
    const v=v0(c), a=v&&v.status!=='warning'&&nwsFor(c.item), n=v&&v.status==='green'&&nwsAhead(c.item);
    return a?{status:'red',color:OS_VERDICT_COL.red,reason:a.ev+' in effect'}:n?{status:'yellow',color:OS_VERDICT_COL.yellow,reason:nwsStarts(n)}:v;
  };
  getCond=async b=>{ const c=await c0(b); c.nws=nwsFor(b); c.nws_soon=nwsAhead(b,c.nws); if(c.nws){ c.es=SURF_UNAVAILABLE; c.surf_unknown=true; } return c; };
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
    sc.insertAdjacentHTML('afterbegin',`<div data-nws-beach="${b.id}" style="margin-bottom:12px">${nwsNote(b)}</div>`);
    const a=nwsFor(b);
    if(a) sc.querySelectorAll('.ib-hero').forEach(e=>e.classList.replace('green','red')||e.classList.replace('amber','red'));
    else if(nwsAhead(b)) sc.querySelectorAll('.ib-hero').forEach(e=>e.classList.replace('green','amber'));
    return out;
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
