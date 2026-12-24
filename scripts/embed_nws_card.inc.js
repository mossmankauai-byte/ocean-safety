  // NWS on the cards. The matcher above is scripts/nws_surf.inc.js, the same text the app carries,
  // so a card and the app flag the same beaches. One request for all of Hawaii, straight to the
  // National Weather Service, carrying nothing about the beach or the visitor. null means the
  // lookup did not work. The card then says so and shows nothing in its calm color.
  function nwsGet(){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},7000);}catch(e){}
    return fetch('https://api.weather.gov/alerts/active?area=HI',o).then(function(r){return r.ok?r.json():null}).then(function(j){clearTimeout(t);return nwsRead(j);}).catch(function(){clearTimeout(t);return null;});
  }
  // The alert in effect now: its name, or '' for none. zone null is the island overview, which
  // names an alert when it covers any beach on the island, as the app does.
  function nwsFor(al,zone,fc){
    var now=Date.now(),hit=null,I0=DATA[ik]||{};
    if(!al)return '';
    if(zone)hit=nwsFind(al,{zone:zone,facing:fc,isl:ik},now);
    else Object.keys(I0).forEach(function(k){var a=nwsFind(al,{zone:I0[k][8],facing:I0[k][5],isl:ik},now);if(a&&(!hit||(a.warn&&!hit.warn)))hit=a;});
    return hit?hit.ev:'';
  }
