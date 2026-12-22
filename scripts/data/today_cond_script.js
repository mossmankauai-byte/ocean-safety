
(function(){
  var B={};
  var body=document.getElementById('cond-body');
  var tz='Pacific/Honolulu';
  function metric(label,val,cls){return '<div class="metric '+(cls||'')+'"><div class="m-val">'+val+'</div><div class="m-lbl">'+label+'</div></div>';}
  function lean(txt,cls){return '<div class="lean '+cls+'">'+txt+'</div>';}
  function fail(msg){body.innerHTML='<div class="cond-fail">'+msg+'. Treat the ocean as hazardous until you can confirm with a lifeguard or weather.gov.</div>';}
  var fc='https://api.open-meteo.com/v1/forecast?latitude='+B.lat+'&longitude='+B.lon+'&current=temperature_2m,precipitation,wind_speed_10m,uv_index&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone='+tz;
  var mar='https://marine-api.open-meteo.com/v1/marine?latitude='+B.lat+'&longitude='+B.lon+'&current=wave_height&length_unit=imperial&timezone='+tz;
  Promise.all([
    fetch(fc).then(function(r){return r.ok?r.json():null}),
    fetch(mar).then(function(r){return r.ok?r.json():null}).catch(function(){return null})
  ]).then(function(res){
    var f=res[0]&&res[0].current;
    if(!f){return fail('Conditions are unavailable right now')}
    var m=res[1]&&res[1].current;
    var wave=(m&&m.wave_height!=null&&!isNaN(m.wave_height))?Number(m.wave_height):null;
    var wind=Math.round(f.wind_speed_10m), air=Math.round(f.temperature_2m), uv=Math.round(f.uv_index), precip=Number(f.precipitation);
    var th=B.sheltered?[2,4]:[1.5,3];
    var html='';
    if(wave==null){html+=metric('Surf','n/a');}
    else{var sc=wave<th[0]?'good':(wave<th[1]?'warn':'bad');html+=metric('Surf',wave.toFixed(1)+' ft',sc);}
    html+=metric('Wind',wind+' mph',wind>22?'warn':'');
    html+=metric('Air',air+'°','');
    html+=metric('UV',uv,uv>=8?'bad':(uv>=6?'warn':''));
    html+=metric('Water','~'+B.waterTemp+'°','');
    var brown=(B.brown&&precip>0.08)||precip>0.25;
    if(brown){html+=metric('Runoff','Brown','bad');}
    body.innerHTML='<div class="metrics">'+html+'</div>';
    if(B.category==='noswim'){
      body.insertAdjacentHTML('beforeend',lean('These numbers are for context only. '+B.short+' is not a swimming beach, and that does not change no matter how calm it looks.','bad'));
      return;
    }
    if(wave==null){
      body.insertAdjacentHTML('beforeend',lean('Surf data is unavailable right now, check with a lifeguard before going in.','warn'));
    }else if(wave>=th[1]){
      body.insertAdjacentHTML('beforeend',lean('Surf is running high on the '+B.shoreLow+' today. Even protected spots can be unsafe, stay out unless lifeguards say otherwise.','bad'));
    }else if(wave>=th[0]){
      body.insertAdjacentHTML('beforeend',lean('Surf is elevated today. Watch the water for ten minutes, keep kids close, and ask a lifeguard if one is on duty.','warn'));
    }else{
      body.insertAdjacentHTML('beforeend',lean('Surf looks calmer today. Conditions still change fast, check the full beach score in the app and watch the water before you get in.','good'));
    }
    var mo=parseInt(new Date().toLocaleString('en-US',{timeZone:tz,month:'numeric'}),10);
    var winter=(mo>=11||mo<=3);
    if(winter&&B.winter){body.insertAdjacentHTML('beforeend',lean('It is winter swell season. North- and west-facing shores can see large surf and strong currents November through March.','warn'));}
    if(brown){body.insertAdjacentHTML('beforeend',lean('Recent rain may be pushing brown water from a nearby stream mouth. Avoid murky water, lower visibility and higher bacteria.','warn'));}
  }).catch(function(){fail('Conditions are unavailable right now');});
})();
