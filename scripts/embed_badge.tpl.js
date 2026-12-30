/* OceanSafe embeddable ocean conditions card for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.
   <script src="https://oceansafety.app/embed/badge.js" data-island="maui" data-beach="kaanapali" async></script>
   No data-island means Kauaʻi, so older Kauaʻi embed codes keep working.
   No dependencies. Open-Meteo readings, asked for by our server, never by the visitor. Never shows a false "calm".
   The beach list below is built from data/<island>.js by scripts/build_embed_data.mjs. */
(function(){
  var SITE="https://oceansafety.app";
  // island: [label, hub path, center lat, center lon]
  var ISL={"kauai":["Kauaʻi","/today/",21.9788,-159.3672],"maui":["Maui","/maui/today/",20.8893,-156.4729],"oahu":["Oʻahu","/oahu/today/",21.3069,-157.8583],"hawaii":["Hawaiʻi Island","/big-island/today/",19.64,-155.9969]};
  // island: {beach id: [name, lat, lon, sheltered, category s=swim c=conditional n=not a swimming beach, h=people swim here but it has known hazards, facing in degrees, reef, the side whose sea it reads, NWS zone, long north swell bends in, other ways open to swell (one or a list), a stream reaches the sea]}
  var DATA=__DATA__;
  // island: {beach id: who closed the park and the date of the notice}. A closed park says so before anything else.
  var SHUT=__SHUT__;
  var S=document.currentScript;
  if(!S){var ss=document.getElementsByTagName('script');for(var i=ss.length-1;i>=0;i--){if((ss[i].src||'').indexOf('badge.js')>-1){S=ss[i];break;}}}
  function qp(n){try{return new URLSearchParams(location.search).get(n)}catch(e){return null}}
  var ik=(((S&&S.getAttribute('data-island'))||qp('island')||'kauai')+'').toLowerCase();
  if(ik==='big-island'||ik==='bigisland')ik='hawaii';
  if(!ISL[ik])ik='kauai';
  var I=ISL[ik];
  var key=(((S&&S.getAttribute('data-beach'))||qp('beach')||'')+'').toLowerCase();
  var r=(DATA[ik]||{})[key]||null;
  var b=r?{name:r[0],lat:r[1],lon:r[2],category:r[4],fc:r[5],rf:r[6],r:r[7],z:r[8],bn:r[9],sf:r[10],wet:!!r[11]}:null;
  var shut=(b&&(SHUT[ik]||{})[key])||'',shutSay=shut?'Park closed until further notice ('+shut+'). ':'';
  if(!document.getElementById('osb-style')){
    var st=document.createElement('style');st.id='osb-style';
    st.textContent=".osb-card{font-family:'DM Sans',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:340px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;box-shadow:0 6px 20px rgba(11,72,91,.08);overflow:hidden;color:#1c1c1c;line-height:1.4}"+
    ".osb-hd{background:#0b485b;color:#fff;padding:10px 14px;display:flex;align-items:center;gap:8px}"+
    ".osb-logo{width:26px;height:26px;border-radius:6px;display:block;flex:none;margin:0}"+
    ".osb-hd b{font-size:13px;font-weight:700;display:block}.osb-hd span{font-size:10px;opacity:.85;display:block;text-transform:uppercase;letter-spacing:.05em}"+
    ".osb-bd{padding:12px 14px}.osb-nm{font-size:14px;font-weight:700;color:#0b485b;margin-bottom:8px}"+
    ".osb-m{display:flex;gap:6px;flex-wrap:wrap}"+
    ".osb-chip{background:#fdf2d6;border:1px solid #e5e7eb;border-radius:9px;padding:6px 9px;text-align:center;min-width:54px;flex:1}"+
    ".osb-chip.w{background:#fef3c7;border-color:#fcd34d}.osb-chip.b{background:#fee2e2;border-color:#fca5a5}"+
    ".osb-v{font-size:15px;font-weight:700;display:block;color:#1c1c1c}.osb-chip.w .osb-v{color:#a16207}.osb-chip.b .osb-v{color:#991b1b}"+
    ".osb-l{font-size:9px;color:#6b7280;text-transform:uppercase;letter-spacing:.03em}"+
    ".osb-note{font-size:11px;color:#6b7280;margin:9px 0 0}"+
    ".osb-cta{display:block;text-align:center;background:#0b485b;color:#fff!important;text-decoration:none;font-weight:700;font-size:12.5px;border-radius:9px;padding:9px;margin-top:10px}"+
    ".osb-ft{font-size:11px;color:#4b5563;text-align:center;padding:7px 8px;border-top:1px solid #e5e7eb}.osb-ft a{color:#0b485b;text-decoration:underline;font-weight:700}";
    (document.head||document.documentElement).appendChild(st);
  }
  // The button opens the app's map on this card's own beach, or on the island when no beach is picked.
  var link=SITE+'/?island='+ik+(b?'&beach='+key:'')+'&ref=w-card';
  var card=document.createElement('div');card.className='osb-card';
  card.innerHTML='<div class="osb-hd"><img class="osb-logo" src="'+SITE+'/icons/logo-128.webp" width="26" height="26" alt=""><div><b>OceanSafe</b><span>Live '+I[0]+' conditions</span></div></div>'+
    '<div class="osb-bd"><div class="osb-nm">'+(b?b.name:I[0]+' today')+'</div>'+
    '<div class="osb-m">Loading</div>'+
    '<p class="osb-note"></p>'+
    '<a class="osb-cta" href="'+link+'" target="_blank" rel="noopener">View full map</a></div>'+
    '<div class="osb-ft">Conditions by <a href="'+SITE+'/" target="_blank" rel="noopener">OceanSafe</a>, free Hawaiʻi beach guide</div>';
  if(S&&S.parentNode){S.parentNode.insertBefore(card,S.nextSibling);}else{(document.body||document.documentElement).appendChild(card);}
  // The embed code carries a plain link for pages read without scripts. The card has its own, so drop the spare.
  var fb=S&&S.previousElementSibling;if(fb&&fb.className==='osb-fallback'&&fb.parentNode)fb.parentNode.removeChild(fb);
  var m=card.querySelector('.osb-m'),note=card.querySelector('.osb-note');
__SURF_FN__
__NWS_FN__
__FEED_FN__
  function chip(l,v,c){return '<div class="osb-chip '+(c||'')+'"><span class="osb-v">'+v+'</span><span class="osb-l">'+l+'</span></div>';}
  // The number shown is the app's, and the color and the words go by that number too, with the app's limits
  // for every beach: 2 feet for snorkeling, 3 for swimming. Until Dec 29 2026 they went by the open ocean when
  // that was higher, so a card could say "0.6ft" in red and "Surf is high today" on one line.
  // When either did not load or is old, the surf is never in the calm color.
  // With no wind and UV reading the card shows no numbers, but an advisory still shows.
  // A missing reading stays missing. It is shown as n/a, never as zero and never in the calm color.
  function num(v){return v==null||v===''||isNaN(v)?null:Number(v);}
  // Under a tsunami or a storm alert (A.big) the card says that and what to do, and nothing else.
  // The note is set as text: the State's names of places are in it.
  function fail(al,doh){var A=nwsSay(al,b?b.z:null,b?b.fc:null),F=wetSay(al,doh,b,key);m.innerHTML='';var n=b&&b.category==='n';note.textContent=A.big?A.tell:shutSay+(n?'Not a swimming beach. ':'')+A.tell+F.say+A.due+(b&&b.category==='h'?'Known hazards here. ':'')+(A.ev?'':nwsUn(al))+'Check live conditions on the full map before you go'+(n||shut||F.out?'.':' in.');}
  var told=Promise.all([nwsGet(),dohGet()]);
  Promise.all([cardsGet(),seaGet(),told]).then(function(res){
    var al=res[2][0],doh=res[2][1],A=nwsSay(al,b?b.z:null,b?b.fc:null),ev=A.ev,due=A.due,F=wetSay(al,doh,b,key),wet=F.say;
    var R=reading(res[0],res[1],b?key:'_island',b),wd=R.wind,uv=R.uv,wave=R.wave,lv=R.lv;
    if(wd==null&&uv==null&&lv<0){return fail(al,doh);}
    var th=[2,3],html='';
    var high=!!ev||lv>=th[1];var hs=(ev?A.tell:'Surf is high today. '+due)+wet;
    var c=high||F.out?'b':((nwsUn(al)||due||F.warn||!R.calm||lv>=th[0])?'w':'');
    var gap=wet+due+nwsUn(al)+(wave==null?noSurf(b):'');
    html+=A.big?chip(ev.replace(/ \w+$/,''),ev.split(' ').pop(),'b'):chip('Surf',wave==null?'n/a':wave.toFixed(1)+'ft',c);
    html+=chip('Wind',wd==null?'n/a':Math.round(wd)+'mph',wd>22?'w':'');
    html+=chip('UV',uv==null?'n/a':Math.round(uv),uv>=8?'b':(uv>=6?'w':''));
    m.innerHTML=html;
    // The swimming and hazard labels stay. A high surf warning is added to them, never swapped in.
    // A closed park: the readings stay, and nobody is sent to a lifeguard who may not be there.
    if(A.big)note.textContent=A.tell;
    else if(shut){note.textContent=shutSay+(high?hs:gap)+'Open the full map before you go.';}
    else if(b&&b.category==='n'){note.textContent='Not a swimming beach. '+(high?hs:gap)+'Open the full map for known hazards.';}
    else if(high){note.textContent=hs+(b&&b.category==='h'?'Known hazards here. ':'')+(F.out?'Open the full map before you go.':'Check the full conditions before entering.');}
    else if(F.out){note.textContent=gap+(b.category==='h'?'Known hazards here. ':'')+'Open the full map before you go.';}
    else if(b&&b.category==='h'){note.textContent=gap+'Known hazards here. Open the full map before you go in.';}
    else{note.textContent=!gap&&R.calm?'A modeled estimate. Always check the full map and ask a lifeguard.':gap+'Check the full conditions and ask a lifeguard before you go in.';}
  }).catch(function(){told.then(function(x){fail(x[0],x[1]);});});
})();
