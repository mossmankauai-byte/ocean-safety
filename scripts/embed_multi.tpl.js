/* OceanSafe embeddable conditions for several beaches on one island: Kauaʻi, Maui, Oʻahu or Hawaiʻi Island.
   <script src="https://oceansafety.app/embed/multi.js" data-island="maui" data-beaches="kaanapali,napili_bay,kapalua_bay" async></script>
   Visitors scroll or tap between the beaches picked, and can open one list of all of them.
   Same readings, limits and caution lines as the one beach card (embed/badge.js). Up to 12 beaches.
   No dependencies. Conditions from Open-Meteo, two requests for the whole list. Never shows a false "calm".
   Built from scripts/embed_multi.tpl.js by scripts/build_embed_data.mjs. */
(function(){
  var SITE="https://oceansafety.app",MAX=12;
  // island: [label, hub path, center lat, center lon]
  var ISL={"kauai":["Kauaʻi","/today/",22.0964,-159.5261],"maui":["Maui","/maui/today/",20.8893,-156.4729],"oahu":["Oʻahu","/oahu/today/",21.3069,-157.8583],"hawaii":["Hawaiʻi Island","/big-island/today/",19.64,-155.9969]};
  // island: {beach id: [name, lat, lon, sheltered, category s=swim c=conditional n=not a swimming beach, h=people swim here but it has known hazards, facing in degrees, reef, shore, NWS zone]}
  var DATA=__DATA__;
  var S=document.currentScript;
  if(!S){var ss=document.getElementsByTagName('script');for(var i=ss.length-1;i>=0;i--){if((ss[i].src||'').indexOf('multi.js')>-1){S=ss[i];break;}}}
  var own=/\/embed\/multi(\.html)?$/.test(location.pathname);
  function qp(n){if(!own)return null;try{return new URLSearchParams(location.search).get(n)}catch(e){return null}}
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  var ik=(((S&&S.getAttribute('data-island'))||qp('island')||'kauai')+'').toLowerCase();
  if(ik==='big-island'||ik==='bigisland')ik='hawaii';
  if(!ISL[ik])ik='kauai';
  var I=ISL[ik],D=DATA[ik]||{},seen={},B=[];
  (((S&&S.getAttribute('data-beaches'))||qp('beaches')||'')+'').toLowerCase().split(/[\s,]+/).forEach(function(k){
    var r=D[k];if(!r||seen[k]||B.length>=MAX)return;seen[k]=1;
    B.push({id:k,name:r[0],lat:r[1],lon:r[2],sh:!!r[3],cat:r[4],fc:r[5],rf:!!r[6],r:r[7],z:r[8]});
  });
  // No beach picked, or none we know: one slide for the island, like the one beach card.
  if(!B.length)B.push({id:'',name:I[0]+' today',lat:I[2],lon:I[3],sh:false,cat:''});
  var N=B.length,many=N>1;
  var css=":host{display:block;all:initial}"+
  ".osm{font-family:'DM Sans',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-sizing:border-box;width:100%;max-width:380px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;box-shadow:0 6px 20px rgba(11,72,91,.08);overflow:hidden;color:#1c1c1c;line-height:1.4;text-align:left;font-size:14px}"+
  ".osm *{box-sizing:border-box}"+
  ".osm-hd{background:#0b485b;color:#fff;padding:10px 12px 10px 14px;display:flex;align-items:center;gap:8px}"+
  ".osm-logo{width:26px;height:26px;border-radius:6px;display:block;flex:none;margin:0}"+
  ".osm-t{flex:1;min-width:0}.osm-t b{font-size:13px;font-weight:700;display:block}.osm-t span{font-size:10px;opacity:.85;display:block;text-transform:uppercase;letter-spacing:.05em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
  ".osm button{font:inherit;cursor:pointer;margin:0;-webkit-tap-highlight-color:transparent}"+
  ".osm-all{flex:none;display:flex;align-items:center;gap:5px;min-height:34px;padding:0 10px;border:1px solid rgba(255,255,255,.45);border-radius:9px;background:transparent;color:#fff;font-size:12px;font-weight:700;white-space:nowrap}"+
  ".osm-all:hover,.osm-all[aria-expanded=true]{background:#fff;color:#0b485b}"+
  ".osm-all svg{transition:transform .2s cubic-bezier(.22,1,.36,1)}.osm-all[aria-expanded=true] svg{transform:rotate(180deg)}"+
  ".osm-body{position:relative}"+
  ".osm-track{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}"+
  ".osm-track::-webkit-scrollbar{display:none}"+
  ".osm-sl{flex:0 0 100%;min-width:0;scroll-snap-align:start;scroll-snap-stop:always;padding:12px 14px 14px;display:flex;flex-direction:column}"+
  ".osm-nm{font-size:15px;font-weight:700;color:#0b485b;margin:0 0 8px}"+
  ".osm-m{display:flex;gap:6px;min-height:50px;font-size:12px;color:#4b5563}"+
  ".osm-chip{background:#fdf2d6;border:1px solid #e5e7eb;border-radius:9px;padding:6px 9px;text-align:center;min-width:54px;flex:1}"+
  ".osm-chip.w{background:#fef3c7;border-color:#fcd34d}.osm-chip.b{background:#fee2e2;border-color:#fca5a5}"+
  ".osm-v{font-size:15px;font-weight:700;display:block;color:#1c1c1c}.w .osm-v,.osm-x.w{color:#8a5a00}.b .osm-v,.osm-x.b{color:#991b1b}"+
  ".osm-l{font-size:10px;color:#4b5563;text-transform:uppercase;letter-spacing:.03em}"+
  ".osm-note{font-size:12px;color:#4b5563;margin:9px 0 10px}"+
  ".osm-cta{display:block;text-align:center;background:#0b485b;color:#fff;text-decoration:none;font-weight:700;font-size:13px;border-radius:9px;padding:10px;margin-top:auto}"+
  ".osm-cta:hover{background:#083642}"+
  ".osm-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px 10px}"+
  ".osm-ar{width:40px;height:40px;flex:none;display:flex;align-items:center;justify-content:center;border:1px solid #d5dbd8;border-radius:50%;background:#fff;color:#0b485b;padding:0}"+
  ".osm-ar:hover{background:#fdf2d6}.osm-ar[disabled]{opacity:.35;cursor:default;background:#fff}"+
  ".osm-pos{font-size:12px;font-weight:700;color:#4b5563;text-align:center;flex:1;min-width:0}"+
  ".osm-list{position:absolute;inset:0;background:#fff;overflow-y:auto;overscroll-behavior:contain;padding:4px 0}"+
  ".osm-list[hidden]{display:none}"+
  ".osm-lh,.osm-row{display:grid;grid-template-columns:minmax(0,1fr) 52px 54px 30px;gap:6px;align-items:center;padding:0 12px 0 14px}"+
  ".osm-lh{font-size:10px;font-weight:700;color:#4b5563;text-transform:uppercase;letter-spacing:.04em;min-height:26px;position:sticky;top:-4px;background:#fff;border-bottom:1px solid #e5e7eb}"+
  ".osm-lh span+span,.osm-x{text-align:right}"+
  ".osm-row{width:100%;min-height:46px;padding-top:6px;padding-bottom:6px;border:0;border-bottom:1px solid #eef0ee;background:#fff;color:#1c1c1c;text-align:left;font-size:13px}"+
  ".osm-row:hover,.osm-row[aria-current=true]{background:#fdf2d6}"+
  ".osm-rn{min-width:0}.osm-rn b{display:block;font-weight:700;color:#0b485b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.osm-rn i{display:block;font-style:normal;font-size:11px;font-weight:700;color:#991b1b}"+
  ".osm-x{font-weight:700;font-variant-numeric:tabular-nums}"+
  ".osm-ft{font-size:11px;color:#4b5563;text-align:center;padding:7px 8px;border-top:1px solid #e5e7eb}.osm-ft a{color:#0b485b;text-decoration:underline;font-weight:700}"+
  ".osm :focus-visible{outline:2px solid #0b485b;outline-offset:2px}.osm-hd :focus-visible{outline-color:#fff}"+
  "@media(prefers-reduced-motion:reduce){.osm-all svg{transition:none}}";
  var chev='<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function arrow(d){return '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="'+(d<0?'M8.5 2.5 4 7l4.5 4.5':'M5.5 2.5 10 7l-4.5 4.5')+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
  var slides='',rows='';
  B.forEach(function(b,i){
    slides+='<div class="osm-sl" role="group" aria-label="'+esc(b.name)+', '+(i+1)+' of '+N+'"><div class="osm-nm">'+esc(b.name)+'</div><div class="osm-m">Loading</div><p class="osm-note"></p>'+
      '<a class="osm-cta" href="'+SITE+'/?island='+ik+(b.id?'&beach='+b.id:'')+'&ref=w-card" target="_blank" rel="noopener">View full map</a></div>';
    rows+='<button type="button" class="osm-row" data-i="'+i+'"><span class="osm-rn"><b>'+esc(b.name)+'</b><i></i></span><span class="osm-x">...</span><span class="osm-x">...</span><span class="osm-x">...</span></button>';
  });
  var host=document.createElement('div');host.className='osm-host';
  var root=host.attachShadow?host.attachShadow({mode:'open'}):host;
  root.innerHTML='<style>'+css+'</style><div class="osm" lang="en">'+
    '<div class="osm-hd"><img class="osm-logo" src="'+SITE+'/icons/logo-128.webp" width="26" height="26" alt=""><div class="osm-t"><b>OceanSafe</b><span>Live '+I[0]+' conditions</span></div>'+
    (many?'<button type="button" class="osm-all" aria-expanded="false">All '+N+' beaches'+chev+'</button>':'')+'</div>'+
    '<div class="osm-body"><div class="osm-track"'+(many?' tabindex="0" role="region" aria-label="'+I[0]+' beaches, scroll sideways"':'')+'>'+slides+'</div>'+
    (many?'<div class="osm-nav"><button type="button" class="osm-ar" data-d="-1" aria-label="Previous beach">'+arrow(-1)+'</button><span class="osm-pos" aria-live="polite"></span><button type="button" class="osm-ar" data-d="1" aria-label="Next beach">'+arrow(1)+'</button></div>'+
      '<div class="osm-list" hidden role="region" aria-label="All '+N+' beaches"><div class="osm-lh"><span>Beach</span><span>Surf</span><span>Wind</span><span>UV</span></div>'+rows+'</div>':'')+
    '</div><div class="osm-ft">Conditions by <a href="'+SITE+'/" target="_blank" rel="noopener">OceanSafe</a>, free Hawaiʻi beach guide</div></div>';
  if(S&&S.parentNode){S.parentNode.insertBefore(host,S.nextSibling);}else{(document.body||document.documentElement).appendChild(host);}
  // The embed code carries a plain link for pages read without scripts. The card has its own, so drop the spare.
  var fb=S&&S.previousElementSibling;if(fb&&fb.className==='osb-fallback'&&fb.parentNode)fb.parentNode.removeChild(fb);
  function $(q){return root.querySelector(q);}
  function $$(q){return [].slice.call(root.querySelectorAll(q));}
  var track=$('.osm-track'),sl=$$('.osm-sl'),rw=$$('.osm-row'),all=$('.osm-all'),list=$('.osm-list'),pos=$('.osm-pos'),ar=$$('.osm-ar'),cur=-1;
  var still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(i){
    if(i===cur)return;cur=i;
    if(pos)pos.textContent=(i+1)+' of '+N;
    if(ar[0])ar[0].disabled=i<=0;
    if(ar[1])ar[1].disabled=i>=N-1;
    rw.forEach(function(r,j){if(j===i)r.setAttribute('aria-current','true');else r.removeAttribute('aria-current');});
  }
  function go(i,jump){
    i=Math.max(0,Math.min(N-1,i));
    var x=i*track.clientWidth;
    if(jump||still||!track.scrollTo)track.scrollLeft=x;else track.scrollTo({left:x,behavior:'smooth'});
    show(i);
  }
  function open(on){
    if(!list)return;
    list.hidden=!on;all.setAttribute('aria-expanded',on?'true':'false');
    // While the list is up, the slides behind it stay out of the tab order.
    if(on)track.setAttribute('aria-hidden','true');else track.removeAttribute('aria-hidden');
    sl.forEach(function(s){s.querySelector('a').tabIndex=on?-1:0;});
    if(many)track.tabIndex=on?-1:0;
    ar.forEach(function(a){a.tabIndex=on?-1:0;});
  }
  show(0);
  if(many){
    var tick=0;
    track.addEventListener('scroll',function(){
      if(tick)return;tick=1;
      (window.requestAnimationFrame||setTimeout)(function(){tick=0;var w=track.clientWidth;if(w)show(Math.max(0,Math.min(N-1,Math.round(track.scrollLeft/w))));});
    },{passive:true});
    ar.forEach(function(a){a.addEventListener('click',function(){go(cur+(+a.getAttribute('data-d')));});});
    all.addEventListener('click',function(){open(list.hidden);});
    rw.forEach(function(r){r.addEventListener('click',function(){open(false);go(+r.getAttribute('data-i'),true);all.focus();});});
    host.addEventListener('keydown',function(e){if(e.key==='Escape'&&!list.hidden){open(false);all.focus();}});
    // Keep the same beach in view when the column changes width.
    window.addEventListener('resize',function(){track.scrollLeft=cur*track.clientWidth;});
  }
__SURF_FN__
__NWS_FN__
  function chip(l,v,c){return '<div class="osm-chip '+(c||'')+'"><span class="osm-v">'+v+'</span><span class="osm-l">'+l+'</span></div>';}
  function cell(el,v,c){el.textContent=v;el.className='osm-x'+(c?' '+c:'');}
  // The number shown is the app's. The warning level takes the higher of the app's number and
  // the open ocean reading at the beach, so a warning the card gave before is never lost.
  function rawOf(mc){return (mc&&mc.wave_height!=null&&!isNaN(mc.wave_height))?Number(mc.wave_height):null;}
  // A missing reading stays missing. It is shown as n/a, never as zero and never in the calm color.
  function num(v){return v==null||v===''||isNaN(v)?null:Number(v);}
  function paint(i,f,wave,raw,al){
    var b=B[i],m=sl[i].querySelector('.osm-m'),note=sl[i].querySelector('.osm-note'),r=rw[i],x=r?r.querySelectorAll('.osm-x'):null,flag=r?r.querySelector('i'):null;
    var ev=nwsFor(al,b.id?b.z:null,b.id?b.fc:null);
    function say(hi){if(!flag)return;var t=[];if(b.cat==='n')t.push('Not a swimming beach');else if(b.cat==='h')t.push('Known hazards');if(hi)t.push(t.length?'high surf':'High surf');else if(!al)t.push(t.length?'advisory not checked':'Advisory not checked');flag.textContent=t.join(', ');}
    var lv=Math.max(wave==null?-1:wave,raw==null?-1:raw),wd=num(f&&f.wind_speed_10m),ux=num(f&&f.uv_index);
    if(wd==null&&ux==null&&lv<0){
      m.innerHTML='';m.style.minHeight='0';note.textContent=(b.cat==='n'?'Not a swimming beach. ':'')+(ev?'A '+ev+' is in effect (National Weather Service). ':'')+(b.cat==='h'?'Known hazards here. ':'')+(al?'':'Could not check for a surf advisory. ')+'Check live conditions on the full map before you go'+(b.cat==='n'?'.':' in.');
      if(x){cell(x[0],'n/a');cell(x[1],'n/a');cell(x[2],'n/a');}
      say(!!ev);
      return;
    }
    var th=b.sh?[2,4]:[1.5,3],high=!!ev||lv>=th[1],wc=high?'b':((!al||wave==null||lv>=th[0])?'w':''),gap=(al?'':'Could not check for a surf advisory. ')+(wave==null?'Could not read the surf. ':'');
    var wv=wave==null?'n/a':wave.toFixed(1)+'ft',wn=wd==null?'n/a':Math.round(wd)+'mph',wnc=wd>22?'w':'';
    var uv=ux==null?'n/a':Math.round(ux),uc=ux>=8?'b':(ux>=6?'w':'');
    m.innerHTML=chip('Surf',wv,wc)+chip('Wind',wn,wnc)+chip('UV',uv,uc);
    var hs=ev?'A '+ev+' is in effect (National Weather Service). ':'Surf is high today. ';
    // The swimming and hazard labels stay. A high surf warning is added to them, never swapped in.
    if(b.cat==='n')note.textContent='Not a swimming beach. '+(high?hs:gap)+'Open the full map for known hazards.';
    else if(high)note.textContent=hs+(b.cat==='h'?'Known hazards here. ':'')+'Check the full conditions before entering.';
    else if(b.cat==='h')note.textContent=gap+'Known hazards here. Open the full map before you go in.';
    else note.textContent=!gap?'A modeled estimate. Always check the full map and ask a lifeguard.':gap+'Check the full conditions and ask a lifeguard before you go in.';
    if(x){cell(x[0],wv,wc);cell(x[1],wn,wnc);cell(x[2],uv,uc);}
    say(high);
  }
  // One request covers wind and UV for every beach: a list comes back for several places, one
  // object for one place. Surf comes from the app's own feed for the island, one request.
  var la=B.map(function(b){return b.lat}).join(','),lo=B.map(function(b){return b.lon}).join(','),tz='Pacific/Honolulu';
  var fc='https://api.open-meteo.com/v1/forecast?latitude='+la+'&longitude='+lo+'&current=wind_speed_10m,uv_index&wind_speed_unit=mph&timezone='+tz;
  var mar='https://marine-api.open-meteo.com/v1/marine?latitude='+la+'&longitude='+lo+'&current=wave_height&length_unit=imperial&timezone='+tz;
  var sea=fetch(SITE+'/api/wx?k=live&island='+ik).then(function(r){return r.ok?r.json():null}).catch(function(){return null});
  function get(u){return fetch(u).then(function(r){return r.ok?r.json():null}).then(function(j){return j==null?null:(Array.isArray(j)?j:[j]);}).catch(function(){return null});}
  var nws=nwsGet();
  function failAll(al){B.forEach(function(b,i){paint(i,null,null,null,al);});}
  Promise.all([get(fc),sea,get(mar),nws]).then(function(res){
    var F=res[0]&&res[0].length>=N?res[0]:[],PX=res[1],M=res[2]||[],al=res[3];
    B.forEach(function(b,i){paint(i,F[i]&&F[i].current,surfFor(PX,b.id?b:null),rawOf(M[i]&&M[i].current),al);});
  }).catch(function(){nws.then(failAll);});
})();
