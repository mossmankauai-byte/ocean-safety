  // NWS on the cards. The matchers above are scripts/nws_surf.inc.js and nws_flood.inc.js, the same text the app
  // carries, so a card and the app flag the same beaches. One request for all of Hawaii, to the same
  // copy on our server the app reads, so the weather service never sees the visitor. The request
  // names no beach. null means the lookup did not work, or the copy is over 45 minutes old (the
  // app's limit). While the weather service is down, the error of our server holds the newest list it
  // has read as last: old is then when that was, and the card names the alerts on it too. In both cases
  // it says that it could not check and shows nothing in its calm color (nwsUn).
  function askSite(q,said){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},7000);}catch(e){}
    return fetch(SITE+q,o).then(function(r){return r.ok||said?r.json():null}).catch(function(){return null;}).then(function(j){clearTimeout(t);return j;});
  }
  function nwsGet(){
    return askSite('/api/wx?k=alerts',1).then(function(j){var d=j&&j.last||j,at=d?Date.parse(d.at):0,l=at&&(d!==j||Date.now()-at<=27e5)?nwsRead(d):null;if(l)l.floods=nwsFloods(d);if(l&&d!==j)l.old=at;return l;}).catch(function(){return null;});
  }
  // The sentences of a card that could not check, or ''. On an alert of an old list only the second one stands (nwsSay).
  function nwsUn(al){return al&&!al.old?'':'Could not check for a surf advisory. '+nwsLast(al);}
  function nwsLast(al){return al&&al.old?'Last checked '+nwsDay(al.old)+'. ':'';}
  function nwsDay(t){
    var d=new Date(t),o={timeZone:'Pacific/Honolulu',weekday:'short',month:'short',day:'numeric'};
    return d.toLocaleDateString('en-US',o).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US',{timeZone:o.timeZone,hour:'numeric',minute:'2-digit'}).replace(':00','').replace(/\s/g,' ');
  }
  // The State's open water advisories of this island (brown water, bacteria, sewage), from the copy on our server. The rule and the
  // words above are scripts/state_water.inc.js. null means it could not be read: the card then says nothing of them, as the app does.
  function dohGet(){return askSite('/api/water?k=adv').then(function(j){return dohRead(j,ik,Date.now());}).catch(function(){return null;});}
  // The alert in effect now: its name, or '' for none. zone null is the island overview, which
  // names an alert when it covers any beach on the island, as the app does.
  function nwsFor(al,zone,fc){
    var now=Date.now(),hit=null,I0=DATA[ik]||{};
    if(!al)return '';
    if(zone)hit=nwsFind(al,{zone:zone,facing:fc,isl:ik},now);
    else Object.keys(I0).forEach(function(k){var a=nwsFind(al,{zone:I0[k][8],facing:I0[k][5],isl:ik},now);if(a&&(!hit||nwsRank(a)>nwsRank(hit)))hit=a;});
    return hit?hit.ev:'';
  }
  // The sentence for one that starts within 24 hours where none is in effect now, or ''. The surf is not in the calm color
  // then: it can build before the alert starts. Midnight is said as 12:01 AM, so nobody has to guess which night.
  function nwsDue(al,zone,fc){
    var now=Date.now(),hit=null,I0=DATA[ik]||{};
    if(!al)return '';
    (zone?[[fc,zone]]:Object.keys(I0).map(function(k){return [I0[k][5],I0[k][8]];})).forEach(function(x){
      var b={zone:x[1],facing:x[0],isl:ik},a=nwsFind(al,b,now)?null:nwsSoon(al,b,now,now+864e5);
      if(a&&(!hit||a.from<hit.from||(a.from===hit.from&&nwsRank(a)>nwsRank(hit))))hit=a;
    });
    if(!hit)return '';
    return 'A '+hit.ev+' starts '+nwsDay(hit.from+(hit.from%864e5===36e6?6e4:0))+' (National Weather Service). ';
  }
  // What a card says of the alerts. ev: the one in effect, or ''. big: its words when it is a tsunami or a storm alert, which the
  // card then gives in place of everything else. tell: the sentences for what is in effect. due: for a storm watch on its own and
  // for one that starts within 24 hours, and the surf is not in the calm color then. flag: a few words for a row of the list.
  function nwsSay(al,zone,fc){
    var ev=nwsFor(al,zone,fc),big=NWS_WORDS[ev],w=al?nwsWatch(al,{isl:ik},Date.now()):null,is=function(x){return 'A '+x+' is in effect (National Weather Service). ';},due=ev?'':nwsDue(al,zone,fc);
    if(big&&w&&(w.ev!=='Hurricane Watch'||!/^Tropical/.test(ev)))w=null;
    var ww=w&&NWS_WORDS[w.ev];
    return {ev:ev,big:big,tell:ev?is(ev)+(big?big.call+'. '+big.act+' ':'')+(w?is(w.ev):'')+nwsLast(al):'',due:(w&&!ev?is(w.ev)+ww.call+'. '+ww.act+' ':'')+due,
      flag:big?ev:ev?'High surf':w?w.ev:due?'High surf expected':''};
  }
  // The flood alert in effect at this beach, or on the island for the overview (b null), or null. say: its sentences. out: a stream brings
  // it to the beach, so the card says to stay out, as the app does. A watch is left to the map. The surf is never in the calm color then.
  function nwsWet(al,b){
    var a=al&&nwsFlood(al.floods,b?{isl:ik,lat:b.lat,lon:b.lon,km:3,wet:b.wet}:{isl:ik,wet:1},Date.now()),w=a&&NWS_FLOOD[a.ev];
    if(!a||w.rank<0)return null;
    return {ev:a.ev,out:!!(b&&b.wet),say:'A '+a.ev+' is in effect'+(!a.area.length?'':b?' here or close by':' for part of '+ISL[ik][0])+' (National Weather Service). '+(b&&b.wet?NWS_FLOOD_AT.beach.wet+' Stay out of the water. ':w.call+'. ')};
  }
  // What a card says of the water itself: the flood alert, then the State's advisories (l, from dohGet) for this beach (id), or for the
  // island on the overview (b null). say: the sentences. out: the card says to stay out, by the rule of the app. warn: the surf is not in
  // the calm color. flags: a few words each for a row of the list. An advisory for single beaches is counted on the overview and
  // leaves its color alone: it says nothing about the rest of the island.
  function wetSay(al,l,b,id){
    var now=Date.now(),F=nwsWet(al,b),on=dohFor(l,id),at=[],n;
    if(!b)(l||[]).forEach(function(a){if(!a.wide)at=at.concat(a.beaches.filter(function(x){return at.indexOf(x)<0;}));});
    n=at.length;
    return {out:!!(b&&(F&&F.out||dohStop(on,b.wet))),warn:!!(F||on.length),
      say:(F?F.say:'')+on.map(function(a){return DOH_WORDS[a.type][0]+'. '+dohSays(a,now).join(' ')+' ';}).join('')+(!n?'':n>1?'State water advisories are open at '+n+' beaches on the full map. ':'A State water advisory is open at one beach on the full map. '),
      flags:(F?[F.ev.charAt(0)+F.ev.slice(1).toLowerCase()]:[]).concat(on.map(function(a){return DOH_WORDS[a.type][0];}))};
  }
