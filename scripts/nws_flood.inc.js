  // NWS FLOOD MATCH. Which flood alert of the National Weather Service speaks of a place: a trail, an activity or a beach.
  // index.html carries this block word for word between the NWS FLOOD MATCH markers, under the surf matcher, whose
  // nwsOnIsland() it needs, and tests/nws/flood.mjs fails if the two differ. Change it here first.
  //
  // Floods stand apart from NWS_RANK, where every alert is about the shore and closes a beach. The Weather Service draws the
  // land under a warning or an advisory on the map, often a few valleys for two or three hours. A watch has no such area: it
  // goes out by forecast zones, hours before the rain, and counts here for the whole island.
  //
  // rank: the highest one at a place is the one its card names. Below 0 a flood is only possible. The words are after the Weather
  // Service's definitions (weather.gov/safety/flood-watch-warning) and what State Parks tells hikers
  // (dlnr.hawaii.gov/dsp/health-safety). call: the first line. why and act: what it means and what to do.
  var NWS_FLOOD={
    'Flash Flood Warning':{rank:3,call:'Keep away from streams',why:'A flash flood is happening or about to happen. A stream can rise within minutes, even where it is not raining.',act:'If you are near a stream or in a valley, move to higher ground now. Do not walk or drive through moving water.'},
    'Flood Warning':{rank:2,call:'Keep away from streams and low ground',why:'Flooding is happening or about to happen.',act:'Stay on high ground, and do not walk or drive through moving water.'},
    'Flood Advisory':{rank:1,call:'Keep out of streams',why:'Minor flooding is expected. Streams can rise, and water can stand on roads and low ground.',act:'Do not cross a stream that is fast, brown or above your knees. Wait until it goes down.'},
    'Flood Watch':{rank:-1,call:'Be ready for streams to rise',why:'Heavy rain could cause flooding. A stream can rise within minutes, even where it is not raining.',act:'Stay clear of streams when it rains, and turn back when the water rises or turns brown.'}
  };
  NWS_FLOOD['Flash Flood Watch']=NWS_FLOOD['Flood Watch'];   // its older name, still sent now and then
  function nwsFloodRank(a){return NWS_FLOOD[a.ev].rank;}
  // Why it matters at this place. near: it lies in the area on the map. wet: a stream crosses the trail, runs by the place or
  // reaches the sea at the beach (stream on the record, checked by scripts/test_stream_places.py).
  var NWS_FLOOD_AT={
    trail:{near:'This trail is in the area it covers, or close to it.',wet:'A stream crosses this trail or runs by it.'},
    place:{near:'This place is in the area it covers, or close to it.',wet:'A stream or a river runs by this place.'},
    beach:{near:'This beach is in the area it covers, or close to it.',wet:'A stream reaches the sea here and can carry mud, debris and bacteria into the water.'}
  };
  // The sentences of the notice at one place, after the one that names the alert and its time. kind: trail, place or beach.
  function nwsFloodSays(a,kind,wet){
    var w=NWS_FLOOD[a.ev],at=NWS_FLOOD_AT[kind];
    return [].concat(a.area.length?at.near:[],wet?at.wet:[],w.why,kind==='beach'&&w.rank<0?[]:w.act);
  }
  // nwsFloods(json): the answer nwsRead takes in, its flood alerts out, as a list of their own. null when it cannot be read.
  // Without ends a flood alert runs until the Weather Service takes it back (end false). to is then how long it counts when no
  // newer answer comes in: a day.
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
  // The same list as it was kept on the phone (os_nws_v1), without what has ended or cannot be read.
  function nwsKept(l){return (Array.isArray(l)?l:[]).filter(function(a){return a&&NWS_FLOOD.hasOwnProperty(a.ev)&&Array.isArray(a.zones)&&Array.isArray(a.area)&&a.to>Date.now();});}
  // The outer lines of a drawn area, each a list of [longitude, latitude]. With a part that cannot be read there is none, and the
  // alert goes by island.
  function nwsRings(g){
    var l=g&&Array.isArray(g.coordinates)?g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]:[];
    l=l.map(function(x){return x&&x[0];});
    return l.every(function(r){
      return Array.isArray(r)&&r.length>3&&r.every(function(c){return Array.isArray(c)&&typeof c[0]==='number'&&typeof c[1]==='number';});
    })?l:[];
  }
  // Each island as circles, [latitude, longitude, km]. The county code of a warning on Molokaʻi or Lānaʻi is Maui's, so the area
  // on the map has to reach the island itself.
  var NWS_LAND={kauai:[[22.06,-159.53,27]],oahu:[[21.48,-157.96,40]],maui:[[20.9,-156.6,16],[20.76,-156.24,28]],hawaii:[[19.6,-155.5,85]]};
  // Does alert a speak of place p, {isl, lat, lon, km, wet}? One with an area does when p lies in it or within km of its edge, because
  // a stream brings the rain of the whole valley. One without goes by island. wet: a stream is there. A watch only says that a
  // flood is possible, so it counts nowhere else. Without lat and lon p is the whole island.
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
  // The flood alert at place p at any moment from t0 to t1 (one moment when t1 is left out): the highest rank, then the one
  // that ends last.
  function nwsFlood(list,p,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      var d=hit&&nwsFloodRank(a)-nwsFloodRank(hit);
      if(t1>=a.from&&t0<a.to&&nwsFloodAt(a,p)&&(!hit||d>0||(d===0&&a.to>hit.to)))hit=a;
    });
    return hit;
  }
