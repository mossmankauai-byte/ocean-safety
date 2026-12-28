// Written by scripts/page_alert.mjs from scripts/nws_surf.inc.js, nws_flood.inc.js, state_water.inc.js, page_alert.inc.js and page_alert_live.inc.js. Do not edit here.
(function(){
  var T={"kauai":{"b:anini":["ʻAnini Beach",22.225,-159.449,3,0,1,"HIZ029",0],"b:poipu":["Poʻipū Beach Park",21.873,-159.455,3,0,1,"HIZ031",180],"b:salt-pond":["Salt Pond Beach",21.9,-159.607,3,0,1,"HIZ003",200],"b:hanalei":["Hanalei Bay",22.207,-159.499,3,1,0,"HIZ029",355],"b:lydgate":["Lydgate Beach Park",22.042,-159.335,3,1,1,"HIZ030",90],"b:kee":["Keʻe Beach",22.222,-159.583,3,0,1,"HIZ029",330],"b:haena":["Hāʻena Beach Park",22.22,-159.566,3,0,0,"HIZ029",0],"b:queens-bath":["Queen's Bath",22.229,-159.488,3,0,0,"HIZ029",0],"b:brennecke":["Brennecke Beach",21.873,-159.451,3,0,0,"HIZ031",180],"b:lumahai":["Lumahaʻi Beach",22.216,-159.53,3,1,0,"HIZ029",0],"b:secret":["Secret Beach",22.223,-159.418,3,0,0,"HIZ029",0],"b:kalihiwai":["Kalihiwai Bay",22.217,-159.427,3,1,0,"HIZ029",0],"b:polihale":["Polihale State Park",22.081,-159.762,3,0,0,"HIZ029",300],"b:tunnels":["Tunnels",22.224,-159.561,3,0,1,"HIZ029",0],"b:kealia":["Keālia Beach",22.099,-159.305,3,0,0,"HIZ030",90],"b:anahola":["Anahola Beach Park",22.146,-159.301,3,1,1,"HIZ030",45],"b:kalapaki":["Kalapakī Beach",21.96,-159.352,3,0,0,"HIZ030",135],"b:mahaulepu":["Māhāʻulepū Beach",21.889,-159.416,3,0,0,"HIZ031",140],"b:wailua":["Wailua Beach",22.044,-159.336,3,1,0,"HIZ030",90],"b:kekaha":["Kekaha Beach Park",21.972,-159.73,3,0,0,"HIZ003",225],"b:pakala":["Pakala",21.939,-159.649,3,0,1,"HIZ003",200],"b:shipwreck":["Shipwreck Beach",21.874,-159.439,3,0,0,"HIZ031",160],"b:donkey":["Donkey Beach",22.115,-159.297,3,0,0,"HIZ030",90],"b:baby-beach-poipu":["Baby Beach (Poʻipū)",21.88,-159.472,3,0,1,"HIZ031",180],"b:lawai-beach":["Lāwaʻi Beach",21.882,-159.478,3,0,1,"HIZ031",190],"b:hideaways":["Hideaways",22.223,-159.495,3,0,0,"HIZ029",330],"b:wainiha":["Wainiha Bay",22.214,-159.54,3,1,0,"HIZ029",0],"b:kapaa-beach-park":["Kapaʻa Beach Park",22.074,-159.317,3,1,1,"HIZ030",85],"b:waipouli":["Waipouli Beach",22.061,-159.32,3,0,0,"HIZ030",90],"b:baby-beach-kapaa":["Baby Beach (Kapaʻa)",22.069,-159.317,3,0,1,"HIZ030",85],"b:moloaa":["Moloaʻa Bay",22.195,-159.334,3,1,0,"HIZ030",75],"b:hanamaulu":["Hanamāʻulu Beach Park",21.993,-159.341,3,1,0,"HIZ030",100],"t:kalalau-2mi":["Kalalau Trail",22.219,-159.583,3.2,1,0,"HIZ029",330],"t:awaawapuhi":["ʻAwaʻawapuhi Trail",22.141,-159.649,5.2,0,0],"t:canyon":["Canyon Trail",22.11,-159.67,3,1,0],"t:sleeping-giant":["Sleeping Giant",22.062,-159.347,3,0,0],"t:pihea":["Pihea Trail to Alakaʻi",22.147,-159.631,3,0,0],"t:kuilau":["Kuilau Ridge Trail",22.071,-159.416,3.5,0,0],"t:mahaulepu-trail":["Māhāʻulepū Heritage Trail",21.874,-159.437,3.2,0,0,"HIZ031",150],"t:okolehao":["ʻŌkolehao Trail",22.203,-159.473,3.2,0,0],"t:alakai-swamp":["Alakaʻi Swamp Trail",22.13,-159.628,5.6,1,0],"t:nualolo":["Nuʻalolo Trail",22.129,-159.66,6.1,0,0],"t:iliau-loop":["ʻIliau Nature Loop",22.052,-159.66,3,0,0],"t:kukui":["Kukui Trail",22.051,-159.66,4,1,0],"t:moalepe":["Moalepe Trail",22.083,-159.384,4,0,0],"a:anaina-hou":["Anaina Hou Playground",22.211,-159.416,3,0,0],"a:kilauea-lighthouse":["Kīlauea Point Lighthouse",22.232,-159.402,3,0,0],"a:lydgate-park":"b:lydgate","a:spouting-horn":["Spouting Horn Blowhole",21.885,-159.494,3,0,0,"HIZ031",180],"a:hanapepe-swing":["Hanapepe Swinging Bridge",21.912,-159.587,3,1,0],"a:limahuli":["Limahuli Garden",22.22,-159.576,3,1,0],"a:kauai-museum":["Kauai Museum",21.975,-159.368,3,0,0],"a:salt-pond-park":"b:salt-pond","a:kekaha-park":["Kekaha Neighborhood Center Park",21.97,-159.717,3,0,0],"a:kapaa-beach-park":"b:kapaa-beach-park","a:mahaulepu-wildlife":["Mahaʻulepū Wildlife Walk",21.874,-159.437,3,0,0,"HIZ031",150],"a:smiths-garden":["Smith's Tropical Paradise",22.047,-159.345,3,1,0],"a:hanapepe-salt-ponds":["Hanapēpē Salt Ponds",21.901,-159.606,3,0,0],"a:wailua-falls":["Wailua Falls",22.034,-159.379,3,0,0],"a:opaekaa-falls":["ʻOpaekaʻa Falls Lookout",22.046,-159.358,3,0,0],"a:waimea-canyon-lookout":["Waimea Canyon Lookout",22.072,-159.662,3,0,0],"a:puu-hinahina":["Puʻu Hinahina Lookout",22.109,-159.669,3,0,0],"a:kalalau-lookout":["Kalalau Lookout",22.151,-159.646,3,0,0],"a:hanalei-lookout":["Hanalei Valley Lookout",22.213,-159.476,3,0,0],"a:puu-o-kila":["Puʻu o Kila Lookout",22.148,-159.631,3,0,0],"a:old-koloa":["Old Kōloa Town",21.904,-159.465,3,0,0],"a:hanalei-town":["Hanalei Town",22.203,-159.497,3,0,0],"a:kilauea-town":["Kīlauea Town Center",22.212,-159.407,3,0,0],"a:allerton-garden":["Allerton Garden",21.887,-159.493,3,1,0],"a:wailua-heiau":["Wailua Heiau Complex",22.042,-159.335,3,0,0],"a:grove-farm":["Grove Farm Homestead Museum",21.965,-159.369,3,0,0],"a:smiths-luau":["Smith Family Garden Lūʻau",22.047,-159.344,3,1,0],"a:luau-kalamaku":["Lūʻau Kalamaku",21.971,-159.392,3,0,0],"a:wailua-nui-luau":["Wailua Nui Lūʻau",22.042,-159.337,3,0,0],"a:luau-ka-hikina":["Lūʻau Ka Hikina",22.057,-159.322,3,0,0],"a:drums-and-dances":["Drums & Dances of Polynesia",21.963,-159.35,3,0,0],"a:aulii-luau":["ʻAuliʻi Lūʻau",21.876,-159.461,3,0,0],"a:ahi-lele":["Ahi Lele Fire Show",22.211,-159.416,3,0,0],"a:fern-grotto":["Fern Grotto River Boat",22.046,-159.341,3,1,0],"a:mcbryde-garden":["McBryde Garden",21.887,-159.493,3,1,0],"a:na-aina-kai":["Nā ʻĀina Kai Botanical Gardens",22.211,-159.381,3,0,0],"a:waioli-mission-house":["Waiʻoli Mission House",22.2,-159.501,3,0,0],"a:hindu-monastery":["Kauaʻi's Hindu Monastery",22.058,-159.393,3,0,0],"a:alakoko-overlook":["Alakoko Fishpond Overlook",21.949,-159.369,3,0,0],"a:kauai-mini-golf":["Kauai Miniature Golf",22.211,-159.417,3,0,0],"a:kauai-bowl":["Kauai Bowl",21.972,-159.366,3,0,0],"a:plantation-railway":["Kauai Plantation Railway",21.971,-159.392,3,0,0],"a:coconut-hula":["Free Hula Show at Coconut Marketplace",22.054,-159.329,3,0,0]},"maui":{"b:kaanapali":["Kāʻanapali Beach",20.925,-156.695,3,0,0,"HIZ018",290],"b:blackrock-puukekaa":["Puʻu Kekaʻa",20.927,-156.696,3,0,0,"HIZ018",300],"b:kahekili-airport":["Kahekili Beach Park",20.936,-156.693,3,0,1,"HIZ018",295],"b:kapalua-bay":["Kapalua Bay",21.001,-156.668,3,0,1,"HIZ018",290],"b:napili-bay":["Nāpili Bay",20.995,-156.666,3,0,0,"HIZ018",285],"b:dt-fleming":["D.T. Fleming Beach Park",21.004,-156.651,3,1,0,"HIZ017",350],"b:honokowai":["Honokōwai Beach Park",20.955,-156.687,3,0,1,"HIZ018",290],"b:launiupoko":["Launiupoko Beach Park",20.843,-156.653,3,0,1,"HIZ018",230],"b:olowalu":["Olowalu Beach",20.808,-156.615,3,0,1,"HIZ018",210],"b:ukumehame":["Ukumehame Beach Park",20.795,-156.582,3,0,0,"HIZ018",200],"b:honolua-bay":["Honolua Bay",21.013,-156.638,3,1,1,"HIZ017",340],"b:slaughterhouse-mokuleia":["Mokuleʻia Beach",21.011,-156.642,3,0,0,"HIZ017",330],"b:kamaole-i":["Kamaʻole Beach Park I",20.723,-156.448,3,0,0,"HIZ049",250],"b:kamaole-ii":["Kamaʻole Beach Park II",20.717,-156.447,3,0,0,"HIZ049",250],"b:kamaole-iii":["Kamaʻole Beach Park III",20.713,-156.446,3,0,0,"HIZ049",250],"b:charley-young":["Charley Young Beach",20.725,-156.449,3,0,0,"HIZ049",250],"b:keawakapu":["Keawakapu Beach",20.697,-156.445,3,0,0,"HIZ049",250],"b:mokapu-ulua":["Mokapu & Ulua Beach",20.69,-156.444,3,0,1,"HIZ049",245],"b:wailea":["Wailea Beach",20.684,-156.442,3,0,0,"HIZ049",245],"b:polo":["Polo Beach",20.677,-156.443,3,0,0,"HIZ049",245],"b:maluaka":["Maluaka Beach",20.647,-156.443,3,0,1,"HIZ049",240],"b:makena-landing":["Mākena Landing",20.654,-156.441,3,0,1,"HIZ049",250],"b:big-beach-makena":["Big Beach",20.633,-156.447,3,0,0,"HIZ049",250],"b:little-beach-puu-olai":["Little Beach",20.635,-156.452,3,0,0,"HIZ049",250],"b:kanaha":["Kanahā Beach Park",20.9,-156.441,3,0,0,"HIZ045",15],"b:baldwin":["H.A. Baldwin Beach Park",20.914,-156.393,3,0,0,"HIZ045",10],"b:baby-beach-paia":["Baby Beach",20.913,-156.4,3,0,1,"HIZ045",10],"b:spreckelsville":["Spreckelsville Beach",20.913,-156.403,3,0,0,"HIZ045",15],"b:sugar-cove":["Sugar Cove Beach",20.909,-156.409,3,0,0,"HIZ045",15],"b:tavares":["Tavares Beach",20.922,-156.375,3,0,0,"HIZ045",10],"b:kahului-harbor":["Kahului Harbor Beaches",20.893,-156.469,3,1,0,"HIZ045",20],"b:hookipa":["Hoʻokipa Beach Park",20.933,-156.357,3,0,1,"HIZ047",10],"b:hana-bay":["Hāna Bay",20.755,-155.984,3,0,0,"HIZ047",40],"b:hamoa":["Hāmoa Beach",20.719,-155.987,3,0,0,"HIZ048",110],"b:koki":["Koki Beach",20.729,-155.985,3,0,0,"HIZ047",120],"b:waianapanapa":["Waiʻānapanapa Black Sand Beach",20.789,-156.004,3,0,0,"HIZ047",70],"b:kaihalulu-red-sand":["Kaihalulu",20.753,-155.982,3,0,0,"HIZ047",80],"b:hanakaoo":["Hanakaʻōʻō Beach Park",20.91,-156.689,3,0,0,"HIZ018",260],"b:wahikuli":["Wahikuli Wayside Park",20.899,-156.685,3,1,1,"HIZ018",255],"b:kahana-pohaku":["Pōhaku Beach Park",20.967,-156.681,3,0,1,"HIZ018",280],"b:oneloa-ironwoods":["Oneloa Bay",21.004,-156.658,3,0,0,"HIZ017",330],"b:kihei-cove-park":["Cove Park and Kalama Park",20.728,-156.45,3,0,0,"HIZ049",255],"b:sugar-beach-kihei":["Sugar Beach",20.784,-156.466,3,0,0,"HIZ046",240],"b:palauea-white-rock":["Palauea Beach",20.671,-156.443,3,0,0,"HIZ049",245],"b:ahihi-laperouse":["ʻĀhihi Kīnaʻu and La Pérouse Bay",20.597,-156.423,3,0,1,"HIZ049",200],"t:waihee-ridge":["Waiheʻe Ridge Trail",20.953,-156.532,3.5,0,0],"t:iao-needle":["ʻĪao Needle Lookout & Ethnobotanical Loop",20.882,-156.544,3,1,0],"t:waihee-coastal-dunes":["Waiheʻe Coastal Dunes & Wetlands Refuge",20.938,-156.508,3,0,0,"HIZ017",40],"t:kapalua-coastal":["Kapalua Coastal Trail",20.998,-156.667,3,0,0,"HIZ018",300,"HIZ017",350],"t:lahaina-pali-west":["Lahaina Pali Trail",20.792,-156.564,3.2,0,0],"t:hoapili-kings-hwy":["Hoapili Trail",20.599,-156.419,4.4,0,0,"HIZ049",200],"t:sliding-sands":["Keoneheʻeheʻe Trail",20.714,-156.251,6.4,0,0],"t:pipiwai-trail":["Pīpīwai Trail",20.663,-156.045,3,1,0],"t:twin-falls":["Twin Falls Trail",20.912,-156.243,3,1,0],"t:honomanu-jaw-view":["Garden of Eden Arboretum (Keʻanae Overlook walk)",20.869,-156.18,3,0,0],"t:halemauu-viewpoint":["Halemauʻu Trail to the crater viewpoint",20.752,-156.228,3,0,0],"t:hosmer-grove":["Hosmer Grove Nature Trail",20.768,-156.237,3,0,0],"t:pa-kaoao":["Pā Kaʻoao Trail",20.715,-156.25,3,0,0],"t:kuloa-point":["Kūloa Point Trail",20.662,-156.044,3,1,0,"HIZ048",110],"t:piilani-trail":["Ke Ala Loa o Maui",20.767,-155.985,3,0,0,"HIZ047",60],"t:ohai-loop":["ʻŌhai Loop Trail and Overlook",21.016,-156.577,3,0,0],"t:waikamoi-ridge":["Waikamoi Ridge Trail",20.874,-156.186,3,0,0],"t:keanae-arboretum":["Keʻanae Arboretum Walk",20.857,-156.149,3,1,0],"t:kealia-boardwalk":["Keālia Pond Coastal Boardwalk",20.795,-156.485,3,0,0,"HIZ046",190],"a:maui-ocean-center":["Maui Ocean Center",20.793,-156.512,3,0,0],"a:iao-valley":["Iao Valley State Monument",20.881,-156.545,3,1,0],"a:maui-tropical-plantation":["Maui Tropical Plantation",20.849,-156.507,3,0,0],"a:maui-nui-garden":["Maui Nui Botanical Gardens",20.893,-156.486,3,0,0],"a:kaanapali-beach":"b:kaanapali","a:napili-bay":"b:napili-bay","a:hookipa-beach":"b:hookipa","a:maui-pineapple-tour":["Maui Pineapple Tour",20.868,-156.341,3,0,0],"a:surfing-goat-dairy":["Surfing Goat Dairy",20.807,-156.365,3,0,0],"a:alii-kula-lavender":["Alii Kula Lavender",20.733,-156.32,3,0,0],"a:kula-botanical-garden":["Kula Botanical Garden",20.742,-156.325,3,0,0],"a:waianapanapa":"b:waianapanapa","a:garden-of-eden":["Garden of Eden Arboretum",20.869,-156.18,3,0,0],"a:haleakala-summit":["Haleakalā National Park",20.71,-156.253,3,0,0],"a:maui-wine-ulupalakua":["Maui Wine at Ulupalakua Ranch",20.649,-156.398,3,0,0],"a:makawao-town":["Makawao Town",20.857,-156.313,3,0,0],"a:bailey-house-museum":["Bailey House Museum",20.886,-156.507,3,0,0],"a:wailea-coastal-walk":"b:wailea","a:big-beach-makena":"b:big-beach-makena","a:la-perouse-bay":"b:ahihi-laperouse","a:twin-falls-maui":["Twin Falls",20.913,-156.243,3,1,0],"a:keanae-arboretum":["Keʻanae Arboretum & Peninsula",20.857,-156.149,3,1,0,"HIZ047",35],"a:oheo-gulch-kipahulu":["ʻŌheo Gulch",20.665,-156.044,3,1,0,"HIZ048",110],"a:paia-town":["Pāʻia Town",20.916,-156.381,3,0,0],"a:kalama-park":["Kalama Park",20.732,-156.453,3,0,0],"a:keopuolani-park":["Keōpūolani Regional Park",20.894,-156.482,3,0,0],"a:honokowai-beach-park":"b:honokowai","a:baldwin-beach-park":"b:baldwin","a:hana-bay-beach-park":"b:hana-bay","a:wailuku-town":["Wailuku Town",20.889,-156.502,3,0,0],"a:haiku-town":["Haʻikū Town",20.913,-156.323,3,0,0],"a:hana-town":["Hāna Town",20.757,-155.992,3,0,0],"a:kealia-pond":["Keālia Pond National Wildlife Refuge",20.795,-156.466,3,0,0,"HIZ046",190]},"oahu":{"b:waimea-bay":["Waimea Bay",21.64,-158.064,3,1,0,"HIZ007",315],"b:ehukai-pipeline":["ʻEhukai Beach",21.665,-158.053,3,0,0,"HIZ007",325],"b:sunset-beach":["Sunset Beach",21.675,-158.041,3,0,0,"HIZ007",330],"b:haleiwa-alii":["Haleʻiwa Aliʻi Beach Park",21.593,-158.108,3,0,1,"HIZ007",320],"b:sharks-cove":["Sharks Cove",21.651,-158.062,3,0,0,"HIZ007",315],"b:laniakea":["Laniākea Beach",21.617,-158.087,3,0,1,"HIZ007",315],"b:three-tables":["Three Tables",21.646,-158.064,3,0,0,"HIZ007",315],"b:chuns-reef":["Chun's Reef",21.623,-158.081,3,0,1,"HIZ007",315],"b:lanikai":["Lanikai Beach",21.393,-157.715,3,0,1,"HIZ009",110],"b:kailua-beach-park":["Kailua Beach Park",21.397,-157.726,3,1,0,"HIZ009",70],"b:kalama-beach":["Kalama Beach",21.405,-157.738,3,0,0,"HIZ009",70],"b:waimanalo-bay":["Waimānalo Bay Beach Park",21.338,-157.696,3,0,0,"HIZ009",100],"b:bellows":["Bellows Field Beach Park",21.358,-157.708,3,1,0,"HIZ009",95],"b:kualoa":["Kualoa Regional Park",21.513,-157.837,3,0,1,"HIZ035",45],"b:makapuu":["Makapuʻu Beach Park",21.311,-157.66,3,0,0,"HIZ009",100],"b:waikiki":["Waikīkī Beach",21.276,-157.827,3,1,1,"HIZ033",200],"b:ala-moana":["Ala Moana Beach Park",21.288,-157.847,3,1,1,"HIZ033",180],"b:kaimana":["Kaimana Beach",21.266,-157.822,3,0,1,"HIZ033",190],"b:hanauma-bay":["Hanauma Bay",21.27,-157.697,3,0,0,"HIZ032",170],"b:sandy-beach":["Sandy Beach",21.285,-157.672,3,0,0,"HIZ032",175],"b:china-walls":["China Walls",21.261,-157.712,3,0,0,"HIZ032",200],"b:ko-olina-lagoon":["Ko Olina Lagoons",21.337,-158.125,3,0,0,"HIZ006",225],"b:pokai-bay":["Pōkaʻī Bay Beach Park",21.443,-158.189,3,0,0,"HIZ006",245],"b:makaha":["Mākaha Beach",21.477,-158.221,3,0,0,"HIZ006",245],"b:maili":["Māʻili Beach Park",21.419,-158.179,3,0,0,"HIZ006",250],"b:nanakuli":["Nānākuli Beach Park",21.376,-158.142,3,0,0,"HIZ006",235],"b:electric-beach":["Electric Beach",21.352,-158.131,3,0,1,"HIZ006",250],"b:yokohama-bay":["Yokohama Bay",21.548,-158.244,3,0,0,"HIZ006",260],"b:duke-kahanamoku":["Duke Kahanamoku Beach",21.282,-157.838,3,1,1,"HIZ033",205],"b:fort-derussy":["Fort DeRussy Beach",21.279,-157.833,3,1,1,"HIZ033",203],"b:grays-beach":["Gray's Beach",21.277,-157.83,3,1,1,"HIZ033",202],"b:kuhio-beach":["Kūhiō Beach",21.274,-157.825,3,1,1,"HIZ033",198],"b:queens-surf":["Queen's Surf Beach",21.27,-157.823,3,0,1,"HIZ033",193],"b:magic-island":["Magic Island Lagoon",21.283,-157.847,3,0,1,"HIZ033",200],"b:diamond-head-beach":["Diamond Head Beach Park",21.255,-157.807,3,0,1,"HIZ033",180],"b:waialae-kahala":["Waiʻalae Beach Park",21.27,-157.778,3,1,1,"HIZ032",175],"b:kuilima-cove":["Kuilima Cove",21.705,-157.997,3,0,1,"HIZ007",20],"b:haleiwa-beach-park":["Haleʻiwa Beach Park",21.598,-158.103,3,1,0,"HIZ007",330],"b:pounders":["Pounders",21.632,-157.921,3,0,0,"HIZ035",90],"b:white-plains":["White Plains Beach",21.304,-158.045,3,0,0,"HIZ034",190],"t:diamond-head":["Diamond Head Summit Trail",21.262,-157.806,3,0,0],"t:koko-crater-stairs":["Koko Crater Railway Trail",21.279,-157.691,3,0,0],"t:manoa-falls":["Mānoa Falls Trail",21.332,-157.8,3,1,0],"t:wiliwilinui-ridge":["Wiliwilinui Ridge Trail",21.299,-157.763,3.9,0,0],"t:lanikai-pillbox":["Kaʻiwa Ridge Trail",21.39,-157.719,3,0,0],"t:makapuu-lighthouse":["Makapuʻu Point Lighthouse Trail",21.305,-157.655,3,0,0],"t:ehukai-pillbox":["ʻEhukai Pillbox Trail",21.665,-158.05,3,0,0],"t:kaena-point-north":["Kaʻena Point Trail (Mokulēʻia side)",21.579,-158.237,4,0,0,"HIZ007",350,"HIZ006",290],"t:puu-o-hulu-pink":["Puʻu O Hulu Trail",21.42,-158.175,3,0,0],"t:kaena-point-waianae":["Kaʻena Point Trail (Waiʻanae side)",21.556,-158.247,4.5,0,0,"HIZ006",230,"HIZ007",350],"t:kuliouou-ridge":["Kuliʻouʻou Ridge Trail",21.306,-157.725,3.4,0,0],"t:kuliouou-valley":["Kuliʻouʻou Valley Trail",21.303,-157.724,3,1,0],"t:maunawili":["Maunawili Trail",21.363,-157.781,12,1,0],"t:judd-trail":["Judd Trail",21.347,-157.821,3,1,0],"t:kanealole":["Kanealole Trail",21.314,-157.829,3,1,0],"t:maunalaha":["Maunalaha Trail",21.314,-157.829,3,1,0],"t:puu-pia":["Puʻu Pia Trail",21.323,-157.796,3,0,0],"t:puu-ohia":["Puʻu ʻŌhiʻa Trail",21.331,-157.814,3,0,0],"t:ualakaa":["ʻUalakaʻa Trail",21.319,-157.818,3,0,0],"t:waahila-ridge":["Waʻahila Ridge Trail",21.307,-157.797,3.9,0,0],"t:manana-ridge":["Mānana Ridge Trail",21.432,-157.933,9.7,0,0],"t:hauula-loop":["Hauʻula Loop Trail",21.61,-157.915,3,1,0],"t:maakua-ridge":["Maʻakua Ridge Trail",21.606,-157.917,3,1,0],"t:kaunala":["Kaunala Trail",21.639,-158.018,4,0,0],"t:aihualama":["ʻAihualama Trail",21.343,-157.799,3,1,0],"t:kalawahine":["Kalāwahine Trail",21.331,-157.821,3,0,0],"a:diamond-head":["Diamond Head State Monument",21.262,-157.806,3,0,0],"a:hanauma-bay":"b:hanauma-bay","a:lanikai-beach":"b:lanikai","a:kailua-beach-park":"b:kailua-beach-park","a:byodo-in-temple":["Byodo-In Temple",21.431,-157.832,3,0,0],"a:waimea-valley":["Waimea Valley",21.635,-158.053,3,1,0],"a:laniakea-turtle-beach":"b:laniakea","a:haleiwa-town":["Haleʻiwa Town",21.591,-158.103,3,0,0],"a:polynesian-cultural-center":["Polynesian Cultural Center",21.641,-157.921,3,0,0],"a:pearl-harbor":["Pearl Harbor National Memorial",21.367,-157.939,3,0,0],"a:honolulu-zoo":["Honolulu Zoo",21.271,-157.822,3,0,0],"a:ko-olina-lagoons":"b:ko-olina-lagoon","a:bishop-museum":["Bishop Museum",21.333,-157.87,3,0,0],"a:iolani-palace":["ʻIolani Palace",21.307,-157.859,3,0,0],"a:foster-botanical-garden":["Foster Botanical Garden",21.317,-157.86,3,0,0],"a:honolulu-museum-of-art":["Honolulu Museum of Art",21.304,-157.849,3,0,0],"a:waikiki-aquarium":["Waikīkī Aquarium",21.266,-157.822,3,0,0],"a:nuuanu-pali-lookout":["Nuʻuanu Pali Lookout",21.367,-157.793,3,0,0],"a:makapuu-lighthouse-trail":["Makapuʻu Point Lighthouse Trail",21.305,-157.655,3,0,0],"a:lanikai-pillbox-hike":["Lanikai Pillbox Hike",21.39,-157.719,3,0,0],"a:kualoa-ranch":["Kualoa Ranch",21.521,-157.838,3,0,0],"a:hoomaluhia-botanical-garden":["Hoʻomaluhia Botanical Garden",21.388,-157.809,3,1,0],"a:dole-plantation":["Dole Plantation",21.526,-158.038,3,0,0],"a:kaena-point-trail":["Kaʻena Point State Park",21.579,-158.237,3,0,0,"HIZ007",350,"HIZ006",290,"HIZ006",230],"a:puu-ualakaa-lookout":["Puʻu ʻUalakaʻa State Wayside",21.313,-157.823,3,0,0],"a:ala-moana-center":["Ala Moana Center",21.291,-157.844,3,0,0],"a:ala-moana-regional-park":"b:ala-moana","a:waimanalo-beach-park":"b:waimanalo-bay","a:pokai-bay-beach-park":"b:pokai-bay","a:kailua-town":["Kailua Town",21.393,-157.742,3,0,0],"a:kaimuki-town":["Kaimukī",21.284,-157.801,3,0,0],"a:halona-blowhole-lookout":["Hālona Blowhole Lookout",21.282,-157.677,3,0,0,"HIZ032",120],"a:laie-point-state-wayside":["Lāʻie Point State Wayside",21.648,-157.914,3,0,0,"HIZ035",45]},"hawaii":{"b:kahaluu":["Kahaluʻu Beach Park",19.579,-155.967,3,0,1,"HIZ023",285],"b:magic-sands":["Laʻaloa Beach",19.594,-155.972,3,0,0,"HIZ023",250],"b:kua-bay":["Kua Bay",19.81,-156.007,3,0,0,"HIZ026",297],"b:makalawena":["Makalawena Beach",19.792,-156.028,3,0,0,"HIZ026",317],"b:mahaiula":["Mahaiʻula Beach",19.782,-156.037,3,0,0,"HIZ026",308],"b:honaunau-two-step":["Hōnaunau Bay",19.423,-155.911,3,0,1,"HIZ023",270],"b:kamakahonu":["Kamakahonu Beach",19.64,-155.997,3,0,0,"HIZ023",250],"b:kekaha-kai":["Kekaha Kai State Park",19.79,-156.031,3,0,0,"HIZ026",350],"b:hapuna":["Hāpuna Beach",19.993,-155.825,3,0,0,"HIZ026",270],"b:kaunaoa":["Kaunaʻoa Beach",20.004,-155.825,3,0,0,"HIZ026",280],"b:spencer":["Samuel M. Spencer Beach Park",20.025,-155.822,3,0,1,"HIZ026",250],"b:waialea":["Waialea Bay",19.982,-155.829,3,1,1,"HIZ026",250],"b:mauumae":["Mauʻumae Beach",20.016,-155.823,3,0,0,"HIZ026",270],"b:kiholo":["Kīholo Bay",19.853,-155.928,3,0,0,"HIZ026",327],"b:pololu":["Pololū Valley Beach",20.203,-155.731,3,1,0,"HIZ054",50],"b:richardson":["Richardson Ocean Park",19.736,-155.013,3,0,1,"HIZ053",70],"b:carlsmith":["Carlsmith Beach Park",19.734,-155.028,3,0,1,"HIZ053",75],"b:leleiwi":["Leleiwi Beach Park",19.734,-155.016,3,0,1,"HIZ053",80],"b:onekahakaha":["Onekahakaha Beach Park",19.738,-155.037,3,0,1,"HIZ053",75],"b:honolii":["Honoliʻi Beach Park",19.756,-155.09,3,1,0,"HIZ053",60],"b:pohoiki":["Pohoiki",19.457,-154.843,3,0,0,"HIZ052",150],"b:kehena":["Kehena Beach",19.395,-154.929,3,0,0,"HIZ052",160],"b:punaluu":["Punaluʻu Black Sand Beach",19.136,-155.504,3,1,0,"HIZ052",150],"b:papakolea":["Papakōlea Green Sand Beach",18.936,-155.647,3,0,0,"HIZ052",140],"b:south-point":["Ka Lae",18.911,-155.681,3,0,0,"HIZ052",180],"b:kaalualu":["Kaʻalualu Bay",18.969,-155.615,3,0,0,"HIZ052",170],"b:whittington":["Whittington Beach Park",19.085,-155.551,3,0,0,"HIZ052",130],"b:honuapo":["Honuʻapo Bay",19.087,-155.549,3,1,0,"HIZ052",140],"b:a-bay":["ʻAnaehoʻomalu Bay",19.915,-155.887,3,0,1,"HIZ026",270],"b:mauna-lani-makaiwa":["Makaiwa Bay",19.942,-155.873,3,0,1,"HIZ026",285],"b:kukio-kikaua":["Kīkaua Point Beach",19.818,-156,3,0,1,"HIZ026",270],"b:puako":["Puakō",19.968,-155.847,3,0,1,"HIZ026",290],"b:mahukona":["Māhukona",20.183,-155.9,3,0,0,"HIZ026",270],"b:kealakekua-manini":["Kealakekua Bay",19.471,-155.921,3,0,1,"HIZ023",260],"b:old-kona-airport":["Pawai Bay and Old Kona Airport Park",19.644,-156.009,3,0,1,"HIZ023",225],"b:kohanaiki":["Kohanaiki Beach Park",19.692,-156.045,3,0,1,"HIZ023",240],"b:hookena":["Hoʻokena Beach Park",19.38,-155.898,3,0,0,"HIZ023",250],"t:kilauea-iki":["Kīlauea Iki Trail",19.416,-155.249,3,0,0],"t:pololu-valley":["Pololū Valley Trail",20.204,-155.734,3,1,0,"HIZ054",30],"t:kaawaloa-captain-cook":["Kaʻawaloa / Captain Cook Monument Trail",19.492,-155.918,3.1,0,0,"HIZ023",200],"t:papakolea-green-sand":["Papakōlea Green Sand Beach Trail",18.92,-155.671,4.5,0,0,"HIZ052",160],"t:akaka-falls-loop":["ʻAkaka Falls Loop Trail",19.855,-155.154,3,0,0],"t:place-of-refuge":["Puʻuhonua o Hōnaunau Trail",19.42,-155.909,3,0,0,"HIZ023",250],"t:puu-loa-petroglyphs":["Puʻu Loa Petroglyphs Trail",19.289,-155.13,3,0,0],"t:waipio-valley-lookout":["Waipiʻo Valley Lookout & Road",20.118,-155.584,3,1,0],"t:kaloko-honokohau":["Kaloko-Honokōhau Coastal Trail",19.674,-156.023,3,0,0,"HIZ023",260],"t:lava-tree-state-monument":["Lava Tree State Monument Loop",19.484,-154.904,3,0,0],"t:crater-rim-devastation":["Devastation Trail",19.408,-155.251,3,0,0],"t:kiholo-bay":["Kīholo Bay Trail",19.858,-155.92,3,0,0,"HIZ026",310],"t:kaulana-manu":["Kaulana Manu Nature Trail",19.67,-155.366,3,0,0],"t:puu-huluhulu-saddle":["Puʻu Huluhulu Trail",19.688,-155.467,3,0,0],"t:puu-oo-trail":["Puʻu ʻŌʻō Trail",19.677,-155.385,6,0,0],"t:kaumana-trail":["Kaūmana Trail",19.676,-155.328,3,0,0],"t:puu-waawaa":["Puʻuwaʻawaʻa Cone Trail",19.78,-155.832,3,0,0],"t:ohia-trail":["ʻŌhiʻa Trail",19.797,-155.837,3,0,0],"t:makaula-ooma":["Makāula ʻOʻoma Trails",19.718,-155.949,3.6,0,0],"t:palila-forest":["Palila Forest Discovery Trail",19.832,-155.595,3,0,0],"t:manuka-loop":["Manukā Nature Trail",19.109,-155.825,3,0,0],"t:onomea-donkey":["Onomea and Donkey Trails",19.806,-155.092,3,1,0,"HIZ053",70],"t:puna-trail":["Puna Trail",19.618,-154.96,4.7,0,0,"HIZ053",90],"t:ala-kahakai":["Ala Kahakai Trail",20.022,-155.822,12,0,0,"HIZ026",290],"a:hi-punaluu-black-sand":"b:punaluu","a:hi-papakolea-green-sand":"b:papakolea","a:hi-punaluu-bake-shop":["Punaluʻu Bake Shop",19.061,-155.586,3,0,0],"a:hi-richardson-beach":"b:richardson","a:hi-rainbow-falls":["Rainbow Falls",19.72,-155.11,3,0,0],"a:hi-liliuokalani-gardens":["Liliʻuokalani Gardens",19.726,-155.068,3,0,0,"HIZ053",10],"a:hi-imiloa-center":["ʻImiloa Astronomy Center",19.701,-155.089,3,0,0],"a:hi-hawaii-tropical-garden":["Hawaiʻi Tropical Botanical Garden",19.808,-155.094,3,1,0,"HIZ053",70],"a:hi-hapuna-beach":"b:hapuna","a:hi-pololu-lookout":["Pololū Valley Lookout",20.204,-155.734,3,0,0],"a:hi-puukohola-heiau":["Puʻukoholā Heiau National Historic Site",20.026,-155.822,3,0,0],"a:hi-kahaluu-beach":"b:kahaluu","a:hi-mokuaikaua-church":["Mokuʻaikaua Church",19.64,-155.994,3,0,0],"a:hi-higashihara-park":["Higashihara Park",19.552,-155.937,3,0,0],"a:hi-keaau-district-park":["Keaʻau District Park",19.622,-155.043,3,0,0],"a:hi-kamehameha-park-kapaau":["Kamehameha Park",20.235,-155.8,3,0,0],"a:hi-hawi-town":["Hawi Town",20.239,-155.832,3,0,0],"a:hi-holualoa-village":["Holualoa Village",19.619,-155.949,3,0,0],"a:hi-akaka-falls":["ʻAkaka Falls State Park",19.855,-155.154,3,0,0],"a:hi-manuka-wayside":["Manukā State Wayside Park",19.11,-155.826,3,0,0],"a:hi-panaewa-zoo":["Panaʻewa Rainforest Zoo & Gardens",19.654,-155.074,3,0,0],"a:hi-puuhonua-honaunau":["Puʻuhonua o Hōnaunau National Historical Park",19.42,-155.91,3,0,0,"HIZ023",250],"a:hi-pacific-tsunami-museum":["Pacific Tsunami Museum",19.726,-155.087,3,0,0],"a:hi-kilauea-visitor-center":["Kīlauea Visitor Center",19.43,-155.257,3,0,0],"a:hi-lyman-museum":["Lyman Museum and Mission House",19.722,-155.091,3,0,0],"a:hi-mokupapapa-center":["Mokupāpapa Discovery Center",19.727,-155.087,3,0,0],"a:hi-hulihee-palace":["Huliheʻe Palace",19.639,-155.994,3,0,0]}},
    W={"d":{"Tsunami Warning":"सुनामी की गंभीर चेतावनी (Tsunami Warning)","Hurricane Warning":"हरिकेन की गंभीर चेतावनी (Hurricane Warning)","Tsunami Advisory":"सुनामी की एडवाइज़री (Tsunami Advisory)","Tropical Storm Warning":"उष्णकटिबंधीय तूफ़ान की गंभीर चेतावनी (Tropical Storm Warning)","Tsunami Watch":"सुनामी की निगरानी (Tsunami Watch)","High Surf Warning":"ऊँची लहरों की गंभीर चेतावनी (High Surf Warning)","High Surf Advisory":"ऊँची लहरों की एडवाइज़री (High Surf Advisory)","Hurricane Watch":"हरिकेन की निगरानी (Hurricane Watch)","Tropical Storm Watch":"उष्णकटिबंधीय तूफ़ान की निगरानी (Tropical Storm Watch)","Flash Flood Warning":"अचानक बाढ़ की गंभीर चेतावनी (Flash Flood Warning)","Flood Warning":"बाढ़ की गंभीर चेतावनी (Flood Warning)","Flood Advisory":"बाढ़ की एडवाइज़री (Flood Advisory)","Flood Watch":"बाढ़ की निगरानी (Flood Watch)","Flash Flood Watch":"अचानक बाढ़ की निगरानी (Flash Flood Watch)","Leave the shore now.":"अभी तट से दूर चले जाएँ।","Dangerous flooding of the coast and powerful currents are possible for several hours, and the first wave may not be the largest.":"कई घंटों तक तट पर ख़तरनाक बाढ़ और बहुत तेज़ धाराएँ आ सकती हैं, और ज़रूरी नहीं कि पहली लहर ही सबसे बड़ी हो।","Move to high ground or inland, out of the tsunami evacuation zone, and stay there until officials say you can go back.":"सुनामी निकासी क्षेत्र से बाहर, किसी ऊँची जगह पर या तट से दूर अंदर की ओर चले जाएँ, और जब तक अधिकारी लौटने को न कहें, वहीं रहें।","Stay off the beach and out of the water.":"बीच पर न जाएँ और पानी से बाहर रहें।","Strong currents and waves that are dangerous to anyone in or near the water are expected for several hours.":"कई घंटों तक ऐसी तेज़ धाराओं और लहरों का अनुमान है, जो पानी में या उसके पास मौजूद हर व्यक्ति के लिए ख़तरनाक हैं।","Keep away from beaches, harbors and stream mouths until officials say you can go back.":"जब तक अधिकारी लौटने को न कहें, बीचों, बंदरगाहों और जलधाराओं के मुहानों से दूर रहें।","Be ready to leave the shore.":"तट से दूर जाने के लिए तैयार रहें।","A tsunami is possible. The watch can still become a warning or an advisory, or be called off.":"सुनामी आ सकती है। यह निगरानी आगे गंभीर चेतावनी या एडवाइज़री में बदल सकती है, या रद्द भी हो सकती है।","Stay out of the water, follow the news and know your way to high ground.":"पानी में न जाएँ, समाचार देखते रहें और ऊँची जगह तक पहुँचने का रास्ता जान लें।","Stay away from the shore.":"तट से दूर रहें।","Hurricane winds of 74 mph or more are expected within about 36 hours, and dangerous surf can arrive well before them.":"लगभग 36 घंटों के अंदर 74 mph (करीब 119 km/h) या उससे तेज़ हरिकेन की हवाओं का अनुमान है, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Follow the instructions of the county and the State.":"काउंटी और राज्य के निर्देशों का पालन करें।","Tropical storm winds of 39 to 73 mph are expected within about 36 hours, and dangerous surf can arrive well before them.":"लगभग 36 घंटों के अंदर 39 से 73 mph (करीब 63 से 117 km/h) की उष्णकटिबंधीय तूफ़ान की हवाओं का अनुमान है, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Use caution today.":"आज सावधानी बरतें।","Hurricane winds are possible within about 48 hours, and dangerous surf can arrive well before them.":"लगभग 48 घंटों के अंदर हरिकेन की हवाएँ चल सकती हैं, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Follow the forecast and the instructions of the county and the State.":"पूर्वानुमान देखते रहें और काउंटी और राज्य के निर्देशों का पालन करें।","Tropical storm winds are possible within about 48 hours, and dangerous surf can arrive well before them.":"लगभग 48 घंटों के अंदर उष्णकटिबंधीय तूफ़ान की हवाएँ चल सकती हैं, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Keep away from streams.":"जलधाराओं से दूर रहें।","A flash flood is happening or about to happen. A stream can rise within minutes, even where it is not raining.":"अचानक बाढ़ आ चुकी है या आने ही वाली है। जहाँ बारिश नहीं हो रही, वहाँ भी जलधारा कुछ ही मिनटों में चढ़ सकती है।","If you are near a stream or in a valley, move to higher ground now. Do not walk or drive through moving water.":"अगर आप किसी जलधारा के पास या घाटी में हैं, तो अभी ऊँची जगह पर चले जाएँ। बहते पानी में न पैदल चलें, न गाड़ी चलाएँ।","Keep away from streams and low ground.":"जलधाराओं और निचली ज़मीन से दूर रहें।","Flooding is happening or about to happen.":"बाढ़ आ चुकी है या आने ही वाली है।","Stay on high ground, and do not walk or drive through moving water.":"ऊँची जगह पर रहें, और बहते पानी में न पैदल चलें, न गाड़ी चलाएँ।","Keep out of streams.":"जलधाराओं में न उतरें।","Minor flooding is expected. Streams can rise, and water can stand on roads and low ground.":"हल्की बाढ़ का अनुमान है। जलधाराएँ चढ़ सकती हैं, और सड़कों और निचली ज़मीन पर पानी भर सकता है।","Do not cross a stream that is fast, brown or above your knees. Wait until it goes down.":"ऐसी जलधारा पार न करें जो तेज़ हो, मटमैली हो या घुटनों से ऊपर हो। पानी उतरने तक रुकें।","Be ready for streams to rise.":"जलधाराओं का पानी बढ़ने के लिए तैयार रहें।","Heavy rain could cause flooding. A stream can rise within minutes, even where it is not raining.":"भारी बारिश से बाढ़ आ सकती है। जहाँ बारिश नहीं हो रही, वहाँ भी जलधारा कुछ ही मिनटों में चढ़ सकती है।","Stay clear of streams when it rains, and turn back when the water rises or turns brown.":"बारिश होने पर जलधाराओं से दूर रहें, और पानी बढ़े या मटमैला हो जाए तो लौट जाएँ।","This trail is in the area it covers, or close to it.":"यह ट्रेल इसके दायरे में या उसके पास है।","A stream crosses this trail or runs by it.":"एक जलधारा इस ट्रेल को काटती है या इसके पास बहती है।","This place is in the area it covers, or close to it.":"यह जगह इसके दायरे में या उसके पास है।","A stream or a river runs by this place.":"इस जगह के पास जलधारा या नदी बहती है।","This beach is in the area it covers, or close to it.":"यह बीच इसके दायरे में या उसके पास है।","A stream reaches the sea here and can carry mud, debris and bacteria into the water.":"यहाँ एक जलधारा समुद्र में मिलती है और पानी में कीचड़, मलबा और बैक्टीरिया ला सकती है।","State brown water advisory":"राज्य की ब्राउन वॉटर चेतावनी","Stay out of the water here today. The State says brown or murky water may carry more pollution than normal.":"आज यहाँ पानी में न जाएँ। राज्य के अनुसार भूरे या गंदले पानी में सामान्य से ज़्यादा प्रदूषण हो सकता है।","State bacteria advisory":"राज्य की बैक्टीरिया चेतावनी","Stay out of the water here today. A State test found bacteria over the State limit.":"आज यहाँ पानी में न जाएँ। राज्य की जाँच में सीमा से ज़्यादा बैक्टीरिया मिले हैं।","State sewage spill advisory":"राज्य की सीवेज रिसाव चेतावनी","Stay out of the water until the State lifts this advisory.":"जब तक राज्य यह चेतावनी न हटाए, पानी में न जाएँ।","This covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.":"यह पूरे द्वीप के लिए है। भूरे या गंदले पानी में न जाएँ और नदी के मुहानों से दूर रहें।","Hawaiʻi Department of Health ↗":"हवाई स्वास्थ्य विभाग ↗","Part of this trail is close to the water.":"इस ट्रेल का कुछ हिस्सा पानी के पास से गुज़रता है।","This place is close to the water.":"यह जगह पानी के पास है।","Waves can sweep over rocks and low ground there. Stay well back from the shore, even if the sea looks calm.":"वहाँ लहरें चट्टानों और निचली ज़मीन पर चढ़ सकती हैं। समुद्र शांत दिखे तब भी किनारे से काफ़ी दूर रहें।","The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.":"रीफ़ के अंदर का पानी शांत दिख सकता है, जबकि रीफ़ के किनारे और चैनलों में ख़तरनाक धाराएँ चल रही होती हैं।","Expect very strong breaking waves and powerful currents.":"बहुत तेज़ टूटती लहरें और बहुत तेज़ धाराएँ होंगी।","Strong breaking waves and strong currents make swimming dangerous.":"तेज़ टूटती लहरों और तेज़ धाराओं के कारण तैरना ख़तरनाक है।","Stay out of the water, even if it looks calm.":"पानी शांत दिखे तब भी उसमें न जाएँ।","Surf can build before then.":"लहरें उससे पहले भी बढ़ सकती हैं।","Map of the evacuation zones:":"निकासी क्षेत्रों का नक्शा:","The latest from the Weather Service:":"मौसम सेवा की ताज़ा जानकारी:","It covers part of this island.":"यह इस द्वीप के एक हिस्से के लिए है।","Sun":"रवि","Mon":"सोम","Tue":"मंगल","Wed":"बुध","Thu":"गुरु","Fri":"शुक्र","Sat":"शनि","Jan":"जनवरी","Feb":"फ़रवरी","Mar":"मार्च","Apr":"अप्रैल","May":"मई","Jun":"जून","Jul":"जुलाई","Aug":"अगस्त","Sep":"सितंबर","Oct":"अक्टूबर","Nov":"नवंबर","Dec":"दिसंबर","12:30 PM":"12:30 PM","A National Weather Service High Surf Warning is in effect.":"अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की गंभीर चेतावनी (High Surf Warning) लागू है।","A National Weather Service High Surf Advisory is in effect.":"अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की एडवाइज़री (High Surf Advisory) लागू है।"},"p":[["A National Weather Service (Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)|(?:Flash )?Flood (?:Warning|Advisory|Watch)) is in effect\\.","अमेरिकी राष्ट्रीय मौसम सेवा की {1} लागू है।"],["A National Weather Service (Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)|(?:Flash )?Flood (?:Warning|Advisory|Watch)) is in effect until (\\w+) (\\w+) (\\d+), (\\d+(?::\\d+)? [AP]M)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की {1} {2}, {4} {3}, {5} तक लागू है।"],["A National Weather Service (High Surf Advisory|High Surf Warning|Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)|(?:Flash )?Flood (?:Warning|Advisory|Watch)) starts (\\w+) (\\w+) (\\d+), (\\d+(?::\\d+)? [AP]M)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की {1} {2}, {4} {3}, {5} से लागू होगी।"],["A National Weather Service High Surf Warning is in effect until (\\w+) (\\w+) (\\d+), ([\\d:]+) (AM|PM)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की गंभीर चेतावनी (High Surf Warning) {1}, {3} {2}, {4} {5} तक लागू है।"],["A National Weather Service High Surf Advisory is in effect until (\\w+) (\\w+) (\\d+), ([\\d:]+) (AM|PM)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की एडवाइज़री (High Surf Advisory) {1}, {3} {2}, {4} {5} तक लागू है।"],["A (High Surf Advisory|High Surf Warning|Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)|(?:Flash )?Flood (?:Warning|Advisory|Watch)) follows\\.","इसके बाद {1} लागू रहेगी।"],["A (High Surf Advisory|High Surf Warning|Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)|(?:Flash )?Flood (?:Warning|Advisory|Watch)) follows until (\\w+) (\\w+) (\\d+), (\\d+(?::\\d+)? [AP]M)\\.","इसके बाद {1} {2}, {4} {3}, {5} तक लागू रहेगी।"],["Posted (\\w{3}) (\\d+), (\\d+)\\.","{2} {1} {3} को जारी।"],["Posted (\\w{3}) (\\d+), (\\d+) for (.+)\\.","{2} {1} {3} को जारी ({4})।"],["Posted (\\w{3}) (\\d+)(?:, \\d+)?\\.","{2} {1} को जारी।"],["Posted (\\w{3}) (\\d+)(?:, \\d+)? for (.+)\\.","{2} {1} को जारी ({3})।"]],"names":{"kauai":"काउआʻई","maui":"माउई","oahu":"ओʻआहू","hawaii":"हवाई द्वीप (बिग आइलैंड)"},"glue":" ","comma":", ","isl":" ({l})","count":"{i} के {m} में से {n} बीच","on":"ऊँची लहरों की एडवाइज़री या गंभीर चेतावनी इन जगहों पर लागू है: {l}।","due":"ऊँची लहरों की एडवाइज़री या गंभीर चेतावनी 24 घंटे के अंदर यहाँ लागू होगी: {l}।","doh":"राज्य की पानी की गुणवत्ता की चेतावनी इन जगहों पर लागू है: {l}।"};
  var NWS_RANK={'Tsunami Warning':7,'Hurricane Warning':6,'Tsunami Advisory':5,'Tropical Storm Warning':4,'Tsunami Watch':3,'High Surf Warning':2,'High Surf Advisory':1,'Hurricane Watch':-1,'Tropical Storm Watch':-2};
  function nwsRank(a){return NWS_RANK[a.ev]||0;}
  var NWS_WORDS={
    'Tsunami Warning':{call:'Leave the shore now',why:'Dangerous flooding of the coast and powerful currents are possible for several hours, and the first wave may not be the largest.',act:'Move to high ground or inland, out of the tsunami evacuation zone, and stay there until officials say you can go back.'},
    'Tsunami Advisory':{call:'Stay off the beach and out of the water',why:'Strong currents and waves that are dangerous to anyone in or near the water are expected for several hours.',act:'Keep away from beaches, harbors and stream mouths until officials say you can go back.'},
    'Tsunami Watch':{call:'Be ready to leave the shore',why:'A tsunami is possible. The watch can still become a warning or an advisory, or be called off.',act:'Stay out of the water, follow the news and know your way to high ground.'},
    'Hurricane Warning':{call:'Stay away from the shore',why:'Hurricane winds of 74 mph or more are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Tropical Storm Warning':{call:'Stay away from the shore',why:'Tropical storm winds of 39 to 73 mph are expected within about 36 hours, and dangerous surf can arrive well before them.',act:'Follow the instructions of the county and the State.'},
    'Hurricane Watch':{call:'Use caution today',why:'Hurricane winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'},
    'Tropical Storm Watch':{call:'Use caution today',why:'Tropical storm winds are possible within about 48 hours, and dangerous surf can arrive well before them.',act:'Follow the forecast and the instructions of the county and the State.'}
  };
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
  var NWS_ZI={kauai:/^HI(Z0(0[2-4]|29|3[01])|C007)$/,oahu:/^HI(Z0(0[5-9]|1[01]|3[2-6])|C003)$/,maui:/^HI(Z0(1[7-9]|2[0-2]|4[5-9]|50)|C009)$/,hawaii:/^HI(Z0(2[3-8]|5[1-4])|C001)$/};
  function nwsOnIsland(a,isl){
    var own=NWS_ZI[isl],l=a.zones.filter(function(z){return /^HI(Z0|C00)\d/.test(z);});
    return !own||!l.length||l.some(function(z){return own.test(z);});
  }
  function nwsWhere(d){
    var t=String(d||'').toUpperCase().replace(/[\u02BB\u2018\u2019'`]/g,'').replace(/\u0100/g,'A').replace(/\u014C/g,'O').replace(/\u016A/g,'U').replace(/\u012A/g,'I').replace(/-/g,' ').replace(/\s+/g,' ');
    var m=/\* ?WHERE ?\.*(.*?)(?=\* ?[A-Z]|$)/.exec(t);
    return (m&&m[1].trim())||t;
  }
  var NWS_ISL={kauai:/\bKAUAI\b/,oahu:/\bOAHU\b/,maui:/\bMAUI\b/,hawaii:/\bBIG ISLAND\b|\bHAWAII ISLAND\b|\bISLAND OF HAWAII\b/};
  var NWS_ANY=/\b(KAUAI|OAHU|MAUI|BIG ISLAND|HAWAII ISLAND|ISLAND OF HAWAII|MOLOKAI|LANAI|NIIHAU|KAHOOLAWE)\b/,NWS_ALL=/\bALL (OF )?(THE )?(MAIN )?(HAWAIIAN )?ISLANDS?\b/;
  var NWS_DEG={NORTH:0,NORTHEAST:45,EAST:90,SOUTHEAST:135,SOUTH:180,SOUTHWEST:225,WEST:270,NORTHWEST:315};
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
  function nwsCovers(a,b){
    if(NWS_WORDS[a.ev])return nwsOnIsland(a,b.isl);
    if(a.zones.length&&b.zone){if(a.zones.indexOf(b.zone)<0)return false;}
    else if(NWS_ANY.test(a.tx)&&!NWS_ISL[b.isl].test(a.tx)&&!NWS_ALL.test(a.tx))return false;
    var d=nwsDirs(a.tx,b.isl);
    if(!d||typeof b.facing!=='number'||!isFinite(b.facing))return true;
    return d.some(function(x){return Math.abs(((b.facing-x)%360+540)%360-180)<=90;});
  }
  function nwsFind(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||t1<a.from||t0>=a.to||!nwsCovers(a,b))return;
      if(!hit||nwsRank(a)>nwsRank(hit)||(a.ev===hit.ev&&a.to>hit.to))hit=a;
    });
    return hit;
  }
  function nwsWatch(list,b,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0&&t1>=a.from&&t0<a.to&&nwsCovers(a,b)&&(!hit||nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  function nwsSoon(list,b,t0,t1){
    var hit=null;
    (list||[]).forEach(function(a){
      if(nwsRank(a)<0||a.from<=t0||a.from>t1||!nwsCovers(a,b))return;
      if(!hit||a.from<hit.from||(a.from===hit.from&&nwsRank(a)>nwsRank(hit)))hit=a;
    });
    return hit;
  }
  function nwsNext(list,a,b){
    var hit=null;
    if(a&&a.end)(list||[]).forEach(function(x){
      if(nwsRank(x)>0&&x.from<=a.to+36e5&&x.to>a.to&&(!hit||x.to>hit.to)&&nwsCovers(x,b))hit=x;
    });
    return hit;
  }
  var NWS_FLOOD={
    'Flash Flood Warning':{rank:3,call:'Keep away from streams',why:'A flash flood is happening or about to happen. A stream can rise within minutes, even where it is not raining.',act:'If you are near a stream or in a valley, move to higher ground now. Do not walk or drive through moving water.'},
    'Flood Warning':{rank:2,call:'Keep away from streams and low ground',why:'Flooding is happening or about to happen.',act:'Stay on high ground, and do not walk or drive through moving water.'},
    'Flood Advisory':{rank:1,call:'Keep out of streams',why:'Minor flooding is expected. Streams can rise, and water can stand on roads and low ground.',act:'Do not cross a stream that is fast, brown or above your knees. Wait until it goes down.'},
    'Flood Watch':{rank:-1,call:'Be ready for streams to rise',why:'Heavy rain could cause flooding. A stream can rise within minutes, even where it is not raining.',act:'Stay clear of streams when it rains, and turn back when the water rises or turns brown.'}
  };
  NWS_FLOOD['Flash Flood Watch']=NWS_FLOOD['Flood Watch'];   // its older name, still sent now and then
  function nwsFloodRank(a){return NWS_FLOOD[a.ev].rank;}
  var NWS_FLOOD_AT={
    trail:{near:'This trail is in the area it covers, or close to it.',wet:'A stream crosses this trail or runs by it.'},
    place:{near:'This place is in the area it covers, or close to it.',wet:'A stream or a river runs by this place.'},
    beach:{near:'This beach is in the area it covers, or close to it.',wet:'A stream reaches the sea here and can carry mud, debris and bacteria into the water.'}
  };
  function nwsFloodSays(a,kind,wet){
    var w=NWS_FLOOD[a.ev],at=NWS_FLOOD_AT[kind];
    return [].concat(a.area.length?at.near:[],wet?at.wet:[],w.why,kind==='beach'&&w.rank<0?[]:w.act);
  }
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
  function nwsKept(l){return (Array.isArray(l)?l:[]).filter(function(a){return a&&NWS_FLOOD.hasOwnProperty(a.ev)&&Array.isArray(a.zones)&&Array.isArray(a.area)&&a.to>Date.now();});}
  function nwsRings(g){
    var l=g&&Array.isArray(g.coordinates)?g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]:[];
    l=l.map(function(x){return x&&x[0];});
    return l.every(function(r){
      return Array.isArray(r)&&r.length>3&&r.every(function(c){return Array.isArray(c)&&typeof c[0]==='number'&&typeof c[1]==='number';});
    })?l:[];
  }
  var NWS_LAND={kauai:[[22.06,-159.53,27]],oahu:[[21.48,-157.96,40]],maui:[[20.9,-156.6,16],[20.76,-156.24,28]],hawaii:[[19.6,-155.5,85]]};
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
  function nwsFlood(list,p,t0,t1){
    var hit=null;t1=t1==null?t0:t1;
    (list||[]).forEach(function(a){
      var d=hit&&nwsFloodRank(a)-nwsFloodRank(hit);
      if(t1>=a.from&&t0<a.to&&nwsFloodAt(a,p)&&(!hit||d>0||(d===0&&a.to>hit.to)))hit=a;
    });
    return hit;
  }
  var DOH_WORDS={
    brown:['State brown water advisory','Stay out of the water here today. The State says brown or murky water may carry more pollution than normal.'],
    bacteria:['State bacteria advisory','Stay out of the water here today. A State test found bacteria over the State limit.'],
    sewage:['State sewage spill advisory','Stay out of the water until the State lifts this advisory.']},
    DOH_WIDE='This covers the whole island. Stay out of water that looks brown or murky, and away from stream mouths.',
    DOH_URL='https://eha-cloud.doh.hawaii.gov/cwb/#!/landing';
  function dohRead(j,isl,now){
    var l=j&&(Array.isArray(j.adv)?j.island===isl&&j.adv:j.adv&&j.adv[isl]);
    return Array.isArray(l)&&now-Date.parse(j.at)<=108e5?l.filter(function(a){return DOH_WORDS[a.type]&&Array.isArray(a.beaches);}):null;
  }
  function dohFor(l,id){
    var seen={};
    l=l||[];
    return l.filter(function(a){return !a.wide&&a.beaches.indexOf(id)>=0;}).concat(l.filter(function(a){return a.wide;})).filter(function(a){return !seen[a.type]&&(seen[a.type]=1);});
  }
  function dohStop(l,stream){return l.filter(function(a){return !a.wide||a.type!=='brown'||stream;})[0]||null;}
  function dohDay(d,now,long){
    var o={timeZone:'Pacific/Honolulu',month:long?'long':'short',day:'numeric'};
    if(d.slice(0,4)!==new Date(now-36e6).toISOString().slice(0,4))o.year='numeric';
    return new Date(d+'T12:00:00-10:00').toLocaleDateString('en-US',o);
  }
  function dohSays(a,now){
    return [a.wide&&a.type==='brown'?DOH_WIDE:DOH_WORDS[a.type][1]].concat(a.posted?'Posted '+dohDay(a.posted,now)+(a.place?' for '+a.place:'')+'.':[]);
  }
  function dohLine(a,now){
    var day=new Date(now-36e6).toISOString().slice(0,10),on=dohDay(day,0,1),at=(a.place?' for '+a.place:'')+(a.wide?' for the whole island':'');
    return DOH_WORDS[a.type][0]+(!a.posted?at+', open on '+on:a.posted===day?', posted on '+on+at:', posted '+dohDay(a.posted,now,1)+at+' and still open on '+on);
  }
  var DAY=864e5,TZ='Pacific/Honolulu',ISLES=['kauai','maui','oahu','hawaii'],NAME={kauai:'Kauaʻi',maui:'Maui',oahu:'Oʻahu',hawaii:'Hawaiʻi Island'},
    HUB={kauai:'/today/',maui:'/maui/today/',oahu:'/oahu/today/',hawaii:'/big-island/today/'},ALL='/hawaii/high-surf-warning-today',WATERS='/hawaii/brown-water-advisory-';
  var S={trail:'Part of this trail is close to the water.',place:'This place is close to the water.',
    back:'Waves can sweep over rocks and low ground there. Stay well back from the shore, even if the sea looks calm.',
    reef:'The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.',
    warn:'Expect very strong breaking waves and powerful currents.',adv:'Strong breaking waves and strong currents make swimming dangerous.',
    out:'Stay out of the water, even if it looks calm.',build:'Surf can build before then.',
    zones:'Map of the evacuation zones:',latest:'The latest from the Weather Service:',part:'It covers part of this island.'};
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  function list(a){return a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
  function tr(s){
    if(!W)return esc(s);
    function word(g){
      var m=/^(\d+)(?::(\d+))? ([AP])M$/.exec(g);
      return W.d[g]!=null?W.d[g]:m&&W.clock?W.clock[m[3]].replace('{h}',m[1]%12)+(m[2]?W.clock.m.replace('{m}',+m[2]):''):g;
    }
    if(W.d[s]!=null)return esc(W.d[s]);
    for(var i=0,m;i<W.p.length;i++)if((m=new RegExp('^(?:'+W.p[i][0]+')$').exec(s)))return esc(W.p[i][1].replace(/\{(\d)\}/g,function(_,n){return word(m[n]||'');}));
    return esc(s);
  }
  function say(l){return l.map(tr).join(W?W.glue:' ');}
  function head(s){return '<b>'+tr(s)+(W?'':'.')+'</b> ';}
  function when(t,end){
    var d=new Date(t%DAY===36e6?t+(end?-6e4:6e4):t);
    return d.toLocaleDateString('en-US',{timeZone:TZ,weekday:'short',month:'short',day:'numeric'}).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'}).replace(':00','').replace(/\s/g,' ');
  }
  function till(a){return a.end?' until '+when(a.to,1):'';}
  function link(h,t){return '<a href="'+h+'"'+(/^http/.test(h)?' rel="noopener"':'')+'>'+t+'</a>';}
  var HFO=link('https://www.weather.gov/hfo/','weather.gov/hfo');
  function box(red,html){return '<div class="cn-alert'+(red?'':' cn-wait')+'">'+html+'</div>';}
  function mark(al,k,s,now){
    var l=[],on,i,b,a,f;
    for(i=0;i<s.length;i+=2){
      b={zone:s[i],facing:s[i+1],isl:k};a=nwsFind(al,b,now);f=a&&nwsNext(al,a,b);
      l.push({a:a,f:f,n:f?null:nwsSoon(al,b,now,now+DAY)});
    }
    on=l.filter(function(o){return o.a&&o.a.warn;})[0]||l.filter(function(o){return o.a;})[0];
    f=on&&on.f;
    var n=l.filter(function(o){return o.n&&(!on||o===on||(o.n.warn&&!on.a.warn&&!(f&&f.warn&&f.from<=o.n.from)));}).map(function(o){return o.n;}).sort(function(p,q){return p.from-q.from;})[0];
    return on||n?{a:on?on.a:null,f:on?on.f:null,n:n||null}:null;
  }
  function surfAt(al,p,now){return mark(al,p[0],T[p[0]][p[1]].slice(6),now);}
  function line(m){
    var a=m.a,f=m.f,one=f&&f.ev===a.ev;
    return a?a.ev+till(one?f:a)+(f&&!one?', then a '+f.ev+till(f):'')+(m.n?', and a '+m.n.ev+' from '+when(m.n.from):''):m.n.ev+' from '+when(m.n.from);
  }
  function sorted(al,places,now,apart){
    var by={},out=[];
    places.forEach(function(p){
      var m=surfAt(al,p,now);
      if(!m)return;
      var t=line(m),id=t+(apart?'|'+facing(m.a||m.n,p[0]):'');
      if(!by[id])out.push(by[id]={m:m,t:t,l:[]});
      by[id].l.push(p);
    });
    return out.sort(function(p,q){return (q.m.a?nwsRank(q.m.a):0)-(p.m.a?nwsRank(p.m.a):0)||(p.m.a||p.m.n).from-(q.m.a||q.m.n).from||q.l.length-p.l.length;});
  }
  function facing(a,k){
    var WAY={0:'north',45:'northeast',90:'east',135:'southeast',180:'south',225:'southwest',270:'west',315:'northwest'},d=nwsDirs(a.tx,k);
    return d?' for '+list(d.filter(function(x,i){return d.indexOf(x)===i;}).map(function(x){return WAY[x];}))+' facing shores':'';
  }
  function bigOnes(al,isl,now){
    var big=al.filter(function(a){return NWS_WORDS[a.ev];}),red=[],amber=[];
    function put(l,a,k,w){var o=l.filter(function(x){return x.a.ev===a.ev&&!x.w===!w;})[0];if(o)o.k.push(k);else l.push({a:a,k:[k],w:w});}
    isl.forEach(function(k){
      var b={isl:k},a=nwsFind(big,b,now),w=nwsWatch(big,b,now);
      if(a)put(red,a,k,/^Tropical/.test(a.ev)&&w&&w.ev==='Hurricane Watch'?w:null);
      else if(w)put(amber,w,k);
    });
    return {red:red.sort(function(p,q){return nwsRank(q.a)-nwsRank(p.a);}),amber:amber,on:function(k){return red.some(function(o){return o.k.indexOf(k)>=0;});}};
  }
  function bigBox(o,red){
    var a=o.a,w=NWS_WORDS[a.ev],is=function(x){return 'A National Weather Service '+x.ev+' is in effect'+till(x)+'.';};
    return box(red,'<b>'+tr(a.ev)+(W?W.isl.replace('{l}',esc(o.k.map(function(k){return W.names[k];}).join(W.comma))):' for '+list(o.k.map(function(k){return NAME[k];}))+'.')+' '+tr(w.call+'.')+'</b> '
      +say([is(a),w.why,w.act].concat(o.w?[is(o.w),NWS_WORDS[o.w.ev].why]:[],/^Tsunami/.test(a.ev)?S.zones:S.latest))+' '
      +(/^Tsunami/.test(a.ev)?link('https://tsunami.coast.noaa.gov/','tsunami.coast.noaa.gov'):HFO));
  }
  function ownBox(al,k,key,now){
    var x=T[k][key],m=surfAt(al,[k,key],now),t=key.charAt(0),a,f,one;
    if(!m)return '';
    a=m.a;f=m.f;one=f&&f.ev===a.ev;
    var at=t==='b'?[]:[t==='t'?S.trail:S.place],next=m.n?['A National Weather Service '+m.n.ev+' starts '+when(m.n.from)+'.',S.build]:[],end=' '+tr(S.latest)+' '+HFO;
    if(!a)return box(false,head(m.n.ev)+say(next.concat(at))+end);
    return box(true,head(a.ev)+say(['A National Weather Service '+a.ev+' is in effect'+till(one?f:a)+'.'].concat(f&&!one?['A '+f.ev+' follows'+till(f)+'.']:[],
      t==='b'?[x[5]?S.reef:a.warn?S.warn:S.adv,S.out]:at.concat(S.back),next))+end);
  }
  function beach(p){return p[1].charAt(0)==='b';}
  function names(l,all){
    var n=l.map(function(p){return esc(T[p[0]][p[1]][0]);}),more=n.length>7?n.length-6:0;
    return more?n.slice(0,6).join(', ')+' and '+more+' more '+(l.every(beach)?'beaches':'places')+(all?'':' on this page'):list(n);
  }
  function namesBox(al,places,now){
    var g=sorted(al,places,now),on=g.filter(function(o){return o.m.a;}),due=g.filter(function(o){return !o.m.a;});
    function lines(l){return l.map(function(o){return '<b>'+esc(o.t)+'</b> at '+names(o.l)+'.';}).join('<br>');}
    var dry=!on.every(function(o){return o.l.every(beach);});
    return (on.length?box(true,lines(on)+' Stay out of the water'+(dry?' and well back from the shore':'')+' there, even if it looks calm. From the National Weather Service. '+link(ALL,'Every beach under an alert')):'')
      +(due.length?box(false,lines(due)+' '+S.build+(on.length?'':' From the National Weather Service. '+link(ALL,'Every beach under an alert'))):'');
  }
  function beaches(k){return Object.keys(T[k]).filter(function(x){return x.charAt(0)==='b';}).map(function(x){return [k,x];});}
  function countBox(al,isl,now){
    function count(due){
      return isl.map(function(k){
        var all=beaches(k);
        return {k:k,m:all.length,n:all.filter(function(p){var m=surfAt(al,p,now);return m&&(due?!m.a:m.a);}).length};
      }).filter(function(o){return o.n;});
    }
    var on=count(false),due=on.length?[]:count(true),l=on.length?on:due,said;
    if(!l.length)return '';
    if(W){
      said=l.map(function(o){return W.count.replace('{i}',esc(W.names[o.k])).replace('{m}',o.m).replace('{n}',o.n);}).join(W.comma);
      return box(!!on.length,'<b>'+(on.length?W.on:W.due).replace('{l}',said)+'</b> '+say([on.length?S.out:S.build,S.latest])+' '+HFO);
    }
    said=list(l.map(function(o){return o.n+' of our '+o.m+' beaches on '+NAME[o.k];}));
    return box(!!on.length,'<b>High surf alerts '+(on.length?'are in effect':'start within 24 hours')+' at '+said+'.</b> '+(on.length?'Stay out of the water there, even if it looks calm.':S.build)
      +' From the National Weather Service. '+link(ALL,'Which beaches, and until when'));
  }
  function floodAt(fl,p,now){
    var x=p[1]?T[p[0]][p[1]]:[],q={isl:p[0],lat:x[1],lon:x[2],km:x[3],wet:p[1]?x[4]:1};
    return nwsFlood(fl,q,now)||nwsFlood(fl,q,now,now+DAY);
  }
  function floodLine(a,now){return a.ev+(a.from<=now?till(a):' from '+when(a.from));}
  function floodBox(a,k,now,key,l){
    var w=NWS_FLOOD[a.ev],part=a.area.length,is='A National Weather Service '+a.ev+(a.from<=now?' is in effect'+till(a):' starts '+when(a.from))+'.';
    return box(w.rank>1,'<b>'+tr(a.ev)+(key?W?'':'.':W?W.isl.replace('{l}',esc(W.names[k])):' for '+(part?'part of ':'')+NAME[k]+'.')+' '+tr(w.call+'.')+'</b> '
      +(key?say([is].concat(nwsFloodSays(a,{t:'trail',a:'place',b:'beach'}[key.charAt(0)],T[k][key][4])))
        :say([is].concat(W&&part?S.part:[]))+(l&&l.length?' On this page it covers, or comes close to, '+names(l)+'.':'')+(W?W.glue:' ')+say([w.why,w.act]))
      +' '+tr(S.latest)+' '+HFO);
  }
  function floodNames(fl,places,now,red){
    var by={},g=[];
    places.forEach(function(p){
      var a=floodAt(fl,p,now),t=a&&floodLine(a,now);
      if(!a||a.ev==='Flash Flood Warning'||red!==nwsFloodRank(a)>1)return;
      if(!by[t])g.push(by[t]={a:a,l:[]});
      by[t].l.push(p);
    });
    g.sort(function(p,q){return nwsFloodRank(q.a)-nwsFloodRank(p.a)||p.a.from-q.a.from;});
    return g.length?box(red,g.map(function(o){
      return '<b>'+esc(floodLine(o.a,now))+'</b> at '+(o.a.area.length?'or near ':'')+names(o.l)+(nwsFloodRank(o.a)<0?', which '+(o.l.length>1?'lie':'lies')+' by a stream':'')+'. '+NWS_FLOOD[o.a.ev].act;
    }).join('<br>')+' '+S.latest+' '+HFO):'';
  }
  function posted(wa,p,t){
    var i=p[1].slice(2).replace(/-/g,'_');
    return beach(p)&&(wa[p[0]]||[]).some(function(a){return !a.wide&&(!t||a.type===t)&&a.beaches.indexOf(i)>=0;});
  }
  function waterBox(q,wa,now){
    var src=link(DOH_URL,tr('Hawaiʻi Department of Health ↗')),all=q.hub&&q.isl.length===1,to=W?[]:all?beaches(q.isl[0]):q.named||[],h='',lines=[],there=[],l=[],by={},x;
    function lists(isl,one){
      return ' From the Hawaiʻi Department of Health. '+(isl.length>1?one+' on ':'')+list(isl.map(function(k){return link(WATERS+(k==='hawaii'?'big-island':k),isl.length>1?NAME[k]:one+' on '+NAME[k]);}))+(isl.length>1?'.':'');
    }
    if(q.own){
      if(!beach(q.own))return '';
      x=dohFor(wa[q.own[0]],q.own[1].slice(2).replace(/-/g,'_'));
      return x.map(function(a){return box(!!dohStop([a],T[q.own[0]][q.own[1]][4]),head(DOH_WORDS[a.type][0])+say(dohSays(a,now))+' '+src);}).join('');
    }
    Object.keys(DOH_WORDS).forEach(function(t){
      l=to.filter(function(p){return posted(wa,p,t);});
      l.forEach(function(p){if(there.indexOf(p[0])<0)there.push(p[0]);});
      if(l.length)lines.push('<b>'+DOH_WORDS[t][0]+'</b> at '+names(l,all)+'.');
    });
    if(lines.length)h=box(false,lines.join('<br>')+' Stay out of the water there until the State lifts the advisory.'+lists(there,'Every advisory'));
    else if(W?q.sea:q.hub){
      l=q.isl.map(function(k){var b=beaches(k);return {k:k,m:b.length,n:b.filter(function(p){return posted(wa,p);}).length};}).filter(function(o){return o.n;});
      if(l.length)h=box(false,W?'<b>'+W.doh.replace('{l}',l.map(function(o){return W.count.replace('{i}',esc(W.names[o.k])).replace('{m}',o.m).replace('{n}',o.n);}).join(W.comma))+'</b> '+tr(DOH_WORDS.sewage[1])+' '+src
        :'<b>State water advisories are open at '+list(l.map(function(o){return o.n+' of our '+o.m+' beaches on '+NAME[o.k];}))+'.</b> Stay out of the water there until the State lifts them.'+lists(l.map(function(o){return o.k;}),'Which beaches'));
    }
    q.isl.forEach(function(k){
      if(q.sea||to.some(function(p){return p[0]===k&&beach(p);}))dohFor(wa[k],'').forEach(function(a){
        var s=say(dohSays(a,now)),id=a.type+s;
        (by[id]=by[id]||{t:a.type,s:s,k:[]}).k.push(k);
      });
    });
    return h+Object.keys(by).map(function(id){
      var o=by[id];
      return box(false,'<b>'+tr(DOH_WORDS[o.t][0])+(W?W.isl.replace('{l}',esc(o.k.map(function(k){return W.names[k];}).join(W.comma)))+'</b> '+o.s+' '+src
        :' for '+list(o.k.map(function(k){return NAME[k];}))+'.</b> '+(o.k.length>1?o.s.replace('the whole island','the whole of each island'):o.s)+lists(o.k,'Every advisory')));
    }).join('');
  }
  function pageAlert(q,al,fl,now,wa){
    var B=bigOnes(al,q.isl,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),open=function(k){return !B.on(k);},h='',s='';
    var flash=fl.filter(function(a){return a.ev==='Flash Flood Warning';}),mine=q.own&&floodAt(fl,q.own,now),named=!W&&q.named||[],red='',amber='';
    q.isl.forEach(function(k){
      var a=nwsFlood(flash,{isl:k},now);
      if(a&&!(mine&&flash.indexOf(mine)>=0))red+=floodBox(a,k,now,'',named.filter(function(p){return p[0]===k&&flash.indexOf(floodAt(fl,p,now))>=0;}));
    });
    if(mine){if(nwsFloodRank(mine)>1)red+=floodBox(mine,q.own[0],now,q.own[1]);else amber=floodBox(mine,q.own[0],now,q.own[1]);}
    red+=floodNames(fl,named,now,true);amber+=floodNames(fl,named,now,false);
    B.red.forEach(function(o){h+=bigBox(o,true);});
    B.amber.forEach(function(o){h+=bigBox(o,false);});
    if(q.own)s=open(q.own[0])?ownBox(surf,q.own[0],q.own[1],now):'';
    else{
      var on=function(x){return x.indexOf('<div class="cn-alert">')===0;},n=!W&&q.named?namesBox(surf,q.named.filter(function(p){return open(p[0]);}),now):'',
        c=q.sea&&!on(n)?countBox(surf,q.isl.filter(open),now):'';
      s=n&&!on(c)?n:c+n;
    }
    var state={};
    q.isl.forEach(function(k){state[k]=wa&&open(k)?wa[k]:null;});
    return (h?h+s+red+amber:red+s+amber)+waterBox(q,state,now);
  }
  function alertsNow(al,now,read,live,one){
    var isles=one?[one]:ISLES,B=bigOnes(al,isles,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),h='',none=[],d=new Date(read),
      at=d.toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ')+' on '+d.toLocaleDateString('en-US',{timeZone:TZ,weekday:'long',month:'long',day:'numeric',year:'numeric'})+', Hawaiʻi time';
    function big(o,red){
      return live?bigBox(o,red):box(red,'<b>When this was read, at '+at+', a National Weather Service '+o.a.ev+(o.w?' and a '+o.w.ev+' were':' was')+' in effect for '+list(o.k.map(function(k){return NAME[k];}))+'.</b> Before you go near the water, look at what is in effect now: '+HFO+'.');
    }
    B.red.forEach(function(o){h+=big(o,true);});
    B.amber.forEach(function(o){h+=big(o,false);});
    isles.forEach(function(k){
      if(B.on(k))return;
      var all=beaches(k),g=sorted(surf,all,now,true);
      if(!g.length){none.push(NAME[k]);return;}
      h+=(one?'':'<h3>'+NAME[k]+'</h3>')+g.map(function(o){
        return box(!!o.m.a,'<b>'+esc(o.t)+facing(o.m.a||o.m.n,k)+'.</b> '+(o.l.length===all.length?'All '+all.length+' of our beaches there: ':o.l.length+' of our '+all.length+' beaches there: ')
          +list(o.l.map(function(p){return link(HUB[k]+p[1].slice(2).replace(/-/g,'_'),esc(T[k][p[1]][0]));}))+'.');
      }).join('');
    });
    return '<h2>'+(one?'High surf alerts on '+NAME[one]+' now':'High surf alerts today, by island')+'</h2>'+(h?'<p class="cn-p">From the National Weather Service in Honolulu, read at '+at+'.</p>'+h:'')
      +(none.length?'<p class="cn-p" data-nosnippet>'+(none.length===isles.length?'No High Surf Advisory or High Surf Warning was in effect at our '+isles.reduce(function(n,k){return n+beaches(k).length;},0)+' beaches '+(one?'on '+NAME[one]+' ':'')+'when this was read, at '+at+', and none was to start within 24 hours.'
        :'No high surf alert at our beaches on '+list(none)+' when this was read.')+'</p>':'')
      +'<p class="cn-p">'+(h&&!(one&&B.on(one))?'Stay out of the water at a beach under an alert, even where it looks calm. ':'')+'The Weather Service can issue, change or end an alert at any hour. The latest is at '+HFO+'.</p>';
  }
  var title=document.querySelector('h1'),map=document.getElementById('live-map'),now0=document.getElementById('alerts-now');
  if(!title||!window.fetch)return;
  if(!document.getElementById('cn-css')){var css=document.createElement('style');css.id='cn-css';css.textContent=".cn-alert{background:#fef2f2;border-left:4px solid #b91c1c;border-radius:8px;padding:11px 14px;margin:12px 0;font-size:15px;line-height:1.5;color:#7f1d1d}.cn-alert a{color:inherit}.cn-wait{background:#fffbeb;border-color:#d97706;color:#713f12}.cn-alert+.cn-alert{margin-top:8px}";document.head.appendChild(css);}
  var path=location.pathname.replace(/(\/index)?\.html$/,'').replace(/(.)\/$/,'$1'),KEY='os_nws_v1',MAX=27e5,EVERY=3e5,N={list:null,floods:[],at:0,busy:false},timer=0;
  function key(dir,t,id){var k=dir==='big-island'?'hawaii':dir,x=t+':'+id.replace(/_/g,'-'),r=T[k]&&T[k][x];return r?[k,typeof r==='string'?r:x]:null;}
  function place(p,search){
    var m,i;
    p=p.replace(/\.html$/,'');
    if((m=/^\/(?:(maui|oahu|big-island)\/)?today\/([\w-]+)$/.exec(p)))return key(m[1]||'kauai','b',m[2]);
    if((m=/^\/(?:ja|hi)\/(kauai|maui|oahu|big-island)\/([\w-]+)$/.exec(p)))return key(m[1],'b',m[2]);
    if((m=/^\/(kauai|maui|oahu|big-island)\/(trails|activities)\/([\w-]+)$/.exec(p)))return key(m[1],m[2].charAt(0),m[3]);
    if(p==='/'&&(m=/[?&](beach|hike|act)=([\w-]+)/.exec(search)))return (i=/[?&]island=(\w+)/.exec(search))&&key(i[1],{beach:'b',hike:'t',act:'a'}[m[1]],m[2]);
    return null;
  }
  function named(){
    var seen={};
    return [].map.call(document.querySelectorAll('.wrap a[href]'),function(a){
      return a.closest('footer,nav,header,.crosslinks,.cta,#live-map,#page-alert,#island-summary')||!/(^|\.)oceansafety\.app$/.test(a.hostname)&&a.host!==location.host?null:place(a.pathname,a.search);
    }).filter(function(x){return x&&!seen[x]&&(seen[x]=1);});
  }
  function about(){
    var view=map?map.getAttribute('data-view'):'',kind=map?map.getAttribute('data-kind'):'',own=place(path,''),m=+new Date(Date.now()-36e6).getUTCMonth(),q,x,
      isl=/^\/(?:(?:ja|hi)\/)?(kauai|maui|oahu|big-island)(\/|$)/.exec(path)||/^\/hawaii\/(?!.*-vs-).*-(kauai|maui|oahu|big-island)$/.exec(path);
    q={isl:isl?[isl[1]==='big-island'?'hawaii':isl[1]]:map&&!/^(statewide|map)$/.test(kind)&&path!=='/seasons'?[(/island=(\w+)/.exec(view)||[0,'kauai'])[1]]:ISLES};
    if(own){q.own=own;return q;}
    if(kind==='place'||/tab=food/.test(view))return q;
    if((x=/-in-(january|february|march|april|may|june|july|august|september|october|november|december)$/.exec(path))){
      q.sea=new Date(Date.UTC(2026,m,1)).toLocaleDateString('en-US',{timeZone:'UTC',month:'long'}).toLowerCase()===x[1];
      return q;
    }
    if((x=/-in-(winter|summer)$/.exec(path))&&(x[1]==='winter'?m>3&&m<9:m<3||m>9))return q;
    q.hub=/^(hub|map)$/.test(kind)||path==='/hawaii';
    q.sea=/^(hub|map|shore|season)$/.test(kind)||/^\/(hawaii|ja|hi|hi\/beaches)$/.test(path)
      ||/beach|surf|snorkel|tide|jelly|turtle|seal|swim|wave|rip-|shark|\d-days?-on|first-time|na-pali|kalalau|haena|brown-water/.test(path);
    q.named=named();
    return q;
  }
  var Q=about(),one=Q.isl.length===1&&Q.isl[0],slot=null,STATE='os_doh_v1',doh=null,dohAt=0,
    wet=!now0&&!document.getElementById('water-now')&&(Q.own?Q.own[1].charAt(0)==='b':Q.sea||!W&&(Q.named||[]).some(function(p){return p[1].charAt(0)==='b';}));
  if(now0)Q={isl:Q.isl};
  function draw(){
    var t=Date.now(),left=function(a){return a.to>t;},al=(N.list||[]).filter(left),fl=N.floods.filter(left),wa={},h;
    if(wet)ISLES.forEach(function(k){wa[k]=dohRead(doh,k,t);});
    h=pageAlert(Q,now0?[]:al,fl,t,wa);
    clearTimeout(timer);
    if(now0&&N.at&&t-N.at<=MAX)now0.innerHTML=alertsNow(al,t,N.at,true,one);
    if(h&&!slot){
      slot=document.createElement('div');slot.id='page-alert';slot.setAttribute('role','status');slot.setAttribute('data-nosnippet','');
      var under=title.nextElementSibling&&title.nextElementSibling.matches('.sub')?title.nextElementSibling:title;
      under.parentNode.insertBefore(slot,under.nextSibling);
    }
    if(slot&&slot.innerHTML!==h)slot.innerHTML=h;
    [].forEach.call(document.querySelectorAll('#island-summary .cn-alert'),function(x){
      if(x.innerHTML.indexOf(WATERS)<0?N.at&&t-N.at<=MAX:wa[Q.isl[0]])x.parentNode.removeChild(x);
    });
    var next=Math.min.apply(null,al.concat(fl).reduce(function(l,a){return l.concat(a.from-DAY,a.from,a.to);},[]).filter(function(x){return x>t;}).concat(t+36e5));
    timer=setTimeout(draw,next-t+250);
  }
  function getAlerts(){
    if(N.busy)return;
    N.busy=true;
    var o={cache:'no-store'},t=0;
    try{var ac=new AbortController();o.signal=ac.signal;t=setTimeout(function(){ac.abort();},6000);}catch(e){}
    fetch('/api/wx?k=alerts',o).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){
      clearTimeout(t);N.busy=false;
      var l=nwsRead(j),at=j?Math.min(Date.now(),Date.parse(j.at)||0):0;
      if(l&&at&&Date.now()-at<=MAX&&at>=N.at){N.list=l;N.floods=nwsFloods(j);N.at=at;try{localStorage.setItem(KEY,JSON.stringify({at:at,list:l,floods:N.floods}));}catch(e){}}
      draw();
    });
  }
  function getWater(){
    dohAt=Date.now();
    fetch('/api/water?k=adv').then(function(r){return r.ok?r.json():null;}).catch(function(){return null;}).then(function(j){
      if(!j||!j.adv)return;
      doh={at:j.at,adv:j.adv};try{localStorage.setItem(STATE,JSON.stringify(doh));}catch(e){}
      draw();
    });
  }
  if(wet)try{doh=JSON.parse(localStorage.getItem(STATE)||'null');if(doh)draw();}catch(e){}
  try{var s0=JSON.parse(localStorage.getItem(KEY)||'null');if(s0&&Array.isArray(s0.list)&&s0.at<=Date.now()){N.list=s0.list.filter(function(a){return a&&a.ev&&Array.isArray(a.zones)&&typeof a.tx==='string'&&a.to>Date.now();});
    N.floods=nwsKept(s0.floods);N.at=+s0.at||0;draw();}}catch(e){}
  function water(){if(wet&&!document.hidden&&Date.now()-dohAt>=9e5)getWater();}
  getAlerts();water();
  setInterval(function(){if(!document.hidden)getAlerts();water();},EVERY);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-N.at>EVERY)getAlerts();water();});
})();
