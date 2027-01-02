/* store-notices.js: written by scripts/sync_nws_copies.py from OS_NOTICES in dashboard.html. Do not edit here. */
window.OS_NOTICES = (function(){
/* NWS SURF MATCH start: copy of scripts/nws_surf.inc.js */
  // NWS SURF MATCH. The one rule for "does a National Weather Service alert cover this beach right
  // now". index.html carries this block word for word between the NWS SURF MATCH markers, and
  // tests/nws/run.mjs fails if the two differ. Change it here first.
  //
  // High Surf Advisories and Warnings go by shore. A beach is covered when the alert lists its NWS
  // forecast zone AND the alert text does not clearly say that only other shores of that island are
  // meant. Anything unclear counts as covered. The number of feet in the bulletin is never read.
  //
  // Tsunami, hurricane and tropical storm alerts go by island. A tsunami wraps around an island, and
  // the wind and surf of a storm reach every side of it, so an alert for any part of an island covers
  // all of its beaches. The two storm watches say that a storm is possible within about 48 hours.
  // They close no beach, so nwsFind, nwsSoon and nwsNext pass over them: nwsWatch finds them, and
  // while one is out nothing on the island reads green.
  //
  // How strong each alert is. The strongest one at a beach is the one its card names.
  var NWS_RANK={'Tsunami Warning':7,'Hurricane Warning':6,'Tsunami Advisory':5,'Tropical Storm Warning':4,'Tsunami Watch':3,'High Surf Warning':2,'High Surf Advisory':1,'Hurricane Watch':-1,'Tropical Storm Watch':-2};
  function nwsRank(a){return NWS_RANK[a.ev]||0;}
  // What the ones that go by island mean and what to do, after the Weather Service's own definitions of
  // them (weather.gov/safety/tsunami-alerts, nhc.noaa.gov/aboutgloss.shtml) and what Hawaii's counties
  // ask of people under one. Every surface takes its words from here. High Surf has none: what it says
  // depends on the beach. call: the line at the top of a card. why and act: a sentence each.
  var NWS_WORDS={
    'Tsunami Warning':{call:'Leave the shore now',why:'Dangerous flooding of the coast and powerful currents are possible for several hours, and the first wave may not be the largest.',act:'Move to high ground or inland, out of the tsunami evacuation zone, and stay there until officials say you can go back.'},
    'Tsunami Advisory':{call:'Stay off the beach and out of the water',why:'Strong currents and waves that are dangerous to anyone in or near the water are expected for several hours.',act:'Keep away from beaches, harbors and stream mouths until officials say you can go back.'},
    'Tsunami Watch':{call:'Be ready to leave the shore',why:'A tsunami is possible. The watch can still become a warning or an advisory, or be called off.',act:'Stay out of the water, follow the news and know your way to high ground.'},
    'Hurricane Warning':{call:'Stay away from the shore',why:'Hurricane winds of 74 mph or more are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Tropical Storm Warning':{call:'Stay away from the shore',why:'Tropical storm winds of 39 to 73 mph are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Hurricane Watch':{call:'Use caution today',why:'Hurricane winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'},
    'Tropical Storm Watch':{call:'Use caution today',why:'Tropical storm winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'}
  };
  // nwsRead(json): the api.weather.gov active alerts answer in, a list of the alerts above out.
  // null means the answer could not be read, which is not the same as [] (no alert).
  // A tsunami or a storm alert counts from the moment it is in the list: its onset can be the hour the
  // first wave or the wind is due. It runs until the Weather Service takes it back, so without ends it
  // has no end here (end false). expires is only the end of the bulletin and is never shown as one. to
  // is then how long it counts when no newer answer comes in: a day, or two for a storm.
  function nwsRead(j){
    if(!j||!Array.isArray(j.features))return null;
    var out=[],i,p,a,z,big;
    for(i=0;i<j.features.length;i++){
      p=j.features[i]&&j.features[i].properties;
      if(!p||typeof p.event!=='string')return null;
      if(!NWS_RANK.hasOwnProperty(p.event)||(p.status&&p.status!=='Actual')||p.messageType==='Cancel')continue;
      big=NWS_WORDS.hasOwnProperty(p.event);
      a=big?0:Date.parse(p.onset||p.effective||'');z=Date.parse(p.ends||(!big&&p.expires)||'');
      out.push({ev:p.event,warn:/Warning/.test(p.event),zones:(p.geocode&&Array.isArray(p.geocode.UGC))?p.geocode.UGC:[],
        from:isFinite(a)?a:0,to:isFinite(z)?z:Date.now()+(big&&!/^Tsunami/.test(p.event)?1728e5:864e5),end:isFinite(z),tx:big?'':nwsWhere(p.description)});
    }
    return out;
  }
  // The land zones of each island (api.weather.gov/zones?area=HI, and the numbers of its older map) and
  // its county. An alert whose codes are none of Hawaii's, or that has none, counts for every island.
  var NWS_ZI={kauai:/^HI(Z0(0[2-4]|29|3[01])|C007)$/,oahu:/^HI(Z0(0[5-9]|1[01]|3[2-6])|C003)$/,maui:/^HI(Z0(1[7-9]|2[0-2]|4[5-9]|50)|C009)$/,hawaii:/^HI(Z0(2[3-8]|5[1-4])|C001)$/};
  function nwsOnIsland(a,isl){
    var own=NWS_ZI[isl],l=a.zones.filter(function(z){return /^HI(Z0|C00)\d/.test(z);});
    return !own||!l.length||l.some(function(z){return own.test(z);});
  }
  // The WHERE part of the bulletin when it has one, else all of it, in plain capitals.
  function nwsWhere(d){
    var t=String(d||'').toUpperCase().replace(/[\u02BB\u2018\u2019'`]/g,'').replace(/\u0100/g,'A').replace(/\u014C/g,'O').replace(/\u016A/g,'U').replace(/\u012A/g,'I').replace(/-/g,' ').replace(/\s+/g,' ');
    var m=/\* ?WHERE ?\.*(.*?)(?=\* ?[A-Z]|$)/.exec(t);
    return (m&&m[1].trim())||t;
  }
  var NWS_ISL={kauai:/\bKAUAI\b/,oahu:/\bOAHU\b/,maui:/\bMAUI\b/,hawaii:/\bBIG ISLAND\b|\bHAWAII ISLAND\b|\bISLAND OF HAWAII\b/};
  var NWS_ANY=/\b(KAUAI|OAHU|MAUI|BIG ISLAND|HAWAII ISLAND|ISLAND OF HAWAII|MOLOKAI|LANAI|NIIHAU|KAHOOLAWE)\b/,NWS_ALL=/\bALL (OF )?(THE )?(MAIN )?(HAWAIIAN )?ISLANDS?\b/;
  var NWS_DEG={NORTH:0,NORTHEAST:45,EAST:90,SOUTHEAST:135,SOUTH:180,SOUTHWEST:225,WEST:270,NORTHWEST:315};
  // The compass directions the text gives for one island. A phrase owns the islands that follow it,
  // up to the next phrase or the end of its sentence, so shores of one island never pass to another.
  // null means unclear, and unclear counts as covered: no phrase for this island, the island also
  // named outside a phrase, only part of it named ("north facing shores of windward Oahu"), or a
  // facing left over that no phrase owns.
  function nwsDirs(tx,isl){
    var D='(?:NORTH|SOUTH)(?: ?(?:EAST|WEST))?|EAST|WEST',me=NWS_ISL[isl];
    var part=new RegExp('\\b(?:'+D+'|WINDWARD|LEEWARD|PORTIONS OF|PARTS OF) (?:THE )?'+(isl==='hawaii'?'BIG':isl.toUpperCase()));
    var re=new RegExp('\\b((?:'+D+')(?: FACING)?(?:(?:,? AND|,? OR|,| ?/)+ ?(?:'+D+')(?: FACING)?)*) (?:SHORES?|BEACHES|COASTS?)(?: AND REEFS)? OF ','g');
    var m,c=[],i,s,rest='',at=0,dirs=[];
    if(!me)return null;
    while((m=re.exec(tx)))c.push({d:m[1],a:m.index,b:re.lastIndex});
    for(i=0;i<c.length;i++){
      s=tx.slice(c[i].b,i+1<c.length?c[i+1].a:tx.length).split('.')[0];
      rest+=tx.slice(at,c[i].a)+' ';at=c[i].b+s.length;
      if(part.test(s))return null;
      if(me.test(s)||NWS_ALL.test(s))c[i].d.replace(/(NORTH|SOUTH) (EAST|WEST)/g,'$1$2').split(/[^A-Z]+/).forEach(function(w){if(NWS_DEG[w]!=null)dirs.push(NWS_DEG[w]);});
    }
    rest+=tx.slice(at);
    return dirs.length&&!me.test(rest)&&!/ FACING /.test(rest)?dirs:null;
  }
  // b: {zone, facing, isl}. a: one alert from nwsRead. The time window is checked apart.
  function nwsCovers(a,b){
    if(NWS_WORDS[a.ev])return nwsOnIsland(a,b.isl);
    if(a.zones.length&&b.zone){if(a.zones.indexOf(b.zone)<0)return false;}
    else if(NWS_ANY.test(a.tx)&&!NWS_ISL[b.isl].test(a.tx)&&!NWS_ALL.test(a.tx))return false;
    var d=nwsDirs(a.tx,b.isl);
    if(!d||typeof b.facing!=='number'||!isFinite(b.facing))return true;
    return d.some(function(x){return Math.abs(((b.facing-x)%360+540)%360-180)<=90;});
  }
  // The alert covering beach b at any moment from t0 to t1 (one moment when t1 is left out).
  // The strongest one wins, then the one that ends last.
  function nwsFind(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||t1<a.from||t0>=a.to||!nwsCovers(a,b))return;
      if(!hit||nwsRank(a)>nwsRank(hit)||(a.ev===hit.ev&&a.to>hit.to))hit=a;
    });
    return hit;
  }
  // The storm watch that is out for the island of b at any moment from t0 to t1, a Hurricane Watch first.
  function nwsWatch(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0&&t1>=a.from&&t0<a.to&&nwsCovers(a,b)&&(!hit||nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  // The first alert for beach b that starts after t0 and by t1.
  function nwsSoon(list,b,t0,t1){
    var hit=null;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||a.from<=t0||a.from>t1||!nwsCovers(a,b))return;
      if(!hit||a.from<hit.from||(a.from===hit.from&&nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  // The alert that goes on at beach b when alert a ends. A Warning is often followed by an Advisory, and an Advisory
  // by a Warning, so the end of one is not the end of the high surf. Up to an hour between the two counts as no gap.
  function nwsNext(list,a,b){
    var hit=null;
    if(a&&a.end)(list||[]).forEach(function(x){
      if(nwsRank(x)>0&&x.from<=a.to+36e5&&x.to>a.to&&(!hit||x.to>hit.to)&&nwsCovers(x,b))hit=x;
    });
    return hit;
  }
/* NWS SURF MATCH end */
/* NWS FLOOD MATCH start: copy of scripts/nws_flood.inc.js */
  // NWS FLOOD MATCH. Which flood alert of the National Weather Service speaks of a place: a trail, an activity or a beach.
  // index.html carries this block word for word between the NWS FLOOD MATCH markers, under the surf matcher, whose
  // nwsOnIsland() it needs, and tests/nws/flood.mjs fails if the two differ. Change it here first.
  //
  // Floods stand apart from NWS_RANK, where every alert is about the shore and closes a beach. The Weather Service draws the
  // land under a warning or an advisory on the map, often a few valleys for two or three hours. A watch has no such area: it
  // goes out by forecast zones, hours before the rain, and counts here for the whole island.
  //
  // rank: the highest one at a place is the one its card names. Below 0 a flood is only possible. The words are after the Weather
  // Service's definitions (weather.gov/safety/flood-watch-warning) and what State Parks tells hikers
  // (dlnr.hawaii.gov/dsp/health-safety). call: the first line. why and act: what it means and what to do.
  var NWS_FLOOD={
    'Flash Flood Warning':{rank:3,call:'Keep away from streams',why:'A flash flood is happening or about to happen. A stream can rise within minutes, even where it is not raining.',act:'If you are near a stream or in a valley, move to higher ground now. Do not walk or drive through moving water.'},
    'Flood Warning':{rank:2,call:'Keep away from streams and low ground',why:'Flooding is happening or about to happen.',act:'Stay on high ground, and do not walk or drive through moving water.'},
    'Flood Advisory':{rank:1,call:'Keep out of streams',why:'Minor flooding is expected. Streams can rise, and water can stand on roads and low ground.',act:'Do not cross a stream that is fast, brown or above your knees. Wait until it goes down.'},
    'Flood Watch':{rank:-1,call:'Be ready for streams to rise',why:'Heavy rain could cause flooding. A stream can rise within minutes, even where it is not raining.',act:'Stay clear of streams when it rains, and turn back when the water rises or turns brown.'}
  };
  NWS_FLOOD['Flash Flood Watch']=NWS_FLOOD['Flood Watch'];   // its older name, still sent now and then
  function nwsFloodRank(a){return NWS_FLOOD[a.ev].rank;}
  // Why it matters at this place. near: it lies in the area on the map. wet: a stream crosses the trail, runs by the place or
  // reaches the sea at the beach (stream on the record, checked by scripts/test_stream_places.py).
  var NWS_FLOOD_AT={
    trail:{near:'This trail is in the area it covers, or close to it.',wet:'A stream crosses this trail or runs by it.'},
    place:{near:'This place is in the area it covers, or close to it.',wet:'A stream or a river runs by this place.'},
    beach:{near:'This beach is in the area it covers, or close to it.',wet:'A stream reaches the sea here and can carry mud, debris and bacteria into the water.'}
  };
  // The sentences of the notice at one place, after the one that names the alert and its time. kind: trail, place or beach.
  function nwsFloodSays(a,kind,wet){
    var w=NWS_FLOOD[a.ev],at=NWS_FLOOD_AT[kind];
    return [].concat(a.area.length?at.near:[],wet?at.wet:[],w.why,kind==='beach'&&w.rank<0?[]:w.act);
  }
  // nwsFloods(json): the answer nwsRead takes in, its flood alerts out, as a list of their own. null when it cannot be read.
  // Without ends a flood alert runs until the Weather Service takes it back (end false). to is then how long it counts when no
  // newer answer comes in: a day.
  function nwsFloods(j){
    if(!j||!Array.isArray(j.features))return null;
    var out=[],i,p,a,z;
    for(i=0;i<j.features.length;i++){
      p=j.features[i]&&j.features[i].properties;
      if(!p||typeof p.event!=='string')return null;
      if(!NWS_FLOOD.hasOwnProperty(p.event)||(p.status&&p.status!=='Actual')||p.messageType==='Cancel')continue;
      a=Date.parse(p.onset||p.effective||'');z=Date.parse(p.ends||'');
      out.push({ev:p.event,zones:(p.geocode&&Array.isArray(p.geocode.UGC))?p.geocode.UGC:[],area:nwsRings(j.features[i].geometry),
        from:isFinite(a)?a:0,to:isFinite(z)?z:Date.now()+864e5,end:isFinite(z)});
    }
    return out;
  }
  // The same list as it was kept on the phone (os_nws_v1), without what has ended or cannot be read.
  function nwsKept(l){return (Array.isArray(l)?l:[]).filter(function(a){return a&&NWS_FLOOD.hasOwnProperty(a.ev)&&Array.isArray(a.zones)&&Array.isArray(a.area)&&a.to>Date.now();});}
  // The outer lines of a drawn area, each a list of [longitude, latitude]. With a part that cannot be read there is none, and the
  // alert goes by island.
  function nwsRings(g){
    var l=g&&Array.isArray(g.coordinates)?g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]:[];
    l=l.map(function(x){return x&&x[0];});
    return l.every(function(r){
      return Array.isArray(r)&&r.length>3&&r.every(function(c){return Array.isArray(c)&&typeof c[0]==='number'&&typeof c[1]==='number';});
    })?l:[];
  }
  // Each island as circles, [latitude, longitude, km]. The county code of a warning on Molokaʻi or Lānaʻi is Maui's, so the area
  // on the map has to reach the island itself.
  var NWS_LAND={kauai:[[22.06,-159.53,27]],oahu:[[21.48,-157.96,40]],maui:[[20.9,-156.6,16],[20.76,-156.24,28]],hawaii:[[19.6,-155.5,85]]};
  // Does alert a speak of place p, {isl, lat, lon, km, wet}? One with an area does when p lies in it or within km of its edge, because
  // a stream brings the rain of the whole valley. One without goes by island. wet: a stream is there. A watch only says that a
  // flood is possible, so it counts nowhere else. Without lat and lon p is the whole island.
  function nwsFloodAt(a,p){
    if(!nwsOnIsland(a,p.isl)||(nwsFloodRank(a)<0&&!p.wet))return false;
    if(!a.area.length)return true;
    if(typeof p.lat!=='number'||typeof p.lon!=='number')return NWS_LAND[p.isl].some(function(c){return nwsFloodAt(a,{isl:p.isl,lat:c[0],lon:c[1],km:c[2],wet:1});});
    var kx=111.32*Math.cos(p.lat*Math.PI/180),ky=110.57;
    return a.area.some(function(r){
      var inside=false,near=1/0,i,j,x,y,u,v,dx,dy,t;
      for(i=0,j=r.length-1;i<r.length;j=i++){
        x=(r[j][0]-p.lon)*kx;y=(r[j][1]-p.lat)*ky;u=(r[i][0]-p.lon)*kx;v=(r[i][1]-p.lat)*ky;dx=u-x;dy=v-y;
        if((y>0)!==(v>0)&&x-y*dx/dy>0)inside=!inside;
        t=dx*dx+dy*dy;t=t?Math.max(0,Math.min(1,-(x*dx+y*dy)/t)):0;
        near=Math.min(near,Math.sqrt(Math.pow(x+t*dx,2)+Math.pow(y+t*dy,2)));
      }
      return inside||near<=(p.km||0);
    });
  }
  // The flood alert at place p at any moment from t0 to t1 (one moment when t1 is left out): the highest rank, then the one
  // that ends last.
  function nwsFlood(list,p,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      var d=hit&&nwsFloodRank(a)-nwsFloodRank(hit);
      if(t1>=a.from&&t0<a.to&&nwsFloodAt(a,p)&&(!hit||d>0||(d===0&&a.to>hit.to)))hit=a;
    });
    return hit;
  }
/* NWS FLOOD MATCH end */
  /* the forecast zones of each island's beaches, written by scripts/build_dashboard_places.mjs */
  var ZONES = {"kauai":["03","29","30","31"],"oahu":["06","07","09","32","33","34","35"],"maui":["17","18","45","46","47","48","49"],"hawaii":["23","26","52","53","54"]};
  var SITE = /(^|\.)oceansafety\.app$|\.netlify\.app$/.test(location.hostname) ? '' : 'https://ocean-safety.netlify.app';
  var MAX_AGE = 45*60*1000, WATER_MAX_AGE = 3*60*60*1000, EVERY = 5*60*1000;
  var list = null, floods = [], at = 0, asked = 0, failed = false, busy = null, retry = 0, wet = null, heard = [];
  function tell(){ heard.forEach(function(f){ f(); }); }
  /* said: hand on what an error says as well */
  function get(path, said){
    var c = new AbortController(), t = setTimeout(function(){ c.abort(); }, 8000);
    return fetch(SITE+path, { signal:c.signal, cache:'no-store' }).then(function(r){ return r.ok || said ? r.json() : null; }).catch(function(){ return null; }).then(function(j){ clearTimeout(t); return j; });
  }
  function load(force){
    if(busy || (!force && !failed && Date.now()-asked < EVERY)) return;
    asked = Date.now(); clearTimeout(retry);
    busy = get('/api/wx?k=alerts', true).then(function(j){
      /* while the Weather Service does not answer, the error of our server holds the newest list it has read as last: the alerts on
         it are named, and the check still counts as failed */
      var d = j && j.last || j, l = nwsRead(d), a = d ? Math.min(Date.now(), Date.parse(d.at)||0) : 0, age = Date.now()-a;
      busy = null; failed = !(l && a && d === j && age <= MAX_AGE);
      if(failed) retry = setTimeout(load, 60*1000);
      /* alerts already known stay up until their own end, and an answer older than the one we hold tells us nothing new */
      if(l && a && a >= at && (!failed || d !== j)){
        list = l; floods = nwsFloods(d) || []; at = a;
        if(failed) list.concat(floods).forEach(function(x){ if(!x.end) x.to -= age; });   /* one without an end of its own counts from that reading */
      }
      tell();
    });
  }
  function loadWater(){ get('/api/water?island=kauai').then(function(j){ if(j && j.island === 'kauai' && isFinite(Date.parse(j.at))){ wet = j; tell(); } }); }
  /* ok: a good answer. wait: the first one is on its way. down: we could not look */
  function state(){ return list && !failed && Date.now()-at <= MAX_AGE ? 'ok' : failed || (list && !busy) ? 'down' : 'wait'; }
  function find(b, t0, t1){ return nwsFind(list, b, t0 == null ? Date.now() : t0, t1); }
  /* for several beaches or zones: { a:the alert, b:where it was found }. One in force comes before one that
     starts by t1, the stronger before the weaker, and of two still to come the earlier one. No t1 means now only.
     A storm watch is not among them: out() has it */
  function first(places, t1){
    var now = Date.now(), hit = null;
    places.forEach(function(b){ (list||[]).forEach(function(a){
      if(nwsRank(a) < 0 || a.to <= now || a.from > (t1||now) || !nwsCovers(a, b)) return;
      var on = a.from <= now, was = hit && hit.a.from <= now;
      if(!hit || (on && !was) || (on === was && (on ? nwsRank(a) > nwsRank(hit.a) || (a.ev === hit.a.ev && a.to > hit.a.to) : a.from < hit.a.from))) hit = { a:a, b:b };
    }); });
    return hit;
  }
  function island(slug, t1){ return first((ZONES[slug]||[]).map(function(z){ return { zone:'HIZ0'+z, isl:slug }; }), t1); }
  /* the tsunami and storm alerts for a whole island, now or at any moment from t0 to t1, the strongest first. halt: nobody is
     sent anywhere under it. The others are storm watches, and nothing reads green under one. Beside an alert that halts the
     day only a Hurricane Watch still says more, and only beside a Tropical Storm Warning */
  function out(slug, t0, t1){
    var q = { isl:slug }, t = t0 == null ? Date.now() : t0, a = nwsFind((list||[]).filter(function(x){ return NWS_WORDS[x.ev]; }), q, t, t1), w = nwsWatch(list, q, t, t1);
    if(a && w && !(w.ev === 'Hurricane Watch' && /^Tropical/.test(a.ev))) w = null;
    return (a ? [Object.assign({ halt:true }, a)] : []).concat(w || []);
  }
  /* Flood alerts speak of streams and low ground, and most cover a few valleys for some hours, so one is looked up at a place,
     { isl, lat, lon, km, wet } as scripts/nws_flood.inc.js has it. Without lat and lon that is the whole island */
  function flood(p, t0, t1){ return nwsFlood(floods, p, t0 == null ? Date.now() : t0, t1); }
  /* the ones out for an island now, or with t1 also those that start by then: the strongest first, each as { a, all }. Two of a kind
     for the same hours, in different valleys, are one */
  function floodsOn(slug, t1){
    var now = Date.now(), by = {}, out = [];
    floods.forEach(function(a){
      if(a.to <= now || a.from > (t1||now) || !nwsFloodAt(a, { isl:slug, wet:1 })) return;
      var k = say(a); if(by[k]) by[k].all.push(a); else out.push(by[k] = { a:a, all:[a] });
    });
    return out.sort(function(x, y){ return nwsFloodRank(y.a)-nwsFloodRank(x.a) || x.a.from-y.a.from || y.a.to-x.a.to; });
  }
  /* what a tsunami, a storm or a flood alert asks of people, and where to look next */
  function todo(a){
    var w = NWS_WORDS[a.ev] || NWS_FLOOD[a.ev], u = /^Tsunami/.test(a.ev) ? ['Map of the evacuation zones: ', 'tsunami.coast.noaa.gov'] : ['The latest from the Weather Service: ', 'www.weather.gov/hfo'];
    return { call:w.call, text:w.why+' '+w.act, more:u[0]+'<a href="https://'+u[1]+'/" target="_blank" rel="noopener" style="color:inherit">'+u[1].replace('www.','')+'</a>.' };
  }
  /* as in the guide (nwsWhen, nwsSay): midnight in Hawaii reads 11:59 PM of the day before when an alert ends then and 12:01 AM when
     one starts, because "Mon, 12 AM" is taken for either night, and two alerts of one kind in a row read as one */
  function when(t, end){
    var o = { timeZone:'Pacific/Honolulu' }, d = new Date(t%864e5 === 36e6 ? t+(end ? -6e4 : 6e4) : t);
    return d.toLocaleDateString('en-US', Object.assign({ weekday:'short', month:'short', day:'numeric' }, o)).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US', Object.assign({ hour:'numeric', minute:'2-digit' }, o)).replace(':00','').replace(/\s/g,' ');
  }
  function say(a, b){
    var n = NWS_FLOOD[a.ev] ? null : nwsNext(list, a, b), on = a.from <= Date.now(); if(n && n.ev === a.ev){ a = Object.assign({}, a, { to:n.to, end:n.end }); n = null; }
    var end = a.end ? when(a.to, 1) : '';
    return 'A National Weather Service '+a.ev+(on ? ' is in effect'+(end ? ' until '+end : '') : ' starts '+when(a.from)+(end ? ' and runs until '+end : ''))+(n ? ', then a '+n.ev+(n.end ? ' until '+when(n.to, 1) : '') : '')+'.';
  }
  function why(a, reef){ return NWS_WORDS[a.ev] ? NWS_WORDS[a.ev].why+' '+NWS_WORDS[a.ev].act : reef ? 'The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.' : a.warn ? 'Expect very strong breaking waves and powerful currents.' : 'Strong breaking waves and strong currents make swimming dangerous.'; }
  function unchecked(){ return (at ? 'Last checked '+when(at)+'. ' : '')+'Look at <a href="https://www.weather.gov/hfo/" target="_blank" rel="noopener" style="color:inherit">weather.gov/hfo</a> before you send anyone in.'; }
  /* the State's answer for one Kauaʻi beach. An island wide brown water advisory counts where a stream reaches the beach */
  function water(){ return wet && Date.now()-Date.parse(wet.at) <= WATER_MAX_AGE ? wet : null; }
  function advisory(id, stream){ var w = water(); return (w && w.adv || []).filter(function(a){ return a.wide ? a.type !== 'brown' || stream : a.beaches.indexOf(id) >= 0; })[0] || null; }
  function riverHigh(id){ var w = water(), r = w && w.rivers && w.rivers[id]; return !!(r && r.high); }
  return { load:load, loadWater:loadWater, on:function(f){ heard.push(f); }, state:state, find:find, rank:nwsRank, wide:function(a){ return !!NWS_WORDS[a.ev]; }, first:first, island:island, out:out, flood:flood, floodsOn:floodsOn, isFlood:function(a){ return !!NWS_FLOOD[a.ev]; }, floodRank:nwsFloodRank, floodIn:function(a, lat, lon){ return nwsFloodAt(a, { isl:'kauai', lat:lat, lon:lon, km:0, wet:1 }); }, floodSays:function(a, kind, wet){ return nwsFloodSays(a, kind, wet).join(' '); }, todo:todo, say:say, why:why, unchecked:unchecked, advisory:advisory, riverHigh:riverHigh };
})();
