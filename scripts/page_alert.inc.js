  // THE ALERT ON A PAGE. Every page about an island that has no alert line of its own: trails, activities, markets, lists,
  // towns, guides, the statewide pages, and the beach pages in Japanese and Hindi. Above it stand the two matchers
  // (scripts/nws_surf.inc.js and nws_flood.inc.js), the rule for the State's water advisories (state_water.inc.js) and two tables that
  // scripts/page_alert.mjs writes: T, our beaches, trails and activities, and W, the words of the page's language (null in English).
  //
  // Rules. A tsunami or a storm alert goes on every page of its island, because a reader can be anywhere on it. A surf alert
  // goes by shore: it is on the page of a place it covers, and on a page that sends people to such places, with their names.
  // A page about the sea that names none says how many of our beaches are under one. No other page shows one, so a list of
  // restaurants does not. A flood alert goes by the area it covers, in the same two ways, and a Flash Flood Warning goes on every
  // page of its island, because it leaves people minutes. An alert that starts within 24 hours is said as well. A State water advisory
  // goes by the beach it is posted for: on the page of that beach, and by name on a page that sends people to it. And no page ever
  // says that there is no alert or advisory: a check that fails leaves the page as it was.
  var DAY=864e5,TZ='Pacific/Honolulu',ISLES=['kauai','maui','oahu','hawaii'],NAME={kauai:'Kauaʻi',maui:'Maui',oahu:'Oʻahu',hawaii:'Hawaiʻi Island'},
    HUB={kauai:'/today/',maui:'/maui/today/',oahu:'/oahu/today/',hawaii:'/big-island/today/'},ALL='/hawaii/high-surf-warning-today',WATERS='/hawaii/brown-water-advisory-';
  // The sentences said in every language. scripts/page_alert.mjs looks each of them up in the app's dictionaries and stops when one is missing.
  var S={trail:'Part of this trail is close to the water.',place:'This place is close to the water.',
    back:'Waves can sweep over rocks and low ground there. Stay well back from the shore, even if the sea looks calm.',
    reef:'The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.',
    warn:'Expect very strong breaking waves and powerful currents.',adv:'Strong breaking waves and strong currents make swimming dangerous.',
    out:'Stay out of the water, even if it looks calm.',build:'Surf can build before then.',
    zones:'Map of the evacuation zones:',latest:'The latest from the Weather Service:',part:'It covers part of this island.'};
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function list(a){return a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
  // One sentence in the page's language, by the app's own dictionary: the whole of it first, then the patterns with a time or a name in them.
  function tr(s){
    if(!W)return esc(s);
    function word(g){
      var m=/^(\d+)(?::(\d+))? ([AP])M$/.exec(g);
      return W.d[g]!=null?W.d[g]:m&&W.clock?W.clock[m[3]].replace('{h}',m[1]%12)+(m[2]?W.clock.m.replace('{m}',+m[2]):''):g;
    }
    if(W.d[s]!=null)return esc(W.d[s]);
    for(var i=0,m;i<W.p.length;i++)if((m=new RegExp('^(?:'+W.p[i][0]+')$').exec(s)))return esc(W.p[i][1].replace(/\{(\d)\}/g,function(_,n){return word(m[n]||'');}));
    return esc(s);
  }
  function say(l){return l.map(tr).join(W?W.glue:' ');}
  function head(s){return '<b>'+tr(s)+(W?'':'.')+'</b> ';}
  // Midnight reads as either night, so an end (end) at midnight is 11:59 PM of the day before, and a start is 12:01 AM.
  function when(t,end){
    var d=new Date(t%DAY===36e6?t+(end?-6e4:6e4):t);
    return d.toLocaleDateString('en-US',{timeZone:TZ,weekday:'short',month:'short',day:'numeric'}).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'}).replace(':00','').replace(/\s/g,' ');
  }
  function till(a){return a.end?' until '+when(a.to,1):'';}
  function link(h,t){return '<a href="'+h+'"'+(/^http/.test(h)?' rel="noopener"':'')+'>'+t+'</a>';}
  var HFO=link('https://www.weather.gov/hfo/','weather.gov/hfo');
  function box(red,html){return '<div class="cn-alert'+(red?'':' cn-wait')+'">'+html+'</div>';}

  // A row of T: [name, latitude, longitude, how many km from there it goes, 1 where a stream is, 1 for a beach behind a reef, and its
  // shores as zone, facing, zone, facing ...], or the key of the beach that the place is. The key is b:, t: or a: (beach, trail,
  // activity) and the id.
  // mark: what the surf alerts say of the shores s of a place on island k, as the app's card does (nwsPlace in index.html): the one in
  // force at one of them (a), a Warning before an Advisory, with the one that follows it there (f), and one that starts within 24 hours
  // (n), named beside a only when it comes to the same shore or is the stronger one, and then not when f already names a Warning by
  // the hour it starts. null for none.
  function mark(al,k,s,now){
    var l=[],on,i,b,a,f;
    for(i=0;i<s.length;i+=2){
      b={zone:s[i],facing:s[i+1],isl:k};a=nwsFind(al,b,now);f=a&&nwsNext(al,a,b);
      l.push({a:a,f:f,n:f?null:nwsSoon(al,b,now,now+DAY)});
    }
    on=l.filter(function(o){return o.a&&o.a.warn;})[0]||l.filter(function(o){return o.a;})[0];
    f=on&&on.f;
    var n=l.filter(function(o){return o.n&&(!on||o===on||(o.n.warn&&!on.a.warn&&!(f&&f.warn&&f.from<=o.n.from)));}).map(function(o){return o.n;}).sort(function(p,q){return p.from-q.from;})[0];
    return on||n?{a:on?on.a:null,f:on?on.f:null,n:n||null}:null;
  }
  function surfAt(al,p,now){return mark(al,p[0],T[p[0]][p[1]].slice(6),now);}
  // The same as a line: "High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM".
  // Two of one kind in a row read as one that lasts longer.
  function line(m){
    var a=m.a,f=m.f,one=f&&f.ev===a.ev;
    return a?a.ev+till(one?f:a)+(f&&!one?', then a '+f.ev+till(f):'')+(m.n?', and a '+m.n.ev+' from '+when(m.n.from):''):m.n.ev+' from '+when(m.n.from);
  }
  // The places of a list (each [island, key in T]) by what is said of them: [{m, t: the line, l: places}], alerts in force first.
  function sorted(al,places,now,apart){
    var by={},out=[];
    places.forEach(function(p){
      var m=surfAt(al,p,now);
      if(!m)return;
      var t=line(m),id=t+(apart?'|'+facing(m.a||m.n,p[0]):'');
      if(!by[id])out.push(by[id]={m:m,t:t,l:[]});
      by[id].l.push(p);
    });
    return out.sort(function(p,q){return (q.m.a?nwsRank(q.m.a):0)-(p.m.a?nwsRank(p.m.a):0)||(p.m.a||p.m.n).from-(q.m.a||q.m.n).from||q.l.length-p.l.length;});
  }
  // The shores of island k that the bulletin names: " for north and west facing shores", or nothing when it cannot be told.
  function facing(a,k){
    var WAY={0:'north',45:'northeast',90:'east',135:'southeast',180:'south',225:'southwest',270:'west',315:'northwest'},d=nwsDirs(a.tx,k);
    return d?' for '+list(d.filter(function(x,i){return d.indexOf(x)===i;}).map(function(x){return WAY[x];}))+' facing shores':'';
  }

  // TSUNAMI AND STORM ALERTS, in the words every surface uses (NWS_WORDS in the matcher). isl: the islands of the page. The
  // strongest one on each island (red), or the storm watch where there is no other (amber). w: the Hurricane Watch that can be out
  // beside a tropical storm alert. It adds its two sentences there, never its own call, which is the weaker one.
  function bigOnes(al,isl,now){
    var big=al.filter(function(a){return NWS_WORDS[a.ev];}),red=[],amber=[];
    function put(l,a,k,w){var o=l.filter(function(x){return x.a.ev===a.ev&&!x.w===!w;})[0];if(o)o.k.push(k);else l.push({a:a,k:[k],w:w});}
    isl.forEach(function(k){
      var b={isl:k},a=nwsFind(big,b,now),w=nwsWatch(big,b,now);
      if(a)put(red,a,k,/^Tropical/.test(a.ev)&&w&&w.ev==='Hurricane Watch'?w:null);
      else if(w)put(amber,w,k);
    });
    return {red:red.sort(function(p,q){return nwsRank(q.a)-nwsRank(p.a);}),amber:amber,on:function(k){return red.some(function(o){return o.k.indexOf(k)>=0;});}};
  }
  function bigBox(o,red){
    var a=o.a,w=NWS_WORDS[a.ev],is=function(x){return 'A National Weather Service '+x.ev+' is in effect'+till(x)+'.';};
    return box(red,'<b>'+tr(a.ev)+(W?W.isl.replace('{l}',esc(o.k.map(function(k){return W.names[k];}).join(W.comma))):' for '+list(o.k.map(function(k){return NAME[k];}))+'.')+' '+tr(w.call+'.')+'</b> '
      +say([is(a),w.why,w.act].concat(o.w?[is(o.w),NWS_WORDS[o.w.ev].why]:[],/^Tsunami/.test(a.ev)?S.zones:S.latest))+' '
      +(/^Tsunami/.test(a.ev)?link('https://tsunami.coast.noaa.gov/','tsunami.coast.noaa.gov'):HFO));
  }

  // SURF ALERTS.
  // On the page of one place, in the sentences of its card in the app.
  function ownBox(al,k,key,now){
    var x=T[k][key],m=surfAt(al,[k,key],now),t=key.charAt(0),a,f,one;
    if(!m)return '';
    a=m.a;f=m.f;one=f&&f.ev===a.ev;
    var at=t==='b'?[]:[t==='t'?S.trail:S.place],next=m.n?['A National Weather Service '+m.n.ev+' starts '+when(m.n.from)+'.',S.build]:[],end=' '+tr(S.latest)+' '+HFO;
    if(!a)return box(false,head(m.n.ev)+say(next.concat(at))+end);
    return box(true,head(a.ev)+say(['A National Weather Service '+a.ev+' is in effect'+till(one?f:a)+'.'].concat(f&&!one?['A '+f.ev+' follows'+till(f)+'.']:[],
      t==='b'?[x[5]?S.reef:a.warn?S.warn:S.adv,S.out]:at.concat(S.back),next))+end);
  }
  // The names of places, in the order of the page: up to seven, else six and how many more. all: they are not from the page.
  function beach(p){return p[1].charAt(0)==='b';}
  function names(l,all){
    var n=l.map(function(p){return esc(T[p[0]][p[1]][0]);}),more=n.length>7?n.length-6:0;
    return more?n.slice(0,6).join(', ')+' and '+more+' more '+(l.every(beach)?'beaches':'places')+(all?'':' on this page'):list(n);
  }
  // On a page that sends people to several places: which of them are under one.
  function namesBox(al,places,now){
    var g=sorted(al,places,now),on=g.filter(function(o){return o.m.a;}),due=g.filter(function(o){return !o.m.a;});
    function lines(l){return l.map(function(o){return '<b>'+esc(o.t)+'</b> at '+names(o.l)+'.';}).join('<br>');}
    var dry=!on.every(function(o){return o.l.every(beach);});
    return (on.length?box(true,lines(on)+' Stay out of the water'+(dry?' and well back from the shore':'')+' there, even if it looks calm. From the National Weather Service. '+link(ALL,'Every beach under an alert')):'')
      +(due.length?box(false,lines(due)+' '+S.build+(on.length?'':' From the National Weather Service. '+link(ALL,'Every beach under an alert'))):'');
  }
  // On a page about the sea that names none of them: how many of our beaches on each island.
  function beaches(k){return Object.keys(T[k]).filter(function(x){return x.charAt(0)==='b';}).map(function(x){return [k,x];});}
  function countBox(al,isl,now){
    function count(due){
      return isl.map(function(k){
        var all=beaches(k);
        return {k:k,m:all.length,n:all.filter(function(p){var m=surfAt(al,p,now);return m&&(due?!m.a:m.a);}).length};
      }).filter(function(o){return o.n;});
    }
    var on=count(false),due=on.length?[]:count(true),l=on.length?on:due,said;
    if(!l.length)return '';
    if(W){
      said=l.map(function(o){return W.count.replace('{i}',esc(W.names[o.k])).replace('{m}',o.m).replace('{n}',o.n);}).join(W.comma);
      return box(!!on.length,'<b>'+(on.length?W.on:W.due).replace('{l}',said)+'</b> '+say([on.length?S.out:S.build,S.latest])+' '+HFO);
    }
    said=list(l.map(function(o){return o.n+' of our '+o.m+' beaches on '+NAME[o.k];}));
    return box(!!on.length,'<b>High surf alerts '+(on.length?'are in effect':'start within 24 hours')+' at '+said+'.</b> '+(on.length?'Stay out of the water there, even if it looks calm.':S.build)
      +' From the National Weather Service. '+link(ALL,'Which beaches, and until when'));
  }

  // FLOOD ALERTS. floodAt: the one that speaks of place p ([island, key], or [island] for the whole of it), as on its card in the app:
  // in force now, else one that starts within 24 hours.
  function floodAt(fl,p,now){
    var x=p[1]?T[p[0]][p[1]]:[],q={isl:p[0],lat:x[1],lon:x[2],km:x[3],wet:p[1]?x[4]:1};
    return nwsFlood(fl,q,now)||nwsFlood(fl,q,now,now+DAY);
  }
  function floodLine(a,now){return a.ev+(a.from<=now?till(a):' from '+when(a.from));}
  // On the page of one place (key), in the sentences of its card. Without key it is the one for the whole island, and l are the places
  // on the page that it covers.
  function floodBox(a,k,now,key,l){
    var w=NWS_FLOOD[a.ev],part=a.area.length,is='A National Weather Service '+a.ev+(a.from<=now?' is in effect'+till(a):' starts '+when(a.from))+'.';
    return box(w.rank>1,'<b>'+tr(a.ev)+(key?W?'':'.':W?W.isl.replace('{l}',esc(W.names[k])):' for '+(part?'part of ':'')+NAME[k]+'.')+' '+tr(w.call+'.')+'</b> '
      +(key?say([is].concat(nwsFloodSays(a,{t:'trail',a:'place',b:'beach'}[key.charAt(0)],T[k][key][4])))
        :say([is].concat(W&&part?S.part:[]))+(l&&l.length?' On this page it covers, or comes close to, '+names(l)+'.':'')+(W?W.glue:' ')+say([w.why,w.act]))
      +' '+tr(S.latest)+' '+HFO);
  }
  // On a page that sends people to several places: the ones under any other flood alert. red: a warning, else an advisory or a watch.
  function floodNames(fl,places,now,red){
    var by={},g=[];
    places.forEach(function(p){
      var a=floodAt(fl,p,now),t=a&&floodLine(a,now);
      if(!a||a.ev==='Flash Flood Warning'||red!==nwsFloodRank(a)>1)return;
      if(!by[t])g.push(by[t]={a:a,l:[]});
      by[t].l.push(p);
    });
    g.sort(function(p,q){return nwsFloodRank(q.a)-nwsFloodRank(p.a)||p.a.from-q.a.from;});
    return g.length?box(red,g.map(function(o){
      return '<b>'+esc(floodLine(o.a,now))+'</b> at '+(o.a.area.length?'or near ':'')+names(o.l)+(nwsFloodRank(o.a)<0?', which '+(o.l.length>1?'lie':'lies')+' by a stream':'')+'. '+NWS_FLOOD[o.a.ev].act;
    }).join('<br>')+' '+S.latest+' '+HFO):'';
  }

  // STATE WATER ADVISORIES. wa: the open ones of each island ({kauai: [...]}), null where the State's list was not read. On the page of a
  // beach they stand in the sentences of its card in the app. A page that sends people to beaches names the ones with an advisory of their
  // own, and a page about a whole island (hub) names every one there. In Japanese and Hindi, and on a page about all four islands, they
  // are counted. One for the whole island is on every page about the sea there and on every page that sends people to its beaches.
  function posted(wa,p,t){
    var i=p[1].slice(2).replace(/-/g,'_');
    return beach(p)&&(wa[p[0]]||[]).some(function(a){return !a.wide&&(!t||a.type===t)&&a.beaches.indexOf(i)>=0;});
  }
  function waterBox(q,wa,now){
    var src=link(DOH_URL,tr('Hawaiʻi Department of Health ↗')),all=q.hub&&q.isl.length===1,to=W?[]:all?beaches(q.isl[0]):q.named||[],h='',lines=[],there=[],l=[],by={},x;
    function lists(isl,one){
      return ' From the Hawaiʻi Department of Health. '+(isl.length>1?one+' on ':'')+list(isl.map(function(k){return link(WATERS+(k==='hawaii'?'big-island':k),isl.length>1?NAME[k]:one+' on '+NAME[k]);}))+(isl.length>1?'.':'');
    }
    if(q.own){
      if(!beach(q.own))return '';
      x=dohFor(wa[q.own[0]],q.own[1].slice(2).replace(/-/g,'_'));
      return x.map(function(a){return box(!!dohStop([a],T[q.own[0]][q.own[1]][4]),head(DOH_WORDS[a.type][0])+say(dohSays(a,now))+' '+src);}).join('');
    }
    Object.keys(DOH_WORDS).forEach(function(t){
      l=to.filter(function(p){return posted(wa,p,t);});
      l.forEach(function(p){if(there.indexOf(p[0])<0)there.push(p[0]);});
      if(l.length)lines.push('<b>'+DOH_WORDS[t][0]+'</b> at '+names(l,all)+'.');
    });
    if(lines.length)h=box(false,lines.join('<br>')+' Stay out of the water there until the State lifts the advisory.'+lists(there,'Every advisory'));
    else if(W?q.sea:q.hub){
      l=q.isl.map(function(k){var b=beaches(k);return {k:k,m:b.length,n:b.filter(function(p){return posted(wa,p);}).length};}).filter(function(o){return o.n;});
      if(l.length)h=box(false,W?'<b>'+W.doh.replace('{l}',l.map(function(o){return W.count.replace('{i}',esc(W.names[o.k])).replace('{m}',o.m).replace('{n}',o.n);}).join(W.comma))+'</b> '+tr(DOH_WORDS.sewage[1])+' '+src
        :'<b>State water advisories are open at '+list(l.map(function(o){return o.n+' of our '+o.m+' beaches on '+NAME[o.k];}))+'.</b> Stay out of the water there until the State lifts them.'+lists(l.map(function(o){return o.k;}),'Which beaches'));
    }
    // The same one for several islands is one box.
    q.isl.forEach(function(k){
      if(q.sea||to.some(function(p){return p[0]===k&&beach(p);}))dohFor(wa[k],'').forEach(function(a){
        var s=say(dohSays(a,now)),id=a.type+s;
        (by[id]=by[id]||{t:a.type,s:s,k:[]}).k.push(k);
      });
    });
    return h+Object.keys(by).map(function(id){
      var o=by[id];
      return box(false,'<b>'+tr(DOH_WORDS[o.t][0])+(W?W.isl.replace('{l}',esc(o.k.map(function(k){return W.names[k];}).join(W.comma)))+'</b> '+o.s+' '+src
        :' for '+list(o.k.map(function(k){return NAME[k];}))+'.</b> '+(o.k.length>1?o.s.replace('the whole island','the whole of each island'):o.s)+lists(o.k,'Every advisory')));
    }).join('');
  }

  // q, what the page is about: {isl: its islands, own: [island, key] for the page of one place, named: the places it sends
  // people to, each [island, key], sea: it is about the water, hub: about a whole island}. In Japanese and Hindi the beaches are counted,
  // never named. A flood warning stands before a surf alert, a flood advisory or a watch after it, both after a tsunami or a storm alert,
  // and the State's water advisories come last. Under a tsunami or a storm alert those are left out: nobody is to be at the shore.
  function pageAlert(q,al,fl,now,wa){
    var B=bigOnes(al,q.isl,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),open=function(k){return !B.on(k);},h='',s='';
    var flash=fl.filter(function(a){return a.ev==='Flash Flood Warning';}),mine=q.own&&floodAt(fl,q.own,now),named=!W&&q.named||[],red='',amber='';
    q.isl.forEach(function(k){
      var a=nwsFlood(flash,{isl:k},now);
      if(a&&!(mine&&flash.indexOf(mine)>=0))red+=floodBox(a,k,now,'',named.filter(function(p){return p[0]===k&&flash.indexOf(floodAt(fl,p,now))>=0;}));
    });
    if(mine){if(nwsFloodRank(mine)>1)red+=floodBox(mine,q.own[0],now,q.own[1]);else amber=floodBox(mine,q.own[0],now,q.own[1]);}
    red+=floodNames(fl,named,now,true);amber+=floodNames(fl,named,now,false);
    B.red.forEach(function(o){h+=bigBox(o,true);});
    B.amber.forEach(function(o){h+=bigBox(o,false);});
    if(q.own)s=open(q.own[0])?ownBox(surf,q.own[0],q.own[1],now):'';
    else{
      var on=function(x){return x.indexOf('<div class="cn-alert">')===0;},n=!W&&q.named?namesBox(surf,q.named.filter(function(p){return open(p[0]);}),now):'',
        c=q.sea&&!on(n)?countBox(surf,q.isl.filter(open),now):'';
      // An alert in force elsewhere on the island comes before one that only starts later at a place on the page.
      s=n&&!on(c)?n:c+n;
    }
    var state={};
    q.isl.forEach(function(k){state[k]=wa&&open(k)?wa[k]:null;});
    return (h?h+s+red+amber:red+s+amber)+waterBox(q,state,now);
  }

  // THE ANSWER OF /hawaii/high-surf-warning-today: every alert in effect, island by island, with the shores it names and each of our
  // beaches it covers. scripts/page_alert.mjs writes it into the page for the daily job, and the browser writes it again from the
  // alerts it has just read (live). In the written page a tsunami or a storm alert, which can be called off within the hour, is given
  // with the time it was read. That there is none is only said with the time, and never for a search preview.
  // one: the same for that island alone, on /hawaii/beach-closures-<island>.
  function alertsNow(al,now,read,live,one){
    var isles=one?[one]:ISLES,B=bigOnes(al,isles,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),h='',none=[],d=new Date(read),
      at=d.toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ')+' on '+d.toLocaleDateString('en-US',{timeZone:TZ,weekday:'long',month:'long',day:'numeric',year:'numeric'})+', Hawaiʻi time';
    function big(o,red){
      return live?bigBox(o,red):box(red,'<b>When this was read, at '+at+', a National Weather Service '+o.a.ev+(o.w?' and a '+o.w.ev+' were':' was')+' in effect for '+list(o.k.map(function(k){return NAME[k];}))+'.</b> Before you go near the water, look at what is in effect now: '+HFO+'.');
    }
    B.red.forEach(function(o){h+=big(o,true);});
    B.amber.forEach(function(o){h+=big(o,false);});
    isles.forEach(function(k){
      if(B.on(k))return;
      var all=beaches(k),g=sorted(surf,all,now,true);
      if(!g.length){none.push(NAME[k]);return;}
      h+=(one?'':'<h3>'+NAME[k]+'</h3>')+g.map(function(o){
        return box(!!o.m.a,'<b>'+esc(o.t)+facing(o.m.a||o.m.n,k)+'.</b> '+(o.l.length===all.length?'All '+all.length+' of our beaches there: ':o.l.length+' of our '+all.length+' beaches there: ')
          +list(o.l.map(function(p){return link(HUB[k]+p[1].slice(2).replace(/-/g,'_'),esc(T[k][p[1]][0]));}))+'.');
      }).join('');
    });
    return '<h2>'+(one?'High surf alerts on '+NAME[one]+' now':'High surf alerts today, by island')+'</h2>'+(h?'<p class="cn-p">From the National Weather Service in Honolulu, read at '+at+'.</p>'+h:'')
      +(none.length?'<p class="cn-p" data-nosnippet>'+(none.length===isles.length?'No High Surf Advisory or High Surf Warning was in effect at our '+isles.reduce(function(n,k){return n+beaches(k).length;},0)+' beaches '+(one?'on '+NAME[one]+' ':'')+'when this was read, at '+at+', and none was to start within 24 hours.'
        :'No high surf alert at our beaches on '+list(none)+' when this was read.')+'</p>':'')
      +'<p class="cn-p">'+(h&&!(one&&B.on(one))?'Stay out of the water at a beach under an alert, even where it looks calm. ':'')+'The Weather Service can issue, change or end an alert at any hour. The latest is at '+HFO+'.</p>';
  }
