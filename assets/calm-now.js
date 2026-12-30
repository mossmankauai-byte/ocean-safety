// Written by scripts/calm_now.mjs from scripts/nws_surf.inc.js, nws_flood.inc.js, state_water.inc.js, calm_now.inc.js and calm_now_live.inc.js. Do not edit here.
(function(){
  var NWS_RANK={'Tsunami Warning':7,'Hurricane Warning':6,'Tsunami Advisory':5,'Tropical Storm Warning':4,'Tsunami Watch':3,'High Surf Warning':2,'High Surf Advisory':1,'Hurricane Watch':-1,'Tropical Storm Watch':-2};
  function nwsRank(a){return NWS_RANK[a.ev]||0;}
  var NWS_WORDS={
    'Tsunami Warning':{call:'Leave the shore now',why:'Dangerous flooding of the coast and powerful currents are possible for several hours, and the first wave may not be the largest.',act:'Move to high ground or inland, out of the tsunami evacuation zone, and stay there until officials say you can go back.'},
    'Tsunami Advisory':{call:'Stay off the beach and out of the water',why:'Strong currents and waves that are dangerous to anyone in or near the water are expected for several hours.',act:'Keep away from beaches, harbors and stream mouths until officials say you can go back.'},
    'Tsunami Watch':{call:'Be ready to leave the shore',why:'A tsunami is possible. The watch can still become a warning or an advisory, or be called off.',act:'Stay out of the water, follow the news and know your way to high ground.'},
    'Hurricane Warning':{call:'Stay away from the shore',why:'Hurricane winds of 74 mph or more are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Tropical Storm Warning':{call:'Stay away from the shore',why:'Tropical storm winds of 39 to 73 mph are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Hurricane Watch':{call:'Use caution today',why:'Hurricane winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'},
    'Tropical Storm Watch':{call:'Use caution today',why:'Tropical storm winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'}
  };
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
  var NWS_ZI={kauai:/^HI(Z0(0[2-4]|29|3[01])|C007)$/,oahu:/^HI(Z0(0[5-9]|1[01]|3[2-6])|C003)$/,maui:/^HI(Z0(1[7-9]|2[0-2]|4[5-9]|50)|C009)$/,hawaii:/^HI(Z0(2[3-8]|5[1-4])|C001)$/};
  function nwsOnIsland(a,isl){
    var own=NWS_ZI[isl],l=a.zones.filter(function(z){return /^HI(Z0|C00)\d/.test(z);});
    return !own||!l.length||l.some(function(z){return own.test(z);});
  }
  function nwsWhere(d){
    var t=String(d||'').toUpperCase().replace(/[\u02BB\u2018\u2019'`]/g,'').replace(/\u0100/g,'A').replace(/\u014C/g,'O').replace(/\u016A/g,'U').replace(/\u012A/g,'I').replace(/-/g,' ').replace(/\s+/g,' ');
    var m=/\* ?WHERE ?\.*(.*?)(?=\* ?[A-Z]|$)/.exec(t);
    return (m&&m[1].trim())||t;
  }
  var NWS_ISL={kauai:/\bKAUAI\b/,oahu:/\bOAHU\b/,maui:/\bMAUI\b/,hawaii:/\bBIG ISLAND\b|\bHAWAII ISLAND\b|\bISLAND OF HAWAII\b/};
  var NWS_ANY=/\b(KAUAI|OAHU|MAUI|BIG ISLAND|HAWAII ISLAND|ISLAND OF HAWAII|MOLOKAI|LANAI|NIIHAU|KAHOOLAWE)\b/,NWS_ALL=/\bALL (OF )?(THE )?(MAIN )?(HAWAIIAN )?ISLANDS?\b/;
  var NWS_DEG={NORTH:0,NORTHEAST:45,EAST:90,SOUTHEAST:135,SOUTH:180,SOUTHWEST:225,WEST:270,NORTHWEST:315};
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
  function nwsCovers(a,b){
    if(NWS_WORDS[a.ev])return nwsOnIsland(a,b.isl);
    if(a.zones.length&&b.zone){if(a.zones.indexOf(b.zone)<0)return false;}
    else if(NWS_ANY.test(a.tx)&&!NWS_ISL[b.isl].test(a.tx)&&!NWS_ALL.test(a.tx))return false;
    var d=nwsDirs(a.tx,b.isl);
    if(!d||typeof b.facing!=='number'||!isFinite(b.facing))return true;
    return d.some(function(x){return Math.abs(((b.facing-x)%360+540)%360-180)<=90;});
  }
  function nwsFind(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||t1<a.from||t0>=a.to||!nwsCovers(a,b))return;
      if(!hit||nwsRank(a)>nwsRank(hit)||(a.ev===hit.ev&&a.to>hit.to))hit=a;
    });
    return hit;
  }
  function nwsWatch(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0&&t1>=a.from&&t0<a.to&&nwsCovers(a,b)&&(!hit||nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  function nwsSoon(list,b,t0,t1){
    var hit=null;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||a.from<=t0||a.from>t1||!nwsCovers(a,b))return;
      if(!hit||a.from<hit.from||(a.from===hit.from&&nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  function nwsNext(list,a,b){
    var hit=null;
    if(a&&a.end)(list||[]).forEach(function(x){
      if(nwsRank(x)>0&&x.from<=a.to+36e5&&x.to>a.to&&(!hit||x.to>hit.to)&&nwsCovers(x,b))hit=x;
    });
    return hit;
  }
  var NWS_FLOOD={
    'Flash Flood Warning':{rank:3,call:'Keep away from streams',why:'A flash flood is happening or about to happen. A stream can rise within minutes, even where it is not raining.',act:'If you are near a stream or in a valley, move to higher ground now. Do not walk or drive through moving water.'},
    'Flood Warning':{rank:2,call:'Keep away from streams and low ground',why:'Flooding is happening or about to happen.',act:'Stay on high ground, and do not walk or drive through moving water.'},
    'Flood Advisory':{rank:1,call:'Keep out of streams',why:'Minor flooding is expected. Streams can rise, and water can stand on roads and low ground.',act:'Do not cross a stream that is fast, brown or above your knees. Wait until it goes down.'},
    'Flood Watch':{rank:-1,call:'Be ready for streams to rise',why:'Heavy rain could cause flooding. A stream can rise within minutes, even where it is not raining.',act:'Stay clear of streams when it rains, and turn back when the water rises or turns brown.'}
  };
  NWS_FLOOD['Flash Flood Watch']=NWS_FLOOD['Flood Watch'];   // its older name, still sent now and then
  function nwsFloodRank(a){return NWS_FLOOD[a.ev].rank;}
  var NWS_FLOOD_AT={
    trail:{near:'This trail is in the area it covers, or close to it.',wet:'A stream crosses this trail or runs by it.'},
    place:{near:'This place is in the area it covers, or close to it.',wet:'A stream or a river runs by this place.'},
    beach:{near:'This beach is in the area it covers, or close to it.',wet:'A stream reaches the sea here and can carry mud, debris and bacteria into the water.'}
  };
  function nwsFloodSays(a,kind,wet){
    var w=NWS_FLOOD[a.ev],at=NWS_FLOOD_AT[kind];
    return [].concat(a.area.length?at.near:[],wet?at.wet:[],w.why,kind==='beach'&&w.rank<0?[]:w.act);
  }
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
  function nwsKept(l){return (Array.isArray(l)?l:[]).filter(function(a){return a&&NWS_FLOOD.hasOwnProperty(a.ev)&&Array.isArray(a.zones)&&Array.isArray(a.area)&&a.to>Date.now();});}
  function nwsRings(g){
    var l=g&&Array.isArray(g.coordinates)?g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]:[];
    l=l.map(function(x){return x&&x[0];});
    return l.every(function(r){
      return Array.isArray(r)&&r.length>3&&r.every(function(c){return Array.isArray(c)&&typeof c[0]==='number'&&typeof c[1]==='number';});
    })?l:[];
  }
  var NWS_LAND={kauai:[[22.06,-159.53,27]],oahu:[[21.48,-157.96,40]],maui:[[20.9,-156.6,16],[20.76,-156.24,28]],hawaii:[[19.6,-155.5,85]]};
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
  function nwsFlood(list,p,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      var d=hit&&nwsFloodRank(a)-nwsFloodRank(hit);
      if(t1>=a.from&&t0<a.to&&nwsFloodAt(a,p)&&(!hit||d>0||(d===0&&a.to>hit.to)))hit=a;
    });
    return hit;
  }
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
  function calmNow(D,al,fresh,now,fl,wa){
    var DAY=864e5,tz='Pacific/Honolulu',HFO='<a href="https://www.weather.gov/hfo/" rel="noopener">National Weather Service Honolulu</a>';
    function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
    function fmt(t,o){o.timeZone=tz;return new Date(t).toLocaleString('en-US',o).replace(/\s/g,' ');}
    function clock(t){return fmt(t,{hour:'numeric',minute:'2-digit'})+' HST';}
    function at(t,end){if(t%864e5===36e6)t+=end?-6e4:6e4;return clock(t)+' '+day(t);}
    function day(t){return fmt(t,{weekday:'long',month:'long',day:'numeric'});}
    function hour(t){return +fmt(t,{hour:'numeric',hourCycle:'h23'});}
    function part(t){var h=hour(t);return h<5?'overnight':h<12?'morning':h<18?'afternoon':'evening';}
    function ft(r,long){return (r[0]===r[1]?r[0]:r[0]+' to '+r[1])+(long?' feet':' ft');}
    function list(a){return a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
    function a(b){return '<a href="'+esc(b.h)+'">'+esc(b.n)+'</a>';}
    var F=D.srf,pi=-1,i,kind=D.q?esc(D.q)+' ':'';
    if(F)for(i=0;i<F.p.length;i++)if(now>=F.p[i][0]&&now<F.p[i][1])pi=i;
    var WAY={0:'north',45:'northeast',90:'east',135:'southeast',180:'south',225:'southwest',270:'west',315:'northwest'},seen={},said=[];
    function shores(al){var d=nwsDirs(al.tx,D.k);return d?' for '+list(d.filter(function(x,i){return d.indexOf(x)===i;}).map(function(x){return WAY[x];}))+' facing shores':'';}
    function till(al){return al.end?' until '+at(al.to,1):'';}
    var rows=D.b.map(function(b){
      var n={zone:b.z,facing:b.f,isl:D.k},hit=nwsFind(al,n,now)||nwsFind(al,n,now,now+DAY),o={b:b,al:hit,r:pi<0||!b.r?null:b.r[pi],x:pi<0||!b.r?null:b.r[pi+1]||null};
      if(hit){
        var w=shores(hit),k=hit.ev+hit.from+'|'+hit.to+'|'+w,s=seen[k],nx=hit.from<=now?nwsNext(al,hit,n):null;
        if(!s){s=seen[k]={a:hit,w:w,nx:[]};said.push(s);}
        if(nx&&!s.nx.some(function(x){return x.t===nx.ev+nx.to+shores(nx);}))s.nx.push({a:nx,t:nx.ev+nx.to+shores(nx)});
      }
      return o;
    });
    said.sort(function(p,q){return (q.a.warn-p.a.warn)||(p.a.from-q.a.from);});
    said.forEach(function(s){
      var one=s.nx.filter(function(x){return x.a.ev===s.a.ev&&shores(x.a)===s.w;})[0];   // two of one kind in a row read as one
      s.t=s.a.ev+s.w+(s.a.from<=now?till(one?one.a:s.a):' from '+at(s.a.from));
      s.nx.filter(function(x){return x!==one;}).sort(function(p,q){return (q.a.warn-p.a.warn)||(p.a.from-q.a.from);}).forEach(function(x){var w=shores(x.a);s.t+=', then a '+x.a.ev+(w===s.w?'':w)+till(x.a);});
    });
    var alert=said.map(function(s){return s.t;}).join('. ');
    var me={isl:D.k},big=nwsFind((al||[]).filter(function(x){return NWS_WORDS[x.ev];}),me,now),watch=nwsWatch(al,me,now),box='';
    function tell(x,cls,plus){
      var w=NWS_WORDS[x.ev];
      return '<div class="cn-alert'+cls+'"><b>'+esc(x.ev)+' in effect for '+esc(D.n)+till(x)+'. '+w.call+'.</b> '+w.why+' '+w.act+(plus?' A '+plus.ev+' is in effect as well'+till(plus)+'. '+NWS_WORDS[plus.ev].why:'')+(/^Tsunami/.test(x.ev)?' Map of the evacuation zones: <a href="https://tsunami.coast.noaa.gov/" rel="noopener">tsunami.coast.noaa.gov</a>.':'')+' Source: '+HFO+'.</div>';
    }
    if(big)box=tell(big,'',watch&&watch.ev==='Hurricane Watch'&&/^Tropical/.test(big.ev)?watch:null);
    else if(watch)box=tell(watch,' cn-wait');
    var floods=[],flash;
    fl=(fl||[]).filter(function(x){return nwsFloodRank(x)>0;});
    flash=nwsFlood(fl.filter(function(x){return nwsFloodRank(x)>2;}),me,now);
    if(flash)floods.push({a:flash,l:[]});
    rows.forEach(function(o){
      var p={isl:D.k,lat:o.b.la,lon:o.b.lo,km:3},x=o.fl=nwsFlood(fl,p,now)||nwsFlood(fl,p,now,now+DAY),s;
      if(!x)return;
      s=floods.filter(function(f){return f.a.ev===x.ev&&(f.a===flash&&x.from<=now||f.a.from===x.from&&f.a.to===x.to);})[0];
      if(!s)floods.push(s={a:x,l:[]});
      if(!big&&!o.al&&o.b.c!=='noswim'&&!o.b.shut)s.l.push(o);
    });
    floods.sort(function(p,q){return nwsFloodRank(q.a)-nwsFloodRank(p.a)||p.a.from-q.a.from;});
    function flood(red){
      return floods.filter(function(f){return red===nwsFloodRank(f.a)>1;}).map(function(f){
        var x=f.a,w=NWS_FLOOD[x.ev],n=f.l.length;
        return '<div class="cn-alert'+(red?'':' cn-wait')+'"><b>'+esc(x.ev)+' for '+(x.area.length?'part of ':'')+esc(D.n)+(x.from<=now?till(x):' from '+at(x.from))+'. '+w.call+'.</b> '
          +(n&&x.area.length?(n>1?'The '+n+' '+kind+'beaches':'The '+kind+'beach')+' in that area or close to it '+(n>1?'stand':'stands')+' apart in the list below. ':'')+w.why+' '+w.act+' Source: '+HFO+'.</div>';
      }).join('');
    }
    var W=wa&&Array.isArray(wa.adv)?wa:D.wa,read=W?Date.parse(W.at):0,adv=W?dohRead(W,D.k,read):null,riv=wa&&now-Date.parse(wa.at)<=108e5&&wa.rivers||{};
    rows.forEach(function(o){o.wt=dohFor(adv,o.b.i);o.ws=dohStop(o.wt,o.b.sm);o.rv=!!(o.b.sm&&riv[o.b.i]&&riv[o.b.i].high);});
    function water(){
      var s='';
      ['brown','sewage','bacteria'].forEach(function(t){
        var l=rows.filter(function(o){return o.wt.some(function(x){return x.type===t&&!x.wide;});}).map(function(o){return a(o.b);}),
          wide=(adv||[]).filter(function(x){return x.wide&&x.type===t;})[0],why=DOH_WORDS[t][1].replace('here today','there');
        if(l.length)s+=' <b>'+DOH_WORDS[t][0]+' at '+list(l.length>6?l.slice(0,5).concat(l.length-5+' more beaches'):l)+'.</b> '+why;
        if(wide)s+=' <b>'+DOH_WORDS[t][0]+' for the whole island'+(wide.posted?', posted '+dohDay(wide.posted,now,1):'')+'.</b> '+(t==='brown'?DOH_WIDE.replace('This covers the whole island. ',''):why);
      });
      return s&&'<div class="cn-alert cn-wait">'+s.slice(1)+' Source: <a href="'+DOH_URL+'" rel="noopener">Hawaiʻi Department of Health</a>, read at '+at(read)+'. <a href="/hawaii/brown-water-advisory-'+(D.k==='hawaii'?'big-island':D.k)+'">Every place on its list</a>.</div>';
    }

    function up(r,e){return r?r[e]:99;}
    function low(p,q){return up(p.r,1)-up(q.r,1)||up(p.r,0)-up(q.r,0)||up(p.x,1)-up(q.x,1)||(p.b.v==null)-(q.b.v==null)||p.b.v-q.b.v||(!p.b.g)-(!q.b.g)||(p.b.n<q.b.n?-1:1);}
    var under=rows.filter(function(o){return o.al;}).sort(low),never=rows.filter(function(o){return !o.al&&o.b.c==='noswim';}).sort(low),
      shut=rows.filter(function(o){return !o.al&&o.b.c!=='noswim'&&o.b.shut;}).sort(low),
      wet=rows.filter(function(o){return !o.al&&o.b.c!=='noswim'&&!o.b.shut&&o.fl;}).sort(low),
      dry=rows.filter(function(o){return !o.al&&o.b.c!=='noswim'&&!o.b.shut&&!o.fl;}).sort(low),
      foul=dry.filter(function(o){return o.ws;}),runs=dry.filter(function(o){return !o.ws&&o.rv;}),open=dry.filter(function(o){return !o.ws&&!o.rv;});
    var h=box+flood(true),when=(part(now)==='overnight'?'Early '+day(now):day(now)+', '+part(now)),mo=+fmt(now,{month:'numeric'}),winter=mo>=11||mo<=3;
    if(said.length&&!big)h+='<div class="cn-alert"><b>'+said.map(function(s){return esc(s.t)+'.';}).join(' ')+'</b> Stay out of the water at every '+kind+'beach '+(said.length>1?'they cover':'it covers')+' ('+under.length+' on this list), even where it looks calm. Source: '+HFO+'.</div>';
    h+=flood(false)+(big?'':water());
    if(!fresh)h+='<div class="cn-alert cn-wait">Surf alerts could not be read at '+clock(now)+' '+day(now)+'. Look at '+HFO+' before you go in.</div>';
    var use=open.filter(function(o){return o.b.c==='swim'&&o.b.g&&!(winter&&o.b.w)&&!(o.b.off&&o.b.off.indexOf(new Date(now-36e6).getUTCDay())>=0);});
    function shore(o){return esc(o.b.o)+' facing shores'+(o.b.a?' '+esc(o.b.a):'');}
    function towers(l){
      var top=l.filter(function(o){return l[0].r?o.r&&o.r[1]===l[0].r[1]&&o.r[0]===l[0].r[0]:o.b.v-l[0].b.v<=0.5;}),show=top.slice(0,4),same=show.every(function(o){return o.b.g===show[0].b.g;});
      return list(show.map(function(o){return a(o.b)+(same?'':' ('+esc(o.b.g)+')');}))+(same?', '+(show.length>1?'each ':'')+esc(show[0].b.g):'')+(top.length>show.length?'. '+(top.length-show.length)+' more in the list':'');
    }
    if(big);
    else if(!open.length)h+='<p class="cn-a"><b>'+esc(when)+': every '+esc(D.n)+' '+kind+'beach in this guide '+[].concat(under.length?'is under a surf alert':[],wet.length?'is under a flood alert':[],foul.length?'is under a State water advisory':[],runs.length?'has a river running high beside it':[],shut.length?'is closed':[],never.length?'is not a swimming beach':[]).join(', ').replace(/, ([^,]*)$/,' or $1')+'.</b></p>';
    else if(pi>=0&&open[0].r){
      var blind=open.filter(function(o){return !o.r;}).length,lo=open.filter(function(o){return !o.b.hz&&o.r;})[0]||open[0],rest=F.s.filter(function(s){return !(s.o===lo.b.o&&(s.a||'')===(lo.b.a||''));}).sort(function(p,q){return p.r[pi][1]-q.r[pi][1];});
      var lower=function(s){return s.r[pi][1]<lo.r[1]||(s.r[pi][1]===lo.r[1]&&s.r[pi][0]<lo.r[0]);},why=function(s){
        var on=rows.filter(function(o){return o.b.o===s.o&&(o.b.a||'')===(s.a||'');});
        return !on.length?', where this guide has no '+kind+'beach':on.some(function(o){return o.al&&o.b.c!=='noswim';})?', where the beaches are under a surf alert':on.some(function(o){return wet.indexOf(o)>=0;})?', where the beaches are under a flood alert or close to one':on.some(function(o){return foul.indexOf(o)>=0;})?', where the beaches are under a State water advisory':on.some(function(o){return runs.indexOf(o)>=0;})?', where a river beside the beaches is running high':on.some(function(o){return shut.indexOf(o)>=0;})?', where '+list(on.filter(function(o){return shut.indexOf(o)>=0;}).map(function(o){return esc(o.b.n);}))+(on.filter(function(o){return shut.indexOf(o)>=0;}).length>1?' are':' is')+' closed':', where the beaches are not for swimming or carry a hazard warning';
      };
      h+='<p class="cn-a"><b>'+esc(when)+': the lowest surf '+(kind||rest.some(lower)?'at '+esc(D.n)+' '+(kind||'swimming ')+'beaches':'on '+esc(D.n))+' is forecast on '+shore(lo)+', '+ft(lo.r,1)+'.</b>'
        +(lo.x&&lo.x[1]>=lo.r[1]+2?' It builds there to '+ft(lo.x,1)+' after that.':'')
        +(lo.r[1]>4?' That is not small surf, so ask the lifeguard before you go in.':'')+'</p>';
      if(blind)h+='<p class="cn-p">The forecast for '+blind+' of the beaches below could not be read, so this answer leaves '+(blind>1?'them':'it')+' out.</p>';
      if(fresh&&use.length&&use[0].r){
        var same=use[0].r[1]===lo.r[1],its=rows.filter(function(o){return o.b.o===lo.b.o&&(o.b.a||'')===(lo.b.a||'')&&o.b.c==='swim'&&o.b.g;}),
          gone=[].concat(its.some(function(o){return o.al||o.fl;})?'under an alert':[],its.some(function(o){return foul.indexOf(o)>=0;})?'under a State water advisory':[],its.some(function(o){return runs.indexOf(o)>=0;})?'beside a river running high':[],its.some(function(o){return !o.al&&!o.fl&&(o.b.shut||(o.b.off&&o.b.off.indexOf(new Date(now-36e6).getUTCDay())>=0));})?'closed today':[],its.some(function(o){return !o.al&&!o.fl&&winter&&o.b.w;})?'known for big surf in winter':[],its.some(function(o){return !o.r;})?'among those without a forecast':[]);
        h+='<p class="cn-p">'+(same?'Swimming beaches there with a lifeguard tower: '+towers(use)+'.':(its.length?(its.length>1?'The swimming beaches there with a lifeguard tower are ':'The swimming beach there with a lifeguard tower is ')+gone.join(' or ')+'. The lowest forecast at another one with a tower is ':'No swimming beach there has a lifeguard tower. The lowest forecast at one that does is ')+ft(use[0].r,1)+', on '+shore(use[0])+': '+towers(use)+'.')+'</p>';
      }
      h+='<p class="cn-p">Other shores: '+rest.map(function(s){return esc(s.o)+' facing'+(s.a?' '+esc(s.a):'')+', '+ft(s.r[pi],1)+(lower(s)?why(s):'');}).join('; ')+'. This is the '+HFO+' surf forecast of '+clock(F.at)+' '+day(F.at)+', the full face of the wave.</p>';
    }else{
      h+='<p class="cn-a"><b>'+esc(when)+': the Weather Service surf forecast for '+esc(D.n)+' could not be read.</b> The list below is in order of our own reading only.</p>';
      if(fresh&&use.length&&use[0].b.v!=null)h+='<p class="cn-p">Lowest surf by our reading, at a swimming beach with a lifeguard tower: '+towers(use)+'.</p>';
    }
    if(!big&&!adv&&use.length)h+='<p class="cn-p">The State\'s water advisories could not be read. Look at the <a href="'+DOH_URL+'" rel="noopener">Hawaiʻi Department of Health list</a> before you go in.</p>';
    if(!big)h+='<p class="cn-s">The lowest number is not a verdict. Currents, shorebreak and rocks differ from beach to beach, so open the beach\'s page and ask the lifeguard before you go in.</p>';

    var top=h;
    h='';
    function row(o){
      var b=o.b;
      return '<tr><td>'+a(b)+'<small>'+esc(b.s)+(b.shut?', park closed ('+esc(b.shut)+')':b.g?', lifeguard '+esc(b.g):b.t?', '+esc(b.t):', no lifeguard')+o.wt.filter(function(x){return !x.wide;}).map(function(x){return '. '+DOH_WORDS[x.type][0]+(x.posted?' since '+dohDay(x.posted,now):'');}).join('')+(b.hz&&b.c!=='noswim'?'. Known hazards there on any day':'')+'</small></td><td>'+(o.r&&!big?ft(o.r):'n/a')+'</td><td>'
        +(o.al?o.al.ev.split(' ').pop():b.v==null?'n/a':b.v.toFixed(1)+' ft')+'</td><td>'+(b.d==null?'n/a':Math.round(b.d)+' mph')+'</td></tr>';
    }
    function group(t,l){return l.length?(t?'<tr class="cn-g"><th colspan="4">'+t+'</th></tr>':'')+l.map(row).join(''):'';}
    var p0=pi<0?'':' '+(part(now)==='overnight'?'overnight':part(now)==='evening'?'tonight':'this '+part(now));
    h+='<h2>Every '+esc(D.n)+' '+kind+'beach'+(big?'':', lowest surf first')+'</h2><div data-nosnippet><table class="cn-t"><tr><th>Beach</th><th>Surf forecast'+p0+'</th><th>Our reading</th><th>Wind</th></tr>'
      +group('',open)+group(big?'Under the '+big.ev+': '+NWS_WORDS[big.ev].call.replace(/^./,function(c){return c.toLowerCase();}):'Under a surf alert: stay out of the water',under)+(big?'':group('Under a flood alert or close to one: stay away from streams and brown water',wet)+group('Under a State water advisory: stay out of the water',foul)+group('A river beside it is running high: brown water is likely',runs))+group('Park closed until further notice',shut)+group('Not swimming beaches, whatever the numbers say',never)+'</table></div>';
    h+='<p class="cn-s">Surf forecast: the Weather Service\'s, for the whole shore a beach faces, and the higher one when it faces between two. It is the full face of the wave. Our reading: the sea that reaches that one beach, from the Open-Meteo wave model, '
      +(D.at?'read at '+clock(D.at)+' '+day(D.at):'at a time the feed did not give')+'. A wave can stand higher as it breaks, so the two differ. Readings, not a verdict.</p>';
    return {top:top,list:h,alert:alert,box:box,ev:(big||watch||{}).ev||''};
  }
  var box=document.getElementById('calm-now'),list=document.getElementById('calm-list'),rec=document.getElementById('calm-data');
  if(!box||!list||!rec||!window.fetch)return;
  var D=JSON.parse(rec.textContent),al=D.al||[],fl=[],wa=null,fresh=null,busy=false,readAt=0,MAX=27e5;
  function draw(){
    if(fresh===null)return;
    var now=Date.now(),r=calmNow(D,al,fresh&&now-readAt<=MAX,now,fl,wa);
    if(box.innerHTML!==r.top)box.innerHTML=r.top;
    if(list.innerHTML!==r.list)list.innerHTML=r.list;
  }
  function getAlerts(){
    if(busy)return;
    busy=true;
    var o={cache:'no-store'},t=0;
    try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},6000);}catch(e){}
    fetch('/api/wx?k=alerts',o).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){
      clearTimeout(t);busy=false;
      var l=nwsRead(j),at=j?Math.min(Date.now(),Date.parse(j.at)||0):0;
      fresh=!!(l&&at&&Date.now()-at<=MAX);
      if(fresh){al=l;fl=nwsFloods(j)||[];readAt=at;}
      draw();
    });
  }
  function getWater(){
    fetch('/api/water?island='+D.k).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){if(j&&j.island===D.k){wa=j;draw();}});
  }
  function getWaves(){
    var q=function(k){return D.b.map(function(b){return b[k];}).join(',');},base='latitude='+q('la')+'&longitude='+q('lo')+'&timezone=Pacific%2FHonolulu&forecast_days=1';
    var ask=function(u){return fetch(u).then(function(r){return r.ok?r.json():null;});};
    Promise.all([ask('https://api.open-meteo.com/v1/forecast?'+base+'&current=wind_speed_10m&wind_speed_unit=mph'),
      ask('/api/wx?k=surf&island='+D.k)]).then(function(d){
      var w=[].concat(d[0]||[]),m=d[1]&&d[1].b,at=m?Date.parse(d[1].time+':00-10:00'):0;
      if(w.length!==D.b.length||!(Date.now()-at<=72e5)||!D.b.some(function(b){return m[b.i]&&m[b.i][0]!=null;}))return;
      D.b.forEach(function(b,i){
        var v=m[b.i]&&m[b.i][0],s=w[i].current&&w[i].current.wind_speed_10m;
        b.v=v==null?null:v;b.d=s==null?null:s;
      });
      D.at=at;
      draw();
    }).catch(function(){});
  }
  getAlerts();getWater();getWaves();
  setInterval(getAlerts,3e5);
  setInterval(function(){if(!document.hidden)getWater();},9e5);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-readAt>3e5)getAlerts();});
})();
