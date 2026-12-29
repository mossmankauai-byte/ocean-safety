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
  // "good for Molokini and Lānaʻi, rough for the sunset sail"
  function tdSum(rows,calls,air){
    var by={yes:[],maybe:[],no:[]},say={yes:'good',maybe:'mixed',no:air?'poor':'rough'},out=[];
    rows.forEach(function(r,i){by[calls[i].level].push(r.short);});
    ['yes','maybe','no'].forEach(function(k){if(by[k].length)out.push([say[k],by[k]]);});
    return out;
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
    var name=(d0?'Tomorrow, ':'')+tdDay(date,{weekday:'long',month:'long',day:'numeric'}),one=P.rows.length===1||P.focus;
    var head=one||sum.length===1?(sum.length===1||one?{yes:'a good day for ',maybe:'a mixed day for ',no:air?'a poor day for ':'a rough day for '}[lead[0].level]+(one&&P.rows.length>1?P.rows[0].what:P.what)
      :''):sum.map(function(s){return s[0]+' for '+tdList(s[1]);}).join(', ');
    var why=one||P.rows.length===1?lead[0]:null,same=lead.every(function(m){return m.reason===lead[0].reason;});
    var h='<p class="td-a"><b>'+name+': '+head+(halt?'.':' by the forecast.')+'</b></p>';
    if(why||same)h+='<p class="td-p">'+tdEsc(lead[0].reason)+'.'+(tdSea(lead[0])&&(why||P.rows.length===1)?' The sea on that route is forecast at up to '+tdSea(lead[0])+'.':'')+'</p>';
    if(halt)h+='<p class="td-p">'+tdEsc(NWS_WORDS[halt.ev].call+'. '+NWS_WORDS[halt.ev].act)+'</p>';
    if(!NWS.ok)h+='<p class="td-p td-w">'+(NWS.list.length?'The National Weather Service alerts could not be read again just now. The ones named here are from the last good check.':'The National Weather Service alerts could not be checked just now. Look at <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a> before you book.')+'</p>';
    h+='<p class="td-p">A forecast, not a schedule: only the company knows whether '+(air?'a flight goes':'a boat goes out')+'.</p>';
    h+='<div data-nosnippet>';
    if(P.rows.length>1)h+='<h2>'+(d0?'Tomorrow':'Today')+', trip by trip</h2><table class="td-t"><tr><th>'+(air?'Flights':'Trip')+'</th><th>How it looks</th></tr>'
      +P.rows.map(function(r,n){var m=lead[n];return '<tr><td>'+tdEsc(r.name)+'</td><td>'+tdBadge(m,air)+(tdSea(m)?' '+tdSea(m)+' sea':'')+'<small>'+tdEsc(m.reason)+'</small></td></tr>';}).join('')+'</table>';
    h+='<h2>The days ahead</h2><table class="td-t td-7"><tr><th>Day</th>'+P.rows.map(function(r){return '<th>'+tdEsc(tdCap(r.head))+'</th>';}).join('')+'</tr>'
      +F.map(function(f,j){
        return j<d0?'': '<tr><td>'+(j?tdDay(f.date,{weekday:'short',month:'short',day:'numeric'}):'Today')+(air?'':'<small>Wind to '+f.wind+' mph</small>')+'</td>'
          +P.rows.map(function(r,n){var m=calls[n][j],x=at[r.at][j];
            return '<td>'+tdBadge(m,air)+'<small>'+(air?'Wind to '+x.wind+' mph<br>Cloud '+x.cloud+'%<br>Rain '+tdIn(x.precip):tdSea(m)?tdSea(m)+' sea':m.blind?'No sea reading':/ (Warning|Advisory|Watch)/.test(m.reason)?'Surf or weather alert':'')+'</small></td>';}).join('')+'</tr>';
      }).join('')+'</table>';
    // The hours: wind lifted by the same amount as the day's, so that the two tables agree.
    P.rows.filter(function(r,n){return pts.indexOf(r.at)===n;}).forEach(function(r){
      var w=hours[r.at],H=w.hourly||{},k=(H.time||[]).indexOf(date+'T00:00'),part=[['6 to 9 AM',6],['9 AM to noon',9],['Noon to 3 PM',12],['3 to 6 PM',15]];
      if(k<0||!['wind_speed_10m','precipitation','cloud_cover'].every(function(n){return Array.isArray(H[n])&&H[n].slice(k+6,k+18).length===12&&H[n].slice(k+6,k+18).every(Number.isFinite);}))return;
      var cut=function(n,a){return H[n].slice(k+a,k+a+3);},sumOf=function(l){return l.reduce(function(a,b){return a+b;},0);};
      h+='<h2>'+(d0?'Tomorrow':'Today')+' by the hour at '+tdEsc(P.points[r.at])+'</h2><table class="td-t"><tr><th>Hours</th><th>Wind</th><th>Rain</th><th>Cloud</th></tr>'
        +part.map(function(p){return '<tr><td>'+p[0]+'</td><td>to '+Math.round(Math.max.apply(null,cut('wind_speed_10m',p[1]))+FEED_CAL.wind.addMph)+' mph</td><td>'+tdIn(sumOf(cut('precipitation',p[1])))+'</td><td>'+Math.round(sumOf(cut('cloud_cover',p[1]))/3)+'%</td></tr>';}).join('')+'</table>';
    });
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
