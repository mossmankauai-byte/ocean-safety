// Written by scripts/page_alert.mjs from scripts/nws_surf.inc.js, page_alert.inc.js and page_alert_live.inc.js. Do not edit here.
(function(){
  var T={"kauai":{"b:anini":["ʻAnini Beach",1,"HIZ029",0],"b:poipu":["Poʻipū Beach Park",1,"HIZ031",180],"b:salt-pond":["Salt Pond Beach",1,"HIZ003",200],"b:hanalei":["Hanalei Bay",0,"HIZ029",355],"b:lydgate":["Lydgate Beach Park",1,"HIZ030",90],"b:kee":["Keʻe Beach",1,"HIZ029",330],"b:haena":["Hāʻena Beach Park",0,"HIZ029",0],"b:queens-bath":["Queen's Bath",0,"HIZ029",0],"b:brennecke":["Brennecke Beach",0,"HIZ031",180],"b:lumahai":["Lumahaʻi Beach",0,"HIZ029",0],"b:secret":["Secret Beach",0,"HIZ029",0],"b:kalihiwai":["Kalihiwai Bay",0,"HIZ029",0],"b:polihale":["Polihale State Park",0,"HIZ029",270],"b:tunnels":["Tunnels",1,"HIZ029",0],"b:kealia":["Keālia Beach",0,"HIZ030",90],"b:anahola":["Anahola Beach Park",1,"HIZ030",75],"b:kalapaki":["Kalapakī Beach",0,"HIZ030",135],"b:mahaulepu":["Māhāʻulepū Beach",0,"HIZ031",180],"b:wailua":["Wailua Beach",0,"HIZ030",90],"b:kekaha":["Kekaha Beach Park",0,"HIZ003",225],"b:pakala":["Pakala",1,"HIZ003",200],"b:shipwreck":["Shipwreck Beach",0,"HIZ031",160],"b:donkey":["Donkey Beach",0,"HIZ030",90],"b:baby-beach-poipu":["Baby Beach (Poʻipū)",1,"HIZ031",180],"b:lawai-beach":["Lāwaʻi Beach",1,"HIZ031",190],"b:hideaways":["Hideaways",0,"HIZ029",330],"b:wainiha":["Wainiha Bay",0,"HIZ029",0],"b:kapaa-beach-park":["Kapaʻa Beach Park",1,"HIZ030",85],"b:waipouli":["Waipouli Beach",0,"HIZ030",90],"b:baby-beach-kapaa":["Baby Beach (Kapaʻa)",1,"HIZ030",85],"b:moloaa":["Moloaʻa Bay",0,"HIZ030",75],"b:hanamaulu":["Hanamāʻulu Beach Park",0,"HIZ030",100],"t:kalalau-2mi":["Kalalau Trail",0,"HIZ029",330],"t:mahaulepu-trail":["Māhāʻulepū Heritage Trail",0,"HIZ031",150],"a:lydgate-park":"b:lydgate","a:spouting-horn":["Spouting Horn Blowhole",0,"HIZ031",180],"a:salt-pond-park":"b:salt-pond","a:kapaa-beach-park":"b:kapaa-beach-park","a:mahaulepu-wildlife":["Mahaʻulepū Wildlife Walk",0,"HIZ031",150]},"maui":{"b:kaanapali":["Kāʻanapali Beach",0,"HIZ018",290],"b:blackrock-puukekaa":["Puʻu Kekaʻa",0,"HIZ018",300],"b:kahekili-airport":["Kahekili Beach Park",1,"HIZ018",295],"b:kapalua-bay":["Kapalua Bay",1,"HIZ018",250],"b:napili-bay":["Nāpili Bay",0,"HIZ018",255],"b:dt-fleming":["D.T. Fleming Beach Park",0,"HIZ017",325],"b:honokowai":["Honokōwai Beach Park",1,"HIZ018",290],"b:launiupoko":["Launiupoko Beach Park",1,"HIZ018",230],"b:olowalu":["Olowalu Beach",1,"HIZ018",210],"b:ukumehame":["Ukumehame Beach Park",0,"HIZ018",200],"b:honolua-bay":["Honolua Bay",1,"HIZ017",340],"b:slaughterhouse-mokuleia":["Mokuleʻia Beach",0,"HIZ017",330],"b:kamaole-i":["Kamaʻole Beach Park I",0,"HIZ049",250],"b:kamaole-ii":["Kamaʻole Beach Park II",0,"HIZ049",250],"b:kamaole-iii":["Kamaʻole Beach Park III",0,"HIZ049",250],"b:charley-young":["Charley Young Beach",0,"HIZ049",250],"b:keawakapu":["Keawakapu Beach",0,"HIZ049",250],"b:mokapu-ulua":["Mokapu & Ulua Beach",1,"HIZ049",245],"b:wailea":["Wailea Beach",0,"HIZ049",245],"b:polo":["Polo Beach",0,"HIZ049",245],"b:maluaka":["Maluaka Beach",1,"HIZ049",240],"b:makena-landing":["Mākena Landing",1,"HIZ049",250],"b:big-beach-makena":["Big Beach",0,"HIZ049",250],"b:little-beach-puu-olai":["Little Beach",0,"HIZ049",250],"b:kanaha":["Kanahā Beach Park",0,"HIZ045",15],"b:baldwin":["H.A. Baldwin Beach Park",0,"HIZ045",10],"b:baby-beach-paia":["Baby Beach",1,"HIZ045",10],"b:spreckelsville":["Spreckelsville Beach",0,"HIZ045",15],"b:sugar-cove":["Sugar Cove Beach",0,"HIZ045",15],"b:tavares":["Tavares Beach",0,"HIZ045",10],"b:kahului-harbor":["Kahului Harbor Beaches",0,"HIZ045",20],"b:hookipa":["Hoʻokipa Beach Park",1,"HIZ047",10],"b:hana-bay":["Hāna Bay",0,"HIZ047",40],"b:hamoa":["Hāmoa Beach",0,"HIZ048",110],"b:koki":["Koki Beach",0,"HIZ047",120],"b:waianapanapa":["Waiʻānapanapa Black Sand Beach",0,"HIZ047",70],"b:kaihalulu-red-sand":["Kaihalulu",0,"HIZ047",80],"b:hanakaoo":["Hanakaʻōʻō Beach Park",0,"HIZ018",260],"b:wahikuli":["Wahikuli Wayside Park",1,"HIZ018",255],"b:kahana-pohaku":["Pōhaku Beach Park",1,"HIZ018",280],"b:oneloa-ironwoods":["Oneloa Bay",0,"HIZ017",330],"b:kihei-cove-park":["Cove Park and Kalama Park",0,"HIZ049",255],"b:sugar-beach-kihei":["Sugar Beach",0,"HIZ046",240],"b:palauea-white-rock":["Palauea Beach",0,"HIZ049",245],"b:ahihi-laperouse":["ʻĀhihi Kīnaʻu and La Pérouse Bay",1,"HIZ049",200],"t:waihee-coastal-dunes":["Waiheʻe Coastal Dunes & Wetlands Refuge",0,"HIZ017",40],"t:kapalua-coastal":["Kapalua Coastal Trail",0,"HIZ018",300,"HIZ017",350],"t:hoapili-kings-hwy":["Hoapili Trail",0,"HIZ049",200],"t:kuloa-point":["Kūloa Point Trail",0,"HIZ048",110],"t:piilani-trail":["Ke Ala Loa o Maui",0,"HIZ047",60],"t:kealia-boardwalk":["Keālia Pond Coastal Boardwalk",0,"HIZ046",190],"a:kaanapali-beach":"b:kaanapali","a:napili-bay":"b:napili-bay","a:hookipa-beach":"b:hookipa","a:waianapanapa":"b:waianapanapa","a:wailea-coastal-walk":"b:wailea","a:big-beach-makena":"b:big-beach-makena","a:la-perouse-bay":"b:ahihi-laperouse","a:keanae-arboretum":["Keʻanae Arboretum & Peninsula",0,"HIZ047",35],"a:oheo-gulch-kipahulu":["ʻŌheo Gulch",0,"HIZ048",110],"a:honokowai-beach-park":"b:honokowai","a:baldwin-beach-park":"b:baldwin","a:hana-bay-beach-park":"b:hana-bay","a:kealia-pond":["Keālia Pond National Wildlife Refuge",0,"HIZ046",190]},"oahu":{"b:waimea-bay":["Waimea Bay",0,"HIZ007",315],"b:ehukai-pipeline":["ʻEhukai Beach",0,"HIZ007",325],"b:sunset-beach":["Sunset Beach",0,"HIZ007",330],"b:haleiwa-alii":["Haleʻiwa Aliʻi Beach Park",1,"HIZ007",300],"b:sharks-cove":["Sharks Cove",0,"HIZ007",315],"b:laniakea":["Laniākea Beach",1,"HIZ007",315],"b:three-tables":["Three Tables",0,"HIZ007",315],"b:chuns-reef":["Chun's Reef",1,"HIZ007",315],"b:lanikai":["Lanikai Beach",1,"HIZ009",110],"b:kailua-beach-park":["Kailua Beach Park",0,"HIZ009",70],"b:kalama-beach":["Kalama Beach",0,"HIZ009",70],"b:waimanalo-bay":["Waimānalo Bay Beach Park",0,"HIZ009",100],"b:bellows":["Bellows Field Beach Park",0,"HIZ009",95],"b:kualoa":["Kualoa Regional Park",1,"HIZ035",45],"b:makapuu":["Makapuʻu Beach Park",0,"HIZ009",100],"b:waikiki":["Waikīkī Beach",1,"HIZ033",200],"b:ala-moana":["Ala Moana Beach Park",1,"HIZ033",180],"b:kaimana":["Kaimana Beach",1,"HIZ033",190],"b:hanauma-bay":["Hanauma Bay",0,"HIZ032",170],"b:sandy-beach":["Sandy Beach",0,"HIZ032",175],"b:china-walls":["China Walls",0,"HIZ032",200],"b:ko-olina-lagoon":["Ko Olina Lagoons",0,"HIZ006",225],"b:pokai-bay":["Pōkaʻī Bay Beach Park",0,"HIZ006",200],"b:makaha":["Mākaha Beach",0,"HIZ006",245],"b:maili":["Māʻili Beach Park",0,"HIZ006",215],"b:nanakuli":["Nānākuli Beach Park",0,"HIZ006",210],"b:electric-beach":["Electric Beach",1,"HIZ006",200],"b:yokohama-bay":["Yokohama Bay",0,"HIZ006",260],"b:duke-kahanamoku":["Duke Kahanamoku Beach",1,"HIZ033",205],"b:fort-derussy":["Fort DeRussy Beach",1,"HIZ033",203],"b:grays-beach":["Gray's Beach",1,"HIZ033",202],"b:kuhio-beach":["Kūhiō Beach",1,"HIZ033",198],"b:queens-surf":["Queen's Surf Beach",1,"HIZ033",193],"b:magic-island":["Magic Island Lagoon",1,"HIZ033",200],"b:diamond-head-beach":["Diamond Head Beach Park",1,"HIZ033",180],"b:waialae-kahala":["Waiʻalae Beach Park",1,"HIZ032",175],"b:kuilima-cove":["Kuilima Cove",1,"HIZ007",20],"b:haleiwa-beach-park":["Haleʻiwa Beach Park",0,"HIZ007",330],"b:pounders":["Pounders",0,"HIZ035",90],"b:white-plains":["White Plains Beach",0,"HIZ034",190],"t:kaena-point-north":["Kaʻena Point Trail (Mokulēʻia side)",0,"HIZ007",350,"HIZ006",290],"t:kaena-point-waianae":["Kaʻena Point Trail (Waiʻanae side)",0,"HIZ006",230,"HIZ007",350],"a:hanauma-bay":"b:hanauma-bay","a:lanikai-beach":"b:lanikai","a:kailua-beach-park":"b:kailua-beach-park","a:laniakea-turtle-beach":"b:laniakea","a:ko-olina-lagoons":"b:ko-olina-lagoon","a:kaena-point-trail":["Kaʻena Point State Park",0,"HIZ007",350,"HIZ006",290,"HIZ006",230],"a:ala-moana-regional-park":"b:ala-moana","a:waimanalo-beach-park":"b:waimanalo-bay","a:pokai-bay-beach-park":"b:pokai-bay","a:halona-blowhole-lookout":["Hālona Blowhole Lookout",0,"HIZ032",120],"a:laie-point-state-wayside":["Lāʻie Point State Wayside",0,"HIZ035",45]},"hawaii":{"b:kahaluu":["Kahaluʻu Beach Park",1,"HIZ023",285],"b:magic-sands":["Laʻaloa Beach",0,"HIZ023",250],"b:kua-bay":["Kua Bay",0,"HIZ026",297],"b:makalawena":["Makalawena Beach",0,"HIZ026",317],"b:mahaiula":["Mahaiʻula Beach",0,"HIZ026",308],"b:honaunau-two-step":["Hōnaunau Bay",1,"HIZ023",270],"b:kamakahonu":["Kamakahonu Beach",0,"HIZ023",250],"b:kekaha-kai":["Kekaha Kai State Park",0,"HIZ026",350],"b:hapuna":["Hāpuna Beach",0,"HIZ026",270],"b:kaunaoa":["Kaunaʻoa Beach",0,"HIZ026",280],"b:spencer":["Samuel M. Spencer Beach Park",1,"HIZ026",250],"b:waialea":["Waialea Bay",1,"HIZ026",250],"b:mauumae":["Mauʻumae Beach",0,"HIZ026",270],"b:kiholo":["Kīholo Bay",0,"HIZ026",327],"b:pololu":["Pololū Valley Beach",0,"HIZ054",50],"b:richardson":["Richardson Ocean Park",1,"HIZ053",70],"b:carlsmith":["Carlsmith Beach Park",1,"HIZ053",75],"b:leleiwi":["Leleiwi Beach Park",1,"HIZ053",80],"b:onekahakaha":["Onekahakaha Beach Park",1,"HIZ053",75],"b:honolii":["Honoliʻi Beach Park",0,"HIZ053",60],"b:pohoiki":["Pohoiki",0,"HIZ052",150],"b:kehena":["Kehena Beach",0,"HIZ052",160],"b:punaluu":["Punaluʻu Black Sand Beach",0,"HIZ052",150],"b:papakolea":["Papakōlea Green Sand Beach",0,"HIZ052",140],"b:south-point":["Ka Lae",0,"HIZ052",180],"b:kaalualu":["Kaʻalualu Bay",0,"HIZ052",170],"b:whittington":["Whittington Beach Park",0,"HIZ052",130],"b:honuapo":["Honuʻapo Bay",0,"HIZ052",140],"b:a-bay":["ʻAnaehoʻomalu Bay",1,"HIZ026",270],"b:mauna-lani-makaiwa":["Makaiwa Bay",1,"HIZ026",285],"b:kukio-kikaua":["Kīkaua Point Beach",1,"HIZ026",270],"b:puako":["Puakō",1,"HIZ026",290],"b:mahukona":["Māhukona",0,"HIZ026",270],"b:kealakekua-manini":["Kealakekua Bay",1,"HIZ023",260],"b:old-kona-airport":["Pawai Bay and Old Kona Airport Park",1,"HIZ023",280],"b:kohanaiki":["Kohanaiki Beach Park",1,"HIZ023",280],"b:hookena":["Hoʻokena Beach Park",0,"HIZ023",250],"t:pololu-valley":["Pololū Valley Trail",0,"HIZ054",30],"t:kaawaloa-captain-cook":["Kaʻawaloa / Captain Cook Monument Trail",0,"HIZ023",200],"t:papakolea-green-sand":["Papakōlea Green Sand Beach Trail",0,"HIZ052",160],"t:place-of-refuge":["Puʻuhonua o Hōnaunau Trail",0,"HIZ023",250],"t:kaloko-honokohau":["Kaloko-Honokōhau Coastal Trail",0,"HIZ023",260],"t:kiholo-bay":["Kīholo Bay Trail",0,"HIZ026",310],"t:onomea-donkey":["Onomea and Donkey Trails",0,"HIZ053",70],"t:puna-trail":["Puna Trail",0,"HIZ053",90],"t:ala-kahakai":["Ala Kahakai Trail",0,"HIZ026",290],"a:hi-punaluu-black-sand":"b:punaluu","a:hi-papakolea-green-sand":"b:papakolea","a:hi-richardson-beach":"b:richardson","a:hi-liliuokalani-gardens":["Liliʻuokalani Gardens",0,"HIZ053",10],"a:hi-hawaii-tropical-garden":["Hawaiʻi Tropical Bioreserve & Garden",0,"HIZ053",70],"a:hi-hapuna-beach":"b:hapuna","a:hi-kahaluu-beach":"b:kahaluu","a:hi-puuhonua-honaunau":["Puʻuhonua o Hōnaunau National Historical Park",0,"HIZ023",250]}},
    W={"d":{"Tsunami Warning":"सुनामी की गंभीर चेतावनी (Tsunami Warning)","Hurricane Warning":"हरिकेन की गंभीर चेतावनी (Hurricane Warning)","Tsunami Advisory":"सुनामी की एडवाइज़री (Tsunami Advisory)","Tropical Storm Warning":"उष्णकटिबंधीय तूफ़ान की गंभीर चेतावनी (Tropical Storm Warning)","Tsunami Watch":"सुनामी की निगरानी (Tsunami Watch)","High Surf Warning":"ऊँची लहरों की गंभीर चेतावनी (High Surf Warning)","High Surf Advisory":"ऊँची लहरों की एडवाइज़री (High Surf Advisory)","Hurricane Watch":"हरिकेन की निगरानी (Hurricane Watch)","Tropical Storm Watch":"उष्णकटिबंधीय तूफ़ान की निगरानी (Tropical Storm Watch)","Leave the shore now.":"अभी तट से दूर चले जाएँ।","Dangerous flooding of the coast and powerful currents are possible for several hours, and the first wave may not be the largest.":"कई घंटों तक तट पर ख़तरनाक बाढ़ और बहुत तेज़ धाराएँ आ सकती हैं, और ज़रूरी नहीं कि पहली लहर ही सबसे बड़ी हो।","Move to high ground or inland, out of the tsunami evacuation zone, and stay there until officials say you can go back.":"सुनामी निकासी क्षेत्र से बाहर, किसी ऊँची जगह पर या तट से दूर अंदर की ओर चले जाएँ, और जब तक अधिकारी लौटने को न कहें, वहीं रहें।","Stay off the beach and out of the water.":"बीच पर न जाएँ और पानी से बाहर रहें।","Strong currents and waves that are dangerous to anyone in or near the water are expected for several hours.":"कई घंटों तक ऐसी तेज़ धाराओं और लहरों का अनुमान है, जो पानी में या उसके पास मौजूद हर व्यक्ति के लिए ख़तरनाक हैं।","Keep away from beaches, harbors and stream mouths until officials say you can go back.":"जब तक अधिकारी लौटने को न कहें, बीचों, बंदरगाहों और जलधाराओं के मुहानों से दूर रहें।","Be ready to leave the shore.":"तट से दूर जाने के लिए तैयार रहें।","A tsunami is possible. The watch can still become a warning or an advisory, or be called off.":"सुनामी आ सकती है। यह निगरानी आगे गंभीर चेतावनी या एडवाइज़री में बदल सकती है, या रद्द भी हो सकती है।","Stay out of the water, follow the news and know your way to high ground.":"पानी में न जाएँ, समाचार देखते रहें और ऊँची जगह तक पहुँचने का रास्ता जान लें।","Stay away from the shore.":"तट से दूर रहें।","Hurricane winds of 74 mph or more are expected within about 36 hours, and dangerous surf can arrive well before them.":"लगभग 36 घंटों के अंदर 74 mph (करीब 119 km/h) या उससे तेज़ हरिकेन की हवाओं का अनुमान है, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Follow the instructions of the county and the State.":"काउंटी और राज्य के निर्देशों का पालन करें।","Tropical storm winds of 39 to 73 mph are expected within about 36 hours, and dangerous surf can arrive well before them.":"लगभग 36 घंटों के अंदर 39 से 73 mph (करीब 63 से 117 km/h) की उष्णकटिबंधीय तूफ़ान की हवाओं का अनुमान है, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Use caution today.":"आज सावधानी बरतें।","Hurricane winds are possible within about 48 hours, and dangerous surf can arrive well before them.":"लगभग 48 घंटों के अंदर हरिकेन की हवाएँ चल सकती हैं, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Follow the forecast and the instructions of the county and the State.":"पूर्वानुमान देखते रहें और काउंटी और राज्य के निर्देशों का पालन करें।","Tropical storm winds are possible within about 48 hours, and dangerous surf can arrive well before them.":"लगभग 48 घंटों के अंदर उष्णकटिबंधीय तूफ़ान की हवाएँ चल सकती हैं, और ख़तरनाक लहरें उनसे काफ़ी पहले आ सकती हैं।","Part of this trail is close to the water.":"इस ट्रेल का कुछ हिस्सा पानी के पास से गुज़रता है।","This place is close to the water.":"यह जगह पानी के पास है।","Waves can sweep over rocks and low ground there. Stay well back from the shore, even if the sea looks calm.":"वहाँ लहरें चट्टानों और निचली ज़मीन पर चढ़ सकती हैं। समुद्र शांत दिखे तब भी किनारे से काफ़ी दूर रहें।","The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.":"रीफ़ के अंदर का पानी शांत दिख सकता है, जबकि रीफ़ के किनारे और चैनलों में ख़तरनाक धाराएँ चल रही होती हैं।","Expect very strong breaking waves and powerful currents.":"बहुत तेज़ टूटती लहरें और बहुत तेज़ धाराएँ होंगी।","Strong breaking waves and strong currents make swimming dangerous.":"तेज़ टूटती लहरों और तेज़ धाराओं के कारण तैरना ख़तरनाक है।","Stay out of the water, even if it looks calm.":"पानी शांत दिखे तब भी उसमें न जाएँ।","Surf can build before then.":"लहरें उससे पहले भी बढ़ सकती हैं।","Map of the evacuation zones:":"निकासी क्षेत्रों का नक्शा:","The latest from the Weather Service:":"मौसम सेवा की ताज़ा जानकारी:","Sun":"रवि","Mon":"सोम","Tue":"मंगल","Wed":"बुध","Thu":"गुरु","Fri":"शुक्र","Sat":"शनि","Jan":"जनवरी","Feb":"फ़रवरी","Mar":"मार्च","Apr":"अप्रैल","May":"मई","Jun":"जून","Jul":"जुलाई","Aug":"अगस्त","Sep":"सितंबर","Oct":"अक्टूबर","Nov":"नवंबर","Dec":"दिसंबर","A National Weather Service High Surf Warning is in effect.":"अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की गंभीर चेतावनी (High Surf Warning) लागू है।","A National Weather Service High Surf Advisory is in effect.":"अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की एडवाइज़री (High Surf Advisory) लागू है।"},"p":[["A National Weather Service (Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)) is in effect\\.","अमेरिकी राष्ट्रीय मौसम सेवा की {1} लागू है।"],["A National Weather Service (Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)) is in effect until (\\w+) (\\w+) (\\d+), (\\d+(?::\\d+)? [AP]M)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की {1} {2}, {4} {3}, {5} तक लागू है।"],["A National Weather Service (High Surf Advisory|High Surf Warning|Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)) starts (\\w+) (\\w+) (\\d+), (\\d+(?::\\d+)? [AP]M)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की {1} {2}, {4} {3}, {5} से लागू होगी।"],["A (High Surf Advisory|High Surf Warning|Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)) follows\\.","इसके बाद {1} लागू रहेगी।"],["A (High Surf Advisory|High Surf Warning|Tsunami (?:Warning|Advisory|Watch)|(?:Hurricane|Tropical Storm) (?:Warning|Watch)) follows until (\\w+) (\\w+) (\\d+), (\\d+(?::\\d+)? [AP]M)\\.","इसके बाद {1} {2}, {4} {3}, {5} तक लागू रहेगी।"],["A National Weather Service High Surf Warning is in effect until (\\w+) (\\w+) (\\d+), ([\\d:]+) (AM|PM)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की गंभीर चेतावनी (High Surf Warning) {1}, {3} {2}, {4} {5} तक लागू है।"],["A National Weather Service High Surf Advisory is in effect until (\\w+) (\\w+) (\\d+), ([\\d:]+) (AM|PM)\\.","अमेरिकी राष्ट्रीय मौसम सेवा की ऊँची लहरों की एडवाइज़री (High Surf Advisory) {1}, {3} {2}, {4} {5} तक लागू है।"]],"names":{"kauai":"काउआʻई","maui":"माउई","oahu":"ओʻआहू","hawaii":"हवाई द्वीप (बिग आइलैंड)"},"glue":" ","comma":", ","isl":" ({l})","count":"{i} के {m} में से {n} बीच","on":"ऊँची लहरों की एडवाइज़री या गंभीर चेतावनी इन जगहों पर लागू है: {l}।","due":"ऊँची लहरों की एडवाइज़री या गंभीर चेतावनी 24 घंटे के अंदर यहाँ लागू होगी: {l}।"};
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
  var DAY=864e5,TZ='Pacific/Honolulu',ISLES=['kauai','maui','oahu','hawaii'],NAME={kauai:'Kauaʻi',maui:'Maui',oahu:'Oʻahu',hawaii:'Hawaiʻi Island'},
    HUB={kauai:'/today/',maui:'/maui/today/',oahu:'/oahu/today/',hawaii:'/big-island/today/'},ALL='/hawaii/high-surf-warning-today';
  var S={trail:'Part of this trail is close to the water.',place:'This place is close to the water.',
    back:'Waves can sweep over rocks and low ground there. Stay well back from the shore, even if the sea looks calm.',
    reef:'The water inside the reef can look calm while dangerous currents run at the reef edge and in the channels.',
    warn:'Expect very strong breaking waves and powerful currents.',adv:'Strong breaking waves and strong currents make swimming dangerous.',
    out:'Stay out of the water, even if it looks calm.',build:'Surf can build before then.',
    zones:'Map of the evacuation zones:',latest:'The latest from the Weather Service:'};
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
  function mark(al,k,x,now){
    var l=[],on,i,b,a,f;
    for(i=2;i<x.length;i+=2){
      b={zone:x[i],facing:x[i+1],isl:k};a=nwsFind(al,b,now);f=a&&nwsNext(al,a,b);
      l.push({a:a,f:f,n:f?null:nwsSoon(al,b,now,now+DAY)});
    }
    on=l.filter(function(s){return s.a&&s.a.warn;})[0]||l.filter(function(s){return s.a;})[0];
    var n=l.filter(function(s){return s.n&&(!on||s===on||(s.n.warn&&!on.a.warn));}).map(function(s){return s.n;}).sort(function(p,q){return p.from-q.from;})[0];
    return on||n?{a:on?on.a:null,f:on?on.f:null,n:n||null}:null;
  }
  function line(m){
    var a=m.a,f=m.f,one=f&&f.ev===a.ev;
    return a?a.ev+till(one?f:a)+(f&&!one?', then a '+f.ev+till(f):m.n?', and a '+m.n.ev+' from '+when(m.n.from):''):m.n.ev+' from '+when(m.n.from);
  }
  function sorted(al,places,now,apart){
    var by={},out=[];
    places.forEach(function(p){
      var x=T[p[0]][p[1]],m=mark(al,p[0],x,now);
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
    var x=T[k][key],m=mark(al,k,x,now),t=key.charAt(0),a,f,one;
    if(!m)return '';
    a=m.a;f=m.f;one=f&&f.ev===a.ev;
    var at=t==='b'?[]:[t==='t'?S.trail:S.place],next=m.n?['A National Weather Service '+m.n.ev+' starts '+when(m.n.from)+'.',S.build]:[],end=' '+tr(S.latest)+' '+HFO;
    if(!a)return box(false,head(m.n.ev)+say(next.concat(at))+end);
    return box(true,head(a.ev)+say(['A National Weather Service '+a.ev+' is in effect'+till(one?f:a)+'.'].concat(f&&!one?['A '+f.ev+' follows'+till(f)+'.']:[],
      t==='b'?[x[1]?S.reef:a.warn?S.warn:S.adv,S.out]:at.concat(S.back),next))+end);
  }
  function namesBox(al,places,now){
    var g=sorted(al,places,now),on=g.filter(function(o){return o.m.a;}),due=g.filter(function(o){return !o.m.a;});
    function beach(p){return p[1].charAt(0)==='b';}
    function lines(l){return l.map(function(o){
      var n=o.l.map(function(p){return esc(T[p[0]][p[1]][0]);}),more=n.length>7?n.length-6:0;
      return '<b>'+esc(o.t)+'</b> at '+(more?n.slice(0,6).join(', ')+' and '+more+' more '+(o.l.every(beach)?'beaches':'places')+' on this page':list(n))+'.';
    }).join('<br>');}
    var dry=!on.every(function(o){return o.l.every(beach);});
    return (on.length?box(true,lines(on)+' Stay out of the water'+(dry?' and well back from the shore':'')+' there, even if it looks calm. From the National Weather Service. '+link(ALL,'Every beach under an alert')):'')
      +(due.length?box(false,lines(due)+' '+S.build+(on.length?'':' From the National Weather Service. '+link(ALL,'Every beach under an alert'))):'');
  }
  function beaches(k){return Object.keys(T[k]).filter(function(x){return x.charAt(0)==='b';}).map(function(x){return [k,x];});}
  function countBox(al,isl,now){
    function count(due){
      return isl.map(function(k){
        var all=beaches(k);
        return {k:k,m:all.length,n:all.filter(function(p){var m=mark(al,k,T[k][p[1]],now);return m&&(due?!m.a:m.a);}).length};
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
  function pageAlert(q,al,now){
    var B=bigOnes(al,q.isl,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),open=function(k){return !B.on(k);},h='',s='';
    B.red.forEach(function(o){h+=bigBox(o,true);});
    B.amber.forEach(function(o){h+=bigBox(o,false);});
    if(q.own)s=open(q.own[0])?ownBox(surf,q.own[0],q.own[1],now):'';
    else{
      var on=function(x){return x.indexOf('<div class="cn-alert">')===0;},n=!W&&q.named?namesBox(surf,q.named.filter(function(p){return open(p[0]);}),now):'',
        c=q.sea&&!on(n)?countBox(surf,q.isl.filter(open),now):'';
      s=n&&!on(c)?n:c+n;
    }
    return h+s;
  }
  function alertsNow(al,now,read,live){
    var B=bigOnes(al,ISLES,now),surf=al.filter(function(a){return !NWS_WORDS[a.ev];}),h='',none=[],d=new Date(read),
      at=d.toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'}).replace(/\s/g,' ')+' on '+d.toLocaleDateString('en-US',{timeZone:TZ,weekday:'long',month:'long',day:'numeric',year:'numeric'})+', Hawaiʻi time';
    function big(o,red){
      return live?bigBox(o,red):box(red,'<b>When this was read, at '+at+', a National Weather Service '+o.a.ev+(o.w?' and a '+o.w.ev+' were':' was')+' in effect for '+list(o.k.map(function(k){return NAME[k];}))+'.</b> Before you go near the water, look at what is in effect now: '+HFO+'.');
    }
    B.red.forEach(function(o){h+=big(o,true);});
    B.amber.forEach(function(o){h+=big(o,false);});
    ISLES.forEach(function(k){
      if(B.on(k))return;
      var all=beaches(k),g=sorted(surf,all,now,true);
      if(!g.length){none.push(NAME[k]);return;}
      h+='<h3>'+NAME[k]+'</h3>'+g.map(function(o){
        return box(!!o.m.a,'<b>'+esc(o.t)+facing(o.m.a||o.m.n,k)+'.</b> '+(o.l.length===all.length?'All '+all.length+' of our beaches there: ':o.l.length+' of our '+all.length+' beaches there: ')
          +list(o.l.map(function(p){return link(HUB[k]+p[1].slice(2).replace(/-/g,'_'),esc(T[k][p[1]][0]));}))+'.');
      }).join('');
    });
    return '<h2>High surf alerts today, by island</h2>'+(h?'<p class="cn-p">From the National Weather Service in Honolulu, read at '+at+'.</p>'+h:'')
      +(none.length?'<p class="cn-p" data-nosnippet>'+(none.length===4?'No High Surf Advisory or High Surf Warning was in effect at our '+ISLES.reduce(function(n,k){return n+beaches(k).length;},0)+' beaches when this was read, at '+at+', and none was to start within 24 hours.'
        :'No high surf alert at our beaches on '+list(none)+' when this was read.')+'</p>':'')
      +'<p class="cn-p">'+(h?'Stay out of the water at a beach under an alert, even where it looks calm. ':'')+'The Weather Service can issue, change or end an alert at any hour. The latest is at '+HFO+'.</p>';
  }
  var title=document.querySelector('h1'),map=document.getElementById('live-map'),now0=document.getElementById('alerts-now');
  if(!title||!window.fetch)return;
  if(!document.getElementById('cn-css')){var css=document.createElement('style');css.id='cn-css';css.textContent=".cn-alert{background:#fef2f2;border-left:4px solid #b91c1c;border-radius:8px;padding:11px 14px;margin:12px 0;font-size:15px;line-height:1.5;color:#7f1d1d}.cn-alert a{color:inherit}.cn-wait{background:#fffbeb;border-color:#d97706;color:#713f12}.cn-alert+.cn-alert{margin-top:8px}";document.head.appendChild(css);}
  var path=location.pathname.replace(/(\/index)?\.html$/,'').replace(/(.)\/$/,'$1'),KEY='os_nws_v1',MAX=27e5,EVERY=3e5,N={list:null,at:0,busy:false},timer=0;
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
    q.sea=/^(hub|map|shore|season)$/.test(kind)||/^\/(hawaii|ja|hi|hi\/beaches)$/.test(path)
      ||/beach|surf|snorkel|tide|jelly|turtle|seal|swim|wave|rip-|shark|\d-days?-on|first-time|na-pali|kalalau|haena|brown-water/.test(path);
    q.named=named();
    return q;
  }

  var Q=now0?null:about(),slot=null;
  function draw(){
    var t=Date.now(),al=(N.list||[]).filter(function(a){return a.to>t;}),h;
    clearTimeout(timer);
    if(now0){if(N.at&&t-N.at<=MAX)now0.innerHTML=alertsNow(al,t,N.at,true);}
    else{
      h=pageAlert(Q,al,t);
      if(h&&!slot){
        slot=document.createElement('div');slot.id='page-alert';slot.setAttribute('role','status');slot.setAttribute('data-nosnippet','');
        var under=title.nextElementSibling&&title.nextElementSibling.matches('.sub')?title.nextElementSibling:title;
        under.parentNode.insertBefore(slot,under.nextSibling);
      }
      if(slot&&slot.innerHTML!==h)slot.innerHTML=h;
      if(N.at&&t-N.at<=MAX)[].forEach.call(document.querySelectorAll('#island-summary .cn-alert'),function(x){x.parentNode.removeChild(x);});
    }
    var next=Math.min.apply(null,al.reduce(function(l,a){return l.concat(a.from-DAY,a.from,a.to);},[]).filter(function(x){return x>t;}).concat(t+36e5));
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
      if(l&&at&&Date.now()-at<=MAX&&at>=N.at){N.list=l;N.at=at;try{localStorage.setItem(KEY,JSON.stringify({at:at,list:l}));}catch(e){}}
      draw();
    });
  }
  try{var s0=JSON.parse(localStorage.getItem(KEY)||'null');if(s0&&Array.isArray(s0.list)&&s0.at<=Date.now()){N.list=s0.list.filter(function(a){return a&&a.ev&&Array.isArray(a.zones)&&typeof a.tx==='string'&&a.to>Date.now();});N.at=+s0.at||0;draw();}}catch(e){}
  getAlerts();
  setInterval(function(){if(!document.hidden)getAlerts();},EVERY);
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-N.at>EVERY)getAlerts();});
})();
