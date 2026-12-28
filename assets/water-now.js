// Written by scripts/water_now.mjs from scripts/state_water.inc.js, water_now.inc.js and water_now_live.inc.js. Do not edit here.
(function(){
  var ISLE={"kauai":["Kauaʻi","/today/"],"maui":["Maui","/maui/today/"],"oahu":["Oʻahu","/oahu/today/"],"hawaii":["Hawaiʻi Island","/big-island/today/"]},
    NAMES={"kauai":{"anini":"ʻAnini Beach","poipu":"Poʻipū Beach Park","salt_pond":"Salt Pond Beach","hanalei":"Hanalei Bay","lydgate":"Lydgate Beach Park","kee":"Keʻe Beach","haena":"Hāʻena Beach Park","queens_bath":"Queen's Bath","brennecke":"Brennecke Beach","lumahai":"Lumahaʻi Beach","secret":"Secret Beach (Kauapea)","kalihiwai":"Kalihiwai Bay","polihale":"Polihale State Park","tunnels":"Tunnels (Mākua)","kealia":"Keālia Beach","anahola":"Anahola Beach Park","kalapaki":"Kalapakī Beach","mahaulepu":"Māhāʻulepū Beach","wailua":"Wailua Beach","kekaha":"Kekaha Beach Park","pakala":"Pakala (Infinities)","shipwreck":"Shipwreck Beach (Keoneloa)","donkey":"Donkey Beach (Paliku)","baby_beach_poipu":"Baby Beach (Poʻipū)","lawai_beach":"Lāwaʻi Beach (Beach House)","hideaways":"Hideaways (Pali Ke Kua)","wainiha":"Wainiha Bay","kapaa_beach_park":"Kapaʻa Beach Park","waipouli":"Waipouli Beach","baby_beach_kapaa":"Baby Beach (Kapaʻa)","moloaa":"Moloaʻa Bay","hanamaulu":"Hanamāʻulu Beach Park"},"maui":{"kaanapali":"Kāʻanapali Beach","blackrock_puukekaa":"Puʻu Kekaʻa (Black Rock)","kahekili_airport":"Kahekili Beach Park (Airport Beach)","kapalua_bay":"Kapalua Bay","napili_bay":"Nāpili Bay","dt_fleming":"D.T. Fleming Beach Park","honokowai":"Honokōwai Beach Park","launiupoko":"Launiupoko Beach Park","olowalu":"Olowalu Beach","ukumehame":"Ukumehame Beach Park","honolua_bay":"Honolua Bay","slaughterhouse_mokuleia":"Mokuleʻia Beach (Slaughterhouse)","kamaole_i":"Kamaʻole Beach Park I","kamaole_ii":"Kamaʻole Beach Park II","kamaole_iii":"Kamaʻole Beach Park III","charley_young":"Charley Young Beach","keawakapu":"Keawakapu Beach","mokapu_ulua":"Mokapu & Ulua Beach","wailea":"Wailea Beach","polo":"Polo Beach","maluaka":"Maluaka Beach","makena_landing":"Mākena Landing","big_beach_makena":"Big Beach (Oneloa, Mākena State Park)","little_beach_puu_olai":"Little Beach (Puʻu ʻŌlaʻi)","kanaha":"Kanahā Beach Park","baldwin":"H.A. Baldwin Beach Park","baby_beach_paia":"Baby Beach (Pāʻia)","spreckelsville":"Spreckelsville Beach","sugar_cove":"Sugar Cove Beach","tavares":"Tavares Beach","kahului_harbor":"Kahului Harbor Beaches (Hoʻaloha / Kanahā Pond)","hookipa":"Hoʻokipa Beach Park","hana_bay":"Hāna Bay","hamoa":"Hāmoa Beach","koki":"Koki Beach","waianapanapa":"Waiʻānapanapa Black Sand Beach (Paʻiloa)","kaihalulu_red_sand":"Kaihalulu (Red Sand Beach)","hanakaoo":"Hanakaʻōʻō Beach Park (Canoe Beach)","wahikuli":"Wahikuli Wayside Park","kahana_pohaku":"Pōhaku Beach Park (S-Turns)","oneloa_ironwoods":"Oneloa Bay (Ironwoods)","kihei_cove_park":"Cove Park and Kalama Park","sugar_beach_kihei":"Sugar Beach (Kīhei)","palauea_white_rock":"Palauea Beach (White Rock)","ahihi_laperouse":"ʻĀhihi Kīnaʻu and La Pérouse Bay"},"oahu":{"waimea_bay":"Waimea Bay","ehukai_pipeline":"ʻEhukai Beach (Banzai Pipeline)","sunset_beach":"Sunset Beach","haleiwa_alii":"Haleʻiwa Aliʻi Beach Park","sharks_cove":"Sharks Cove (Pūpūkea)","laniakea":"Laniākea Beach","three_tables":"Three Tables","chuns_reef":"Chun's Reef","lanikai":"Lanikai Beach","kailua_beach_park":"Kailua Beach Park","kalama_beach":"Kalama Beach","waimanalo_bay":"Waimānalo Bay Beach Park","bellows":"Bellows Field Beach Park","kualoa":"Kualoa Regional Park","makapuu":"Makapuʻu Beach Park","waikiki":"Waikīkī Beach (Beach Center)","ala_moana":"Ala Moana Beach Park","kaimana":"Kaimana Beach (Sans Souci)","hanauma_bay":"Hanauma Bay","sandy_beach":"Sandy Beach","china_walls":"China Walls (Koko Kai)","ko_olina_lagoon":"Ko Olina Lagoons","pokai_bay":"Pōkaʻī Bay Beach Park","makaha":"Mākaha Beach","maili":"Māʻili Beach Park","nanakuli":"Nānākuli Beach Park","electric_beach":"Electric Beach (Kahe Point)","yokohama_bay":"Yokohama Bay (Keawaʻula)","duke_kahanamoku":"Duke Kahanamoku Beach","fort_derussy":"Fort DeRussy Beach","grays_beach":"Gray's Beach","kuhio_beach":"Kūhiō Beach","queens_surf":"Queen's Surf Beach","magic_island":"Magic Island Lagoon (Ala Moana)","diamond_head_beach":"Diamond Head Beach Park","waialae_kahala":"Waiʻalae Beach Park (Kāhala)","kuilima_cove":"Kuilima Cove (Turtle Bay)","haleiwa_beach_park":"Haleʻiwa Beach Park","pounders":"Pounders (Lāʻie)","white_plains":"White Plains Beach"},"hawaii":{"kahaluu":"Kahaluʻu Beach Park","magic_sands":"Laʻaloa Beach (Magic Sands / White Sands)","kua_bay":"Kua Bay (Maniniʻōwali)","makalawena":"Makalawena Beach","mahaiula":"Mahaiʻula Beach (Kekaha Kai State Park)","honaunau_two_step":"Hōnaunau Bay (Two Step)","kamakahonu":"Kamakahonu Beach (Kailua Pier / King Kam)","kekaha_kai":"Kekaha Kai State Park (Mahaiʻula to Makalawena)","hapuna":"Hāpuna Beach","kaunaoa":"Kaunaʻoa Beach (Mauna Kea)","spencer":"Samuel M. Spencer Beach Park","waialea":"Waialea Bay (Beach 69)","mauumae":"Mauʻumae Beach","kiholo":"Kīholo Bay","pololu":"Pololū Valley Beach","richardson":"Richardson Ocean Park","carlsmith":"Carlsmith Beach Park (Four Mile)","leleiwi":"Leleiwi Beach Park (Waiʻuli)","onekahakaha":"Onekahakaha Beach Park","honolii":"Honoliʻi Beach Park","pohoiki":"Pohoiki (Isaac Hale Beach Park)","kehena":"Kehena Beach","punaluu":"Punaluʻu Black Sand Beach","papakolea":"Papakōlea Green Sand Beach (Mahana Bay)","south_point":"Ka Lae (South Point)","kaalualu":"Kaʻalualu Bay","whittington":"Whittington Beach Park (Honuʻapo)","honuapo":"Honuʻapo Bay (Honuʻapo Estuary)","a_bay":"ʻAnaehoʻomalu Bay (A-Bay)","mauna_lani_makaiwa":"Makaiwa Bay (Mauna Lani)","kukio_kikaua":"Kīkaua Point Beach (Kūkiʻo)","puako":"Puakō","mahukona":"Māhukona","kealakekua_manini":"Kealakekua Bay (Manini Beach)","old_kona_airport":"Pawai Bay and Old Kona Airport Park","kohanaiki":"Kohanaiki Beach Park (Pine Trees)","hookena":"Hoʻokena Beach Park"}};
  var DOH_WORDS={
    brown:['State brown water advisory','Stay out of the water here today. The State says brown or murky water may carry more pollution than normal.'],
    bacteria:['State bacteria advisory','Stay out of the water here today. A State test found bacteria over the State limit.'],
    sewage:['State sewage spill advisory','Stay out of the water until the State lifts this advisory.']},
    DOH_WIDE='This covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.',
    DOH_URL='https://eha-cloud.doh.hawaii.gov/cwb/#!/landing';
  function dohRead(j,isl,now){
    var l=j&&(Array.isArray(j.adv)?j.island===isl&&j.adv:j.adv&&j.adv[isl]);
    return Array.isArray(l)&&now-Date.parse(j.at)<=108e5?l.filter(function(a){return DOH_WORDS[a.type]&&Array.isArray(a.beaches);}):null;
  }
  function dohFor(l,id){
    var seen={};
    l=l||[];
    return l.filter(function(a){return !a.wide&&a.beaches.indexOf(id)>=0;}).concat(l.filter(function(a){return a.wide;})).filter(function(a){return !seen[a.type]&&(seen[a.type]=1);});
  }
  function dohStop(l,stream){return l.filter(function(a){return !a.wide||a.type!=='brown'||stream;})[0]||null;}
  function dohDay(d,now,long){
    var o={timeZone:'Pacific/Honolulu',month:long?'long':'short',day:'numeric'};
    if(d.slice(0,4)!==new Date(now-36e6).toISOString().slice(0,4))o.year='numeric';
    return new Date(d+'T12:00:00-10:00').toLocaleDateString('en-US',o);
  }
  function dohSays(a,now){
    return [a.wide&&a.type==='brown'?DOH_WIDE:DOH_WORDS[a.type][1]].concat(a.posted?'Posted '+dohDay(a.posted,now)+(a.place?' for '+a.place:'')+'.':[]);
  }
  function dohLine(a,now){
    var day=new Date(now-36e6).toISOString().slice(0,10),on=dohDay(day,0,1),at=(a.place?' for '+a.place:'')+(a.wide?' for the whole island':'');
    return DOH_WORDS[a.type][0]+(!a.posted?at+', open on '+on:a.posted===day?', posted on '+on+at:', posted '+dohDay(a.posted,now,1)+at+' and still open on '+on);
  }
  function waterNow(d,now,live){
    var l=dohRead(d,d&&d.island,now),k=d&&d.island,at=l&&new Date(Date.parse(d.at)),tz='Pacific/Honolulu',h='';
    if(!l)return '';
    function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
    function list(a){return a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
    function beaches(ids){return list(ids.filter(function(i){return NAMES[k][i];}).map(function(i){return '<a href="'+ISLE[k][1]+i+'">'+esc(NAMES[k][i])+'</a>';}));}
    function posted(a){return a.posted?', posted '+dohDay(a.posted,now,1):'';}
    function box(red,s){return '<div class="cn-alert'+(red?'':' cn-wait')+'">'+s+'</div>';}
    var all=l.concat((d.more||[]).filter(function(a){return DOH_WORDS[a.type];}).map(function(a){return {type:a.type,place:a.place,posted:a.posted,beaches:[]};})),
      when=at.toLocaleTimeString('en-US',{timeZone:tz,hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ')+' on '+at.toLocaleDateString('en-US',{timeZone:tz,weekday:'long',month:'long',day:'numeric',year:'numeric'})+', Hawaiʻi time';
    ['brown','sewage','bacteria'].forEach(function(t){
      var w=DOH_WORDS[t],what=w[0],here=all.filter(function(a){return a.type===t;}),wide=here.filter(function(a){return a.wide;})[0],
        at=here.filter(function(a){return !a.wide;}).sort(function(p,q){return (p.posted||'')<(q.posted||'')?1:-1;}),n=at.length,why=w[1].replace('here today','there');
      if(wide)h+=box(t!=='brown','<b>'+what+' for the whole island'+posted(wide)+'.</b> '+(t==='brown'?DOH_WIDE.replace('This covers the whole island. ',''):why));
      if(n===1)h+=box(true,'<b>'+what+' at '+esc(at[0].place||'one place')+posted(at[0])+'.</b> '+why+(at[0].beaches.length?' On our map: '+beaches(at[0].beaches)+'.':''));
      if(n>1)h+=box(true,'<b>'+what.replace(/y$/,'ies')+' at '+n+' places.</b> '+why+'<ul style="margin:7px 0 0;padding-left:19px">'
        +at.map(function(a){return '<li><b>'+esc(a.place||'Place not named')+'</b>'+posted(a)+(a.beaches.length?'. On our map: '+beaches(a.beaches):'')+'</li>';}).join('')+'</ul>');
    });
    var brown=all.some(function(a){return a.type==='brown';}),high={};
    if(live)Object.keys(d.rivers||{}).forEach(function(i){var r=d.rivers[i];if(r.high)(high[r.name]=high[r.name]||[]).push(i);});
    return '<h2>State water advisories open on '+esc(ISLE[k][0])+'</h2><p class="cn-p"'+(h?'':' data-nosnippet')+'>'+(h?'From the list of the State Department of Health, read at '+when+'.':'No water advisory was open on '+esc(ISLE[k][0])+' when we read the list of the State Department of Health, at '+when+'.')+'</p>'+h
      +(h&&!brown?'<p class="cn-p" data-nosnippet>No brown water advisory was open there when this was read.</p>':'')
      +Object.keys(high).map(function(r){return box(false,'<b>River gauge running high: '+esc(r)+'.</b> That is above the daily average on 95 of 100 days (USGS), so runoff is likely near the river mouth. Beaches it can reach: '+beaches(high[r])+'.');}).join('')
      +'<p class="cn-p">With or without an advisory, stay out of water that looks brown or murky, and away from stream mouths after heavy rain. An advisory stays open until the State closes it. The list itself is at the <a href="'+DOH_URL+'" rel="noopener">Hawaiʻi Department of Health</a>.</p>';
  }
  var box=document.getElementById('water-now'),m=/(?:brown-water-advisory|beach-closures)-(kauai|maui|oahu|big-island)/.exec(location.pathname),D=null;
  if(!box||!m||!window.fetch)return;
  function draw(){var h=D&&waterNow(D,Date.now(),true);if(h&&box.innerHTML!==h)box.innerHTML=h;}
  function ask(){
    var k=m[1]==='big-island'?'hawaii':m[1];
    fetch('/api/water?island='+k).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){if(j&&j.island===k){D=j;draw();}});
  }
  ask();
  setInterval(function(){if(!document.hidden)ask();},9e5);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&(!D||Date.now()-Date.parse(D.at)>18e5))ask();});
})();
