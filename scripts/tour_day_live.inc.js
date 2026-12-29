  // IN THE BROWSER: the same answer from the readings and alerts on our server. While a check fails the text of the daily job stays, with its
  // date. One from another day goes, because it would speak of today.
  var box=document.getElementById('tour-now'),shop=document.getElementById('tour-book'),P=PAGES[location.pathname.replace(/\.html$/,'').replace(/\/$/,'')];
  if(!box||!P||!window.fetch)return;
  var day0=box.getAttribute('data-day'),good=0;
  function get(u,bad){return fetch(u).then(function(r){return r.ok?r.json():bad?r.json().catch(function(){return null;}):null;}).catch(function(){return null;});}
  function ask(){
    var pts=Object.keys(P.points);
    Promise.all([get('/api/wx?k=alerts',1)].concat(pts.map(function(k){return get('/api/wx?'+POINTS[k]);}))).then(function(l){
      var px={},now=Date.now(),r;
      pts.forEach(function(k,i){px[k]=l[i+1];});
      tdAlerts(l[0]);
      try{r=tourDay(P,px,now);}catch(e){r=null;}
      if(r){good=now;box.innerHTML=r.html;if(shop)shop.innerHTML=r.book;}
      else if(good?now-good>54e5:day0!==new Date(now-36e6).toISOString().slice(0,10)){
        box.innerHTML='<p class="td-p td-w">The forecast could not be read just now. Try again in a few minutes, or look at <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>';
        if(shop)shop.innerHTML='';
      }
    });
  }
  ask();
  setInterval(function(){if(!document.hidden)ask();},9e5);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-good>9e5)ask();});
