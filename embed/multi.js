/* OceanSafe embeddable conditions for several beaches on one island: Kaua\u02bbi, Maui, O\u02bbahu or Hawai\u02bbi Island.
   <script src="https://oceansafety.app/embed/multi.js" data-island="maui" data-beaches="kaanapali,napili_bay,kapalua_bay" async></script>
   Visitors scroll or tap between the beaches picked, and can open one list of all of them.
   Same readings, limits and caution lines as the one beach card (embed/badge.js). Up to 12 beaches.
   No dependencies. Open-Meteo readings, asked for by our server, never by the visitor. Never shows a false "calm".
   Built from scripts/embed_multi.tpl.js by scripts/build_embed_data.mjs. */
(function(){
  var SITE="https://oceansafety.app",MAX=12;
  // island: [label, hub path, center lat, center lon]
  var ISL={"kauai":["Kaua\u02bbi","/today/",21.9788,-159.3672],"maui":["Maui","/maui/today/",20.8893,-156.4729],"oahu":["O\u02bbahu","/oahu/today/",21.3069,-157.8583],"hawaii":["Hawai\u02bbi Island","/big-island/today/",19.64,-155.9969]};
  // island: {beach id: [name, lat, lon, sheltered, category s=swim c=conditional n=not a swimming beach, h=people swim here but it has known hazards, facing in degrees, reef, the side whose sea it reads, NWS zone, long north swell bends in, other ways open to swell (one or a list), a stream reaches the sea]}
  var DATA={"kauai":{"lydgate":["Lydgate Beach Park",22.0417,-159.335,1,"s",90,1,"East Side","HIZ030",0,0,1],"poipu":["Po\u02bbip\u016b Beach Park",21.8732,-159.4549,1,"s",180,1,"South Shore","HIZ031",0,150],"anini":["\u02bbAnini Beach",22.2249,-159.449,1,"s",0,1,"North Shore","HIZ029"],"salt_pond":["Salt Pond Beach",21.9003,-159.6073,1,"s",200,1,"West Side","HIZ003"],"kalapaki":["Kalapak\u012b Beach",21.9602,-159.3517,1,"s",135,0,"East Side","HIZ030"],"hanalei":["Hanalei Bay",22.2068,-159.4985,0,"c",355,0,"North Shore","HIZ029",0,0,1],"kee":["Ke\u02bbe Beach",22.2221,-159.5827,1,"c",330,1,"North Shore","HIZ029"],"tunnels":["Tunnels (M\u0101kua)",22.2238,-159.5609,1,"c",0,1,"North Shore","HIZ029"],"kealia":["Ke\u0101lia Beach",22.0985,-159.3049,0,"c",90,0,"East Side","HIZ030"],"wailua":["Wailua Beach",22.0445,-159.336,0,"c",90,0,"East Side","HIZ030",0,0,1],"mahaulepu":["M\u0101h\u0101\u02bbulep\u016b Beach",21.8889,-159.4155,0,"c",140,0,"South Shore","HIZ031",0,[130,180]],"kekaha":["Kekaha Beach Park",21.9717,-159.7304,0,"c",225,0,"West Side","HIZ003",1],"shipwreck":["Shipwreck Beach (Keoneloa)",21.8743,-159.439,0,"c",160,0,"South Shore","HIZ031",0,130],"donkey":["Donkey Beach (Paliku)",22.1148,-159.2967,0,"c",90,0,"East Side","HIZ030"],"queens_bath":["Queen's Bath",22.2291,-159.4875,0,"n",0,0,"North Shore","HIZ029"],"brennecke":["Brennecke Beach",21.8731,-159.4514,0,"n",180,0,"South Shore","HIZ031"],"lumahai":["Lumaha\u02bbi Beach",22.2159,-159.5295,0,"n",0,0,"North Shore","HIZ029",0,0,1],"secret":["Secret Beach (Kauapea)",22.2225,-159.4176,0,"n",0,0,"North Shore","HIZ029"],"kalihiwai":["Kalihiwai Bay",22.2166,-159.4267,0,"n",0,0,"North Shore","HIZ029",0,0,1],"polihale":["Polihale State Park",22.081,-159.7625,0,"n",300,0,"West Side","HIZ029",1,270],"koloa_landing":["K\u014dloa Landing",21.879,-159.4686,1,"n",190,0,"South Shore","HIZ031"],"pakala":["Pakal\u0101 (Infinities)",21.9385,-159.6493,0,"n",200,1,"West Side","HIZ003"]},"maui":{"kaanapali":["K\u0101\u02bbanapali Beach",20.9255,-156.6947,0,"c",290,0,"West Maui","HIZ018",0,170],"blackrock_puukekaa":["Pu\u02bbu Keka\u02bba (Black Rock)",20.927,-156.6959,1,"n",300,1,"West Maui","HIZ018",0,160],"kahekili_airport":["Kahekili Beach Park (Airport Beach)",20.936,-156.6928,1,"s",295,1,"West Maui","HIZ018",0,30],"kapalua_bay":["Kapalua Bay",21.0008,-156.6678,1,"s",290,1,"West Maui","HIZ018",0,[250,340,20]],"napili_bay":["N\u0101pili Bay",20.9953,-156.6664,1,"s",285,1,"West Maui","HIZ018",0,[255,350]],"dt_fleming":["D.T. Fleming Beach Park",21.0039,-156.6513,0,"c",350,0,"West Maui","HIZ017",0,20,1],"honokowai":["Honok\u014dwai Beach Park",20.9546,-156.6868,1,"s",290,1,"West Maui","HIZ018"],"launiupoko":["Launiupoko Beach Park",20.8431,-156.6529,1,"s",230,1,"West Maui","HIZ018"],"olowalu":["Olowalu Beach",20.8085,-156.6155,1,"s",210,1,"West Maui","HIZ018"],"ukumehame":["Ukumehame Beach Park",20.7947,-156.582,0,"c",200,0,"West Maui","HIZ018"],"honolua_bay":["Honolua Bay",21.0132,-156.6381,1,"n",340,1,"West Maui","HIZ017",0,0,1],"slaughterhouse_mokuleia":["Mokule\u02bbia Beach (Slaughterhouse)",21.0111,-156.6421,1,"n",330,0,"West Maui","HIZ017",0,10],"kamaole_i":["Kama\u02bbole Beach Park I",20.7229,-156.4482,1,"s",250,1,"South Maui","HIZ049"],"kamaole_ii":["Kama\u02bbole Beach Park II",20.7167,-156.4467,1,"s",250,1,"South Maui","HIZ049"],"kamaole_iii":["Kama\u02bbole Beach Park III",20.7127,-156.4462,0,"c",250,0,"South Maui","HIZ049"],"charley_young":["Charley Young Beach",20.7246,-156.4491,1,"s",250,1,"South Maui","HIZ049"],"keawakapu":["Keawakapu Beach",20.6974,-156.4446,1,"h",250,1,"South Maui","HIZ049"],"mokapu_ulua":["Mokapu & Ulua Beach",20.69,-156.4439,1,"h",245,1,"South Maui","HIZ049"],"wailea":["Wailea Beach",20.6839,-156.4422,1,"n",245,1,"South Maui","HIZ049"],"polo":["Polo Beach",20.6772,-156.4428,1,"h",245,1,"South Maui","HIZ049"],"maluaka":["Maluaka Beach",20.6468,-156.4427,1,"h",240,1,"South Maui","HIZ049"],"makena_landing":["M\u0101kena Landing",20.6539,-156.441,1,"n",250,1,"South Maui","HIZ049"],"big_beach_makena":["Big Beach (Oneloa, M\u0101kena State Park)",20.6325,-156.4475,0,"n",250,0,"South Maui","HIZ049",0,200],"little_beach_puu_olai":["Little Beach (Pu\u02bbu \u02bb\u014cla\u02bbi)",20.6348,-156.4517,1,"n",250,0,"South Maui","HIZ049",0,200],"kanaha":["Kanah\u0101 Beach Park",20.9004,-156.4406,1,"s",15,1,"North Shore","HIZ045"],"baldwin":["H.A. Baldwin Beach Park",20.914,-156.3935,1,"h",10,1,"North Shore","HIZ045"],"baby_beach_paia":["Baby Beach (P\u0101\u02bbia)",20.9126,-156.4005,1,"s",10,1,"North Shore","HIZ045"],"spreckelsville":["Spreckelsville Beach",20.9131,-156.4033,1,"c",15,1,"North Shore","HIZ045"],"sugar_cove":["Sugar Cove Beach",20.9095,-156.4091,1,"n",15,1,"North Shore","HIZ045"],"tavares":["Tavares Beach",20.9222,-156.3746,1,"n",10,1,"North Shore","HIZ045"],"kahului_harbor":["Kahului Harbor Beaches (Ho\u02bbaloha / Kanah\u0101 Pond)",20.8926,-156.469,0,"n",null,0,"North Shore","HIZ045",0,0,1],"hookipa":["Ho\u02bbokipa Beach Park",20.9335,-156.3565,1,"n",10,1,"North Shore","HIZ047"],"hana_bay":["H\u0101na Bay",20.7554,-155.9837,1,"s",40,0,"East/H\u0101na","HIZ047"],"hamoa":["H\u0101moa Beach",20.719,-155.9874,1,"h",110,0,"East/H\u0101na","HIZ048"],"koki":["Koki Beach",20.7286,-155.9853,0,"n",120,0,"East/H\u0101na","HIZ047"],"waianapanapa":["Wai\u02bb\u0101napanapa Black Sand Beach (Pa\u02bbiloa)",20.7887,-156.0036,1,"n",70,0,"East/H\u0101na","HIZ047",0,350],"kaihalulu_red_sand":["Kaihalulu (Red Sand Beach)",20.7529,-155.9816,1,"n",80,1,"East/H\u0101na","HIZ047",0,20],"hanakaoo":["Hanaka\u02bb\u014d\u02bb\u014d Beach Park (Canoe Beach)",20.9104,-156.689,0,"c",260,0,"West Maui","HIZ018"],"wahikuli":["Wahikuli Wayside Park",20.8993,-156.6845,1,"c",255,1,"West Maui","HIZ018",0,0,1],"kahana_pohaku":["P\u014dhaku Beach Park (S-Turns)",20.9672,-156.6814,1,"c",280,1,"West Maui","HIZ018",0,30],"oneloa_ironwoods":["Oneloa Bay (Ironwoods)",21.0041,-156.6584,0,"n",330,0,"West Maui","HIZ017",0,20],"kihei_cove_park":["Cove Park and Kalama Park",20.7278,-156.4497,1,"c",255,0,"South Maui","HIZ049"],"sugar_beach_kihei":["Sugar Beach (K\u012bhei)",20.7837,-156.4656,0,"c",240,0,"South Maui","HIZ046"],"palauea_white_rock":["Palauea Beach (White Rock)",20.6706,-156.4427,0,"c",245,0,"South Maui","HIZ049"],"ahihi_laperouse":["\u02bb\u0100hihi K\u012bna\u02bbu and La P\u00e9rouse Bay",20.5973,-156.4227,1,"n",200,1,"South Maui","HIZ049"]},"oahu":{"waimea_bay":["Waimea Bay",21.6401,-158.0636,1,"h",315,0,"North Shore","HIZ007",0,0,1],"ehukai_pipeline":["\u02bbEhukai Beach (Banzai Pipeline)",21.665,-158.0533,1,"n",325,1,"North Shore","HIZ007"],"sunset_beach":["Sunset Beach",21.6747,-158.0411,1,"n",330,1,"North Shore","HIZ007"],"haleiwa_alii":["Hale\u02bbiwa Ali\u02bbi Beach Park",21.5933,-158.108,1,"s",320,1,"North Shore","HIZ007"],"sharks_cove":["Sharks Cove (P\u016bp\u016bkea)",21.6508,-158.0624,1,"n",315,1,"North Shore","HIZ007"],"laniakea":["Lani\u0101kea Beach",21.617,-158.087,1,"n",315,1,"North Shore","HIZ007"],"three_tables":["Three Tables",21.6459,-158.0637,1,"n",315,1,"North Shore","HIZ007"],"chuns_reef":["Chun's Reef",21.6233,-158.0812,1,"n",315,1,"North Shore","HIZ007"],"lanikai":["Lanikai Beach",21.3933,-157.7155,1,"h",110,1,"Windward","HIZ009"],"kailua_beach_park":["Kailua Beach Park",21.3966,-157.7259,1,"s",70,0,"Windward","HIZ009",0,0,1],"kalama_beach":["Kalama Beach",21.4049,-157.7383,0,"c",70,0,"Windward","HIZ009"],"waimanalo_bay":["Waim\u0101nalo Bay Beach Park",21.338,-157.696,0,"c",100,0,"Windward","HIZ009"],"bellows":["Bellows Field Beach Park",21.3578,-157.7083,0,"c",95,0,"Windward","HIZ009",0,0,1],"kualoa":["Kualoa Regional Park",21.513,-157.8367,1,"s",45,2,"Windward","HIZ035"],"makapuu":["Makapu\u02bbu Beach Park",21.311,-157.66,0,"n",100,0,"Windward","HIZ009"],"waikiki":["Waik\u012bk\u012b Beach (Beach Center)",21.2762,-157.8267,1,"s",200,1,"South Shore","HIZ033",0,0,1],"ala_moana":["Ala Moana Beach Park",21.2885,-157.8467,1,"s",180,1,"South Shore","HIZ033",0,0,1],"kaimana":["Kaimana Beach (Sans Souci)",21.2658,-157.8222,1,"s",190,1,"South Shore","HIZ033"],"hanauma_bay":["Hanauma Bay",21.2703,-157.697,1,"n",170,1,"South Shore","HIZ032"],"sandy_beach":["Sandy Beach",21.2853,-157.6722,0,"n",175,0,"South Shore","HIZ032",0,100],"china_walls":["China Walls (Koko Kai)",21.2614,-157.7117,0,"n",200,0,"South Shore","HIZ032",0,140],"ko_olina_lagoon":["Ko Olina Lagoons",21.3372,-158.1247,1,"s",225,0,"Leeward","HIZ006"],"pokai_bay":["P\u014dka\u02bb\u012b Bay Beach Park",21.4428,-158.1894,1,"s",245,2,"Leeward","HIZ006",1,[230,280]],"makaha":["M\u0101kaha Beach",21.477,-158.2209,0,"h",245,0,"Leeward","HIZ006",1,300],"maili":["M\u0101\u02bbili Beach Park",21.4192,-158.1785,0,"h",250,0,"Leeward","HIZ006",1,[215,300]],"nanakuli":["N\u0101n\u0101kuli Beach Park",21.3762,-158.1418,0,"h",235,0,"Leeward","HIZ006",1],"electric_beach":["Electric Beach (Kahe Point)",21.3518,-158.1306,1,"n",250,1,"Leeward","HIZ006",1,[230,280]],"yokohama_bay":["Yokohama Bay (Keawa\u02bbula)",21.5481,-158.2436,0,"n",260,0,"Leeward","HIZ006",1,300],"duke_kahanamoku":["Duke Kahanamoku Beach",21.282,-157.838,1,"s",205,1,"South Shore","HIZ033",0,0,1],"fort_derussy":["Fort DeRussy Beach",21.279,-157.833,1,"s",203,1,"South Shore","HIZ033",0,0,1],"grays_beach":["Gray's Beach",21.2775,-157.83,1,"c",202,1,"South Shore","HIZ033",0,0,1],"kuhio_beach":["K\u016bhi\u014d Beach",21.2745,-157.825,1,"s",198,1,"South Shore","HIZ033",0,0,1],"queens_surf":["Queen's Surf Beach",21.2695,-157.8228,1,"c",193,1,"South Shore","HIZ033"],"magic_island":["Magic Island Lagoon (Ala Moana)",21.2833,-157.8468,1,"s",200,1,"South Shore","HIZ033"],"diamond_head_beach":["Diamond Head Beach Park",21.2549,-157.8071,1,"n",180,1,"South Shore","HIZ033"],"waialae_kahala":["Wai\u02bbalae Beach Park (K\u0101hala)",21.2697,-157.7776,1,"c",175,1,"South Shore","HIZ032",0,0,1],"kuilima_cove":["Kuilima Cove (Turtle Bay)",21.7054,-157.9968,1,"s",20,1,"North Shore","HIZ007",0,330],"haleiwa_beach_park":["Hale\u02bbiwa Beach Park",21.5983,-158.1033,0,"c",330,0,"North Shore","HIZ007",0,0,1],"pounders":["Pounders (L\u0101\u02bbie)",21.6321,-157.9206,0,"n",90,0,"Windward","HIZ035"],"white_plains":["White Plains Beach",21.3039,-158.0451,0,"c",190,0,"Leeward","HIZ034"]},"hawaii":{"kahaluu":["Kahalu\u02bbu Beach Park",19.5793,-155.9669,1,"h",285,1,"Kona","HIZ023",0,230],"magic_sands":["La\u02bbaloa Beach (Magic Sands / White Sands)",19.5944,-155.972,1,"h",250,0,"Kona","HIZ023"],"kua_bay":["Kua Bay (Manini\u02bb\u014dwali)",19.8102,-156.0068,1,"h",297,0,"Kona","HIZ026"],"makalawena":["Makalawena Beach",19.7919,-156.0278,0,"h",317,0,"Kona","HIZ026"],"mahaiula":["Mahai\u02bbula Beach (Kekaha Kai State Park)",19.7822,-156.0372,0,"h",308,0,"Kona","HIZ026",0,240],"honaunau_two_step":["H\u014dnaunau Bay (Two Step)",19.4229,-155.9112,1,"n",270,1,"Kona","HIZ023",0,230],"kamakahonu":["Kamakahonu Beach (Kailua Pier / King Kam)",19.6396,-155.9967,1,"s",250,0,"Kona","HIZ023"],"kekaha_kai":["Kekaha Kai State Park (Mahai\u02bbula to Makalawena)",19.7903,-156.0308,0,"n",350,0,"Kona","HIZ026"],"hapuna":["H\u0101puna Beach",19.9933,-155.8246,0,"c",270,0,"Kohala","HIZ026"],"kaunaoa":["Kauna\u02bboa Beach (Mauna Kea)",20.0044,-155.825,1,"s",280,0,"Kohala","HIZ026"],"spencer":["Samuel M. Spencer Beach Park",20.0247,-155.8222,1,"s",250,1,"Kohala","HIZ026"],"waialea":["Waialea Bay (Beach 69)",19.9819,-155.8286,1,"s",250,1,"Kohala","HIZ026",0,0,1],"mauumae":["Mau\u02bbumae Beach",20.0163,-155.8233,1,"c",270,0,"Kohala","HIZ026"],"kiholo":["K\u012bholo Bay",19.8534,-155.9275,1,"n",327,1,"Kohala","HIZ026"],"pololu":["Polol\u016b Valley Beach",20.2033,-155.7306,0,"n",50,0,"Hilo/Puna","HIZ054",0,0,1],"richardson":["Richardson Ocean Park",19.7358,-155.0134,1,"s",70,1,"Hilo/Puna","HIZ053",0,10],"carlsmith":["Carlsmith Beach Park (Four Mile)",19.7339,-155.0281,1,"s",75,1,"Hilo/Puna","HIZ053",0,10],"leleiwi":["Leleiwi Beach Park (Wai\u02bbuli)",19.7336,-155.0159,1,"c",80,1,"Hilo/Puna","HIZ053",0,10],"onekahakaha":["Onekahakaha Beach Park",19.7378,-155.0375,1,"s",75,1,"Hilo/Puna","HIZ053",0,10],"honolii":["Honoli\u02bbi Beach Park",19.7561,-155.0905,0,"n",60,0,"Hilo/Puna","HIZ053",0,0,1],"pohoiki":["Pohoiki (Isaac Hale Beach Park)",19.4575,-154.843,0,"n",150,0,"Hilo/Puna","HIZ052",0,100],"kehena":["Kehena Beach",19.395,-154.9287,0,"n",160,0,"Hilo/Puna","HIZ052",0,130],"punaluu":["Punalu\u02bbu Black Sand Beach",19.1356,-155.5044,0,"n",150,0,"Ka\u02bb\u016b","HIZ052",0,0,1],"papakolea":["Papak\u014dlea Green Sand Beach (Mahana Bay)",18.9363,-155.647,1,"n",140,0,"Ka\u02bb\u016b","HIZ052",0,70],"south_point":["Ka Lae (South Point)",18.9106,-155.6814,0,"n",180,0,"Ka\u02bb\u016b","HIZ052",0,140],"kaalualu":["Ka\u02bbalualu Bay",18.9687,-155.6155,1,"n",170,0,"Ka\u02bb\u016b","HIZ052",0,130],"whittington":["Whittington Beach Park (Honu\u02bbapo)",19.0852,-155.5509,1,"n",130,0,"Ka\u02bb\u016b","HIZ052"],"honuapo":["Honu\u02bbapo Bay (Honu\u02bbapo Estuary)",19.0868,-155.5494,1,"n",140,0,"Ka\u02bb\u016b","HIZ052",0,0,1],"a_bay":["\u02bbAnaeho\u02bbomalu Bay (A-Bay)",19.9152,-155.8872,1,"c",270,1,"Kohala","HIZ026"],"mauna_lani_makaiwa":["Makaiwa Bay (Mauna Lani)",19.9422,-155.8726,1,"c",285,1,"Kohala","HIZ026"],"kukio_kikaua":["K\u012bkaua Point Beach (K\u016bki\u02bbo)",19.8181,-156.0003,1,"s",270,1,"Kona","HIZ026"],"puako":["Puak\u014d",19.9675,-155.8467,1,"c",290,1,"Kohala","HIZ026"],"mahukona":["M\u0101hukona",20.1835,-155.9004,0,"n",270,0,"Kohala","HIZ026"],"kealakekua_manini":["Kealakekua Bay (Manini Beach)",19.4711,-155.9209,1,"c",260,1,"Kona","HIZ023"],"old_kona_airport":["Pawai Bay and Old Kona Airport Park",19.6439,-156.0091,1,"c",225,1,"Kona","HIZ023",0,280],"kohanaiki":["Kohanaiki Beach Park (Pine Trees)",19.6925,-156.0452,1,"c",240,1,"Kona","HIZ023",0,280],"hookena":["Ho\u02bbokena Beach Park",19.3797,-155.8979,0,"c",250,0,"Kona","HIZ023"]}};
  // island: {beach id: who closed the park and the date of the notice}. A closed park says so before anything else.
  var SHUT={"kauai":{"salt_pond":"County of Kaua\u02bbi, December 18"}};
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
    B.push({id:k,name:r[0],lat:r[1],lon:r[2],cat:r[4],fc:r[5],rf:r[6],r:r[7],z:r[8],bn:r[9],sf:r[10],wet:!!r[11],shut:(SHUT[ik]||{})[k]||''});
  });
  // No beach picked, or none we know: one slide for the island, like the one beach card.
  if(!B.length)B.push({id:'',name:I[0]+' today',lat:I[2],lon:I[3],cat:''});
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
      '<a class="osm-cta" href="'+SITE+'/?island='+ik+(b.id?'&beach='+b.id:'')+'&ref=w-card" target="_blank" rel="noopener">View full map</a></div>';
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
  // NWS SURF MATCH. The one rule for "does a National Weather Service alert cover this beach right
  // now". index.html carries this block word for word between the NWS SURF MATCH markers, and
  // tests/nws/run.mjs fails if the two differ. Change it here first.
  //
  // High Surf Advisories and Warnings go by shore. A beach is covered when the alert lists its NWS
  // forecast zone AND the alert text does not clearly say that only other shores of that island are
  // meant. Anything unclear counts as covered. The number of feet in the bulletin is never read.
  //
  // Tsunami, hurricane and tropical storm alerts go by island. A tsunami wraps around an island, and
  // the wind and surf of a storm reach every side of it, so an alert for any part of an island covers
  // all of its beaches. The two storm watches say that a storm is possible within about 48 hours.
  // They close no beach, so nwsFind, nwsSoon and nwsNext pass over them: nwsWatch finds them, and
  // while one is out nothing on the island reads green.
  //
  // How strong each alert is. The strongest one at a beach is the one its card names.
  var NWS_RANK={'Tsunami Warning':7,'Hurricane Warning':6,'Tsunami Advisory':5,'Tropical Storm Warning':4,'Tsunami Watch':3,'High Surf Warning':2,'High Surf Advisory':1,'Hurricane Watch':-1,'Tropical Storm Watch':-2};
  function nwsRank(a){return NWS_RANK[a.ev]||0;}
  // What the ones that go by island mean and what to do, after the Weather Service's own definitions of
  // them (weather.gov/safety/tsunami-alerts, nhc.noaa.gov/aboutgloss.shtml) and what Hawaii's counties
  // ask of people under one. Every surface takes its words from here. High Surf has none: what it says
  // depends on the beach. call: the line at the top of a card. why and act: a sentence each.
  var NWS_WORDS={
    'Tsunami Warning':{call:'Leave the shore now',why:'Dangerous flooding of the coast and powerful currents are possible for several hours, and the first wave may not be the largest.',act:'Move to high ground or inland, out of the tsunami evacuation zone, and stay there until officials say you can go back.'},
    'Tsunami Advisory':{call:'Stay off the beach and out of the water',why:'Strong currents and waves that are dangerous to anyone in or near the water are expected for several hours.',act:'Keep away from beaches, harbors and stream mouths until officials say you can go back.'},
    'Tsunami Watch':{call:'Be ready to leave the shore',why:'A tsunami is possible. The watch can still become a warning or an advisory, or be called off.',act:'Stay out of the water, follow the news and know your way to high ground.'},
    'Hurricane Warning':{call:'Stay away from the shore',why:'Hurricane winds of 74 mph or more are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Tropical Storm Warning':{call:'Stay away from the shore',why:'Tropical storm winds of 39 to 73 mph are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Hurricane Watch':{call:'Use caution today',why:'Hurricane winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'},
    'Tropical Storm Watch':{call:'Use caution today',why:'Tropical storm winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'}
  };
  // nwsRead(json): the api.weather.gov active alerts answer in, a list of the alerts above out.
  // null means the answer could not be read, which is not the same as [] (no alert).
  // A tsunami or a storm alert counts from the moment it is in the list: its onset can be the hour the
  // first wave or the wind is due. It runs until the Weather Service takes it back, so without ends it
  // has no end here (end false). expires is only the end of the bulletin and is never shown as one. to
  // is then how long it counts when no newer answer comes in: a day, or two for a storm.
  function nwsRead(j){
    if(!j||!Array.isArray(j.features))return null;
    var out=[],i,p,a,z,big;
    for(i=0;i<j.features.length;i++){
      p=j.features[i]&&j.features[i].properties;
      if(!p||typeof p.event!=='string')return null;
      if(!NWS_RANK.hasOwnProperty(p.event)||(p.status&&p.status!=='Actual')||p.messageType==='Cancel')continue;
      big=NWS_WORDS.hasOwnProperty(p.event);
      a=big?0:Date.parse(p.onset||p.effective||'');z=Date.parse(p.ends||(!big&&p.expires)||'');
      out.push({ev:p.event,warn:/Warning/.test(p.event),zones:(p.geocode&&Array.isArray(p.geocode.UGC))?p.geocode.UGC:[],
        from:isFinite(a)?a:0,to:isFinite(z)?z:Date.now()+(big&&!/^Tsunami/.test(p.event)?1728e5:864e5),end:isFinite(z),tx:big?'':nwsWhere(p.description)});
    }
    return out;
  }
  // The land zones of each island (api.weather.gov/zones?area=HI, and the numbers of its older map) and
  // its county. An alert whose codes are none of Hawaii's, or that has none, counts for every island.
  var NWS_ZI={kauai:/^HI(Z0(0[2-4]|29|3[01])|C007)$/,oahu:/^HI(Z0(0[5-9]|1[01]|3[2-6])|C003)$/,maui:/^HI(Z0(1[7-9]|2[0-2]|4[5-9]|50)|C009)$/,hawaii:/^HI(Z0(2[3-8]|5[1-4])|C001)$/};
  function nwsOnIsland(a,isl){
    var own=NWS_ZI[isl],l=a.zones.filter(function(z){return /^HI(Z0|C00)\d/.test(z);});
    return !own||!l.length||l.some(function(z){return own.test(z);});
  }
  // The WHERE part of the bulletin when it has one, else all of it, in plain capitals.
  function nwsWhere(d){
    var t=String(d||'').toUpperCase().replace(/[\u02BB\u2018\u2019'`]/g,'').replace(/\u0100/g,'A').replace(/\u014C/g,'O').replace(/\u016A/g,'U').replace(/\u012A/g,'I').replace(/-/g,' ').replace(/\s+/g,' ');
    var m=/\* ?WHERE ?\.*(.*?)(?=\* ?[A-Z]|$)/.exec(t);
    return (m&&m[1].trim())||t;
  }
  var NWS_ISL={kauai:/\bKAUAI\b/,oahu:/\bOAHU\b/,maui:/\bMAUI\b/,hawaii:/\bBIG ISLAND\b|\bHAWAII ISLAND\b|\bISLAND OF HAWAII\b/};
  var NWS_ANY=/\b(KAUAI|OAHU|MAUI|BIG ISLAND|HAWAII ISLAND|ISLAND OF HAWAII|MOLOKAI|LANAI|NIIHAU|KAHOOLAWE)\b/,NWS_ALL=/\bALL (OF )?(THE )?(MAIN )?(HAWAIIAN )?ISLANDS?\b/;
  var NWS_DEG={NORTH:0,NORTHEAST:45,EAST:90,SOUTHEAST:135,SOUTH:180,SOUTHWEST:225,WEST:270,NORTHWEST:315};
  // The compass directions the text gives for one island. A phrase owns the islands that follow it,
  // up to the next phrase or the end of its sentence, so shores of one island never pass to another.
  // null means unclear, and unclear counts as covered: no phrase for this island, the island also
  // named outside a phrase, only part of it named ("north facing shores of windward Oahu"), or a
  // facing left over that no phrase owns.
  function nwsDirs(tx,isl){
    var D='(?:NORTH|SOUTH)(?: ?(?:EAST|WEST))?|EAST|WEST',me=NWS_ISL[isl];
    var part=new RegExp('\\b(?:'+D+'|WINDWARD|LEEWARD|PORTIONS OF|PARTS OF) (?:THE )?'+(isl==='hawaii'?'BIG':isl.toUpperCase()));
    var re=new RegExp('\\b((?:'+D+')(?: FACING)?(?:(?:,? AND|,? OR|,| ?/)+ ?(?:'+D+')(?: FACING)?)*) (?:SHORES?|BEACHES|COASTS?)(?: AND REEFS)? OF ','g');
    var m,c=[],i,s,rest='',at=0,dirs=[];
    if(!me)return null;
    while((m=re.exec(tx)))c.push({d:m[1],a:m.index,b:re.lastIndex});
    for(i=0;i<c.length;i++){
      s=tx.slice(c[i].b,i+1<c.length?c[i+1].a:tx.length).split('.')[0];
      rest+=tx.slice(at,c[i].a)+' ';at=c[i].b+s.length;
      if(part.test(s))return null;
      if(me.test(s)||NWS_ALL.test(s))c[i].d.replace(/(NORTH|SOUTH) (EAST|WEST)/g,'$1$2').split(/[^A-Z]+/).forEach(function(w){if(NWS_DEG[w]!=null)dirs.push(NWS_DEG[w]);});
    }
    rest+=tx.slice(at);
    return dirs.length&&!me.test(rest)&&!/ FACING /.test(rest)?dirs:null;
  }
  // b: {zone, facing, isl}. a: one alert from nwsRead. The time window is checked apart.
  function nwsCovers(a,b){
    if(NWS_WORDS[a.ev])return nwsOnIsland(a,b.isl);
    if(a.zones.length&&b.zone){if(a.zones.indexOf(b.zone)<0)return false;}
    else if(NWS_ANY.test(a.tx)&&!NWS_ISL[b.isl].test(a.tx)&&!NWS_ALL.test(a.tx))return false;
    var d=nwsDirs(a.tx,b.isl);
    if(!d||typeof b.facing!=='number'||!isFinite(b.facing))return true;
    return d.some(function(x){return Math.abs(((b.facing-x)%360+540)%360-180)<=90;});
  }
  // The alert covering beach b at any moment from t0 to t1 (one moment when t1 is left out).
  // The strongest one wins, then the one that ends last.
  function nwsFind(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||t1<a.from||t0>=a.to||!nwsCovers(a,b))return;
      if(!hit||nwsRank(a)>nwsRank(hit)||(a.ev===hit.ev&&a.to>hit.to))hit=a;
    });
    return hit;
  }
  // The storm watch that is out for the island of b at any moment from t0 to t1, a Hurricane Watch first.
  function nwsWatch(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0&&t1>=a.from&&t0<a.to&&nwsCovers(a,b)&&(!hit||nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  // The first alert for beach b that starts after t0 and by t1.
  function nwsSoon(list,b,t0,t1){
    var hit=null;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||a.from<=t0||a.from>t1||!nwsCovers(a,b))return;
      if(!hit||a.from<hit.from||(a.from===hit.from&&nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  // The alert that goes on at beach b when alert a ends. A Warning is often followed by an Advisory, and an Advisory
  // by a Warning, so the end of one is not the end of the high surf. Up to an hour between the two counts as no gap.
  function nwsNext(list,a,b){
    var hit=null;
    if(a&&a.end)(list||[]).forEach(function(x){
      if(nwsRank(x)>0&&x.from<=a.to+36e5&&x.to>a.to&&(!hit||x.to>hit.to)&&nwsCovers(x,b))hit=x;
    });
    return hit;
  }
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
  // Each island as circles, [latitude, longitude, km]. The county code of a warning on Moloka\u02bbi or L\u0101na\u02bbi is Maui's, so the area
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
  // STATE WATER ADVISORIES: brown water, bacteria, sewage. The Department of Health lists the open ones. Our server reads that list
  // (netlify/functions/water.mjs) and names the beaches whose pin is in the area the State drew or within 500 m of it. The words and
  // the rule are those of the card in the app (_W_ADV and waterStop in index.html): tests/water/pages.mjs compares them.
  // Everything here only ever adds caution. An island that was not read, or was read more than three hours ago, says nothing, and
  // nothing here says that there is no advisory or that the water is clean.
  var DOH_WORDS={
    brown:['State brown water advisory','Stay out of the water here today. The State says brown or murky water may carry more pollution than normal.'],
    bacteria:['State bacteria advisory','Stay out of the water here today. A State test found bacteria over the State limit.'],
    sewage:['State sewage spill advisory','Stay out of the water until the State lifts this advisory.']},
    DOH_WIDE='This covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.',
    DOH_URL='https://eha-cloud.doh.hawaii.gov/cwb/#!/landing';
  // The advisories of island isl out of an answer of /api/water, for one island or for all four (k=adv). null: not read, or too old.
  function dohRead(j,isl,now){
    var l=j&&(Array.isArray(j.adv)?j.island===isl&&j.adv:j.adv&&j.adv[isl]);
    return Array.isArray(l)&&now-Date.parse(j.at)<=108e5?l.filter(function(a){return DOH_WORDS[a.type]&&Array.isArray(a.beaches);}):null;
  }
  // The ones that speak of beach id, one of each kind: those posted for its shore first, then those for the whole island.
  function dohFor(l,id){
    var seen={};
    l=l||[];
    return l.filter(function(a){return !a.wide&&a.beaches.indexOf(id)>=0;}).concat(l.filter(function(a){return a.wide;})).filter(function(a){return !seen[a.type]&&(seen[a.type]=1);});
  }
  // The one among them that closes the beach for swimming. Brown water over a whole island does where a stream reaches the sea (stream).
  function dohStop(l,stream){return l.filter(function(a){return !a.wide||a.type!=='brown'||stream;})[0]||null;}
  // "Oct 9", with the year when it is not this one. long: "October 9".
  function dohDay(d,now,long){
    var o={timeZone:'Pacific/Honolulu',month:long?'long':'short',day:'numeric'};
    if(d.slice(0,4)!==new Date(now-36e6).toISOString().slice(0,4))o.year='numeric';
    return new Date(d+'T12:00:00-10:00').toLocaleDateString('en-US',o);
  }
  // The sentences after its name, as on the card in the app: what to do, then since when and for which place.
  function dohSays(a,now){
    return [a.wide&&a.type==='brown'?DOH_WIDE:DOH_WORDS[a.type][1]].concat(a.posted?'Posted '+dohDay(a.posted,now)+(a.place?' for '+a.place:'')+'.':[]);
  }
  // The same in one line that stays true after today, for the box at the top of a beach page and for what the daily job writes:
  // "State brown water advisory, posted October 9 for Hanama\u02bbulu Beach and still open on December 27, 2026". now: when it was read.
  function dohLine(a,now){
    var day=new Date(now-36e6).toISOString().slice(0,10),on=dohDay(day,0,1),at=(a.place?' for '+a.place:'')+(a.wide?' for the whole island':'');
    return DOH_WORDS[a.type][0]+(!a.posted?at+', open on '+on:a.posted===day?', posted on '+on+at:', posted '+dohDay(a.posted,now,1)+at+' and still open on '+on);
  }
  // NWS on the cards. The matchers above are scripts/nws_surf.inc.js and nws_flood.inc.js, the same text the app
  // carries, so a card and the app flag the same beaches. One request for all of Hawaii, to the same
  // copy on our server the app reads, so the weather service never sees the visitor. The request
  // names no beach. null means the lookup did not work, or the copy is over 45 minutes old (the
  // app's limit). While the weather service is down, the error of our server holds the newest list it
  // has read as last: old is then when that was, and the card names the alerts on it too. In both cases
  // it says that it could not check and shows nothing in its calm color (nwsUn).
  function askSite(q,said){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},7000);}catch(e){}
    return fetch(SITE+q,o).then(function(r){return r.ok||said?r.json():null}).catch(function(){return null;}).then(function(j){clearTimeout(t);return j;});
  }
  function nwsGet(){
    return askSite('/api/wx?k=alerts',1).then(function(j){var d=j&&j.last||j,at=d?Date.parse(d.at):0,l=at&&(d!==j||Date.now()-at<=27e5)?nwsRead(d):null;if(l)l.floods=nwsFloods(d);if(l&&d!==j)l.old=at;return l;}).catch(function(){return null;});
  }
  // The sentences of a card that could not check, or ''. On an alert of an old list only the second one stands (nwsSay).
  function nwsUn(al){return al&&!al.old?'':'Could not check for a surf advisory. '+nwsLast(al);}
  function nwsLast(al){return al&&al.old?'Last checked '+nwsDay(al.old)+'. ':'';}
  function nwsDay(t){
    var d=new Date(t),o={timeZone:'Pacific/Honolulu',weekday:'short',month:'short',day:'numeric'};
    return d.toLocaleDateString('en-US',o).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US',{timeZone:o.timeZone,hour:'numeric',minute:'2-digit'}).replace(':00','').replace(/\s/g,' ');
  }
  // The State's open water advisories of this island (brown water, bacteria, sewage), from the copy on our server. The rule and the
  // words above are scripts/state_water.inc.js. null means it could not be read: the card then says nothing of them, as the app does.
  function dohGet(){return askSite('/api/water?k=adv').then(function(j){return dohRead(j,ik,Date.now());}).catch(function(){return null;});}
  // The alert in effect now: its name, or '' for none. zone null is the island overview, which
  // names an alert when it covers any beach on the island, as the app does.
  function nwsFor(al,zone,fc){
    var now=Date.now(),hit=null,I0=DATA[ik]||{};
    if(!al)return '';
    if(zone)hit=nwsFind(al,{zone:zone,facing:fc,isl:ik},now);
    else Object.keys(I0).forEach(function(k){var a=nwsFind(al,{zone:I0[k][8],facing:I0[k][5],isl:ik},now);if(a&&(!hit||nwsRank(a)>nwsRank(hit)))hit=a;});
    return hit?hit.ev:'';
  }
  // The sentence for one that starts within 24 hours where none is in effect now, or ''. The surf is not in the calm color
  // then: it can build before the alert starts. Midnight is said as 12:01 AM, so nobody has to guess which night.
  function nwsDue(al,zone,fc){
    var now=Date.now(),hit=null,I0=DATA[ik]||{};
    if(!al)return '';
    (zone?[[fc,zone]]:Object.keys(I0).map(function(k){return [I0[k][5],I0[k][8]];})).forEach(function(x){
      var b={zone:x[1],facing:x[0],isl:ik},a=nwsFind(al,b,now)?null:nwsSoon(al,b,now,now+864e5);
      if(a&&(!hit||a.from<hit.from||(a.from===hit.from&&nwsRank(a)>nwsRank(hit))))hit=a;
    });
    if(!hit)return '';
    return 'A '+hit.ev+' starts '+nwsDay(hit.from+(hit.from%864e5===36e6?6e4:0))+' (National Weather Service). ';
  }
  // What a card says of the alerts. ev: the one in effect, or ''. big: its words when it is a tsunami or a storm alert, which the
  // card then gives in place of everything else. tell: the sentences for what is in effect. due: for a storm watch on its own and
  // for one that starts within 24 hours, and the surf is not in the calm color then. flag: a few words for a row of the list.
  function nwsSay(al,zone,fc){
    var ev=nwsFor(al,zone,fc),big=NWS_WORDS[ev],w=al?nwsWatch(al,{isl:ik},Date.now()):null,is=function(x){return 'A '+x+' is in effect (National Weather Service). ';},due=ev?'':nwsDue(al,zone,fc);
    if(big&&w&&(w.ev!=='Hurricane Watch'||!/^Tropical/.test(ev)))w=null;
    var ww=w&&NWS_WORDS[w.ev];
    return {ev:ev,big:big,tell:ev?is(ev)+(big?big.call+'. '+big.act+' ':'')+(w?is(w.ev):'')+nwsLast(al):'',due:(w&&!ev?is(w.ev)+ww.call+'. '+ww.act+' ':'')+due,
      flag:big?ev:ev?'High surf':w?w.ev:due?'High surf expected':''};
  }
  // The flood alert in effect at this beach, or on the island for the overview (b null), or null. say: its sentences. out: a stream brings
  // it to the beach, so the card says to stay out, as the app does. A watch is left to the map. The surf is never in the calm color then.
  function nwsWet(al,b){
    var a=al&&nwsFlood(al.floods,b?{isl:ik,lat:b.lat,lon:b.lon,km:3,wet:b.wet}:{isl:ik,wet:1},Date.now()),w=a&&NWS_FLOOD[a.ev];
    if(!a||w.rank<0)return null;
    return {ev:a.ev,out:!!(b&&b.wet),say:'A '+a.ev+' is in effect'+(!a.area.length?'':b?' here or close by':' for part of '+ISL[ik][0])+' (National Weather Service). '+(b&&b.wet?NWS_FLOOD_AT.beach.wet+' Stay out of the water. ':w.call+'. ')};
  }
  // What a card says of the water itself: the flood alert, then the State's advisories (l, from dohGet) for this beach (id), or for the
  // island on the overview (b null). say: the sentences. out: the card says to stay out, by the rule of the app. warn: the surf is not in
  // the calm color. flags: a few words each for a row of the list. An advisory for single beaches is counted on the overview and
  // leaves its color alone: it says nothing about the rest of the island.
  function wetSay(al,l,b,id){
    var now=Date.now(),F=nwsWet(al,b),on=dohFor(l,id),at=[],n;
    if(!b)(l||[]).forEach(function(a){if(!a.wide)at=at.concat(a.beaches.filter(function(x){return at.indexOf(x)<0;}));});
    n=at.length;
    return {out:!!(b&&(F&&F.out||dohStop(on,b.wet))),warn:!!(F||on.length),
      say:(F?F.say:'')+on.map(function(a){return DOH_WORDS[a.type][0]+'. '+dohSays(a,now).join(' ')+' ';}).join('')+(!n?'':n>1?'State water advisories are open at '+n+' beaches on the full map. ':'A State water advisory is open at one beach on the full map. '),
      flags:(F?[F.ev.charAt(0)+F.ev.slice(1).toLowerCase()]:[]).concat(on.map(function(a){return DOH_WORDS[a.type][0];}))};
  }
  // READINGS: everything on the card comes from our own server, so no weather service sees the
  // visitor. Two requests, each for the whole island: /api/wx?k=live is the app's feed, for the surf
  // number. /api/wx?k=cards is wind, UV and the open ocean wave at each beach. An answer that failed
  // or cannot be read is null, and the card then prints n/a and never a calm reading.
  function feed(q){
    var o={},t=0;try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},8000);}catch(e){}
    return fetch(SITE+'/api/wx?'+q+'&island='+ik,o).then(function(r){return r.ok?r.json():null}).then(function(j){clearTimeout(t);return j;}).catch(function(){clearTimeout(t);return null;});
  }
  // For a card with no surf number: a harbor has none, anywhere else it could not be read.
  function noSurf(b){return b&&b.fc===null?'No surf is given for a harbor. ':'Could not read the surf. ';}
  function young(at,min){return at>0&&Date.now()-at<=min*6e4;}
  // The server keeps a cards copy for an hour at most, so 90 minutes means something is stuck, or
  // this device's clock is wrong. Either way the reading is old: it is never shown as a number and
  // never as calm, but if it is high it still raises the warning. The same goes for the app's feed,
  // which carries the time of its reading in Hawaii time and is kept for up to 70 minutes.
  function cardsGet(){return feed('k=cards').then(function(j){return j&&j.b?{b:j.b,ok:young(Date.parse(j.at),90)}:null;});}
  function seaGet(){return feed('k=live').then(function(j){var c=j&&j.s&&j.s.current;return c?{px:j,ok:young(Date.parse(c.time+':00-10:00'),120)}:null;});}
  // One place. wind, uv and wave are what may be shown, null when missing or old. lv is what the color and
  // the words go by. That is the app's surf number when it is whole: fresh, with the point off the beach's own
  // side in it. Without that point the number is the island point's alone, which can read far too low, so then
  // lv is the higher of the app's number and the open ocean wave, old or not, and -1 when there is neither.
  // calm is true only when the app's number is whole, the wind loaded and is fresh, and the sea outside the reef, where there is one,
  // is under 3 feet: above that the currents at the reef edge and in the channels run strong, however small the surf inside.
  // A harbor (no fc) has no surf, whatever the open sea does outside its breakwaters.
  function reading(C,S,id,b){
    var r=(C&&C.b[id])||[],raw=b&&b.fc===null?null:num(r[2]),app=S?surfFor(S.px,b):null,f=!!(C&&C.ok),g=!!(S&&S.ok);
    if(app!=null)app=Math.round(app*10)/10;
    var own=g&&app!=null&&(!b||!!seaPt(S.px.sm&&S.px.sm[b.r])),out=own&&b&&b.rf?Math.round(surfFor(S.px,{fc:b.fc,r:b.r,bn:b.bn,sf:b.sf})*10)/10:0;
    return {wind:f?num(r[0]):null,uv:f?num(r[1]):null,wave:g?app:null,lv:own?app:Math.max(app==null?-1:app,raw==null?-1:raw),calm:f&&own&&out<3};
  }
  function chip(l,v,c){return '<div class="osm-chip '+(c||'')+'"><span class="osm-v">'+v+'</span><span class="osm-l">'+l+'</span></div>';}
  function cell(el,v,c){el.textContent=v;el.className='osm-x'+(c?' '+c:'');}
  // The number shown is the app's, and the color and the words go by that number too, with the app's limits
  // for every beach: 2 feet for snorkeling, 3 for swimming.
  // When either did not load or is old, the surf is never in the calm color.
  // A missing reading stays missing. It is shown as n/a, never as zero and never in the calm color.
  function num(v){return v==null||v===''||isNaN(v)?null:Number(v);}
  function paint(i,R,al,doh){
    var b=B[i],m=sl[i].querySelector('.osm-m'),note=sl[i].querySelector('.osm-note'),r=rw[i],x=r?r.querySelectorAll('.osm-x'):null,flag=r?r.querySelector('i'):null;
    var A=nwsSay(al,b.id?b.z:null,b.id?b.fc:null),ev=A.ev,due=A.due,F=wetSay(al,doh,b.id?b:null,b.id),wet=F.say,shutSay=b.shut?'Park closed until further notice ('+b.shut+'). ':'';
    // A few words for the row of the list, the first one with a capital.
    function say(hi){
      if(!flag)return;
      if(A.big){flag.textContent=ev;return;}
      var t=[],add=function(s){t.push(t.length?s.toLowerCase():s);};
      if(b.shut)add('Park closed');
      if(b.cat==='n')add('Not a swimming beach');else if(b.cat==='h')add('Known hazards');
      if(hi)add('High surf');else if(due)t.push(/^High/.test(A.flag)&&t.length?'high surf expected':A.flag);else if(nwsUn(al))add('Advisory not checked');
      F.flags.forEach(function(s){if(/^State/.test(s))t.push(s);else add(s);});
      flag.textContent=t.join(', ');
    }
    var wave=R.wave,lv=R.lv,wd=R.wind,ux=R.uv;
    if(wd==null&&ux==null&&lv<0){
      m.innerHTML='';m.style.minHeight='0';note.textContent=A.big?A.tell:shutSay+(b.cat==='n'?'Not a swimming beach. ':'')+A.tell+wet+due+(b.cat==='h'?'Known hazards here. ':'')+(ev?'':nwsUn(al))+'Check live conditions on the full map before you go'+(b.cat==='n'||b.shut||F.out?'.':' in.');
      if(x){cell(x[0],'n/a');cell(x[1],'n/a');cell(x[2],'n/a');}
      say(!!ev);
      return;
    }
    var th=[2,3],high=!!ev||lv>=th[1],wc=high||F.out?'b':((nwsUn(al)||due||F.warn||!R.calm||lv>=th[0])?'w':''),gap=wet+due+nwsUn(al)+(wave==null?noSurf(b):'');
    var wv=wave==null?'n/a':wave.toFixed(1)+'ft',wn=wd==null?'n/a':Math.round(wd)+'mph',wnc=wd>22?'w':'';
    var uv=ux==null?'n/a':Math.round(ux),uc=ux>=8?'b':(ux>=6?'w':'');
    if(A.big)wv='n/a';
    m.innerHTML=(A.big?chip(ev.replace(/ \w+$/,''),ev.split(' ').pop(),'b'):chip('Surf',wv,wc))+chip('Wind',wn,wnc)+chip('UV',uv,uc);
    var hs=(ev?A.tell:'Surf is high today. '+due)+wet;
    // The swimming and hazard labels stay. A high surf warning is added to them, never swapped in.
    // A closed park: the readings stay, and nobody is sent to a lifeguard who may not be there.
    // Under a tsunami or a storm alert (A.big) the card says that and what to do, and nothing else.
    if(A.big)note.textContent=A.tell;
    else if(b.shut)note.textContent=shutSay+(high?hs:gap)+'Open the full map before you go.';
    else if(b.cat==='n')note.textContent='Not a swimming beach. '+(high?hs:gap)+'Open the full map for known hazards.';
    else if(high)note.textContent=hs+(b.cat==='h'?'Known hazards here. ':'')+(F.out?'Open the full map before you go.':'Check the full conditions before entering.');
    else if(F.out)note.textContent=gap+(b.cat==='h'?'Known hazards here. ':'')+'Open the full map before you go.';
    else if(b.cat==='h')note.textContent=gap+'Known hazards here. Open the full map before you go in.';
    else note.textContent=!gap&&R.calm?'A modeled estimate. Always check the full map and ask a lifeguard.':gap+'Check the full conditions and ask a lifeguard before you go in.';
    if(x){cell(x[0],wv,wc);cell(x[1],wn,wnc);cell(x[2],uv,uc);}
    say(high);
  }
  var told=Promise.all([nwsGet(),dohGet()]);
  Promise.all([cardsGet(),seaGet(),told]).then(function(res){
    B.forEach(function(b,i){paint(i,reading(res[0],res[1],b.id||'_island',b.id?b:null),res[2][0],res[2][1]);});
  }).catch(function(){told.then(function(x){B.forEach(function(b,i){paint(i,reading(null,null),x[0],x[1]);});});});
})();
