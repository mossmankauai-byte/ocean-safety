  // SURF: the same number the OceanSafe app shows for this beach. One island point plus one
  // point per shore from the app's own feed, calibrated and projected onto the way the beach
  // faces. The constants and this math are read out of index.html by
  // scripts/build_embed_data.mjs, which stops the build if the app's version changes.
  // No reading means null, which the card prints as n/a. Never a calm number by default.
  var SC=__SURF__;
  function fin(v){return typeof v==='number'&&isFinite(v);}
  function hCal(h){return Math.max(h,h*SC.f);}
  function cosTo(d,b){var a=(d-b.fc+360)%360;return Math.cos((a>180?a-360:a)*Math.PI/180);}
  function proj(d,b){return Math.max(SC.fl,cosTo(d,b))*(b.rf?.4:1);}
  function reefF(d,T,c,b){
    var R=SC.r;if(!b.rf)return 1;
    if(!(c>0)||!fin(T)||d<R.swLo||d>R.swHi||b.fc<R.faceLo||b.fc>R.faceHi)return R.base;
    var k=Math.max(0,Math.min(1,(T-R.T0)/(R.T1-R.T0)));
    return R.base+k*(R.max-R.base);
  }
  function seaPt(m){
    if(!m||!fin(m.wave_height))return null;
    function n(v){return fin(v)?v:null;}
    return {surf:+hCal(m.wave_height).toFixed(1),dir:Math.round(m.wave_direction==null?0:m.wave_direction),
      sw_h:n(m.swell_wave_height),sw_t:n(m.swell_wave_period),sw_d:n(m.swell_wave_direction),
      ww_h:n(m.wind_wave_height),ww_d:n(m.wind_wave_direction)};
  }
  function effPt(p,b){
    var v=p.surf*proj(p.dir,b);
    if(fin(p.sw_h)&&fin(p.sw_d)){var c=cosTo(p.sw_d,b);v=Math.max(v,hCal(p.sw_h)*Math.max(SC.fl,c)*reefF(p.sw_d,p.sw_t,c,b));}
    if(fin(p.ww_h)&&fin(p.ww_d))v=Math.max(v,hCal(p.ww_h)*proj(p.ww_d,b));
    return v;
  }
  // px is the feed answer for the island. b carries fc (facing), rf (reef) and r (shore name).
  // With no beach picked the card shows the island point itself. A beach the app has no
  // record for has no app number, so it gets none here either.
  function surfFor(px,b){
    var base=seaPt(px&&px.s&&px.s.current);if(!base)return null;
    if(!b)return base.surf;
    if(!fin(b.fc))return null;
    var v=effPt(base,b),sh=px.sm&&seaPt(px.sm[b.r]);
    return sh?Math.max(v,effPt(sh,b)):v;
  }
