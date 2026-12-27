  // THE ALERT ON A PAGE. Every page about an island that has no alert line of its own: trails, activities, markets, lists,
  // towns, guides, the statewide pages, and the beach pages in Japanese and Hindi. Above it stand the matcher
  // (scripts/nws_surf.inc.js) and two tables that scripts/page_alert.mjs writes: T, our beaches and the trails and
  // activities by the sea, and W, the words of the page's language (null in English).
  //
  // Rules. A tsunami or a storm alert goes on every page of its island, because a reader can be anywhere on it. A surf alert
  // goes by shore: it is on the page of a place it covers, and on a page that sends people to such places, with their names.
  // A page about the sea that names none says how many of our beaches are under one. No other page shows one, so a list of
  // restaurants does not. An alert that starts within 24 hours is said as well. And no page ever says that there is no
  // alert: a check that fails leaves the page as it was.
  var DAY=864e5,TZ='Pacific/Honolulu',ISLES=['kauai','maui','oahu','hawaii'],NAME={kauai:'Kauaʻi',maui:'Maui',oahu:'Oʻahu',hawaii:'Hawaiʻi Island'},
    HUB={kauai:'/today/',maui:'/maui/today/',oahu:'/oahu/today/',hawaii:'/big-island/today/'},ALL='/hawaii/high-surf-warning-today';
  // The sentences said in every language. scripts/page_alert.mjs looks each of them up in the app's dictionaries and stops when one is missing.
  var S={trail:'Part of this trail is close to the water.',place:'This place is close to the water.',
    back:'Waves can sweep over rocks and low ground there. Stay well back from the shore, even if the sea looks calm.',
    reef:'The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.',
    warn:'Expect very strong breaking waves and powerful currents.',adv:'Strong breaking waves and strong currents make swimming dangerous.',
    out:'Stay out of the water, even if it looks calm.',build:'Surf can build before then.',
    zones:'Map of the evacuation zones:',latest:'The latest from the Weather Service:'};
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

  // A row of T: [name, 1 for a beach behind a reef, zone, facing, zone, facing ...], or the key of the beach that the place is.
  // The key is b:, t: or a: (beach, trail, activity) and the id.
  // mark: what the surf alerts say of it, as the app's card does (nwsPlace in index.html): the one in force at one of its shores (a),
  // a Warning before an Advisory, with the one that follows it there (f), and one that starts within 24 hours (n), named beside a only
  // when it is the stronger one or comes to the same shore. null for none.
  function mark(al,k,x,now){
    var l=[],on,i,b,a,f;
    for(i=2;i<x.length;i+=2){
      b={zone:x[i],facing:x[i+1],isl:k};a=nwsFind(al,b,now);f=a&&nwsNext(al,a,b);
      l.push({a:a,f:f,n:f?null:nwsSoon(al,b,now,now+DAY)});
    }
    on=l.filter(function(s){return s.a&&s.a.warn;})[0]||l.filter(function(s){return s.a;})[0];
    var n=l.filter(function(s){return s.n&&(!on||s===on||(s.n.warn&&!on.a.warn));}).map(function(s){return s.n;}).sort(function(p,q){return p.from-q.from;})[0];
    return on||n?{a:on?on.a:null,f:on?on.f:null,n:n||null}:null;
  }
  // The same as a line: "High Surf Advisory until Sun Dec 27, 11:59 PM, then a High Surf Warning until Mon Dec 28, 11:59 PM".
  // Two of one kind in a row read as one that lasts longer.
  function line(m){
    var a=m.a,f=m.f,one=f&&f.ev===a.ev;
    return a?a.ev+till(one?f:a)+(f&&!one?', then a '+f.ev+till(f):m.n?', and a '+m.n.ev+' from '+when(m.n.from):''):m.n.ev+' from '+when(m.n.from);
  }
  // The places of a list (each [island, key in T]) by what is said of them: [{m, t: the line, l: places}], alerts in force first.
  function sorted(al,places,now,apart){
    var by={},out=[];
    places.forEach(function(p){
      var x=T[p[0]][p[1]],m=mark(al,p[0],x,now);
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
    var x=T[k][key],m=mark(al,k,x,now),t=key.charAt(0),a,f,one;
    if(!m)return '';
    a=m.a;f=m.f;one=f&&f.ev===a.ev;
    var at=t==='b'?[]:[t==='t'?S.trail:S.place],next=m.n?['A National Weather Service '+m.n.ev+' starts '+when(m.n.from)+'.',S.build]:[],end=' '+tr(S.latest)+' '+HFO;
    if(!a)return box(false,head(m.n.ev)+say(next.concat(at))+end);
    return box(true,head(a.ev)+say(['A National Weather Service '+a.ev+' is in effect'+till(one?f:a)+'.'].concat(f&&!one?['A '+f.ev+' follows'+till(f)+'.']:[],
      t==='b'?[x[1]?S.reef:a.warn?S.warn:S.adv,S.out]:at.concat(S.back),next))+end);
  }
  // On a page that sends people to several places: which of them are under one. Up to six names in a line, in the order of the page.
  function namesBox(al,places,now){
    var g=sorted(al,places,now),on=g.filter(function(o){return o.m.a;}),due=g.filter(function(o){return !o.m.a;});
    function beach(p){return p[1].charAt(0)==='b';}
    function lines(l){return l.map(function(o){
      var n=o.l.map(function(p){return esc(T[p[0]][p[1]][0]);}),more=n.length>7?n.length-6:0;
      return '<b>'+esc(o.t)+'</b> at '+(more?n.slice(0,6).join(', ')+' and '+more+' more '+(o.l.every(beach)?'beaches':'places')+' on this page':list(n))+'.';
    }).join('<br>');}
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
        return {k:k,m:all.length,n:all.filter(function(p){var m=mark(al,k,T[k][p[1]],now);return m&&(due?!m.a:m.a);}).length};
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

  // q, what the page is about: {isl: its islands, own: [island, key] for the page of one place, named: the places it sends
  // people to, each [island, key], sea: it is about the water}. In Japanese and Hindi the beaches are counted, never named.
  function pageAlert(q,al,now){
    var B=bigOnes(al,q.isl,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),open=function(k){return !B.on(k);},h='',s='';
    B.red.forEach(function(o){h+=bigBox(o,true);});
    B.amber.forEach(function(o){h+=bigBox(o,false);});
    if(q.own)s=open(q.own[0])?ownBox(surf,q.own[0],q.own[1],now):'';
    else{
      var on=function(x){return x.indexOf('<div class="cn-alert">')===0;},n=!W&&q.named?namesBox(surf,q.named.filter(function(p){return open(p[0]);}),now):'',
        c=q.sea&&!on(n)?countBox(surf,q.isl.filter(open),now):'';
      // An alert in force elsewhere on the island comes before one that only starts later at a place on the page.
      s=n&&!on(c)?n:c+n;
    }
    return h+s;
  }

  // THE ANSWER OF /hawaii/high-surf-warning-today: every alert in effect, island by island, with the shores it names and each of our
  // beaches it covers. scripts/page_alert.mjs writes it into the page for the daily job, and the browser writes it again from the
  // alerts it has just read (live). In the written page a tsunami or a storm alert, which can be called off within the hour, is given
  // with the time it was read. That there is none is only said with the time, and never for a search preview.
  function alertsNow(al,now,read,live){
    var B=bigOnes(al,ISLES,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),h='',none=[],d=new Date(read),
      at=d.toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ')+' on '+d.toLocaleDateString('en-US',{timeZone:TZ,weekday:'long',month:'long',day:'numeric',year:'numeric'})+', Hawaiʻi time';
    function big(o,red){
      return live?bigBox(o,red):box(red,'<b>When this was read, at '+at+', a National Weather Service '+o.a.ev+(o.w?' and a '+o.w.ev+' were':' was')+' in effect for '+list(o.k.map(function(k){return NAME[k];}))+'.</b> Before you go near the water, look at what is in effect now: '+HFO+'.');
    }
    B.red.forEach(function(o){h+=big(o,true);});
    B.amber.forEach(function(o){h+=big(o,false);});
    ISLES.forEach(function(k){
      if(B.on(k))return;
      var all=beaches(k),g=sorted(surf,all,now,true);
      if(!g.length){none.push(NAME[k]);return;}
      h+='<h3>'+NAME[k]+'</h3>'+g.map(function(o){
        return box(!!o.m.a,'<b>'+esc(o.t)+facing(o.m.a||o.m.n,k)+'.</b> '+(o.l.length===all.length?'All '+all.length+' of our beaches there: ':o.l.length+' of our '+all.length+' beaches there: ')
          +list(o.l.map(function(p){return link(HUB[k]+p[1].slice(2).replace(/-/g,'_'),esc(T[k][p[1]][0]));}))+'.');
      }).join('');
    });
    return '<h2>High surf alerts today, by island</h2>'+(h?'<p class="cn-p">From the National Weather Service in Honolulu, read at '+at+'.</p>'+h:'')
      +(none.length?'<p class="cn-p" data-nosnippet>'+(none.length===4?'No High Surf Advisory or High Surf Warning was in effect at our '+ISLES.reduce(function(n,k){return n+beaches(k).length;},0)+' beaches when this was read, at '+at+', and none was to start within 24 hours.'
        :'No high surf alert at our beaches on '+list(none)+' when this was read.')+'</p>':'')
      +'<p class="cn-p">'+(h?'Stay out of the water at a beach under an alert, even where it looks calm. ':'')+'The Weather Service can issue, change or end an alert at any hour. The latest is at '+HFO+'.</p>';
  }
