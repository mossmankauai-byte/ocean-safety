  // IN THE BROWSER: the State's list as our server last read it (at most 45 minutes old). A failed check leaves the page as it is.
  var box=document.getElementById('water-now'),m=/(?:brown-water-advisory|beach-closures)-(kauai|maui|oahu|big-island)/.exec(location.pathname),D=null;
  if(!box||!m||!window.fetch)return;
  function draw(){var h=D&&waterNow(D,Date.now(),true);if(h&&box.innerHTML!==h)box.innerHTML=h;}
  function ask(){
    var k=m[1]==='big-island'?'hawaii':m[1];
    fetch('/api/water?island='+k).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){if(j&&j.island===k){D=j;draw();}});
  }
  ask();
  setInterval(function(){if(!document.hidden)ask();},9e5);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&(!D||Date.now()-Date.parse(D.at)>18e5))ask();});
