// "Is ... open today?" on the page of a park, a garden or a museum: one sentence for today behind the opening one, by the clock in Hawaiʻi.
// The hours by weekday and the days that are not regular ones come with the page (scripts/opening_hours.py). This file holds no rule about a place.
(function(){
  var DAY=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  function clock(t){
    var h=Math.floor(t), m=Math.round((t-h)*60);
    return h===12 && !m ? 'noon' : h%24===0 && !m ? 'midnight' : (h%12||12)+(m?':'+('0'+m).slice(-2):'')+(h%24<12?'am':'pm');
  }
  // week: from Sunday on, 0 closed, 1 open, 2 not known, or [from, to]. days: {'2027-01-01': [name, the same or 'at noon']}
  function say(week, days, now){
    var d=new Date(now-36e6), iso=d.toISOString().slice(0,10), day=DAY[d.getUTCDay()], reg=week[d.getUTCDay()], x=days[iso], v=x?x[1]:reg;
    if(iso.slice(0,4)>Object.keys(days).pop().slice(0,4)) return '';      // the days that are not regular ones are written for a year or two ahead
    if(!x) return v===0 ? 'Today, '+day+', it is closed.' : v===1 ? 'Today, '+day+', is an open day.' : v===2 ? '' : 'Today, '+day+', that is '+clock(v[0])+' to '+clock(v[1])+'.';
    var head='Today is '+x[0]+', and it ';
    if(v===0) return head+'is closed.';
    if(v===2 || v===1 && reg===2) return head+'may be closed or keep other hours, so check with them first.';
    if(typeof v==='string') return head+'closes '+v+'.';
    if(v===1) return head+'keeps its regular hours'+(reg.length?': '+clock(reg[0])+' to '+clock(reg[1]):'')+'.';
    return head+'is open from '+clock(v[0])+' to '+clock(v[1])+'.';
  }
  if(typeof module!=='undefined'){ module.exports={say:say}; return; }
  var el=document.getElementById('open-today'), t, s;
  if(!el) return;
  t=say(JSON.parse(el.getAttribute('data-week')), JSON.parse(el.getAttribute('data-days')), Date.now());
  if(!t) return;
  s=document.createElement('span');
  s.setAttribute('data-nosnippet','');      // a search result shown tomorrow must not say today
  s.textContent=' '+t;
  el.appendChild(s);
})();
