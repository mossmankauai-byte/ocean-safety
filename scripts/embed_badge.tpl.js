/* OceanSafe embeddable ocean conditions card for Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.
   <script src="https://oceansafety.app/embed/badge.js" data-island="maui" data-beach="kaanapali" async></script>
   No data-island means Kauaʻi, so older Kauaʻi embed codes keep working.
   No dependencies. Conditions from Open-Meteo. Never shows a false "calm".
   The beach list below is built from data/<island>.js by scripts/build_embed_data.mjs. */
(function(){
  var SITE="https://oceansafety.app";
  // island: [label, hub path, center lat, center lon]
  var ISL={"kauai":["Kauaʻi","/today/",22.0964,-159.5261],"maui":["Maui","/maui/today/",20.8893,-156.4729],"oahu":["Oʻahu","/oahu/today/",21.3069,-157.8583],"hawaii":["Hawaiʻi Island","/big-island/today/",19.64,-155.9969]};
  // island: {beach id: [name, lat, lon, sheltered, category s=swim c=conditional n=not a swimming beach, h=people swim here but it has known hazards, facing in degrees, reef, shore, NWS zone]}
  var DATA=__DATA__;
  var S=document.currentScript;
  if(!S){var ss=document.getElementsByTagName('script');for(var i=ss.length-1;i>=0;i--){if((ss[i].src||'').indexOf('badge.js')>-1){S=ss[i];break;}}}
  function qp(n){try{return new URLSearchParams(location.search).get(n)}catch(e){return null}}
  var ik=(((S&&S.getAttribute('data-island'))||qp('island')||'kauai')+'').toLowerCase();
  if(ik==='big-island'||ik==='bigisland')ik='hawaii';
  if(!ISL[ik])ik='kauai';
  var I=ISL[ik];
  var key=(((S&&S.getAttribute('data-beach'))||qp('beach')||'')+'').toLowerCase();
  var r=(DATA[ik]||{})[key]||null;
  var b=r?{name:r[0],lat:r[1],lon:r[2],sheltered:!!r[3],category:r[4],fc:r[5],rf:!!r[6],r:r[7],z:r[8]}:null;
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
  function chip(l,v,c){return '<div class="osb-chip '+(c||'')+'"><span class="osb-v">'+v+'</span><span class="osb-l">'+l+'</span></div>';}
  var lat=b?b.lat:I[2],lon=b?b.lon:I[3],tz='Pacific/Honolulu';
  var fc='https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=wind_speed_10m,uv_index&wind_speed_unit=mph&timezone='+tz;
  // The number shown is the app's. The warning level takes the higher of the app's number and
  // the open ocean reading at the beach, so a warning the card gave before is never lost.
  function rawOf(mc){return (mc&&mc.wave_height!=null&&!isNaN(mc.wave_height))?Number(mc.wave_height):null;}
  var mar='https://marine-api.open-meteo.com/v1/marine?latitude='+lat+'&longitude='+lon+'&current=wave_height&length_unit=imperial&timezone='+tz;
  var sea=fetch(SITE+'/api/wx?k=live&island='+ik).then(function(r){return r.ok?r.json():null}).catch(function(){return null});
  // With no wind and UV reading the card shows no numbers, but an advisory still shows.
  // A missing reading stays missing. It is shown as n/a, never as zero and never in the calm color.
  function num(v){return v==null||v===''||isNaN(v)?null:Number(v);}
  function fail(al){var ev=nwsFor(al,b?b.z:null,b?b.fc:null);m.innerHTML='';var n=b&&b.category==='n';note.innerHTML=(n?'Not a swimming beach. ':'')+(ev?'A '+ev+' is in effect (National Weather Service). ':'')+(b&&b.category==='h'?'Known hazards here. ':'')+(al?'':'Could not check for a surf advisory. ')+'Check live conditions on the full map before you go'+(n?'.':' in.');}
  var nws=nwsGet();
  Promise.all([fetch(fc).then(function(r){return r.ok?r.json():null}).catch(function(){return null}),sea,fetch(mar).then(function(r){return r.ok?r.json():null}).catch(function(){return null}),nws]).then(function(res){
    var al=res[3],ev=nwsFor(al,b?b.z:null,b?b.fc:null);
    var f=(res[0]&&res[0].current)||{},wd=num(f.wind_speed_10m),uv=num(f.uv_index);
    var wave=surfFor(res[1],b),raw=rawOf(res[2]&&res[2].current),lv=Math.max(wave==null?-1:wave,raw==null?-1:raw);
    if(wd==null&&uv==null&&lv<0){return fail(al);}
    var th=(b&&b.sheltered)?[2,4]:[1.5,3];var html='';
    var high=!!ev||lv>=th[1];var hs=ev?'A '+ev+' is in effect (National Weather Service). ':'Surf is high today. ';
    var c=high?'b':((!al||wave==null||lv>=th[0])?'w':'');
    var gap=(al?'':'Could not check for a surf advisory. ')+(wave==null?'Could not read the surf. ':'');
    html+=chip('Surf',wave==null?'n/a':wave.toFixed(1)+'ft',c);
    html+=chip('Wind',wd==null?'n/a':Math.round(wd)+'mph',wd>22?'w':'');
    html+=chip('UV',uv==null?'n/a':Math.round(uv),uv>=8?'b':(uv>=6?'w':''));
    m.innerHTML=html;
    // The swimming and hazard labels stay. A high surf warning is added to them, never swapped in.
    if(b&&b.category==='n'){note.innerHTML='Not a swimming beach. '+(high?hs:gap)+'Open the full map for known hazards.';}
    else if(high){note.innerHTML=hs+(b&&b.category==='h'?'Known hazards here. ':'')+'Check the full conditions before entering.';}
    else if(b&&b.category==='h'){note.innerHTML=gap+'Known hazards here. Open the full map before you go in.';}
    else{note.innerHTML=!gap?'A modeled estimate. Always check the full map and ask a lifeguard.':gap+'Check the full conditions and ask a lifeguard before you go in.';}
  }).catch(function(){nws.then(fail);});
})();
