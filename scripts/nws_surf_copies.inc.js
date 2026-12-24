// SURF ALERTS ON THIS OLDER COPY. steward.html and p/demo.html carry their own older version of the
// app, so the alert is added around its functions and not inside each screen. A covered beach
// has no surf number here (it reads as unknown), gate() stops it, and the card opens with the alert.
// Written by scripts/sync_nws_copies.py. Change scripts/nws_surf_copies.inc.js, not this text.
{
  const g0=gate, k0=kidOK, c0=getCond, f0=fetchLive, r0=rescore, o0=openSheet, t0=bestTime, p0=pushItemRoute, s0=score,
    m0=matchTour, i0=condIcons, h0=outlookChipsHtml, w0=weatherBar;
  gate=(b,c)=>c.nws?'Surf Too High':g0(b,c);
  // Green needs a working alert check.
  score=(b,c,i)=>{ const r=s0(b,c,i); if(r.status==='green'&&nwsUn()) r.status='yellow'; return r; };
  const plain=h=>nwsUn()?h.replace(/Calm water|Flat surf/,'Small surf').replace(/Calm( · [\d.]+ ft)/,'Small$1'):h;
  condIcons=(...a)=>plain(i0(...a));
  weatherBar=(...a)=>plain(w0(...a));
  outlookChipsHtml=(...a)=>plain(h0(...a));
  matchTour=(t,c)=>{ const m=m0(t,c); return nwsUn()&&t&&t.category==='water'&&m.level==='yes'?{level:'maybe',reason:'Surf advisories are not checked yet. Ask the operator before you book'}:m; };
  kidOK=(b,c)=>!c.nws&&k0(b,c);
  getCond=async b=>{ const c=await c0(b); c.nws=nwsFor(b); if(c.nws){ c.es=SURF_UNAVAILABLE; c.surf_unknown=true; } return c; };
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
    return t0(b,r,c);
  };
  pushItemRoute=(...a)=>{ if(!window._nwsQuiet) p0(...a); };
  openSheet=id=>{
    const out=o0(id), b=B.find(x=>x.id===id), sc=document.getElementById('sc'); if(!b||!sc) return out;
    sc.insertAdjacentHTML('afterbegin',`<div data-nws-beach="${b.id}" style="margin-bottom:12px">${nwsNote(b)}</div>`);
    if(nwsFor(b)) sc.querySelectorAll('.ib-hero').forEach(e=>e.classList.replace('green','red')||e.classList.replace('amber','red'));
    return out;
  };
  setInterval(nwsRefresh,NWS_EVERY);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&(NWS.failed||Date.now()-NWS.at>NWS_EVERY)) nwsRefresh(); });
  addEventListener('online',nwsRefresh);
}
