  // THE ANSWER OF /hawaii/brown-water-advisory-<island>: every advisory on the State's list that is open on the island, the place and the day
  // it was posted, and our beaches there. scripts/water_now.mjs writes it into the page for the daily job, and the browser writes it again
  // from what it has just read (live). It stands on the rule and the words of scripts/state_water.inc.js.
  //   d     an answer of /api/water?island=<k>. NAMES: {island: {beach id: name}}, ISLE: {island: [its name, the folder of its beach pages]}
  // Returns '' when the list was not read: the page then keeps what it has, with the time on it. That none is open is said only with
  // the time, and never for a search preview. A high river is said only live, because it is over within hours.
  function waterNow(d,now,live){
    var l=dohRead(d,d&&d.island,now),k=d&&d.island,at=l&&new Date(Date.parse(d.at)),tz='Pacific/Honolulu',h='';
    if(!l)return '';
    function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
    function list(a){return a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
    function beaches(ids){return list(ids.filter(function(i){return NAMES[k][i];}).map(function(i){return '<a href="'+ISLE[k][1]+i+'">'+esc(NAMES[k][i])+'</a>';}));}
    function posted(a){return a.posted?', posted '+dohDay(a.posted,now,1):'';}
    function box(red,s){return '<div class="cn-alert'+(red?'':' cn-wait')+'">'+s+'</div>';}
    var all=l.concat((d.more||[]).filter(function(a){return DOH_WORDS[a.type];}).map(function(a){return {type:a.type,place:a.place,posted:a.posted,beaches:[]};})),
      when=at.toLocaleTimeString('en-US',{timeZone:tz,hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ')+' on '+at.toLocaleDateString('en-US',{timeZone:tz,weekday:'long',month:'long',day:'numeric',year:'numeric'})+', Hawaiʻi time';
    ['brown','sewage','bacteria'].forEach(function(t){
      var w=DOH_WORDS[t],what=w[0],here=all.filter(function(a){return a.type===t;}),wide=here.filter(function(a){return a.wide;})[0],
        at=here.filter(function(a){return !a.wide;}).sort(function(p,q){return (p.posted||'')<(q.posted||'')?1:-1;}),n=at.length,why=w[1].replace('here today','there');
      if(wide)h+=box(t!=='brown','<b>'+what+' for the whole island'+posted(wide)+'.</b> '+(t==='brown'?DOH_WIDE.replace('This covers the whole island. ',''):why));
      if(n===1)h+=box(true,'<b>'+what+' at '+esc(at[0].place||'one place')+posted(at[0])+'.</b> '+why+(at[0].beaches.length?' On our map: '+beaches(at[0].beaches)+'.':''));
      if(n>1)h+=box(true,'<b>'+what.replace(/y$/,'ies')+' at '+n+' places.</b> '+why+'<ul style="margin:7px 0 0;padding-left:19px">'
        +at.map(function(a){return '<li><b>'+esc(a.place||'Place not named')+'</b>'+posted(a)+(a.beaches.length?'. On our map: '+beaches(a.beaches):'')+'</li>';}).join('')+'</ul>');
    });
    var brown=all.some(function(a){return a.type==='brown';}),high={};
    if(live)Object.keys(d.rivers||{}).forEach(function(i){var r=d.rivers[i];if(r.high)(high[r.name]=high[r.name]||[]).push(i);});
    return '<h2>State water advisories open on '+esc(ISLE[k][0])+'</h2><p class="cn-p"'+(h?'':' data-nosnippet')+'>'+(h?'From the list of the State Department of Health, read at '+when+'.':'No water advisory was open on '+esc(ISLE[k][0])+' when we read the list of the State Department of Health, at '+when+'.')+'</p>'+h
      +(h&&!brown?'<p class="cn-p" data-nosnippet>No brown water advisory was open there when this was read.</p>':'')
      +Object.keys(high).map(function(r){return box(false,'<b>River gauge running high: '+esc(r)+'.</b> That is above the daily average on 95 of 100 days (USGS), so runoff is likely near the river mouth. Beaches it can reach: '+beaches(high[r])+'.');}).join('')
      +'<p class="cn-p">With or without an advisory, stay out of water that looks brown or murky, and away from stream mouths after heavy rain. An advisory stays open until the State closes it. The list itself is at the <a href="'+DOH_URL+'" rel="noopener">Hawaiʻi Department of Health</a>.</p>';
  }
