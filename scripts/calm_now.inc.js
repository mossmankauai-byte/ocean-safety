  // WHERE THE WATER IS CALMEST. The answer at the top of the four island pages. One function writes it for the
  // daily job (scripts/calm_now.mjs) and again in the visitor's browser (assets/calm-now.js), so the page says the
  // same thing with scripts on or off. It needs the matchers for surf and flood alerts (scripts/nws_surf.inc.js, nws_flood.inc.js)
  // and the State's water advisories (state_water.inc.js) above it.
  //
  // calmNow(D, al, fresh, now, fl, wa) returns {top, list, alert, box, ev}: the answer, every beach in a table, the alerts in
  // words, and the part of the answer about a tsunami or a storm alert with the name of that alert.
  //   D      the island's record, written into the page by scripts/prerender_conditions.py. D.q names the kind of
  //          beach when the page lists only some of them ("snorkel" on the snorkel conditions pages)
  //   al     surf alerts from nwsRead. fresh: they were read just now, not left over from an earlier check
  //   fl     flood alerts from nwsFloods. Only the browser has them: they last hours, and the daily job's words stand for longer
  //   wa     what /api/water?island= answered just now. Without it the State's water advisories are the ones the daily job left in the
  //          record (D.wa). They stay open for days or weeks, and the page names the time they were read
  // Rules: the alert comes first. Beaches are listed by the Weather Service's surf forecast for their shore, lowest
  // first, then by our model reading. Nothing is called calm or safe. A beach under an alert now or in the next 24
  // hours, a beach whose park is closed (b.shut, who says so and the date), and a beach we never send swimmers to, is
  // kept out of the list. No fresh alerts, no beach picked. The page
  // never says there is no alert: Google can show a sentence for a week, past the next warning.
  // A tsunami or a storm alert covers the whole island. The answer is then what to do, and no beach is named. Under a
  // storm watch that comes first and the answer follows.
  // A Flash Flood Warning on the island is said on the page wherever it is. A beach in or close to the area of a flood warning or
  // advisory is no pick and has a part of the list to itself. A flood watch is on the pages of the beaches where a stream comes out.
  // So does a beach that a State water advisory closes, and one where a stream reaches the sea (b.sm) while its river gauge runs high.
  function calmNow(D,al,fresh,now,fl,wa){
    var DAY=864e5,tz='Pacific/Honolulu',HFO='<a href="https://www.weather.gov/hfo/" rel="noopener">National Weather Service Honolulu</a>';
    function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
    function fmt(t,o){o.timeZone=tz;return new Date(t).toLocaleString('en-US',o).replace(/\s/g,' ');}
    function clock(t){return fmt(t,{hour:'numeric',minute:'2-digit'})+' HST';}
    // Midnight reads as either night, so an end there (end) is 11:59 PM of the day before, and a start is 12:01 AM.
    function at(t,end){if(t%864e5===36e6)t+=end?-6e4:6e4;return clock(t)+' '+day(t);}
    function day(t){return fmt(t,{weekday:'long',month:'long',day:'numeric'});}
    function hour(t){return +fmt(t,{hour:'numeric',hourCycle:'h23'});}
    function part(t){var h=hour(t);return h<5?'overnight':h<12?'morning':h<18?'afternoon':'evening';}
    function ft(r,long){return (r[0]===r[1]?r[0]:r[0]+' to '+r[1])+(long?' feet':' ft');}
    function list(a){return a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
    function a(b){return '<a href="'+esc(b.h)+'">'+esc(b.n)+'</a>';}
    var F=D.srf,pi=-1,i,kind=D.q?esc(D.q)+' ':'';
    if(F)for(i=0;i<F.p.length;i++)if(now>=F.p[i][0]&&now<F.p[i][1])pi=i;

    // The alerts over this island, each once, with the shores the bulletin names and the alert that follows it there.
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
    // plus: a Hurricane Watch out beside a tropical storm alert. It adds what it is about, never its own call, which is the weaker one.
    function tell(x,cls,plus){
      var w=NWS_WORDS[x.ev];
      return '<div class="cn-alert'+cls+'"><b>'+esc(x.ev)+' in effect for '+esc(D.n)+till(x)+'. '+w.call+'.</b> '+w.why+' '+w.act+(plus?' A '+plus.ev+' is in effect as well'+till(plus)+'. '+NWS_WORDS[plus.ev].why:'')+(/^Tsunami/.test(x.ev)?' Map of the evacuation zones: <a href="https://tsunami.coast.noaa.gov/" rel="noopener">tsunami.coast.noaa.gov</a>.':'')+' Source: '+HFO+'.</div>';
    }
    if(big)box=tell(big,'',watch&&watch.ev==='Hurricane Watch'&&/^Tropical/.test(big.ev)?watch:null);
    else if(watch)box=tell(watch,' cn-wait');

    // o.fl: the flood alert at a beach, now or within 24 hours. floods: each once, with a Flash Flood Warning for the island first.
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
    // In red a warning, before the surf alerts. An advisory comes after them.
    function flood(red){
      return floods.filter(function(f){return red===nwsFloodRank(f.a)>1;}).map(function(f){
        var x=f.a,w=NWS_FLOOD[x.ev],n=f.l.length;
        return '<div class="cn-alert'+(red?'':' cn-wait')+'"><b>'+esc(x.ev)+' for '+(x.area.length?'part of ':'')+esc(D.n)+(x.from<=now?till(x):' from '+at(x.from))+'. '+w.call+'.</b> '
          +(n&&x.area.length?(n>1?'The '+n+' '+kind+'beaches':'The '+kind+'beach')+' in that area or close to it '+(n>1?'stand':'stands')+' apart in the list below. ':'')+w.why+' '+w.act+' Source: '+HFO+'.</div>';
      }).join('');
    }

    // o.wt: the State's water advisories that speak of a beach, o.ws: the one that closes it, o.rv: a river gauge that runs high.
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

    // The answer.
    var h=box+flood(true),when=(part(now)==='overnight'?'Early '+day(now):day(now)+', '+part(now)),mo=+fmt(now,{month:'numeric'}),winter=mo>=11||mo<=3;
    if(said.length&&!big)h+='<div class="cn-alert"><b>'+said.map(function(s){return esc(s.t)+'.';}).join(' ')+'</b> Stay out of the water at every '+kind+'beach '+(said.length>1?'they cover':'it covers')+' ('+under.length+' on this list), even where it looks calm. Source: '+HFO+'.</div>';
    h+=flood(false)+(big?'':water());
    if(!fresh)h+='<div class="cn-alert cn-wait">Surf alerts could not be read at '+clock(now)+' '+day(now)+'. Look at '+HFO+' before you go in.</div>';
    // Beaches a visitor can use: a swimming beach, a tower with set hours, open that day, not a north shore beach in winter.
    var use=open.filter(function(o){return o.b.c==='swim'&&o.b.g&&!(winter&&o.b.w)&&!(o.b.off&&o.b.off.indexOf(new Date(now-36e6).getUTCDay())>=0);});
    function shore(o){return esc(o.b.o)+' facing shores'+(o.b.a?' '+esc(o.b.a):'');}
    function towers(l){
      var top=l.filter(function(o){return l[0].r?o.r&&o.r[1]===l[0].r[1]&&o.r[0]===l[0].r[0]:o.b.v-l[0].b.v<=0.5;}),show=top.slice(0,4),same=show.every(function(o){return o.b.g===show[0].b.g;});
      return list(show.map(function(o){return a(o.b)+(same?'':' ('+esc(o.b.g)+')');}))+(same?', '+(show.length>1?'each ':'')+esc(show[0].b.g):'')+(top.length>show.length?'. '+(top.length-show.length)+' more in the list':'');
    }
    if(big);
    else if(!open.length)h+='<p class="cn-a"><b>'+esc(when)+': every '+esc(D.n)+' '+kind+'beach in this guide '+[].concat(under.length?'is under a surf alert':[],wet.length?'is under a flood alert':[],foul.length?'is under a State water advisory':[],runs.length?'has a river running high beside it':[],shut.length?'is closed':[],never.length?'is not a swimming beach':[]).join(', ').replace(/, ([^,]*)$/,' or $1')+'.</b></p>';
    else if(pi>=0&&open[0].r){
      // blind: beaches on the list whose part of the forecast could not be read.
      var blind=open.filter(function(o){return !o.r;}).length,lo=open.filter(function(o){return !o.b.hz&&o.r;})[0]||open[0],rest=F.s.filter(function(s){return !(s.o===lo.b.o&&(s.a||'')===(lo.b.a||''));}).sort(function(p,q){return p.r[pi][1]-q.r[pi][1];});
      // A shore can be forecast lower still and have no beach to send anyone to. Then the answer is about the beaches,
      // not the whole island, and the list of other shores says why that one was passed over.
      var lower=function(s){return s.r[pi][1]<lo.r[1]||(s.r[pi][1]===lo.r[1]&&s.r[pi][0]<lo.r[0]);},why=function(s){
        var on=rows.filter(function(o){return o.b.o===s.o&&(o.b.a||'')===(s.a||'');});
        return !on.length?', where this guide has no '+kind+'beach':on.some(function(o){return o.al&&o.b.c!=='noswim';})?', where the beaches are under a surf alert':on.some(function(o){return wet.indexOf(o)>=0;})?', where the beaches are under a flood alert or close to one':on.some(function(o){return foul.indexOf(o)>=0;})?', where the beaches are under a State water advisory':on.some(function(o){return runs.indexOf(o)>=0;})?', where a river beside the beaches is running high':on.some(function(o){return shut.indexOf(o)>=0;})?', where '+list(on.filter(function(o){return shut.indexOf(o)>=0;}).map(function(o){return esc(o.b.n);}))+(on.filter(function(o){return shut.indexOf(o)>=0;}).length>1?' are':' is')+' closed':', where the beaches are not for swimming or carry a hazard warning';
      };
      h+='<p class="cn-a"><b>'+esc(when)+': the lowest surf '+(kind||rest.some(lower)?'at '+esc(D.n)+' '+(kind||'swimming ')+'beaches':'on '+esc(D.n))+' is forecast on '+shore(lo)+', '+ft(lo.r,1)+'.</b>'
        +(lo.x&&lo.x[1]>=lo.r[1]+2?' It builds there to '+ft(lo.x,1)+' after that.':'')
        +(lo.r[1]>4?' That is not small surf, so ask the lifeguard before you go in.':'')+'</p>';
      if(blind)h+='<p class="cn-p">The forecast for '+blind+' of the beaches below could not be read, so this answer leaves '+(blind>1?'them':'it')+' out.</p>';
      if(fresh&&use.length&&use[0].r){
        // its: the swimming beaches with a tower on the shore with the lowest surf. All of them can be left out today, and then it says why.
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

    // One row for each beach.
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
