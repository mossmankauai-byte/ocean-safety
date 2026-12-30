  // SURF: the same number the OceanSafe app shows for this beach. One island point plus one
  // point per shore from the app's own feed, calibrated and projected onto the way the beach
  // faces. The constants and this math are read out of index.html by
  // scripts/build_embed_data.mjs, which stops the build if the app's version changes.
  // No reading means null, which the card prints as n/a. Never a calm number by default.
  var SC=__SURF__;
  function fin(v){return typeof v==='number'&&isFinite(v);}
  function hCal(h){return Math.max(h,h*SC.f);}
  function cosTo(d,b){var a=(d-b.fc+360)%360;return Math.cos((a>180?a-360:a)*Math.PI/180);}
  // b.bn marks a beach on a west side: long north swell bends on for each way it is open between N.faceLo and N.faceHi (the app's BEND rule), not to the inside of a reef.
  function flr(d,T,b){
    var N=SC.n;if(!b.bn||b.rf||b.fc<N.faceLo||b.fc>N.faceHi||!fin(T)||(d<N.swLo&&d>N.swHi))return SC.fl;
    function u(x){return Math.max(0,Math.min(1,x));}
    return SC.fl+(N.peak-SC.fl)*u((T-N.T0)/(N.T1-N.T0))*u((N.offNone-Math.abs((d-b.fc+540)%360-180))/(N.offNone-N.offFull));
  }
  function proj(d,b,T){return Math.max(flr(d,T,b),cosTo(d,b))*(b.rf?.4:1);}
  // b.rf is 1 on a reef and 2 behind a barrier reef or a breakwater (reef_barrier in the app).
  function reefF(d,T,c,b,h){
    var R=SC.r;if(!b.rf)return 1;
    if(!(c>0)||!fin(T))return R.base;
    function u(x){return Math.max(0,Math.min(1,x));}
    var k=d>=R.swLo&&d<=R.swHi&&b.fc>=R.faceLo&&b.fc<=R.faceHi?u((T-R.T0)/(R.T1-R.T0)):b.rf>1?0:u((T-R.long0)/(R.long1-R.long0))*u((h*c-R.big0)/(R.big1-R.big0));
    return R.base+k*(R.max-R.base);
  }
  function seaPt(m){
    if(!m||!fin(m.wave_height))return null;
    function n(v){return fin(v)?v:null;}
    return {surf:+hCal(m.wave_height).toFixed(1),dir:Math.round(m.wave_direction==null?0:m.wave_direction),per:Math.round(m.wave_period==null?0:m.wave_period),
      sw_h:n(m.swell_wave_height),sw_t:n(m.swell_wave_period),sw_d:n(m.swell_wave_direction),
      ww_h:n(m.wind_wave_height),ww_d:n(m.wind_wave_direction)};
  }
  function effPt(p,b){
    var v=p.surf*proj(p.dir,b,p.per);
    if(fin(p.sw_h)&&fin(p.sw_d)){var c=cosTo(p.sw_d,b);v=Math.max(v,hCal(p.sw_h)*Math.max(flr(p.sw_d,p.sw_t,b),c)*reefF(p.sw_d,p.sw_t,c,b,hCal(p.sw_h)));}
    if(fin(p.ww_h)&&fin(p.ww_d))v=Math.max(v,hCal(p.ww_h)*proj(p.ww_d,b));
    return v;
  }
  // px is the feed answer for the island. b carries fc (facing), rf (reef) and r (the side whose point it reads).
  // With no beach picked the card shows the island point itself. A beach the app has no
  // record for has no app number, so it gets none here either.
  function surfFor(px,b){
    var base=seaPt(px&&px.s&&px.s.current);if(!base)return null;
    if(!b)return base.surf;
    if(!fin(b.fc))return null;
    var v=effPt(base,b),sh=px.sm&&seaPt(px.sm[b.r]);
    if(sh)v=Math.max(v,effPt(sh,b));
    // b.sf: the other ways the water is open to swell, one or a list (swell_facing in the beach record). The largest reading counts.
    return b.sf?[].concat(b.sf).reduce(function(m,f){return Math.max(m,surfFor(px,{fc:f,rf:b.rf,r:b.r,bn:b.bn}));},v):v;
  }
