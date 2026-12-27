// Written by scripts/sync_nws_copies.py from scripts/nws_surf.inc.js. Do not edit here.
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
export { NWS_WORDS, nwsRank, nwsRead, nwsDirs, nwsCovers, nwsFind, nwsWatch, nwsSoon, nwsNext };
