// Written by scripts/sync_nws_copies.py from scripts/nws_surf.inc.js. Do not edit here.
  // NWS SURF MATCH. The one rule for "does a National Weather Service High Surf Advisory or
  // Warning cover this beach right now". index.html carries this block word for word between the
  // NWS SURF MATCH markers, and tests/nws/run.mjs fails if the two differ. Change it here first.
  //
  // A beach is covered when the alert lists its NWS forecast zone AND the alert text does not
  // clearly say that only other shores of that island are meant. Anything unclear counts as
  // covered. The number of feet in the bulletin is never read.
  //
  // nwsRead(json): the api.weather.gov active alerts answer in, a list of surf alerts out.
  // null means the answer could not be read, which is not the same as [] (no surf alert).
  function nwsRead(j){
    if(!j||!Array.isArray(j.features))return null;
    var out=[],i,p,a,z;
    for(i=0;i<j.features.length;i++){
      p=j.features[i]&&j.features[i].properties;
      if(!p||typeof p.event!=='string')return null;
      if(!/^High Surf (Advisory|Warning)$/.test(p.event)||(p.status&&p.status!=='Actual')||p.messageType==='Cancel')continue;
      a=Date.parse(p.onset||p.effective||'');z=Date.parse(p.ends||p.expires||'');
      out.push({ev:p.event,warn:/Warning/.test(p.event),zones:(p.geocode&&Array.isArray(p.geocode.UGC))?p.geocode.UGC:[],
        from:isFinite(a)?a:0,to:isFinite(z)?z:Date.now()+864e5,end:isFinite(z),tx:nwsWhere(p.description)});
    }
    return out;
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
    if(a.zones.length&&b.zone){if(a.zones.indexOf(b.zone)<0)return false;}
    else if(NWS_ANY.test(a.tx)&&!NWS_ISL[b.isl].test(a.tx)&&!NWS_ALL.test(a.tx))return false;
    var d=nwsDirs(a.tx,b.isl);
    if(!d||typeof b.facing!=='number'||!isFinite(b.facing))return true;
    return d.some(function(x){return Math.abs(((b.facing-x)%360+540)%360-180)<=90;});
  }
  // The alert covering beach b at any moment from t0 to t1 (one moment when t1 is left out).
  // A Warning wins over an Advisory, then the one that ends last.
  function nwsFind(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(t1<a.from||t0>=a.to||!nwsCovers(a,b))return;
      if(!hit||(a.warn&&!hit.warn)||(a.warn===hit.warn&&a.to>hit.to))hit=a;
    });
    return hit;
  }
  // The first alert for beach b that starts after t0 and by t1.
  function nwsSoon(list,b,t0,t1){
    var hit=null;
    (list||[]).forEach(function(a){
      if(a.from<=t0||a.from>t1||!nwsCovers(a,b))return;
      if(!hit||a.from<hit.from||(a.from===hit.from&&a.warn&&!hit.warn))hit=a;
    });
    return hit;
  }
  // The alert that goes on at beach b when alert a ends. A Warning is often followed by an Advisory, and an Advisory
  // by a Warning, so the end of one is not the end of the high surf. Up to an hour between the two counts as no gap.
  function nwsNext(list,a,b){
    var hit=null;
    if(a&&a.end)(list||[]).forEach(function(x){
      if(x.from<=a.to+36e5&&x.to>a.to&&(!hit||x.to>hit.to)&&nwsCovers(x,b))hit=x;
    });
    return hit;
  }
export { nwsRead, nwsDirs, nwsCovers, nwsFind, nwsSoon, nwsNext };
