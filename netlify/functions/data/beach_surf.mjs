// Written by scripts/build_embed_data.mjs. Do not edit: the math is scripts/embed_surf.inc.js, the rest comes from the beach records.
// fc: the way the beach faces. rf: 1 on a reef, 2 behind a barrier reef or a breakwater. r: the side whose offshore point it reads.
// bn: long north swell bends in there, behind a reef (rf) as far as the sea outside it. sf: the other ways the water is open to swell, one or a list.
  // SURF: the same number the OceanSafe app shows for this beach. One island point plus one
  // point per shore from the app's own feed, calibrated and projected onto the way the beach
  // faces. The constants and this math are read out of index.html by
  // scripts/build_embed_data.mjs, which stops the build if the app's version changes.
  // No reading means null, which the card prints as n/a. Never a calm number by default.
  var SC={"f":1.12,"fl":0.3,"r":{"base":0.4,"max":1,"T0":8,"T1":14,"swLo":140,"swHi":235,"faceLo":135,"faceHi":225,"long0":7,"long1":10,"big0":1,"big1":3},"n":{"peak":0.6,"T0":9,"T1":12,"offFull":120,"offNone":160,"swLo":285,"swHi":45,"faceLo":210,"faceHi":300}};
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
export { surfFor, seaPt };
export default {
  kauai: {
    anini: {"fc":0,"rf":1,"r":"North Shore"},
    poipu: {"fc":180,"rf":1,"r":"South Shore","sf":150},
    salt_pond: {"fc":200,"rf":1,"r":"West Side"},
    hanalei: {"fc":355,"r":"North Shore"},
    lydgate: {"fc":90,"rf":1,"r":"East Side"},
    kee: {"fc":330,"rf":1,"r":"North Shore"},
    haena: {"fc":0,"r":"North Shore"},
    queens_bath: {"fc":0,"r":"North Shore"},
    brennecke: {"fc":180,"r":"South Shore"},
    lumahai: {"fc":0,"r":"North Shore"},
    secret: {"fc":0,"r":"North Shore"},
    kalihiwai: {"fc":0,"r":"North Shore"},
    polihale: {"fc":300,"r":"West Side","bn":1,"sf":270},
    tunnels: {"fc":0,"rf":1,"r":"North Shore"},
    kealia: {"fc":90,"r":"East Side"},
    anahola: {"fc":45,"rf":1,"r":"East Side","sf":75},
    kalapaki: {"fc":135,"r":"East Side"},
    mahaulepu: {"fc":140,"r":"South Shore","sf":[130,180]},
    wailua: {"fc":90,"r":"East Side"},
    kekaha: {"fc":225,"r":"West Side","bn":1},
    pakala: {"fc":200,"rf":1,"r":"West Side"},
    shipwreck: {"fc":160,"r":"South Shore","sf":130},
    donkey: {"fc":90,"r":"East Side"},
    baby_beach_poipu: {"fc":180,"rf":1,"r":"South Shore"},
    lawai_beach: {"fc":190,"rf":1,"r":"South Shore"},
    hideaways: {"fc":330,"rf":1,"r":"North Shore","sf":10},
    wainiha: {"fc":0,"r":"North Shore"},
    kapaa_beach_park: {"fc":85,"rf":1,"r":"East Side"},
    waipouli: {"fc":90,"r":"East Side"},
    baby_beach_kapaa: {"fc":85,"rf":1,"r":"East Side"},
    moloaa: {"fc":75,"r":"East Side"},
    hanamaulu: {"fc":100,"r":"East Side"},
  },
  maui: {
    kaanapali: {"fc":290,"r":"West Maui","sf":170},
    blackrock_puukekaa: {"fc":300,"rf":1,"r":"West Maui","sf":160},
    kahekili_airport: {"fc":295,"rf":1,"r":"West Maui","sf":30},
    kapalua_bay: {"fc":290,"rf":1,"r":"West Maui","sf":[250,340,20]},
    napili_bay: {"fc":285,"rf":1,"r":"West Maui","sf":[255,350]},
    dt_fleming: {"fc":350,"r":"West Maui","sf":20},
    honokowai: {"fc":290,"rf":1,"r":"West Maui"},
    launiupoko: {"fc":230,"rf":1,"r":"West Maui"},
    olowalu: {"fc":210,"rf":1,"r":"West Maui"},
    ukumehame: {"fc":200,"r":"West Maui"},
    honolua_bay: {"fc":340,"rf":1,"r":"West Maui"},
    slaughterhouse_mokuleia: {"fc":330,"r":"West Maui","sf":10},
    kamaole_i: {"fc":250,"rf":1,"r":"South Maui"},
    kamaole_ii: {"fc":250,"rf":1,"r":"South Maui"},
    kamaole_iii: {"fc":250,"r":"South Maui"},
    charley_young: {"fc":250,"rf":1,"r":"South Maui"},
    keawakapu: {"fc":250,"rf":1,"r":"South Maui"},
    mokapu_ulua: {"fc":245,"rf":1,"r":"South Maui"},
    wailea: {"fc":245,"rf":1,"r":"South Maui"},
    polo: {"fc":245,"rf":1,"r":"South Maui"},
    maluaka: {"fc":240,"rf":1,"r":"South Maui"},
    makena_landing: {"fc":250,"rf":1,"r":"South Maui"},
    big_beach_makena: {"fc":250,"r":"South Maui","sf":200},
    little_beach_puu_olai: {"fc":250,"r":"South Maui","sf":200},
    kanaha: {"fc":15,"rf":1,"r":"North Shore"},
    baldwin: {"fc":10,"rf":1,"r":"North Shore"},
    baby_beach_paia: {"fc":10,"rf":1,"r":"North Shore"},
    spreckelsville: {"fc":15,"rf":1,"r":"North Shore"},
    sugar_cove: {"fc":15,"rf":1,"r":"North Shore"},
    tavares: {"fc":10,"rf":1,"r":"North Shore"},
    hookipa: {"fc":10,"rf":1,"r":"North Shore"},
    hana_bay: {"fc":40,"r":"East/Hāna"},
    hamoa: {"fc":110,"r":"East/Hāna"},
    koki: {"fc":120,"r":"East/Hāna"},
    waianapanapa: {"fc":70,"r":"East/Hāna","sf":350},
    kaihalulu_red_sand: {"fc":80,"rf":1,"r":"East/Hāna","sf":20},
    hanakaoo: {"fc":260,"r":"West Maui"},
    wahikuli: {"fc":255,"rf":1,"r":"West Maui"},
    kahana_pohaku: {"fc":280,"rf":1,"r":"West Maui","sf":30},
    oneloa_ironwoods: {"fc":330,"r":"West Maui","sf":20},
    kihei_cove_park: {"fc":255,"r":"South Maui"},
    sugar_beach_kihei: {"fc":240,"r":"South Maui"},
    palauea_white_rock: {"fc":245,"r":"South Maui"},
    ahihi_laperouse: {"fc":200,"rf":1,"r":"South Maui"},
  },
  oahu: {
    waimea_bay: {"fc":315,"r":"North Shore"},
    ehukai_pipeline: {"fc":325,"rf":1,"r":"North Shore"},
    sunset_beach: {"fc":330,"rf":1,"r":"North Shore"},
    haleiwa_alii: {"fc":320,"rf":1,"r":"North Shore"},
    sharks_cove: {"fc":315,"rf":1,"r":"North Shore"},
    laniakea: {"fc":315,"rf":1,"r":"North Shore"},
    three_tables: {"fc":315,"rf":1,"r":"North Shore"},
    chuns_reef: {"fc":315,"rf":1,"r":"North Shore"},
    lanikai: {"fc":110,"rf":1,"r":"Windward"},
    kailua_beach_park: {"fc":70,"r":"Windward"},
    kalama_beach: {"fc":70,"r":"Windward"},
    waimanalo_bay: {"fc":100,"r":"Windward"},
    bellows: {"fc":95,"r":"Windward"},
    kualoa: {"fc":45,"rf":2,"r":"Windward"},
    makapuu: {"fc":100,"r":"Windward"},
    waikiki: {"fc":200,"rf":1,"r":"South Shore"},
    ala_moana: {"fc":180,"rf":1,"r":"South Shore"},
    kaimana: {"fc":190,"rf":1,"r":"South Shore"},
    hanauma_bay: {"fc":170,"rf":1,"r":"South Shore"},
    sandy_beach: {"fc":175,"r":"South Shore","sf":100},
    china_walls: {"fc":200,"r":"South Shore","sf":140},
    ko_olina_lagoon: {"fc":225,"r":"Leeward"},
    pokai_bay: {"fc":245,"rf":2,"r":"Leeward","bn":1,"sf":[230,280]},
    makaha: {"fc":245,"r":"Leeward","bn":1,"sf":300},
    maili: {"fc":250,"r":"Leeward","bn":1,"sf":[215,300]},
    nanakuli: {"fc":235,"r":"Leeward","bn":1},
    electric_beach: {"fc":250,"rf":1,"r":"Leeward","bn":1,"sf":[230,280]},
    yokohama_bay: {"fc":260,"r":"Leeward","bn":1,"sf":300},
    duke_kahanamoku: {"fc":205,"rf":1,"r":"South Shore"},
    fort_derussy: {"fc":203,"rf":1,"r":"South Shore"},
    grays_beach: {"fc":202,"rf":1,"r":"South Shore"},
    kuhio_beach: {"fc":198,"rf":1,"r":"South Shore"},
    queens_surf: {"fc":193,"rf":1,"r":"South Shore"},
    magic_island: {"fc":200,"rf":1,"r":"South Shore"},
    diamond_head_beach: {"fc":180,"rf":1,"r":"South Shore"},
    waialae_kahala: {"fc":175,"rf":1,"r":"South Shore"},
    kuilima_cove: {"fc":20,"rf":1,"r":"North Shore","sf":330},
    haleiwa_beach_park: {"fc":330,"r":"North Shore"},
    pounders: {"fc":90,"r":"Windward"},
    white_plains: {"fc":190,"r":"Leeward"},
  },
  hawaii: {
    kahaluu: {"fc":285,"rf":1,"r":"Kona","sf":230},
    magic_sands: {"fc":250,"r":"Kona"},
    kua_bay: {"fc":297,"r":"Kona"},
    makalawena: {"fc":317,"r":"Kona"},
    mahaiula: {"fc":308,"r":"Kona","sf":240},
    honaunau_two_step: {"fc":270,"rf":1,"r":"Kona","sf":230},
    kamakahonu: {"fc":250,"r":"Kona"},
    kekaha_kai: {"fc":350,"r":"Kona"},
    hapuna: {"fc":270,"r":"Kohala"},
    kaunaoa: {"fc":280,"r":"Kohala"},
    spencer: {"fc":250,"rf":1,"r":"Kohala"},
    waialea: {"fc":250,"rf":1,"r":"Kohala"},
    mauumae: {"fc":270,"r":"Kohala"},
    kiholo: {"fc":327,"rf":1,"r":"Kohala"},
    pololu: {"fc":50,"r":"Hilo/Puna"},
    richardson: {"fc":70,"rf":1,"r":"Hilo/Puna","sf":10},
    carlsmith: {"fc":75,"rf":1,"r":"Hilo/Puna","sf":10},
    leleiwi: {"fc":80,"rf":1,"r":"Hilo/Puna","sf":10},
    onekahakaha: {"fc":75,"rf":1,"r":"Hilo/Puna","sf":10},
    honolii: {"fc":60,"r":"Hilo/Puna"},
    pohoiki: {"fc":150,"r":"Hilo/Puna","sf":100},
    kehena: {"fc":160,"r":"Hilo/Puna","sf":130},
    punaluu: {"fc":150,"r":"Kaʻū"},
    papakolea: {"fc":140,"r":"Kaʻū","sf":70},
    south_point: {"fc":180,"r":"Kaʻū","sf":140},
    kaalualu: {"fc":170,"r":"Kaʻū","sf":130},
    whittington: {"fc":130,"r":"Kaʻū"},
    honuapo: {"fc":140,"r":"Kaʻū"},
    a_bay: {"fc":270,"rf":1,"r":"Kohala"},
    mauna_lani_makaiwa: {"fc":285,"rf":1,"r":"Kohala"},
    kukio_kikaua: {"fc":270,"rf":1,"r":"Kona"},
    puako: {"fc":290,"rf":1,"r":"Kohala"},
    mahukona: {"fc":270,"r":"Kohala"},
    kealakekua_manini: {"fc":260,"rf":1,"r":"Kona"},
    old_kona_airport: {"fc":225,"rf":1,"r":"Kona","sf":280},
    kohanaiki: {"fc":240,"rf":1,"r":"Kona","sf":280},
    hookena: {"fc":250,"r":"Kona"},
  },
};
