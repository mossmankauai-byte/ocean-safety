/* OceanSafe embeddable conditions for several beaches on one island: Kaua\u02bbi, Maui, O\u02bbahu or Hawai\u02bbi Island.
   <script src="https://oceansafety.app/embed/multi.js" data-island="maui" data-beaches="kaanapali,napili_bay,kapalua_bay" async></script>
   Visitors scroll or tap between the beaches picked, and can open one list of all of them.
   Same readings, limits and caution lines as the one beach card (embed/badge.js). Up to 12 beaches.
   No dependencies. Conditions from Open-Meteo, two requests for the whole list. Never shows a false "calm".
   Built from scripts/embed_multi.tpl.js by scripts/build_embed_data.mjs. */
(function(){
  var SITE="https://oceansafety.app",MAX=12;
  // island: [label, hub path, center lat, center lon]
  var ISL={"kauai":["Kaua\u02bbi","/today/",22.0964,-159.5261],"maui":["Maui","/maui/today/",20.8893,-156.4729],"oahu":["O\u02bbahu","/oahu/today/",21.3069,-157.8583],"hawaii":["Hawai\u02bbi Island","/big-island/today/",19.64,-155.9969]};
  // island: {beach id: [name, lat, lon, sheltered, category s=swim c=conditional n=not a swimming beach, h=people swim here but it has known hazards, facing in degrees, reef, shore, NWS zone]}
  var DATA={"kauai":{"lydgate":["Lydgate Beach Park",22.0388,-159.3406,1,"s",90,1,"East Side","HIZ030"],"poipu":["Po\u02bbip\u016b Beach Park",21.8726,-159.4598,1,"s",180,1,"South Shore","HIZ031"],"anini":["\u02bbAnini Beach",22.2255,-159.5012,1,"s",0,1,"North Shore","HIZ029"],"salt_pond":["Salt Pond Beach",21.9077,-159.5985,1,"s",200,1,"West Side","HIZ003"],"kalapaki":["Kalapak\u012b Beach",21.954,-159.353,1,"s",135,0,"East Side","HIZ030"],"hanalei":["Hanalei Bay",22.2097,-159.5033,0,"c",355,0,"North Shore","HIZ029"],"kee":["Ke\u02bbe Beach",22.2244,-159.5827,1,"c",330,1,"North Shore","HIZ029"],"tunnels":["Tunnels (M\u0101kua)",22.2247,-159.5675,1,"c",0,1,"North Shore","HIZ029"],"kealia":["Ke\u0101lia Beach",22.0936,-159.3033,0,"c",90,0,"East Side","HIZ030"],"wailua":["Wailua Beach",22.0445,-159.336,0,"c",90,0,"East Side","HIZ030"],"mahaulepu":["M\u0101h\u0101\u02bbulepu Beach",21.8731,-159.415,0,"c",180,0,"South Shore","HIZ031"],"kekaha":["Kekaha Beach Park",21.9711,-159.7106,0,"c",225,0,"West Side","HIZ003"],"shipwreck":["Shipwreck Beach (Keoneloa)",21.8651,-159.4357,0,"c",160,0,"South Shore","HIZ031"],"donkey":["Donkey Beach (Paliku)",22.1119,-159.3092,0,"c",90,0,"East Side","HIZ030"],"queens_bath":["Queen's Bath",22.2272,-159.4808,0,"n",0,0,"North Shore","HIZ029"],"brennecke":["Brennecke Beach",21.8719,-159.4583,0,"n",180,0,"South Shore","HIZ031"],"lumahai":["Lumaha\u02bbi Beach",22.2128,-159.5395,0,"n",0,0,"North Shore","HIZ029"],"secret":["Secret Beach (Kauapea)",22.2197,-159.4076,0,"n",0,0,"North Shore","HIZ029"],"kalihiwai":["Kalihiwai Bay",22.2185,-159.4302,0,"n",0,0,"North Shore","HIZ029"],"polihale":["Polihale State Park",22.081,-159.7625,0,"n",270,0,"West Side","HIZ029"],"koloa_landing":["K\u014dloa Landing",21.8775,-159.4748,1,"n",null,0,"South Shore","HIZ031"],"pakala":["Pakal\u0101 (Infinities)",21.9305,-159.6028,0,"n",200,1,"West Side","HIZ003"]},"maui":{"kaanapali":["K\u0101\u02bbanapali Beach",20.9255,-156.6947,0,"c",290,0,"West Maui","HIZ018"],"blackrock_puukekaa":["Pu\u02bbu Keka\u02bba (Black Rock)",20.9295,-156.696,1,"n",300,1,"West Maui","HIZ018"],"kahekili_airport":["Kahekili Beach Park (Airport Beach)",20.9415,-156.6925,1,"s",295,1,"West Maui","HIZ018"],"kapalua_bay":["Kapalua Bay",21.0008,-156.6678,1,"s",250,1,"West Maui","HIZ018"],"napili_bay":["N\u0101pili Bay",20.9963,-156.6684,1,"s",255,1,"West Maui","HIZ018"],"dt_fleming":["D.T. Fleming Beach Park",21.0039,-156.6513,0,"c",325,0,"West Maui","HIZ017"],"honokowai":["Honok\u014dwai Beach Park",20.9525,-156.684,1,"s",290,1,"West Maui","HIZ018"],"launiupoko":["Launiupoko Beach Park",20.8665,-156.636,1,"s",230,1,"West Maui","HIZ018"],"olowalu":["Olowalu Beach",20.8085,-156.6155,1,"s",210,1,"West Maui","HIZ018"],"ukumehame":["Ukumehame Beach Park",20.7905,-156.556,0,"c",200,0,"West Maui","HIZ018"],"honolua_bay":["Honolua Bay",21.0119,-156.6369,1,"n",340,1,"West Maui","HIZ017"],"slaughterhouse_mokuleia":["Mokule\u02bbia Beach (Slaughterhouse)",21.0111,-156.6421,1,"n",330,0,"West Maui","HIZ017"],"kamaole_i":["Kama\u02bbole Beach Park I",20.71,-156.4467,1,"s",250,1,"South Maui","HIZ049"],"kamaole_ii":["Kama\u02bbole Beach Park II",20.7058,-156.4475,1,"s",250,1,"South Maui","HIZ049"],"kamaole_iii":["Kama\u02bbole Beach Park III",20.6997,-156.4456,0,"c",250,0,"South Maui","HIZ049"],"charley_young":["Charley Young Beach",20.7128,-156.4475,1,"s",250,1,"South Maui","HIZ049"],"keawakapu":["Keawakapu Beach",20.6917,-156.4433,1,"h",250,1,"South Maui","HIZ049"],"mokapu_ulua":["Mokapu & Ulua Beach",20.69,-156.4439,1,"h",245,1,"South Maui","HIZ049"],"wailea":["Wailea Beach",20.6839,-156.4422,1,"n",245,1,"South Maui","HIZ049"],"polo":["Polo Beach",20.6772,-156.4428,1,"h",245,1,"South Maui","HIZ049"],"maluaka":["Maluaka Beach",20.6483,-156.4453,1,"h",240,1,"South Maui","HIZ049"],"makena_landing":["M\u0101kena Landing",20.6553,-156.4408,1,"n",250,1,"South Maui","HIZ049"],"big_beach_makena":["Big Beach (Oneloa, M\u0101kena State Park)",20.6325,-156.4475,0,"n",250,0,"South Maui","HIZ049"],"little_beach_puu_olai":["Little Beach (Pu\u02bbu \u02bb\u014cla\u02bbi)",20.6378,-156.4486,1,"n",250,0,"South Maui","HIZ049"],"kanaha":["Kanah\u0101 Beach Park",20.9015,-156.4365,1,"s",15,1,"North Shore","HIZ045"],"baldwin":["H.A. Baldwin Beach Park",20.9105,-156.3845,1,"h",10,1,"North Shore","HIZ045"],"baby_beach_paia":["Baby Beach (P\u0101\u02bbia)",20.9135,-156.3705,1,"s",10,1,"North Shore","HIZ045"],"spreckelsville":["Spreckelsville Beach",20.9075,-156.4055,1,"c",15,1,"North Shore","HIZ045"],"sugar_cove":["Sugar Cove Beach",20.912,-156.392,1,"n",15,1,"North Shore","HIZ045"],"tavares":["Tavares Beach",20.918,-156.3565,1,"n",10,1,"North Shore","HIZ045"],"kahului_harbor":["Kahului Harbor Beaches (Ho\u02bbaloha / Kanah\u0101 Pond)",20.8945,-156.472,0,"n",20,0,"North Shore","HIZ045"],"hookipa":["Ho\u02bbokipa Beach Park",20.9335,-156.3565,1,"n",10,1,"North Shore","HIZ047"],"hana_bay":["H\u0101na Bay",20.7585,-155.9876,1,"s",40,0,"East/H\u0101na","HIZ047"],"hamoa":["H\u0101moa Beach",20.719,-155.9874,1,"h",110,0,"East/H\u0101na","HIZ048"],"koki":["Koki Beach",20.7286,-155.9853,0,"n",120,0,"East/H\u0101na","HIZ047"],"waianapanapa":["Wai\u02bb\u0101napanapa Black Sand Beach (Pa\u02bbiloa)",20.7887,-156.0036,1,"n",70,0,"East/H\u0101na","HIZ047"],"kaihalulu_red_sand":["Kaihalulu (Red Sand Beach)",20.7529,-155.9816,1,"n",80,1,"East/H\u0101na","HIZ047"],"hanakaoo":["Hanaka\u02bb\u014d\u02bb\u014d Beach Park (Canoe Beach)",20.9061,-156.6895,0,"c",260,0,"West Maui","HIZ018"],"wahikuli":["Wahikuli Wayside Park",20.8993,-156.6845,1,"c",255,1,"West Maui","HIZ018"],"kahana_pohaku":["P\u014dhaku Beach Park (S-Turns)",20.9694,-156.6795,1,"c",280,1,"West Maui","HIZ018"],"oneloa_ironwoods":["Oneloa Bay (Ironwoods)",21.0083,-156.6617,0,"n",330,0,"West Maui","HIZ017"],"kihei_cove_park":["Cove Park and Kalama Park",20.7278,-156.4497,1,"c",255,0,"South Maui","HIZ049"],"sugar_beach_kihei":["Sugar Beach (K\u012bhei)",20.7837,-156.4656,0,"c",240,0,"South Maui","HIZ046"],"palauea_white_rock":["Palauea Beach (White Rock)",20.6706,-156.4427,0,"c",245,0,"South Maui","HIZ049"],"ahihi_laperouse":["\u02bb\u0100hihi K\u012bna\u02bbu and La P\u00e9rouse Bay",20.5973,-156.4227,1,"n",200,1,"South Maui","HIZ049"]},"oahu":{"waimea_bay":["Waimea Bay",21.6411,-158.0664,1,"h",315,0,"North Shore","HIZ007"],"ehukai_pipeline":["\u02bbEhukai Beach (Banzai Pipeline)",21.665,-158.0533,1,"n",325,1,"North Shore","HIZ007"],"sunset_beach":["Sunset Beach",21.6747,-158.0411,1,"n",330,1,"North Shore","HIZ007"],"haleiwa_alii":["Hale\u02bbiwa Ali\u02bbi Beach Park",21.5933,-158.108,1,"s",300,1,"North Shore","HIZ007"],"sharks_cove":["Sharks Cove (P\u016bp\u016bkea)",21.6531,-158.0631,1,"n",315,1,"North Shore","HIZ007"],"laniakea":["Lani\u0101kea Beach",21.6175,-158.1003,1,"n",315,1,"North Shore","HIZ007"],"three_tables":["Three Tables",21.6492,-158.0658,1,"n",315,1,"North Shore","HIZ007"],"chuns_reef":["Chun's Reef",21.6314,-158.085,1,"n",315,1,"North Shore","HIZ007"],"lanikai":["Lanikai Beach",21.3933,-157.7155,1,"h",110,1,"Windward","HIZ009"],"kailua_beach_park":["Kailua Beach Park",21.3966,-157.7259,1,"s",70,0,"Windward","HIZ009"],"kalama_beach":["Kalama Beach",21.406,-157.732,0,"c",70,0,"Windward","HIZ009"],"waimanalo_bay":["Waim\u0101nalo Bay Beach Park",21.338,-157.696,0,"c",100,0,"Windward","HIZ009"],"bellows":["Bellows Field Beach Park",21.357,-157.712,0,"c",95,0,"Windward","HIZ009"],"kualoa":["Kualoa Regional Park",21.521,-157.839,1,"s",45,1,"Windward","HIZ035"],"makapuu":["Makapu\u02bbu Beach Park",21.311,-157.66,0,"n",100,0,"Windward","HIZ009"],"waikiki":["Waik\u012bk\u012b Beach (Beach Center)",21.2762,-157.8267,1,"s",200,1,"South Shore","HIZ033"],"ala_moana":["Ala Moana Beach Park",21.2906,-157.8467,1,"s",180,1,"South Shore","HIZ033"],"kaimana":["Kaimana Beach (Sans Souci)",21.2658,-157.8222,1,"s",190,1,"South Shore","HIZ033"],"hanauma_bay":["Hanauma Bay",21.269,-157.6938,1,"n",170,1,"South Shore","HIZ032"],"sandy_beach":["Sandy Beach",21.2853,-157.6722,0,"n",175,0,"South Shore","HIZ032"],"china_walls":["China Walls (Koko Kai)",21.2783,-157.7128,0,"n",200,0,"South Shore","HIZ032"],"ko_olina_lagoon":["Ko Olina Lagoons",21.3372,-158.1247,1,"s",225,0,"Leeward","HIZ006"],"pokai_bay":["P\u014dka\u02bb\u012b Bay Beach Park",21.4389,-158.1881,1,"s",200,1,"Leeward","HIZ006"],"makaha":["M\u0101kaha Beach",21.4733,-158.2206,0,"h",245,0,"Leeward","HIZ006"],"maili":["M\u0101\u02bbili Beach Park",21.4156,-158.1747,0,"h",215,0,"Leeward","HIZ006"],"nanakuli":["N\u0101n\u0101kuli Beach Park",21.3897,-158.1539,0,"h",210,0,"Leeward","HIZ006"],"electric_beach":["Electric Beach (Kahe Point)",21.3518,-158.1306,1,"n",200,1,"Leeward","HIZ006"],"yokohama_bay":["Yokohama Bay (Keawa\u02bbula)",21.5481,-158.2436,0,"n",260,0,"Leeward","HIZ006"],"duke_kahanamoku":["Duke Kahanamoku Beach",21.282,-157.838,1,"s",205,1,"South Shore","HIZ033"],"fort_derussy":["Fort DeRussy Beach",21.279,-157.833,1,"s",203,1,"South Shore","HIZ033"],"grays_beach":["Gray's Beach",21.2775,-157.83,1,"c",202,1,"South Shore","HIZ033"],"kuhio_beach":["K\u016bhi\u014d Beach",21.2745,-157.825,1,"s",198,1,"South Shore","HIZ033"],"queens_surf":["Queen's Surf Beach",21.2695,-157.8228,1,"c",193,1,"South Shore","HIZ033"],"magic_island":["Magic Island Lagoon (Ala Moana)",21.285,-157.8466,1,"s",200,1,"South Shore","HIZ033"],"diamond_head_beach":["Diamond Head Beach Park",21.2565,-157.8075,1,"n",180,1,"South Shore","HIZ033"],"waialae_kahala":["Wai\u02bbalae Beach Park (K\u0101hala)",21.2697,-157.7776,1,"c",175,1,"South Shore","HIZ032"],"kuilima_cove":["Kuilima Cove (Turtle Bay)",21.7084,-157.9978,1,"s",20,1,"North Shore","HIZ007"],"haleiwa_beach_park":["Hale\u02bbiwa Beach Park",21.5983,-158.1033,0,"c",330,0,"North Shore","HIZ007"],"pounders":["Pounders (L\u0101\u02bbie)",21.6321,-157.9206,0,"n",90,0,"Windward","HIZ035"],"white_plains":["White Plains Beach",21.3051,-158.0467,0,"c",190,0,"Leeward","HIZ034"]},"hawaii":{"kahaluu":["Kahalu\u02bbu Beach Park",19.5793,-155.9669,1,"h",285,1,"Kona","HIZ023"],"magic_sands":["La\u02bbaloa Beach (Magic Sands / White Sands)",19.5944,-155.972,1,"h",250,0,"Kona","HIZ023"],"kua_bay":["Kua Bay (Manini\u02bb\u014dwali)",19.8102,-156.0068,1,"h",297,0,"Kona","HIZ026"],"makalawena":["Makalawena Beach",19.7919,-156.0278,0,"h",317,0,"Kona","HIZ026"],"mahaiula":["Mahai\u02bbula Beach (Kekaha Kai State Park)",19.7822,-156.0372,0,"h",308,0,"Kona","HIZ026"],"honaunau_two_step":["H\u014dnaunau Bay (Two Step)",19.4229,-155.9112,1,"n",270,1,"Kona","HIZ023"],"kamakahonu":["Kamakahonu Beach (Kailua Pier / King Kam)",19.6396,-155.9967,1,"s",250,0,"Kona","HIZ023"],"kekaha_kai":["Kekaha Kai State Park",19.7903,-156.0308,0,"n",350,0,"Kona","HIZ026"],"hapuna":["H\u0101puna Beach",19.9933,-155.8246,0,"c",270,0,"Kohala","HIZ026"],"kaunaoa":["Kauna\u02bboa Beach (Mauna Kea)",20.0044,-155.825,1,"s",280,0,"Kohala","HIZ026"],"spencer":["Samuel M. Spencer Beach Park",20.0247,-155.8222,1,"s",250,1,"Kohala","HIZ026"],"waialea":["Waialea Bay (Beach 69)",19.9819,-155.8286,1,"s",250,1,"Kohala","HIZ026"],"mauumae":["Mau\u02bbumae Beach",20.0163,-155.8233,1,"c",270,0,"Kohala","HIZ026"],"kiholo":["K\u012bholo Bay",19.8534,-155.9275,1,"n",327,1,"Kohala","HIZ026"],"pololu":["Polol\u016b Valley Beach",20.2033,-155.7306,0,"n",50,0,"Kohala","HIZ054"],"richardson":["Richardson Ocean Park",19.7358,-155.0134,1,"s",70,1,"Hilo/Puna","HIZ053"],"carlsmith":["Carlsmith Beach Park (Four Mile)",19.7339,-155.0281,1,"s",75,1,"Hilo/Puna","HIZ053"],"leleiwi":["Leleiwi Beach Park (Wai\u02bbuli)",19.7336,-155.0159,1,"c",80,1,"Hilo/Puna","HIZ053"],"onekahakaha":["Onekahakaha Beach Park",19.7378,-155.0375,1,"s",75,1,"Hilo/Puna","HIZ053"],"honolii":["Honoli\u02bbi Beach Park",19.7561,-155.0905,0,"n",60,0,"Hilo/Puna","HIZ053"],"pohoiki":["Pohoiki (Isaac Hale Beach Park)",19.4575,-154.843,0,"n",150,0,"Hilo/Puna","HIZ052"],"kehena":["Kehena Beach",19.395,-154.9287,0,"n",160,0,"Hilo/Puna","HIZ052"],"punaluu":["Punalu\u02bbu Black Sand Beach",19.1356,-155.5044,0,"n",150,0,"Ka\u02bb\u016b","HIZ052"],"papakolea":["Papak\u014dlea Green Sand Beach (Mahana Bay)",18.9363,-155.647,1,"n",140,0,"Ka\u02bb\u016b","HIZ052"],"south_point":["Ka Lae (South Point)",18.9106,-155.6814,0,"n",180,0,"Ka\u02bb\u016b","HIZ052"],"kaalualu":["Ka\u02bbalualu Bay",18.9664,-155.6157,1,"n",170,0,"Ka\u02bb\u016b","HIZ052"],"whittington":["Whittington Beach Park (Honu\u02bbapo)",19.0852,-155.5509,1,"n",130,0,"Ka\u02bb\u016b","HIZ052"],"honuapo":["Honu\u02bbapo Bay (Honu\u02bbapo Estuary)",19.0885,-155.5493,1,"n",140,0,"Ka\u02bb\u016b","HIZ052"],"a_bay":["\u02bbAnaeho\u02bbomalu Bay (A-Bay)",19.9155,-155.8898,1,"c",270,1,"Kohala","HIZ026"],"mauna_lani_makaiwa":["Makaiwa Bay (Mauna Lani)",19.9444,-155.8764,1,"c",285,1,"Kohala","HIZ026"],"kukio_kikaua":["K\u012bkaua Point Beach (K\u016bki\u02bbo)",19.8181,-156.0003,1,"s",270,1,"Kona","HIZ026"],"puako":["Puak\u014d",19.9675,-155.8467,1,"c",290,1,"Kohala","HIZ026"],"mahukona":["M\u0101hukona",20.1835,-155.9004,0,"n",270,0,"Kohala","HIZ026"],"kealakekua_manini":["Kealakekua Bay (Manini Beach)",19.4711,-155.9209,1,"c",260,1,"Kona","HIZ023"],"old_kona_airport":["Pawai Bay and Old Kona Airport Park",19.6439,-156.0091,1,"c",280,1,"Kona","HIZ023"],"kohanaiki":["Kohanaiki Beach Park (Pine Trees)",19.6925,-156.0452,1,"c",280,1,"Kona","HIZ023"],"hookena":["Ho\u02bbokena Beach Park",19.3797,-155.8979,0,"c",250,0,"Kona","HIZ023"]}};
  var S=document.currentScript;
  if(!S){var ss=document.getElementsByTagName('script');for(var i=ss.length-1;i>=0;i--){if((ss[i].src||'').indexOf('multi.js')>-1){S=ss[i];break;}}}
  var own=/\/embed\/multi(\.html)?$/.test(location.pathname);
  function qp(n){if(!own)return null;try{return new URLSearchParams(location.search).get(n)}catch(e){return null}}
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  var ik=(((S&&S.getAttribute('data-island'))||qp('island')||'kauai')+'').toLowerCase();
  if(ik==='big-island'||ik==='bigisland')ik='hawaii';
  if(!ISL[ik])ik='kauai';
  var I=ISL[ik],D=DATA[ik]||{},seen={},B=[];
  (((S&&S.getAttribute('data-beaches'))||qp('beaches')||'')+'').toLowerCase().split(/[\s,]+/).forEach(function(k){
    var r=D[k];if(!r||seen[k]||B.length>=MAX)return;seen[k]=1;
    B.push({id:k,name:r[0],lat:r[1],lon:r[2],sh:!!r[3],cat:r[4],fc:r[5],rf:!!r[6],r:r[7],z:r[8]});
  });
  // No beach picked, or none we know: one slide for the island, like the one beach card.
  if(!B.length)B.push({id:'',name:I[0]+' today',lat:I[2],lon:I[3],sh:false,cat:''});
  var N=B.length,many=N>1;
  var css=":host{display:block;all:initial}"+
  ".osm{font-family:'DM Sans',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-sizing:border-box;width:100%;max-width:380px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;box-shadow:0 6px 20px rgba(11,72,91,.08);overflow:hidden;color:#1c1c1c;line-height:1.4;text-align:left;font-size:14px}"+
  ".osm *{box-sizing:border-box}"+
  ".osm-hd{background:#0b485b;color:#fff;padding:10px 12px 10px 14px;display:flex;align-items:center;gap:8px}"+
  ".osm-logo{width:26px;height:26px;border-radius:6px;display:block;flex:none;margin:0}"+
  ".osm-t{flex:1;min-width:0}.osm-t b{font-size:13px;font-weight:700;display:block}.osm-t span{font-size:10px;opacity:.85;display:block;text-transform:uppercase;letter-spacing:.05em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+
  ".osm button{font:inherit;cursor:pointer;margin:0;-webkit-tap-highlight-color:transparent}"+
  ".osm-all{flex:none;display:flex;align-items:center;gap:5px;min-height:34px;padding:0 10px;border:1px solid rgba(255,255,255,.45);border-radius:9px;background:transparent;color:#fff;font-size:12px;font-weight:700;white-space:nowrap}"+
  ".osm-all:hover,.osm-all[aria-expanded=true]{background:#fff;color:#0b485b}"+
  ".osm-all svg{transition:transform .2s cubic-bezier(.22,1,.36,1)}.osm-all[aria-expanded=true] svg{transform:rotate(180deg)}"+
  ".osm-body{position:relative}"+
  ".osm-track{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}"+
  ".osm-track::-webkit-scrollbar{display:none}"+
  ".osm-sl{flex:0 0 100%;min-width:0;scroll-snap-align:start;scroll-snap-stop:always;padding:12px 14px 14px;display:flex;flex-direction:column}"+
  ".osm-nm{font-size:15px;font-weight:700;color:#0b485b;margin:0 0 8px}"+
  ".osm-m{display:flex;gap:6px;min-height:50px;font-size:12px;color:#4b5563}"+
  ".osm-chip{background:#fdf2d6;border:1px solid #e5e7eb;border-radius:9px;padding:6px 9px;text-align:center;min-width:54px;flex:1}"+
  ".osm-chip.w{background:#fef3c7;border-color:#fcd34d}.osm-chip.b{background:#fee2e2;border-color:#fca5a5}"+
  ".osm-v{font-size:15px;font-weight:700;display:block;color:#1c1c1c}.w .osm-v,.osm-x.w{color:#8a5a00}.b .osm-v,.osm-x.b{color:#991b1b}"+
  ".osm-l{font-size:10px;color:#4b5563;text-transform:uppercase;letter-spacing:.03em}"+
  ".osm-note{font-size:12px;color:#4b5563;margin:9px 0 10px}"+
  ".osm-cta{display:block;text-align:center;background:#0b485b;color:#fff;text-decoration:none;font-weight:700;font-size:13px;border-radius:9px;padding:10px;margin-top:auto}"+
  ".osm-cta:hover{background:#083642}"+
  ".osm-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px 10px}"+
  ".osm-ar{width:40px;height:40px;flex:none;display:flex;align-items:center;justify-content:center;border:1px solid #d5dbd8;border-radius:50%;background:#fff;color:#0b485b;padding:0}"+
  ".osm-ar:hover{background:#fdf2d6}.osm-ar[disabled]{opacity:.35;cursor:default;background:#fff}"+
  ".osm-pos{font-size:12px;font-weight:700;color:#4b5563;text-align:center;flex:1;min-width:0}"+
  ".osm-list{position:absolute;inset:0;background:#fff;overflow-y:auto;overscroll-behavior:contain;padding:4px 0}"+
  ".osm-list[hidden]{display:none}"+
  ".osm-lh,.osm-row{display:grid;grid-template-columns:minmax(0,1fr) 52px 54px 30px;gap:6px;align-items:center;padding:0 12px 0 14px}"+
  ".osm-lh{font-size:10px;font-weight:700;color:#4b5563;text-transform:uppercase;letter-spacing:.04em;min-height:26px;position:sticky;top:-4px;background:#fff;border-bottom:1px solid #e5e7eb}"+
  ".osm-lh span+span,.osm-x{text-align:right}"+
  ".osm-row{width:100%;min-height:46px;padding-top:6px;padding-bottom:6px;border:0;border-bottom:1px solid #eef0ee;background:#fff;color:#1c1c1c;text-align:left;font-size:13px}"+
  ".osm-row:hover,.osm-row[aria-current=true]{background:#fdf2d6}"+
  ".osm-rn{min-width:0}.osm-rn b{display:block;font-weight:700;color:#0b485b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.osm-rn i{display:block;font-style:normal;font-size:11px;font-weight:700;color:#991b1b}"+
  ".osm-x{font-weight:700;font-variant-numeric:tabular-nums}"+
  ".osm-ft{font-size:11px;color:#4b5563;text-align:center;padding:7px 8px;border-top:1px solid #e5e7eb}.osm-ft a{color:#0b485b;text-decoration:underline;font-weight:700}"+
  ".osm :focus-visible{outline:2px solid #0b485b;outline-offset:2px}.osm-hd :focus-visible{outline-color:#fff}"+
  "@media(prefers-reduced-motion:reduce){.osm-all svg{transition:none}}";
  var chev='<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function arrow(d){return '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="'+(d<0?'M8.5 2.5 4 7l4.5 4.5':'M5.5 2.5 10 7l-4.5 4.5')+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';}
  var slides='',rows='';
  B.forEach(function(b,i){
    slides+='<div class="osm-sl" role="group" aria-label="'+esc(b.name)+', '+(i+1)+' of '+N+'"><div class="osm-nm">'+esc(b.name)+'</div><div class="osm-m">Loading</div><p class="osm-note"></p>'+
      '<a class="osm-cta" href="'+SITE+I[1]+b.id+'?ref=w-card" target="_blank" rel="noopener">Full safety report</a></div>';
    rows+='<button type="button" class="osm-row" data-i="'+i+'"><span class="osm-rn"><b>'+esc(b.name)+'</b><i></i></span><span class="osm-x">...</span><span class="osm-x">...</span><span class="osm-x">...</span></button>';
  });
  var host=document.createElement('div');host.className='osm-host';
  var root=host.attachShadow?host.attachShadow({mode:'open'}):host;
  root.innerHTML='<style>'+css+'</style><div class="osm" lang="en">'+
    '<div class="osm-hd"><img class="osm-logo" src="'+SITE+'/icons/logo-128.webp" width="26" height="26" alt=""><div class="osm-t"><b>OceanSafe</b><span>Live '+I[0]+' conditions</span></div>'+
    (many?'<button type="button" class="osm-all" aria-expanded="false">All '+N+' beaches'+chev+'</button>':'')+'</div>'+
    '<div class="osm-body"><div class="osm-track"'+(many?' tabindex="0" role="region" aria-label="'+I[0]+' beaches, scroll sideways"':'')+'>'+slides+'</div>'+
    (many?'<div class="osm-nav"><button type="button" class="osm-ar" data-d="-1" aria-label="Previous beach">'+arrow(-1)+'</button><span class="osm-pos" aria-live="polite"></span><button type="button" class="osm-ar" data-d="1" aria-label="Next beach">'+arrow(1)+'</button></div>'+
      '<div class="osm-list" hidden role="region" aria-label="All '+N+' beaches"><div class="osm-lh"><span>Beach</span><span>Surf</span><span>Wind</span><span>UV</span></div>'+rows+'</div>':'')+
    '</div><div class="osm-ft">Conditions by <a href="'+SITE+'/" target="_blank" rel="noopener">OceanSafe</a>, free Hawai\u02bbi beach guide</div></div>';
  if(S&&S.parentNode){S.parentNode.insertBefore(host,S.nextSibling);}else{(document.body||document.documentElement).appendChild(host);}
  // The embed code carries a plain link for pages read without scripts. The card has its own, so drop the spare.
  var fb=S&&S.previousElementSibling;if(fb&&fb.className==='osb-fallback'&&fb.parentNode)fb.parentNode.removeChild(fb);
  function $(q){return root.querySelector(q);}
  function $$(q){return [].slice.call(root.querySelectorAll(q));}
  var track=$('.osm-track'),sl=$$('.osm-sl'),rw=$$('.osm-row'),all=$('.osm-all'),list=$('.osm-list'),pos=$('.osm-pos'),ar=$$('.osm-ar'),cur=-1;
  var still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(i){
    if(i===cur)return;cur=i;
    if(pos)pos.textContent=(i+1)+' of '+N;
    if(ar[0])ar[0].disabled=i<=0;
    if(ar[1])ar[1].disabled=i>=N-1;
    rw.forEach(function(r,j){if(j===i)r.setAttribute('aria-current','true');else r.removeAttribute('aria-current');});
  }
  function go(i,jump){
    i=Math.max(0,Math.min(N-1,i));
    var x=i*track.clientWidth;
    if(jump||still||!track.scrollTo)track.scrollLeft=x;else track.scrollTo({left:x,behavior:'smooth'});
    show(i);
  }
  function open(on){
    if(!list)return;
    list.hidden=!on;all.setAttribute('aria-expanded',on?'true':'false');
    // While the list is up, the slides behind it stay out of the tab order.
    if(on)track.setAttribute('aria-hidden','true');else track.removeAttribute('aria-hidden');
    sl.forEach(function(s){s.querySelector('a').tabIndex=on?-1:0;});
    if(many)track.tabIndex=on?-1:0;
    ar.forEach(function(a){a.tabIndex=on?-1:0;});
  }
  show(0);
  if(many){
    var tick=0;
    track.addEventListener('scroll',function(){
      if(tick)return;tick=1;
      (window.requestAnimationFrame||setTimeout)(function(){tick=0;var w=track.clientWidth;if(w)show(Math.max(0,Math.min(N-1,Math.round(track.scrollLeft/w))));});
    },{passive:true});
    ar.forEach(function(a){a.addEventListener('click',function(){go(cur+(+a.getAttribute('data-d')));});});
    all.addEventListener('click',function(){open(list.hidden);});
    rw.forEach(function(r){r.addEventListener('click',function(){open(false);go(+r.getAttribute('data-i'),true);all.focus();});});
    host.addEventListener('keydown',function(e){if(e.key==='Escape'&&!list.hidden){open(false);all.focus();}});
    // Keep the same beach in view when the column changes width.
    window.addEventListener('resize',function(){track.scrollLeft=cur*track.clientWidth;});
  }
  // SURF: the same number the OceanSafe app shows for this beach. One island point plus one
  // point per shore from the app's own feed, calibrated and projected onto the way the beach
  // faces. The constants and this math are read out of index.html by
  // scripts/build_embed_data.mjs, which stops the build if the app's version changes.
  // No reading means null, which the card prints as n/a. Never a calm number by default.
  var SC={"f":1.12,"fl":0.3,"r":{"base":0.4,"max":1,"T0":8,"T1":14,"swLo":140,"swHi":235,"faceLo":135,"faceHi":225}};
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
  // NWS: an active High Surf Advisory or High Surf Warning that covers this beach's shore shows
  // the high surf warning whatever the number says. One request for all of Hawaii, straight to the
  // National Weather Service, carrying nothing about the beach or the visitor. A beach is matched
  // by its NWS forecast zone (scripts/data/embed-zones.json) and by the shores the alert text
  // names, since one zone can hold several shores. Unclear means warn. A lookup that fails
  // returns null, and the card then says it could not check. It never reads as calm.
  var NW={kauai:['KAUAI'],oahu:['OAHU'],maui:['MAUI'],hawaii:['BIG ISLAND','HAWAII ISLAND','ISLAND OF HAWAII']}[ik]||[];
  var DG={NORTH:0,NORTHEAST:45,EAST:90,SOUTHEAST:135,SOUTH:180,SOUTHWEST:225,WEST:270,NORTHWEST:315},IZ=[];
  Object.keys(DATA[ik]||{}).forEach(function(k){var z=DATA[ik][k][8];if(z&&IZ.indexOf(z)<0)IZ.push(z);});
  function nwsGet(){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},7000);}catch(e){}
    return fetch('https://api.weather.gov/alerts/active?area=HI',o).then(function(r){return r.ok?r.json():null}).then(function(j){
      clearTimeout(t);if(!j||!Array.isArray(j.features))return null;
      var now=Date.now(),out=[];
      j.features.forEach(function(f){
        var p=f&&f.properties;if(!p||p.status!=='Actual'||p.messageType==='Cancel'||!/^High Surf (Advisory|Warning)$/.test(p.event||''))return;
        // Before onset or past the end it does not count. A time that cannot be read counts as active.
        var a=Date.parse(p.onset||p.effective||''),z=Date.parse(p.ends||p.expires||'');
        if((isFinite(a)&&now<a)||(isFinite(z)&&now>=z))return;
        out.push({ev:p.event,ugc:(p.geocode&&p.geocode.UGC)||[],tx:nwsWhere(p.description)});
      });
      return out;
    }).catch(function(){clearTimeout(t);return null;});
  }
  // Only the WHERE part says which shores this alert is for. The lines above it can describe other
  // alerts in the same bulletin. No WHERE part: read the whole text.
  function nwsWhere(d){
    var tx=String(d||'').toUpperCase().replace(/\s+/g,' '),i=tx.indexOf('* WHERE');
    if(i<0)return tx;
    var j=tx.indexOf(' * ',i+7);return tx.slice(i,j<0?tx.length:j);
  }
  // True unless the text names this island and only shores that face away from the beach.
  function nwsShore(tx,fc){
    // Each "... FACING SHORES OF" clause owns the islands up to the next clause or the end of its sentence, whichever is first.
    // A clause that names no island ("north facing shores.") is read as every island: unclear means warn.
    var D='(?:NORTH|SOUTH|EAST|WEST)(?:EAST|WEST)?';
    var re=new RegExp('('+D+'(?:(?:,| AND|, AND| THROUGH| TO) '+D+')*) FACING SHORES?( OF )?','g'),m,ms=[],named=false,ok=false;
    while((m=re.exec(tx)))ms.push({d:m[1],of:!!m[2],a:m.index,b:re.lastIndex});
    ms.forEach(function(c,i){
      var seg=tx.slice(c.b,i+1<ms.length?ms[i+1].a:tx.length).split('.')[0];
      if(c.of&&!/ALL (THE )?(HAWAIIAN )?ISLANDS/.test(seg)&&!(ik!=='hawaii'&&seg.indexOf('SMALLER ISLANDS')>-1)&&!NW.some(function(w){return seg.indexOf(w)>-1;}))return;
      named=true;
      if(typeof fc!=='number'||!isFinite(fc)){ok=true;return;}
      c.d.split(/[ ,]+/).forEach(function(d){if(DG[d]==null)return;if(Math.abs(((fc-DG[d])%360+540)%360-180)<=90)ok=true;});
    });
    return named?ok:true;
  }
  // The alert that covers this beach: its name, or '' for none. No zone means any alert on the island.
  function nwsFor(al,zone,fc){
    var ev='';if(!al)return ev;
    al.forEach(function(a){
      if(zone){if(a.ugc.indexOf(zone)<0)return;}else if(IZ.length&&!a.ugc.some(function(u){return IZ.indexOf(u)>-1;}))return;
      if(!nwsShore(a.tx,fc))return;
      if(!ev||/Warning/.test(a.ev))ev=a.ev;
    });
    return ev;
  }
  function chip(l,v,c){return '<div class="osm-chip '+(c||'')+'"><span class="osm-v">'+v+'</span><span class="osm-l">'+l+'</span></div>';}
  function cell(el,v,c){el.textContent=v;el.className='osm-x'+(c?' '+c:'');}
  // The number shown is the app's. The warning level takes the higher of the app's number and
  // the open ocean reading at the beach, so a warning the card gave before is never lost.
  function rawOf(mc){return (mc&&mc.wave_height!=null&&!isNaN(mc.wave_height))?Number(mc.wave_height):null;}
  function paint(i,f,wave,raw,al){
    var b=B[i],m=sl[i].querySelector('.osm-m'),note=sl[i].querySelector('.osm-note'),r=rw[i],x=r?r.querySelectorAll('.osm-x'):null,flag=r?r.querySelector('i'):null;
    var ev=nwsFor(al,b.id?b.z:null,b.id?b.fc:null);
    if(!f){
      m.innerHTML='';m.style.minHeight='0';note.textContent=(b.cat==='n'?'Not a swimming beach. ':'')+(ev?'A '+ev+' is in effect (National Weather Service). ':'')+(b.cat==='h'?'Known hazards here. ':'')+(al?'':'Could not check for a surf advisory. ')+'Check live conditions and our full beach report before you go'+(b.cat==='n'?'.':' in.');
      if(x){cell(x[0],'n/a');cell(x[1],'n/a');cell(x[2],'n/a');}
      if(flag)flag.textContent=b.cat==='n'?'Not a swimming beach'+(ev?', high surf':''):(b.cat==='h'?'Known hazards'+(ev?', high surf':''):(ev?'High surf':''));
      return;
    }
    var lv=Math.max(wave==null?-1:wave,raw==null?-1:raw);
    var th=b.sh?[2,4]:[1.5,3],wc=ev?'b':(lv<0?'':(lv<th[0]?'':(lv<th[1]?'w':'b')));
    var wv=wave==null?'n/a':wave.toFixed(1)+'ft',wn=Math.round(f.wind_speed_10m)+'mph',wnc=f.wind_speed_10m>22?'w':'';
    var uv=Math.round(f.uv_index),uc=f.uv_index>=8?'b':(f.uv_index>=6?'w':'');
    m.innerHTML=chip('Surf',wv,wc)+chip('Wind',wn,wnc)+chip('UV',uv,uc);
    var high=!!ev||lv>=th[1];var hs=ev?'A '+ev+' is in effect (National Weather Service). ':'Surf is high today. ';
    // The swimming and hazard labels stay. A high surf warning is added to them, never swapped in.
    if(b.cat==='n')note.textContent='Not a swimming beach. '+(high?hs:(al?'':'Could not check for a surf advisory. '))+'See the report for why.';
    else if(high)note.textContent=hs+(b.cat==='h'?'Known hazards here. ':'')+'Check the full conditions before entering.';
    else if(b.cat==='h')note.textContent=(al?'':'Could not check for a surf advisory. ')+'Known hazards here. Read the full report before you go in.';
    else note.textContent=al?'A modeled estimate. Always check the full report and a lifeguard.':'Could not check for a surf advisory. Check the full conditions and ask a lifeguard before you go in.';
    if(x){cell(x[0],wv,wc);cell(x[1],wn,wnc);cell(x[2],uv,uc);}
    if(flag)flag.textContent=b.cat==='n'?'Not a swimming beach'+(high?', high surf':''):(b.cat==='h'?'Known hazards'+(high?', high surf':''):(high?'High surf':''));
  }
  // One request covers wind and UV for every beach: a list comes back for several places, one
  // object for one place. Surf comes from the app's own feed for the island, one request.
  var la=B.map(function(b){return b.lat}).join(','),lo=B.map(function(b){return b.lon}).join(','),tz='Pacific/Honolulu';
  var fc='https://api.open-meteo.com/v1/forecast?latitude='+la+'&longitude='+lo+'&current=wind_speed_10m,uv_index&wind_speed_unit=mph&timezone='+tz;
  var mar='https://marine-api.open-meteo.com/v1/marine?latitude='+la+'&longitude='+lo+'&current=wave_height&length_unit=imperial&timezone='+tz;
  var sea=fetch(SITE+'/api/wx?k=live&island='+ik).then(function(r){return r.ok?r.json():null}).catch(function(){return null});
  function get(u){return fetch(u).then(function(r){return r.ok?r.json():null}).then(function(j){return j==null?null:(Array.isArray(j)?j:[j]);}).catch(function(){return null});}
  var nws=nwsGet();
  function failAll(al){B.forEach(function(b,i){paint(i,null,null,null,al);});}
  Promise.all([get(fc),sea,get(mar),nws]).then(function(res){
    var F=res[0],PX=res[1],M=res[2]||[],al=res[3];
    if(!F||F.length<N)return failAll(al);
    B.forEach(function(b,i){paint(i,F[i]&&F[i].current,surfFor(PX,b.id?b:null),rawOf(M[i]&&M[i].current),al);});
  }).catch(function(){nws.then(failAll);});
})();
