  // NWS: an active High Surf Advisory or High Surf Warning that covers this beach's shore shows
  // the high surf warning whatever the number says. One request for all of Hawaii, straight to the
  // National Weather Service, carrying nothing about the beach or the visitor. A beach is matched
  // by its NWS forecast zone (scripts/data/embed-zones.json) and by the shores the alert text
  // names, since one zone can hold several shores. Unclear means warn. A lookup that fails
  // returns null, and the card then says it could not check. It never reads as calm.
  var NW={kauai:['KAUAI'],oahu:['OAHU'],maui:['MAUI'],hawaii:['BIG ISLAND','HAWAII ISLAND','ISLAND OF HAWAII']}[ik]||[];
  var DG={NORTH:0,EAST:90,SOUTH:180,WEST:270},IZ=[];
  Object.keys(DATA[ik]||{}).forEach(function(k){var z=DATA[ik][k][8];if(z&&IZ.indexOf(z)<0)IZ.push(z);});
  function nwsGet(){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},7000);}catch(e){}
    return fetch('https://api.weather.gov/alerts/active?area=HI',o).then(function(r){return r.ok?r.json():null}).then(function(j){
      clearTimeout(t);if(!j||!Array.isArray(j.features))return null;
      var now=Date.now(),out=[];
      j.features.forEach(function(f){
        var p=f&&f.properties;if(!p||p.status!=='Actual'||p.messageType==='Cancel'||!/^High Surf (Advisory|Warning)$/.test(p.event||''))return;
        // Before onset or past the end it does not count. A time that cannot be read counts as active.
        var a=Date.parse(p.onset||p.effective||''),z=Date.parse(p.ends||p.expires||'');
        if((isFinite(a)&&now<a)||(isFinite(z)&&now>=z))return;
        out.push({ev:p.event,ugc:(p.geocode&&p.geocode.UGC)||[],tx:String(p.description||'').toUpperCase().replace(/\s+/g,' ')});
      });
      return out;
    }).catch(function(){clearTimeout(t);return null;});
  }
  // True unless the text names this island and only shores that face away from the beach.
  function nwsShore(tx,fc){
    // Each "... FACING SHORES OF" clause owns the islands up to the next clause or the end of its sentence, whichever is first.
    var re=/((?:NORTH|SOUTH|EAST|WEST)(?:(?:,| AND|, AND) (?:NORTH|SOUTH|EAST|WEST))*) FACING SHORES? OF /g,m,ms=[],named=false,ok=false;
    while((m=re.exec(tx)))ms.push({d:m[1],a:m.index,b:re.lastIndex});
    ms.forEach(function(c,i){
      var seg=tx.slice(c.b,i+1<ms.length?ms[i+1].a:tx.length).split('.')[0];
      if(!NW.some(function(w){return seg.indexOf(w)>-1;}))return;
      named=true;
      if(typeof fc!=='number'||!isFinite(fc)){ok=true;return;}
      c.d.split(/[ ,]+/).forEach(function(d){if(DG[d]==null)return;if(Math.abs(((fc-DG[d])%360+540)%360-180)<=90)ok=true;});
    });
    return named?ok:true;
  }
  // The alert that covers this beach: its name, or '' for none. No zone means any alert on the island.
  function nwsFor(al,zone,fc){
    var ev='';if(!al)return ev;
    al.forEach(function(a){
      if(zone){if(a.ugc.indexOf(zone)<0)return;}else if(IZ.length&&!a.ugc.some(function(u){return IZ.indexOf(u)>-1;}))return;
      if(!nwsShore(a.tx,fc))return;
      if(!ev||/Warning/.test(a.ev))ev=a.ev;
    });
    return ev;
  }
