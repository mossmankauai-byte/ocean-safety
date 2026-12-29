  // HOW A DAY LOOKS FOR A BOAT TRIP OR A HELICOPTER FLIGHT: the answer on the eight pages in /<island>/tours/ (scripts/build_tour_day_pages.py).
  // The call for a day is the app's own: its functions stand above this, copied out of index.html by scripts/tour_day.mjs, and the
  // rules are those of the tour cards. Here is only what the page says of it. The daily job writes it (tour_day.mjs), the browser
  // again when the page is opened (tour_day_live.inc.js).
  // A page says how the weather looks, never that a boat or a flight is running: only the company knows that.
  var BADGE={yes:['Good','td-y'],maybe:['Mixed','td-m'],no:['Rough','td-n']},NO_FLY='Poor';
  function tdEsc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
  function tdDay(date,o){return new Date(date+'T12:00:00Z').toLocaleDateString('en-US',Object.assign({timeZone:'UTC'},o));}
  function tdIn(mm){return mm<.25?'none':mm<2.54?'under 0.1 in':(mm/25.4).toFixed(1)+' in';}
  function tdList(l){return l.length<3?l.join(' and '):l.slice(0,-1).join(', ')+' and '+l[l.length-1];}
  function tdCap(s){return s.charAt(0).toUpperCase()+s.slice(1);}

  // px: the answer of /api/wx?k=live for one place. False when the seven days cannot be read off it: no wind, rain or cloud is no good day.
  function tdLoad(px){
    FORECAST=null;window._streamQ=px&&px.q||null;
    var w=px&&px.w,d=w&&w.daily;
    if(!d||!Array.isArray(d.time)||!w.current||typeof w.current.time!=='string')return false;
    var k=d.time.indexOf(new Date(Date.now()-36e6).toISOString().slice(0,10)),full=['wind_speed_10m_max','precipitation_sum','cloud_cover_mean'].every(function(n){
      return k>=0&&Array.isArray(d[n])&&d[n].slice(k,k+7).length===7&&d[n].slice(k,k+7).every(Number.isFinite);});
    // An answer from yesterday has another today in it. The app starts at the day of the answer, a page at the day it is read.
    if(!full||w.current.time.slice(0,10)!==d.time[k])return false;
    FORECAST=tdForecast(px);
    return FORECAST.length===7;
  }
  // The call of one trip on day i, by the weather alone: whether the tour runs that day is asked for the links below (runs).
  function tdCall(t,i,runs){
    var f=FORECAST[i],c={es:f.es,surf_unknown:!!f.surf_unknown,nws:null,nws_soon:null,wind:f.wind,brown:f.brown,cloud:f.cloud,precip:f.precip,precip_chance:f.precip_chance,uv:f.uv,day_idx:i};
    var own=t.category==='water'?_tourSea(t,c):0;
    // No reading of the sea off that shore is no good day, and it is said.
    if(own===null)return {level:'maybe',reason:'The sea could not be read for this day. Ask the company',blind:1};
    return matchTour(runs?t:Object.assign({},t,{runs:null}),c);
  }
  function tdBadge(m,air){var b=BADGE[m.level];return '<b class="td-b '+b[1]+'">'+(m.level==='no'&&air?NO_FLY:b[0])+'</b>';}
  function tdSea(m){return m.es==null?'':m.es.toFixed(1)+' ft';}
  // [the word, the trips it is for, the level], good first
  function tdSum(rows,calls,air){
    var by={yes:[],maybe:[],no:[]},say={yes:'good',maybe:'mixed',no:air?'poor':'rough'},out=[];
    rows.forEach(function(r,i){by[calls[i].level].push(r.short);});
    ['yes','maybe','no'].forEach(function(k){if(by[k].length)out.push([say[k],by[k],k]);});
    return out;
  }

  // The sign beside the word, so that nobody has to go by the color: a tick, a triangle, a cross (Lucide, lucide.dev, ISC licence)
  var SIGN={yes:'<circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 5-6"/>',maybe:'<path d="M12 3 2 21h20Z"/><path d="M12 10v5M12 18v.01"/>',no:'<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>'};
  function tdSign(k){return '<svg class="td-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+SIGN[k]+'</svg>';}
  function tdWord(m,air){return m.level==='no'&&air?NO_FLY:BADGE[m.level][0];}
  // Which of our limits a day went over, in a word: the rule that gave the reason
  var CAUSE={bigSurf:'Waves',windAbove:'Wind',rainActive:'Rain',rainLikely:'Rain',cloudAbove:'Cloud',brown:'Runoff'};
  function tdCause(m,r){return m.level==='yes'?'':m.blind?'No data':/not checked/.test(m.reason)?'No check':(r.tour.why||{})[m.reason]||'Alert';}
  function tdSky(mm,cloud){return mm>=.25?['cond-rain',mm<2.54?'Light rain':'Rain']:cloud>60?['cond-cloudy','Cloudy']:cloud>25?['cond-cloudy','Some cloud']:['cond-clear','Clear'];}
  // A height beside a person of 5 feet 6. A forecast is off by more than an inch, so the words are round.
  function tdBody(ft){return ft<=1.7?'About knee high or less':ft<=3.3?'About waist high':ft<=4.7?'About shoulder high':ft<=6.5?'About as tall as a person':ft<=8.7?'Taller than a person':ft<=12.5?'About twice as tall as a person':'More than twice as tall as a person';}
  var TDINK='stroke="#3a2415" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"',TDWAVE='viewBox="6 20 116 87"><image href="/icons/drawn/cond-big-surf.webp" width="128" height="128"/></svg>';
  var TDME='<path d="M-6-25L-6.5-1.5H-1.5L0-19L1.5-1.5H6.5L6-25Z" fill="#fdf2d6"/><path d="M-6.5-29H6.5L7-15.5H1L0-20L-1-15.5H-7Z" fill="#0b485b"/>'
      +'<path d="M-6-41C-10-39-10.5-33-10-25.5L-7.2-25.5L-6-34ZM6-41C10-39 10.5-33 10-25.5L7.2-25.5L6-34Z" fill="#fdf2d6"/><path d="M-6-41.5C-3-43.5 3-43.5 6-41.5L6.5-28H-6.5Z" fill="#e2a332"/>'
      +'<circle cy="-49" r="5" fill="#fdf2d6"/><path d="M-5-49.5C-5.5-57 5.5-57 5-49.5C2-52.5-2-52.5-5-49.5Z" fill="#3a2415"/>';
  // The wave is our own drawing of big surf (icons/drawn), cut to its ink and set to the height beside a person of 5.5 feet, in the same pen.
  function tdTall(ft){
    var s=84/Math.max(ft,7),h=ft*s,w=h*116/87,y=96;
    return '<div class="td-k"><svg viewBox="0 0 190 104" role="img" aria-label="'+tdBody(ft)+'"><svg x="'+(66-w/2).toFixed(1)+'" y="'+(y-h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" '+TDWAVE
      +'<path d="M4 '+y+'H186" stroke="#3a2415" stroke-width="1.5" stroke-linecap="round"/><g transform="translate(158 '+y+') scale('+(s/10).toFixed(3)+')" '+TDINK+'>'
      +TDME+'</g></svg><p><b>'+tdSea({es:ft})+' waves</b>'+tdBody(ft)+', at the highest of the day</p></div>';
  }
  // lim: [mixed over, rough over], either can be missing
  function tdMeter(what,v,lim,unit,air){
    if(!lim)return '';
    var a=lim[0],b=lim[1],end=Math.max((b||a)*(b?1.5:1.7),v*1.06),pc=function(n){return +(100*n/end).toFixed(1);},u=unit==='%'?'%':' '+unit,cuts=[a,b].filter(Boolean);
    var parts=[[0,cuts[0],'y']].concat(a?[[a,b||end,'m']]:[]).concat(b?[[b,end,'n']]:[]),bad=air?'poor':'rough';
    return '<div class="td-g" role="img" aria-label="'+what+' '+v+u+'. '+(a?'Mixed over '+a+u+'. ':'')+(b?tdCap(bad)+' over '+b+u+'.':'')+'"><p><span>'+what+'</span><b>'+v+u+'</b></p><div class="td-z">'
      +parts.map(function(z){return '<i class="td-z'+z[2]+'" style="width:'+pc(z[1]-z[0])+'%"></i>';}).join('')+'<u style="left:'+Math.min(pc(v),99)+'%"></u></div><div class="td-e">'
      +parts.map(function(z){return '<span style="left:'+pc((z[0]+z[1])/2)+'%">'+{y:'Good',m:'Mixed',n:tdCap(bad)}[z[2]]+'</span>';}).join('')+cuts.map(function(c){return '<b style="left:'+pc(c)+'%">'+c+'</b>';}).join('')+'</div></div>';
  }
  function tdNext(l,F,d0,air){
    var day=function(j){return tdDay(F[j].date,{weekday:'long',month:'long',day:'numeric'});},j,mix=-1;
    for(j=d0;j<7;j++){if(l[j].level==='yes')return j===d0?'':'Next good day in this forecast: '+day(j)+'.';if(mix<0&&l[j].level==='maybe')mix=j;}
    return 'No good day in this forecast yet. '+(mix<0?'Every day in it is '+(air?'poor':'rough')+'.':mix===d0?'':'The first mixed day is '+day(mix)+'.');
  }
  function tdWeek(r,l,F,d0,top,air,named,told){
    return '<div class="td-q">'+(named?'<h3>'+tdEsc(r.name)+'</h3>'+(l[d0].level==='yes'||told?'':'<p class="td-s">'+(/Alert|No data|No check/.test(tdCause(l[d0],r))?tdEsc(l[d0].reason)+'. ':'')+tdEsc(tdNext(l,F,d0,air))+'</p>'):'')+'<ol class="td-w7">'+(air?'':'<li class="td-me" aria-hidden="true"><b>&nbsp;</b><small>&nbsp;</small><span class="td-u"><svg style="height:calc(var(--w)*'+(.75*5.7/top).toFixed(3)+')" viewBox="-12 -57 24 57" '+TDINK+'>'+TDME+'</svg></span></li>')
      +l.map(function(m,j){
        if(j<d0)return '';
        var v=air?F[j].wind:m.es,w=tdWord(m,air),c=tdCause(m,r),s=air?tdSky(F[j].precip,F[j].cloud):null;
        return '<li class="td-l-'+m.level+'"><b>'+(j?tdDay(F[j].date,{weekday:'short'}):'Today')+'</b><small>'+tdDay(F[j].date,{month:'short',day:'numeric'})+'</small>'+(s?'<img src="/icons/drawn/'+s[0]+'.webp" alt="'+s[1]+'" width="44" height="44">':'')
          +(air?'<em>':'<span class="td-u">'+(v==null?tdSign('maybe'):'<svg class="td-v7" style="width:calc(var(--w)*'+Math.max(.08,Math.min(1,v/top)).toFixed(3)+')" aria-hidden="true" '+TDWAVE)+'</span><em>')+(v==null?'&nbsp;':air?v+' mph':v.toFixed(1)+' ft')+'</em><strong>'+w+'</strong><small>'+(c||'&nbsp;')+'</small></li>';
      }).join('')+'</ol></div>';
  }

  // P: the page (scripts/tour_day.mjs, PAGES). px: {point: answer}. Gives {html, book, lead}, or null when no weather could be read.
  function tourDay(P,px,now){
    var air=P.kind==='air',pts=P.rows.map(function(r){return r.at;}),first=pts[0],i,days=[],at={},hours={};
    window.ACTIVE=ACTIVE={slug:P.isl};
    for(i=0;i<pts.length;i++)if(!(pts[i] in at)){
      if(!tdLoad(px[pts[i]]))return null;
      at[pts[i]]=FORECAST;hours[pts[i]]=px[pts[i]].w;
    }
    // From 5 PM on the day is over for a trip, so the answer is about tomorrow.
    var hst=new Date(now-36e6),d0=hst.getUTCHours()>=17?1:0;
    var calls=P.rows.map(function(r){FORECAST=at[r.at];var l=[];for(var j=0;j<7;j++)l.push(tdCall(r.tour,j));return l;});
    FORECAST=at[first];
    var F=FORECAST,date=F[d0].date,lead=calls.map(function(l){return l[d0];}),sum=tdSum(P.rows,lead,air),halt=nwsHalt(d0);
    var name=(d0?'Tomorrow, ':'')+tdDay(date,{weekday:'long',month:'long',day:'numeric'}),one=P.rows.length===1||P.focus,solo=one||sum.length===1;
    var head=solo?{yes:'a good day for ',maybe:'a mixed day for ',no:air?'a poor day for ':'a rough day for '}[lead[0].level]+(one&&P.rows.length>1?P.rows[0].what:P.what)
      :sum.map(function(s){return s[0]+' for '+tdList(s[1]);}).join(', ');
    var same=lead.every(function(m){return m.reason===lead[0].reason;}),L0=P.rows[0].lim,x0=at[first][d0];
    // The answer: one word with its sign and one sentence, or a line for each call when the trips differ.
    var h='<div class="td-c td-c-'+(solo?lead[0].level:'mix')+'">';
    if(solo)h+='<p class="td-v" aria-hidden="true">'+tdSign(lead[0].level)+'<b>'+tdWord(lead[0],air)+'</b><img src="/icons/drawn/'+(air?'pin-helicopter':'tab-tours')+'.webp" alt="" width="64" height="64"></p><p class="td-a"><b>'+name+': '+head+(halt?'.':' by the forecast.')+'</b></p>';
    else h+='<p class="td-a"><b>'+name+': </b></p>'+sum.map(function(s,i){return '<p class="td-r td-r-'+s[2]+'">'+tdSign(s[2])+'<span><b>'+tdCap(s[0])+' for</b> '+tdEsc(tdList(s[1]))+'</span></p>';}).join('');
    if(solo&&(one||same))h+='<p class="td-p">'+tdEsc(lead[0].reason)+'.</p>';
    if(halt)h+='<p class="td-p">'+tdEsc(NWS_WORDS[halt.ev].call+'. '+NWS_WORDS[halt.ev].act)+'</p>';
    else if(one){
      // What decides the day, on a scale with our limits on it
      h+='<div data-nosnippet>';
      if(air)h+=tdMeter('Wind',x0.wind,L0.windAbove,'mph',air)+tdMeter('Cloud',x0.cloud,L0.cloudAbove,'%',air)+tdMeter('Rain',+(x0.precip/25.4).toFixed(1),L0.rainActive&&L0.rainActive.map(function(v){return v&&+(v/25.4).toFixed(1);}),'in',air);
      else{if(lead[0].es!=null)h+=tdTall(lead[0].es)+tdMeter('Sea',+lead[0].es.toFixed(1),L0.bigSurf,'ft',air);h+=tdMeter('Wind',x0.wind,L0.windAbove,'mph',air);}
      h+='</div>';
    }
    if(!halt&&solo)h+='<p class="td-p td-d">'+tdEsc(tdNext(calls[0],F,d0,air))+'</p>';
    if(!NWS.ok)h+='<p class="td-p td-w">'+(NWS.list.length?'The National Weather Service alerts could not be read again just now. The ones named here are from the last good check.':'The National Weather Service alerts could not be checked just now. Look at <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a> before you go.')+'</p>';
    h+='</div><p class="td-s">A forecast, not a schedule: only the company knows whether '+(air?'a flight goes':'a boat goes out')+'.</p>';
    h+='<div data-nosnippet>';
    // The days ahead: a row for each trip, a wave drawn to the height of the sea for a boat, all on one scale, and the sky for a flight
    var top=air?34:Math.max.apply(null,[9].concat(calls.map(function(l){return Math.max.apply(null,l.slice(d0).map(function(m){return m.es||0;}));})));
    // Under an alert for the whole island nobody is shown a better day. The numbers stay in the table.
    if(!halt){
    h+='<h2>'+(P.rows.length>1?'Which day for which trip':'Which day')+'</h2><p class="td-s">'+(air?'The sky and the strongest wind of each day.':'The waves grow with the sea, drawn to scale beside a person.')+'</p>'
      +P.rows.map(function(r,n){return tdWeek(r,calls[n],at[r.at],d0,top,air,P.rows.length>1,one&&!n);}).join('');
    // The hours: wind lifted by the same amount as the day's, so that the two agree.
    P.rows.filter(function(r,n){return pts.indexOf(r.at)===n;}).forEach(function(r){
      var w=hours[r.at],H=w.hourly||{},k=(H.time||[]).indexOf(date+'T00:00'),part=[['6 to 9 AM',6],['9 AM to noon',9],['Noon to 3 PM',12],['3 to 6 PM',15]];
      if(k<0||!['wind_speed_10m','precipitation','cloud_cover'].every(function(n){return Array.isArray(H[n])&&H[n].slice(k+6,k+18).length===12&&H[n].slice(k+6,k+18).every(Number.isFinite);}))return;
      var cut=function(n,a){return H[n].slice(k+a,k+a+3);},sumOf=function(l){return l.reduce(function(a,b){return a+b;},0);};
      h+='<h2>'+(d0?'Tomorrow':'Today')+' by the hour at '+tdEsc(P.points[r.at])+'</h2><ul class="td-h">'
        +part.map(function(p){var rain=sumOf(cut('precipitation',p[1])),cloud=Math.round(sumOf(cut('cloud_cover',p[1]))/3),s=tdSky(rain,cloud);
          return '<li><b>'+p[0]+'</b><img src="/icons/drawn/'+s[0]+'.webp" alt="" width="52" height="52"><span>'+s[1]+'</span><small>Wind to '+Math.round(Math.max.apply(null,cut('wind_speed_10m',p[1]))+FEED_CAL.wind.addMph)+' mph</small><small>'+(tdIn(rain)==='none'?'No rain':'Rain '+tdIn(rain))+'</small></li>';}).join('')+'</ul>';
    });
    }
    // Every number, for whoever wants them
    h+='<details class="td-f"><summary>All the numbers in a table</summary><table class="td-t td-7"><tr><th>Day</th>'+P.rows.map(function(r){return '<th>'+tdEsc(tdCap(r.head))+'</th>';}).join('')+'</tr>'
      +F.map(function(f,j){
        return j<d0?'': '<tr><td>'+(j?tdDay(f.date,{weekday:'short',month:'short',day:'numeric'}):'Today')+(air?'':'<small>Wind to '+f.wind+' mph</small>')+'</td>'
          +P.rows.map(function(r,n){var m=calls[n][j],x=at[r.at][j];
            return '<td>'+tdBadge(m,air)+'<small>'+(air?'Wind to '+x.wind+' mph<br>Cloud '+x.cloud+'%<br>Rain '+tdIn(x.precip):tdSea(m)?tdSea(m)+' sea':m.blind?'No sea reading':/ (Warning|Advisory|Watch)/.test(m.reason)?'Surf or weather alert':'')+'</small></td>';}).join('')+'</tr>';
      }).join('')+'</table></details>';
    var t=hours[first].current.time,hh=+t.slice(11,13);
    h+='<p class="td-s">Read '+tdDay(t.slice(0,10),{month:'long',day:'numeric'})+' at '+(hh%12||12)+t.slice(13,16)+(hh<12?' AM':' PM')+' HST. Wind, rain and cloud: Open-Meteo, at '+tdEsc(tdList(Object.keys(at).map(function(k){return P.points[k];})))
      +(air?'':'. The sea: its wave model off each coast, the highest of the day')+'. Alerts: National Weather Service.</p></div>';

    // A tour is named only while the forecast has a good day for it that it runs on, and none is under an alert for the whole island.
    var book=nwsHalt(0)||nwsBig()?'':P.rows.concat(P.more||[]).map(function(r){
      FORECAST=at[r.at||first];
      for(var j=r.tour.id?d0:7;j<7;j++){var m=tdCall(r.tour,j,1);if(m.level==='yes')return [r.tour,j,FORECAST[j].date];}
      return null;
    }).filter(Boolean).map(function(x){
      var t=x[0];
      return '<li><a href="/?island='+P.isl+'&amp;tour='+t.id+'">'+tdEsc(t.title)+'</a><small>'+tdEsc(t.place)+'. '+(x[1]?'Next good day in the forecast: '+tdDay(x[2],{weekday:'long',month:'long',day:'numeric'}):'The forecast for today is good')+'.</small></li>';
    }).join('');
    if(book)book='<h2>'+(air?'A flight':'Trips')+' with a good day in this forecast</h2><p class="note">Each opens in our free map, where you can book it. We earn a commission on those bookings, at no extra cost to you, and it changes nothing above.</p><ul class="list td-l">'+book+'</ul>';
    var short=tdDay(date,{month:'short',day:'numeric'});
    return {html:h,book:book,lead:nwsBig()||!NWS.ok?'':short+': '+head+' by the forecast. '};
  }
