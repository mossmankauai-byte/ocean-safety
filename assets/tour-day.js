// Written by scripts/tour_day.mjs from index.html, the tour cards, scripts/tour_day.inc.js and tour_day_live.inc.js. Do not edit here.
(function(){
var window={},ACTIVE={},NWS={list:[],floods:[],ok:false},FORECAST=null,B=[],BEACH_NWS_ZONE={},SNAP={};
function nwsUn(){return NWS.ok?'':'x';}
function tdAlerts(j){
var fresh=j&&Array.isArray(j.features)&&!(Date.now()-Date.parse(j.at)>27e5),d=fresh?j:j&&j.last||j,l=nwsRead(d),f=nwsFloods(d),left=function(a){return a.to>Date.now();};
NWS={list:(l||[]).filter(left),floods:(f||[]).filter(left),ok:!!(fresh&&l&&f)};
}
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
NWS_FLOOD['Flash Flood Watch']=NWS_FLOOD['Flood Watch'];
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
const FEED_CAL = {
surf: { factor: 1.12 },
swellDir: { model: 'best_match', field: 'wave_direction', exposureFloor: 0.30 },
wind: { addMph: 4.0 },
brown: {
usgsEnabled: true,
rain72_mm: 10,
Q: { 'North Shore': { sites: ['16103000','16108000'], site: '16103000', cfs: 1000 }, 'East Side': { site: '16060000', cfs: 800 } }
}
};
const SURF_UNAVAILABLE = 99;
const EXPOSURE_FLOOR = FEED_CAL.swellDir.exposureFloor;
const BEND={shores:{'West Side':true,'Leeward':true},peak:.6,T0:9,T1:12,offFull:120,offNone:160,swLo:285,swHi:45,faceLo:210,faceHi:300};
const REEF={base:.4,max:1,T0:8,T1:14,swLo:140,swHi:235,faceLo:135,faceHi:225};
const NWS_MAX_AGE=45*60*1000, NWS_EVERY=5*60*1000, NWS_AHEAD=24*60*60*1000, NWS_KEY='os_nws_v1';
function hCal(h){return Math.max(h,h*FEED_CAL.surf.factor)}
function proj(dir,b,T){const a=(dir-b.facing+360)%360,n=a>180?a-360:a;return Math.max(swellFloor(dir,T,b),Math.cos(n*Math.PI/180))*(b.reef?.4:1)}
function swellFloor(dir,T,b){
if(!BEND.shores[b.r]||b.reef||b.morph==='lagoon'||b.facing<BEND.faceLo||b.facing>BEND.faceHi)return EXPOSURE_FLOOR;
if(!Number.isFinite(T)||(dir<BEND.swLo&&dir>BEND.swHi))return EXPOSURE_FLOOR;
const n=Math.abs((dir-b.facing+540)%360-180),u=x=>Math.max(0,Math.min(1,x));
return EXPOSURE_FLOOR+(BEND.peak-EXPOSURE_FLOOR)*u((T-BEND.T0)/(BEND.T1-BEND.T0))*u((BEND.offNone-n)/(BEND.offNone-BEND.offFull));
}
function reefFactor(dir,T,cosOn,b){
if(!b.reef)return 1;
if(!(cosOn>0)||!Number.isFinite(T)||dir<REEF.swLo||dir>REEF.swHi||b.facing<REEF.faceLo||b.facing>REEF.faceHi)return REEF.base;
const r=Math.max(0,Math.min(1,(T-REEF.T0)/(REEF.T1-REEF.T0)));
return REEF.base+r*(REEF.max-REEF.base);
}
function eff(surf,sd,b,pt){
let v=surf*proj(sd,b,pt?pt.period:null);
if(pt){
if(Number.isFinite(pt.sw_h)&&Number.isFinite(pt.sw_d)){
const a=(pt.sw_d-b.facing+360)%360,n=a>180?a-360:a,cosS=Math.cos(n*Math.PI/180);
v=Math.max(v,hCal(pt.sw_h)*Math.max(swellFloor(pt.sw_d,pt.sw_t,b),cosS)*reefFactor(pt.sw_d,pt.sw_t,cosS,b));
}
if(Number.isFinite(pt.ww_h)&&Number.isFinite(pt.ww_d))
v=Math.max(v,hCal(pt.ww_h)*proj(pt.ww_d,b));
}
return v;
}
function effShore(D,b){
const base=eff(D.surf,D.swell_dir,b,D);
const sh=D.shores&&D.shores[b.swell_side||b.r];
const v=(sh&&Number.isFinite(sh.surf))?Math.max(base,eff(sh.surf,sh.swell_dir,b,sh)):base;
return b.swell_facing==null?v:[].concat(b.swell_facing).reduce((m,f)=>Math.max(m,effShore(D,Object.assign({},b,{facing:f,swell_facing:null}))),v);
}
function shoreDay(smd,date){
let out=null;
for(const [rg,m] of Object.entries(smd||{})){
const i=(m&&Array.isArray(m.time))?m.time.indexOf(date):-1;
const v=k=>(i>=0&&m[k]&&Number.isFinite(m[k][i]))?m[k][i]:null;
const h=v('wave_height_max'), dir=v('wave_direction_dominant');
if(h===null||dir===null) continue;
(out=out||{})[rg]={
surf:+hCal(h).toFixed(1), swell_dir:Math.round(dir), period:Math.round(v('wave_period_max')??0),
sw_h:v('swell_wave_height_max'), sw_t:v('swell_wave_period_max'), sw_d:v('swell_wave_direction_dominant'),
ww_h:v('wind_wave_height_max'), ww_t:v('wind_wave_period_max'), ww_d:v('wind_wave_direction_dominant')
};
}
return out;
}
function streamQOver(region){
if(!FEED_CAL.brown.usgsEnabled) return false;
const cfg = FEED_CAL.brown.Q[region]; if(!cfg) return false;
const q = window._streamQ; if(!q) return false;
const key = region === 'North Shore' ? 'north' : region === 'East Side' ? 'east' : null;
if(!key) return false;
const v = q[key];
return Number.isFinite(v) && v >= cfg.cfs;
}
function hstNow(t){
const h = new Date((t == null ? Date.now() : +t) - 36e6);
return new Date(h.getUTCFullYear(), h.getUTCMonth(), h.getUTCDate(), h.getUTCHours(), h.getUTCMinutes(), h.getUTCSeconds());
}
function nwsWhen(t,end){
const o={timeZone:'Pacific/Honolulu'}, d=new Date(t%864e5===36e6?t+(end?-6e4:6e4):t);
return d.toLocaleDateString('en-US',{...o,weekday:'short',month:'short',day:'numeric'}).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US',{...o,hour:'numeric',minute:'2-digit'}).replace(':00','').replace(/\s/g,' ');
}
function _floodP(x){
const km=(x.length_mi||0)*1.609/(x.shape==='one way'?1:2);
return {isl:(window.ACTIVE&&ACTIVE.slug)||'kauai',lat:x.lat,lon:x.lon,km:Math.min(12,Math.max(3,km)),wet:!!x.stream};
}
function nwsBig(t0,t1){
const q={isl:(window.ACTIVE&&ACTIVE.slug)||'kauai'}, t=t0==null?Date.now():t0;
return nwsFind((NWS.list||[]).filter(a=>NWS_WORDS[a.ev]),q,t,t1)||nwsWatch(NWS.list,q,t,t1);
}
function _nwsDay(i){
const f=(typeof FORECAST!=='undefined'&&FORECAST)?FORECAST[i]:null, now=Date.now();
const d=(f&&f.date)||new Date(now-36e6+i*864e5).toISOString().slice(0,10), a=Date.parse(d+'T06:00:00-10:00'), z=Date.parse(d+'T19:00:00-10:00');
return i?[a,z]:[now,Math.max(now,z)];
}
function nwsAhead(b,a){
const q=_nwsB(b), t=Date.now(), w=nwsWatch(NWS.list,q,t);
if(a&&NWS_WORDS[a.ev]) return w&&w.ev==='Hurricane Watch'&&/^Tropical/.test(a.ev)?w:null;
return w||(a&&nwsNext(NWS.list,a,q)?null:nwsSoon(NWS.list,q,t,t+NWS_AHEAD));
}
function pcHnow(){
try{ const p=new Intl.DateTimeFormat('en-US',{timeZone:'Pacific/Honolulu',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(new Date());
const h=+p.find(x=>x.type==='hour').value, m=+p.find(x=>x.type==='minute').value; return h+m/60; }
catch(e){ const d=new Date(); return d.getHours()+d.getMinutes()/60; }
}
function _tourRuns(t, c){
const r = t && t.runs, day = (c && c.day_idx) || 0;
if(!r) return null;
const [from, to] = r.months || [], date = new Date(Date.now() - 36e6 + day * 864e5).toISOString().slice(0, 10), md = date.slice(5);
const on = list => (list || []).some(d => d === md || d === date);
if(from && (from <= to ? md < from || md > to : md < from && md > to)) return { level:'no', reason:r.say };
if(on(r.off) || (r.days && !r.days.includes(_tourDay(c)) && !on(r.also)) || day < (r.ahead || 0)) return { level:'maybe', badge:'Another day', reason:r.say };
return !day && pcHnow() >= r.leaves ? { level:'maybe', badge:'Another day', reason:'Too late for today. Book another day' } : null;
}
function _tourSurf(c){
const a=c&&c.nws, n=a?(!c.day_idx&&a.from>Date.now()?a:null):c&&c.nws_soon;
return n?nwsStarts(n):a?a.ev+(a.all?' in effect':' on some shores'):'';
}
function _tourFlood(t, day){
const d=_nwsDay(day), at=t.stream?{lat:t.stream[0], lon:t.stream[1], stream:1}:t.lat?t:null;
const here=at&&nwsFloodFor(at, d[0], d[1]), any=at||t.category==='water'?null:nwsFloodArea(null, d[0], d[1]);
const a=here||(any&&nwsFloodRank(any)>1?any:null);
return a?{ no:!!(t.stream&&here&&nwsFloodRank(here)>1), say:!day&&a.from>Date.now()?nwsStarts(a):a.ev+' in effect' }:null;
}
function _tourSea(t, c){
const f = FORECAST && FORECAST[(c && c.day_idx) || 0], b = t.beach_id && B.find(x => x.id === t.beach_id), sides = (t.sea || []).filter(s => s[2]);
if(!f || !f.shores || c.surf_unknown || !(b || sides.length)) return null;
if(b) return effShore({surf:c.es, swell_dir:f.swell_dir, period:f.period, shores:f.shores}, b);
const es = sides.map(([, facing, side, share]) => { const s = f.shores[side]; return s ? share ? s.surf * share : eff(s.surf, s.swell_dir, {facing, r:side}, s) : NaN; });
return es.every(Number.isFinite) ? Math.max(...es) : null;
}
function _tourAt(t, c){
if(!t || t.category !== 'water' || !(t.sea || t.beach_id)) return c;
const d = _nwsDay((c && c.day_idx) || 0), l = _seaShores(t), on = l.map(b => nwsFor(b, d[0], d[1])), es = _tourSea(t, c);
const a = on.reduce((x, y) => y && (!x || nwsRank(y) > nwsRank(x)) ? y : x, null);
const n = c.day_idx ? null : l.map(b => nwsAhead(b)).filter(Boolean).sort((x, y) => x.from - y.from)[0] || null;
return { ...c, es: es === null ? c.es : es, own: es !== null, nws: a && { ...a, all: on.every(Boolean) }, nws_soon: n };
}
function _tourCall(t, c){
const day=(c&&c.day_idx)||0, h=nwsHalt(day), w=day||h?null:nwsBig(), m = _matchTour(t, c);
if(h) return { level:'no', reason:h.ev+' in effect' };
if(w && m.level === 'yes') return { level:'maybe', reason:nwsStarts(w)+'. Ask the operator before you book' };
const f=m.level === 'no' ? null : _tourFlood(t, day);
if(f && f.no) return { level:'no', reason:f.say };
if(f && m.level === 'yes') return { level:'maybe', reason:f.say+'. Ask the operator before you book' };
if(!t || t.category !== 'water' || m.level !== 'yes') return m;
const s=_tourSurf(c);
if(s) return { level:'maybe', reason:s+'. Ask the operator before you book' };
return nwsUn() ? { level:'maybe', reason:'Surf advisories are not checked yet. Ask the operator before you book' } : m;
}
function _matchTour(t, c){
const out = _tourRuns(t, c), hit = ((t && t.rules) || []).find(r => r.if(c));
if(out && (out.level === 'no' || !hit || hit.level !== 'no')) return out;
if(hit) return { level: hit.level, reason: hit.reason };
return (t && t.default) ? t.default : { level:'yes', reason:'Conditions look fine' };
}
function matchTour(t, c){
const at = _tourAt(t, c), m = _tourCall(t, at);
return at.own && !at.nws && !m.badge && !nwsHalt(at.day_idx || 0) ? { ...m, es: at.es } : m;
}
function nwsFloodArea(region,t0,t1){
const t=t0==null?Date.now():t0, all=nwsFlood(NWS.floods,{isl:(window.ACTIVE&&ACTIVE.slug)||'kauai',wet:1},t,t1); let hit=null;
if(!all||!region) return all;
B.filter(b=>b.r===region).concat(_inSide(ACTS,region),_sideTrails(region)).forEach(x=>{
const a=nwsFlood(NWS.floods,{..._floodP(x),wet:1},t,t1); if(a&&(!hit||nwsFloodRank(a)>nwsFloodRank(hit))) hit=a;
});
return hit;
}
function nwsHalt(i){ const d=i?_nwsDay(i):[], a=nwsBig(d[0],d[1]); return a&&(i||nwsRank(a)>0)?a:null; }
function nwsStarts(n){ return nwsRank(n)<0 ? n.ev+' in effect' : `${n.ev} starts ${nwsWhen(n.from)}`; }
function _nwsB(b){ return {zone:b.zone||BEACH_NWS_ZONE[b.id],facing:b.facing,isl:(window.ACTIVE&&ACTIVE.slug)||'kauai'}; }
function nwsFor(b,t0,t1){ return nwsFind(NWS.list,_nwsB(b),t0==null?Date.now():t0,t1); }
function nwsFloodFor(x,t0,t1){ return nwsFlood(NWS.floods,_floodP(x),t0==null?Date.now():t0,t1); }
function _seaShores(x){ return (x.sea||[]).map(s=>({id:x.id,zone:s[0],facing:s[1]})).concat(B.filter(b=>b.id===x.beach_id)); }
function _tourHour(c){ return c && c.day_idx ? 11 : Math.floor(pcHnow()); }
function _tourDay(c){ return ['sun','mon','tue','wed','thu','fri','sat'][new Date(Date.now() - 36e6 + ((c && c.day_idx) || 0) * 864e5).getUTCDay()]; }
const RULES = {
windAbove:   max => c => c.wind > max,
bigSurf:     ft  => c => c.es > ft,
rainActive:  mm  => c => (c.precip || 0) > mm,
rainLikely:  pct => c => (c.precip_chance || 0) > pct,
cloudAbove:  pct => c => c.cloud > pct,
brown:       ()  => c => !!c.brown,
hourBetween: (a,b) => c => { const h = _tourHour(c); return h >= a && h < b; },
hourBelow:   h   => c => _tourHour(c) < h,
hourFrom:    h   => c => _tourHour(c) >= h
};
function tdForecast(_px){
const wd=_px.w.daily,sd=_px.s&&_px.s.daily,dayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],_k0=wd.time.indexOf(_px.w.current.time.slice(0,10));
return wd.time.slice(_k0, _k0 + 7).map((dateStr, j) => {
const i = _k0 + j;
const mi = (sd && Array.isArray(sd.time)) ? sd.time.indexOf(dateStr) : j;
const d = new Date(dateStr + 'T12:00:00');
const today = hstNow(); today.setHours(0,0,0,0);
const dayDate = new Date(dateStr + 'T00:00:00');
const isToday = dayDate.getTime() === today.getTime();
const surfRaw = (sd && sd.wave_height_max) ? sd.wave_height_max[mi] : null;
const surfDayValid = Number.isFinite(surfRaw);
const surf = surfDayValid ? +Math.max(surfRaw, surfRaw*FEED_CAL.surf.factor).toFixed(1) : SURF_UNAVAILABLE;
const precip = wd.precipitation_sum ? wd.precipitation_sum[i] || 0 : 0;
return {
date: dateStr,
label: isToday ? 'Today' : (j === 1 ? 'Tmrw' : dayNames[d.getDay()]),
dayName: dayNames[d.getDay()],
shortDate: `${d.getMonth()+1}/${d.getDate()}`,
tempMax: Math.round(wd.temperature_2m_max ? wd.temperature_2m_max[i] : 80),
tempMin: Math.round(wd.temperature_2m_min ? wd.temperature_2m_min[i] : 70),
es: surf,
surf_unknown: !surfDayValid,
swell_dir: sd && sd.wave_direction_dominant ? Math.round(sd.wave_direction_dominant[mi] || SNAP.swell_dir) : SNAP.swell_dir,
period: sd && sd.wave_period_max ? Math.round(sd.wave_period_max[mi] || SNAP.period) : SNAP.period,
shores: shoreDay(_px.smd, dateStr),
wind: Math.round(wd.wind_speed_10m_max ? wd.wind_speed_10m_max[i] + FEED_CAL.wind.addMph : SNAP.wind),
cloud: Math.round(wd.cloud_cover_mean ? wd.cloud_cover_mean[i] : SNAP.cloud),
precip: precip,
precip_chance: wd.precipitation_probability_max ? (wd.precipitation_probability_max[i] ?? 0) : 0,
uv: Math.round(wd.uv_index_max ? wd.uv_index_max[i] : SNAP.uv),
weatherCode: wd.weather_code ? wd.weather_code[i] : 0,
brown: precip >= 20 || (isToday && (streamQOver('North Shore') || streamQOver('East Side')))
};
});
}
var POINTS={"kauai":"k=live&island=kauai","maui":"k=live&island=maui","oahu":"k=live&island=oahu","hawaii":"k=live&island=hawaii","hilo":"k=live&island=hawaii&lat=19.72&lon=-155.05"};
var PAGES={"/kauai/tours/na-pali-boat-conditions-today":{"isl":"kauai","kind":"boat","what":"a Nā Pali Coast boat trip","rows":[{"name":"Nā Pali Coast from the west side","short":"the Nā Pali Coast","head":"Nā Pali","at":"kauai","tour":{"id":"951413","category":"water","title":"Nā Pali Coast Snorkel Tour with Lunch","place":"Meets at Kīkīaola Small Boat Harbor · Kekaha","lat":21.9594,"lon":-159.6919,"runs":{"leaves":9.75},"sea":[["HIZ003",270,"West Side",1],["HIZ029",325,"North Shore"]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[7],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. Expect chop, and less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}},"what":"a Nā Pali Coast boat trip"},{"name":"Sunset sail from Nāwiliwili, east and south side","short":"the sunset sail","head":"Sunset sail","at":"kauai","tour":{"id":"507192","category":"water","title":"Catamaran Sunset Cruise","place":"Departs Nāwiliwili Small Boat Harbor · Līhuʻe","lat":21.9504,"lon":-159.358,"runs":{"leaves":16},"sea":[["HIZ030",110,"East Side",1],["HIZ031",170,"South Shore",1]],"rules":[["bigSurf",[6],"no","Big surf in the forecast. The sunset sail may be canceled"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. The deck may be cold and bumpy"],["rainActive",[8],"maybe","Heavy rain in the forecast. You will get wet"],["cloudAbove",[80],"maybe","Cloudy in the forecast. The sunset may be hidden"]],"default":{"level":"yes","reason":"No big surf or strong wind in the forecast"}}}],"points":{"kauai":"Līhuʻe"},"focus":1},"/maui/tours/maui-boat-conditions-today":{"isl":"maui","kind":"boat","what":"boat trips on Maui","rows":[{"name":"Molokini from Māʻalaea","short":"Molokini","head":"Molokini","at":"maui","tour":{"id":"163839","category":"water","title":"Molokini Snorkel and Performance Sail with Lunch","place":"Sail Maui, slip 72 · Māʻalaea Harbor","lat":20.7909,"lon":-156.51228,"runs":{"leaves":7},"sea":[["HIZ046",190],["HIZ049",240,"South Maui",1]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[7],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. Expect chop, and less to see under water"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}},{"name":"Lānaʻi by raft from Lahaina","short":"Lānaʻi","head":"Lānaʻi","at":"maui","tour":{"id":"417325","category":"water","title":"Lānaʻi Snorkel and Dolphin Raft Tour","place":"Check in at Dive Maui, 1223 Front Street · Lahaina","lat":20.88427,"lon":-156.6852,"runs":{"leaves":9},"sea":[["HIZ018",240,"West Maui",1],["HIZ044",190]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[6],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[25],"maybe","Windy in the forecast. Expect chop, and less to see under water"],["rainActive",[2],"maybe","Rain in the forecast. The raft is open, so you will get wet"]],"default":{"level":"yes","reason":"No big surf, strong wind or more than light rain in the forecast"}}},{"name":"Sunset sail off Kāʻanapali","short":"the Kāʻanapali sunset sail","head":"Sunset sail","at":"maui","tour":{"id":"21992","category":"water","title":"Kāʻanapali Sunset Dinner Sail","place":"Beach kiosk at the Outrigger · Kāʻanapali","lat":20.92398,"lon":-156.6949,"runs":{"leaves":15},"sea":[["HIZ018",280,"West Maui",1]],"rules":[["bigSurf",[6],"no","Big surf in the forecast. The sunset sail may be canceled"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. The deck may be cold and bumpy"],["rainActive",[8],"maybe","Heavy rain in the forecast. You will get wet"],["cloudAbove",[80],"maybe","Cloudy in the forecast. The sunset may be hidden"]],"default":{"level":"yes","reason":"No big surf or strong wind in the forecast"}}},{"name":"Kayak at Mākena, South Maui","short":"kayaks at Mākena","head":"Kayak","at":"maui","tour":{"id":"194552","category":"water","title":"Turtle Town Kayak and Snorkel Tour","place":"On the beach at Mākena Landing · South Maui","lat":20.65383,"lon":-156.44101,"runs":{"leaves":10.5},"sea":[["HIZ049",240,"South Maui"]],"rules":[["bigSurf",[4],"no","Too much surf in the forecast to launch a kayak from the beach"],["brown",[],"maybe","Brown water in the forecast. There may be little to see under water"],["windAbove",[20],"maybe","Windy in the forecast. The paddle back will be harder"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}}],"points":{"maui":"Kahului"},"more":[{"tour":{"id":"978873","category":"water","title":"Snorkel and Sunset Sail with Barbecue","place":"Leaves from Lahaina or Māʻalaea, by the option you book","runs":{"leaves":15},"sea":[["HIZ018",240,"West Maui"],["HIZ046",230,"South Maui"]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[6],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. Expect chop, and less to see under water"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"],["cloudAbove",[80],"maybe","Cloudy in the forecast. The sunset may be hidden"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}}]},"/oahu/tours/oahu-boat-conditions-today":{"isl":"oahu","kind":"boat","what":"boat trips on Oʻahu","rows":[{"name":"Sunset sail off Waikīkī","short":"the Waikīkī sunset sail","head":"Waikīkī","at":"oahu","tour":{"id":"11476","category":"water","title":"Waikīkī Sunset Catamaran Cocktail Cruise","place":"Honu Lani, slip F28 · Kewalo Basin Harbor","lat":21.29405,"lon":-157.85687,"runs":{"days":["sat","sun","mon","tue","wed","thu"],"leaves":16.5,"off":["12-25","01-01"],"say":"It does not sail on Friday, Christmas Day or New Year's Day. Pick another day"},"sea":[["HIZ033",195,"Honolulu",0.7]],"rules":[["bigSurf",[6],"no","Big surf in the forecast. The sunset sail may be canceled"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. The deck may be cold and bumpy"],["rainActive",[8],"maybe","Heavy rain in the forecast. You will get wet"],["cloudAbove",[80],"maybe","Cloudy in the forecast. The sunset may be hidden"]],"default":{"level":"yes","reason":"No big surf or strong wind in the forecast"}}},{"name":"Snorkel cruise from Ko Olina","short":"Ko Olina","head":"Ko Olina","at":"oahu","tour":{"id":"652208","category":"water","title":"Ko Olina Snorkel Cruise and Dolphin Watch","place":"Ocean Joy Cruises, 92-100 Waipahe Place · Ko Olina Marina","lat":21.32674,"lon":-158.12074,"runs":{"leaves":7.5},"sea":[["HIZ006",245,"Leeward",1]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[5],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[24],"maybe","Windy in the forecast. Expect chop, and less to see under water"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}},{"name":"Kāneʻohe Bay catamaran","short":"Kāneʻohe Bay","head":"Kāneʻohe","at":"oahu","tour":{"id":"1323789","category":"water","title":"Moliʻi Fishpond and Kāneʻohe Bay Catamaran","place":"Kualoa Ranch, 49-560 Kamehameha Highway · Kāneʻohe","lat":21.5205,"lon":-157.83735,"runs":{"leaves":14,"days":["mon","tue","wed","thu","fri","sat"],"say":"Not on Sunday or on a federal holiday. Pick another day","off":["12-25","01-01","2027-01-18","2027-02-15","2027-05-31","2027-06-18","2027-06-19","2027-07-05","2027-09-06","2027-10-11","2027-11-11","2027-11-25","2027-12-24"]},"sea":[["HIZ035",60,"Windward",0.65]],"rules":[["bigSurf",[5],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[25],"maybe","Windy in the forecast. Expect a bumpy ride"],["rainActive",[8],"maybe","Heavy rain in the forecast. You will get wet"]],"default":{"level":"yes","reason":"No big surf or strong wind in the forecast"}}},{"name":"Haleʻiwa and the North Shore","short":"the North Shore","head":"Haleʻiwa","at":"oahu","tour":{"id":"399303","category":"water","title":"North Shore Snorkel Tour from Haleʻiwa","place":"Ocean Outfitters, slip 19 · Haleʻiwa Harbor","lat":21.59267,"lon":-158.10533,"runs":{"leaves":14,"months":["05-01","10-31"],"say":"It runs from May 1 to October 31"},"sea":[["HIZ007",320,"North Shore",1]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[4],"no","Big surf in the forecast. A boat may change its route or cancel"],["windAbove",[22],"maybe","Windy in the forecast. Expect chop, and less to see under water"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}}],"points":{"oahu":"Honolulu"}},"/big-island/tours/kona-boat-conditions-today":{"isl":"hawaii","kind":"boat","what":"boat trips off Kona","rows":[{"name":"Snorkel cruise to Kealakekua Bay","short":"the Kealakekua snorkel cruise","head":"Snorkel","at":"hawaii","tour":{"id":"176787","category":"water","title":"Morning Snorkel Cruise to the Captain Cook Monument","place":"Sea Paradise, 78-7130 Kaleiopapa Street · Keauhou Bay","lat":19.56136,"lon":-155.96204,"runs":{"leaves":8},"sea":[["HIZ023",260,"Kona",1]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[7],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. Expect chop, and less to see under water"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}},{"name":"Night trip to the manta rays","short":"the manta ray trip","head":"Manta rays","at":"hawaii","tour":{"id":"76846","category":"water","title":"Kona Night Manta Ray Adventure","place":"Hang Loose Boat Tours · Honokōhau Harbor boat ramp","lat":19.66966,"lon":-156.02272,"runs":{"leaves":21},"sea":[["HIZ023",260,"Kona",1]],"rules":[["bigSurf",[6],"no","Big surf in the forecast. Night trips may be canceled"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. Expect a bumpy ride"],["brown",[],"maybe","Brown water in the forecast. There may be little to see under water"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}},{"name":"Sunset sail","short":"the sunset sail","head":"Sunset sail","at":"hawaii","tour":{"id":"395286","category":"water","title":"Kona Sunset Catamaran Sail with Cocktails","place":"Hawaii Nautical, slip 38 · Honokōhau Harbor","lat":19.66873,"lon":-156.02666,"runs":{"leaves":16.5},"sea":[["HIZ023",260,"Kona",1]],"rules":[["bigSurf",[6],"no","Big surf in the forecast. The sunset sail may be canceled"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. The deck may be cold and bumpy"],["rainActive",[8],"maybe","Heavy rain in the forecast. You will get wet"],["cloudAbove",[80],"maybe","Cloudy in the forecast. The sunset may be hidden"]],"default":{"level":"yes","reason":"No big surf or strong wind in the forecast"}}},{"name":"Whale watch","short":"the whale watch","head":"Whales","at":"hawaii","tour":{"id":"76840","category":"water","title":"Kona Whale Watching Cruise","place":"Hang Loose Boat Tours · Honokōhau Harbor pavilion","lat":19.66985,"lon":-156.02245,"runs":{"leaves":12.5,"months":["12-01","04-15"],"say":"It runs from December to mid April"},"sea":[["HIZ023",260,"Kona",1]],"rules":[["bigSurf",[7],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[24],"maybe","Windy in the forecast. Whales are harder to spot in whitecaps"],["rainActive",[8],"maybe","Heavy rain in the forecast. You will get wet"]],"default":{"level":"yes","reason":"No big surf or strong wind in the forecast"}}}],"points":{"hawaii":"Kailua-Kona"},"more":[{"tour":{"id":"148256","category":"water","title":"Kona Snorkel Cruise with Barbecue","place":"Body Glove · Kailua Pier","lat":19.63917,"lon":-155.99696,"runs":{"leaves":7.5},"sea":[["HIZ023",260,"Kona",1]],"rules":[["brown",[],"no","Brown water in the forecast. A boat may change its stop or cancel"],["bigSurf",[7],"no","Big surf in the forecast. A boat may change its route or cancel"],["bigSurf",[4],"maybe","Some swell in the forecast. Expect a bumpy ride"],["windAbove",[22],"maybe","Windy in the forecast. Expect chop, and less to see under water"],["rainActive",[8],"maybe","Heavy rain in the forecast. There may be less to see under water"]],"default":{"level":"yes","reason":"No big surf, strong wind or brown water in the forecast"}}}]},"/kauai/tours/kauai-helicopter-weather-today":{"isl":"kauai","kind":"air","what":"a helicopter flight from Līhuʻe","rows":[{"name":"From Līhuʻe","short":"flights from Līhuʻe","head":"From Līhuʻe","at":"kauai","tour":{"id":"408685","category":"air","title":"Waterfall Safari Helicopter Tour","place":"Check in at 3225 Akahi Street · Līhuʻe","lat":21.98054,"lon":-159.36691,"runs":{"leaves":15.9},"rules":[["windAbove",[28],"no","Strong wind in the forecast. Flights may be canceled"],["rainActive",[8],"no","Heavy rain in the forecast. Flights may be canceled"],["rainActive",[2],"maybe","Rain in the forecast. A flight may have to wait for clear air"],["cloudAbove",[60],"maybe","Cloudy in the forecast. The views inland may be hidden"],["windAbove",[22],"maybe","Windy in the forecast. Expect a bumpy flight"]],"default":{"level":"yes","reason":"No strong wind, heavy cloud or more than light rain in the forecast"}}}],"points":{"kauai":"Līhuʻe"}},"/maui/tours/maui-helicopter-weather-today":{"isl":"maui","kind":"air","what":"a helicopter flight from Kahului","rows":[{"name":"From Kahului","short":"flights from Kahului","head":"From Kahului","at":"maui","tour":{"id":"","category":"air","title":"","place":"","lat":20.899,"lon":-156.43,"rules":[["windAbove",[28],"no","Strong wind in the forecast. Flights may be canceled"],["rainActive",[8],"no","Heavy rain in the forecast. Flights may be canceled"],["rainActive",[2],"maybe","Rain in the forecast. A flight may have to wait for clear air"],["cloudAbove",[60],"maybe","Cloudy in the forecast. The views inland may be hidden"],["windAbove",[22],"maybe","Windy in the forecast. Expect a bumpy flight"]],"default":{"level":"yes","reason":"No strong wind, heavy cloud or more than light rain in the forecast"}}}],"points":{"maui":"Kahului"}},"/oahu/tours/oahu-helicopter-weather-today":{"isl":"oahu","kind":"air","what":"a helicopter flight from Honolulu","rows":[{"name":"From Honolulu","short":"flights from Honolulu","head":"From Honolulu","at":"oahu","tour":{"id":"163488","category":"air","title":"Oʻahu Helicopter Tour, Doors Off or On","place":"Rainbow Helicopters, 155 Kapalulu Place · Honolulu","lat":21.32051,"lon":-157.91005,"runs":{"leaves":16},"rules":[["windAbove",[28],"no","Strong wind in the forecast. Flights may be canceled"],["rainActive",[8],"no","Heavy rain in the forecast. Flights may be canceled"],["rainActive",[2],"maybe","Rain in the forecast. A flight may have to wait for clear air"],["cloudAbove",[60],"maybe","Cloudy in the forecast. The views inland may be hidden"],["windAbove",[22],"maybe","Windy in the forecast. Expect a bumpy flight"]],"default":{"level":"yes","reason":"No strong wind, heavy cloud or more than light rain in the forecast"}}}],"points":{"oahu":"Honolulu"}},"/big-island/tours/big-island-helicopter-weather-today":{"isl":"hawaii","kind":"air","what":"a helicopter flight from Hilo or Kona","rows":[{"name":"From Hilo","short":"flights from Hilo","head":"From Hilo","at":"hilo","tour":{"id":"408687","category":"air","title":"Volcanic Safari Helicopter Flight from Hilo","place":"Safari Helicopters, 2220 Kekūanāoʻa Street · Hilo","lat":19.71495,"lon":-155.04353,"runs":{"leaves":14.75},"rules":[["windAbove",[28],"no","Strong wind in the forecast. Flights may be canceled"],["rainActive",[8],"no","Heavy rain in the forecast. Flights may be canceled"],["rainActive",[2],"maybe","Rain in the forecast. A flight may have to wait for clear air"],["cloudAbove",[60],"maybe","Cloudy in the forecast. The views inland may be hidden"],["windAbove",[22],"maybe","Windy in the forecast. Expect a bumpy flight"]],"default":{"level":"yes","reason":"No strong wind, heavy cloud or more than light rain in the forecast"}}},{"name":"From the Kona side","short":"flights from the Kona side","head":"From Kona","at":"hawaii","tour":{"id":"","category":"air","title":"","place":"","lat":19.739,"lon":-156.046,"rules":[["windAbove",[28],"no","Strong wind in the forecast. Flights may be canceled"],["rainActive",[8],"no","Heavy rain in the forecast. Flights may be canceled"],["rainActive",[2],"maybe","Rain in the forecast. A flight may have to wait for clear air"],["cloudAbove",[60],"maybe","Cloudy in the forecast. The views inland may be hidden"],["windAbove",[22],"maybe","Windy in the forecast. Expect a bumpy flight"]],"default":{"level":"yes","reason":"No strong wind, heavy cloud or more than light rain in the forecast"}}}],"points":{"hilo":"Hilo","hawaii":"Kailua-Kona"}}};
var BADGE={yes:['Good','td-y'],maybe:['Mixed','td-m'],no:['Rough','td-n']},NO_FLY='Poor';
function tdEsc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
function tdDay(date,o){return new Date(date+'T12:00:00Z').toLocaleDateString('en-US',Object.assign({timeZone:'UTC'},o));}
function tdIn(mm){return mm<.25?'none':mm<2.54?'under 0.1 in':(mm/25.4).toFixed(1)+' in';}
function tdList(l){return l.length<3?l.join(' and '):l.slice(0,-1).join(', ')+' and '+l[l.length-1];}
function tdCap(s){return s.charAt(0).toUpperCase()+s.slice(1);}
function tdLoad(px){
FORECAST=null;window._streamQ=px&&px.q||null;
var w=px&&px.w,d=w&&w.daily;
if(!d||!Array.isArray(d.time)||!w.current||typeof w.current.time!=='string')return false;
var k=d.time.indexOf(new Date(Date.now()-36e6).toISOString().slice(0,10)),full=['wind_speed_10m_max','precipitation_sum','cloud_cover_mean'].every(function(n){
return k>=0&&Array.isArray(d[n])&&d[n].slice(k,k+7).length===7&&d[n].slice(k,k+7).every(Number.isFinite);});
if(!full||w.current.time.slice(0,10)!==d.time[k])return false;
FORECAST=tdForecast(px);
return FORECAST.length===7;
}
function tdCall(t,i,runs){
var f=FORECAST[i],c={es:f.es,surf_unknown:!!f.surf_unknown,nws:null,nws_soon:null,wind:f.wind,brown:f.brown,cloud:f.cloud,precip:f.precip,precip_chance:f.precip_chance,uv:f.uv,day_idx:i};
var own=t.category==='water'?_tourSea(t,c):0;
if(own===null)return {level:'maybe',reason:'The sea could not be read for this day. Ask the company',blind:1};
return matchTour(runs?t:Object.assign({},t,{runs:null}),c);
}
function tdBadge(m,air){var b=BADGE[m.level];return '<b class="td-b '+b[1]+'">'+(m.level==='no'&&air?NO_FLY:b[0])+'</b>';}
function tdSea(m){return m.es==null?'':m.es.toFixed(1)+' ft';}
function tdSum(rows,calls,air){
var by={yes:[],maybe:[],no:[]},say={yes:'good',maybe:'mixed',no:air?'poor':'rough'},out=[];
rows.forEach(function(r,i){by[calls[i].level].push(r.short);});
['yes','maybe','no'].forEach(function(k){if(by[k].length)out.push([say[k],by[k],k]);});
return out;
}
var SIGN={yes:'<circle cx="12" cy="12" r="10"/><path d="m8.5 12.5 2.5 2.5 5-6"/>',maybe:'<path d="M12 3 2 21h20Z"/><path d="M12 10v5M12 18v.01"/>',no:'<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>'};
function tdSign(k){return '<svg class="td-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+SIGN[k]+'</svg>';}
function tdWord(m,air){return m.level==='no'&&air?NO_FLY:BADGE[m.level][0];}
var CAUSE={bigSurf:'Waves',windAbove:'Wind',rainActive:'Rain',rainLikely:'Rain',cloudAbove:'Cloud',brown:'Runoff'};
function tdCause(m,r){return m.level==='yes'?'':m.blind?'No data':/not checked/.test(m.reason)?'No check':(r.tour.why||{})[m.reason]||'Alert';}
function tdSky(mm,cloud){return mm>=.25?['cond-rain',mm<2.54?'Light rain':'Rain']:cloud>60?['cond-cloudy','Cloudy']:cloud>25?['cond-cloudy','Some cloud']:['cond-clear','Clear'];}
function tdBody(ft){return ft<=1.7?'About knee high or less':ft<=3.3?'About waist high':ft<=4.7?'About shoulder high':ft<=6.5?'About as tall as a person':ft<=8.7?'Taller than a person':ft<=12.5?'About twice as tall as a person':'More than twice as tall as a person';}
var TDINK='stroke="#3a2415" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"',TDWAVE='viewBox="6 20 116 87"><image href="/icons/drawn/cond-big-surf.webp" width="128" height="128"/></svg>';
var TDME='<path d="M-6-25L-6.5-1.5H-1.5L0-19L1.5-1.5H6.5L6-25Z" fill="#fdf2d6"/><path d="M-6.5-29H6.5L7-15.5H1L0-20L-1-15.5H-7Z" fill="#0b485b"/>'
+'<path d="M-6-41C-10-39-10.5-33-10-25.5L-7.2-25.5L-6-34ZM6-41C10-39 10.5-33 10-25.5L7.2-25.5L6-34Z" fill="#fdf2d6"/><path d="M-6-41.5C-3-43.5 3-43.5 6-41.5L6.5-28H-6.5Z" fill="#e2a332"/>'
+'<circle cy="-49" r="5" fill="#fdf2d6"/><path d="M-5-49.5C-5.5-57 5.5-57 5-49.5C2-52.5-2-52.5-5-49.5Z" fill="#3a2415"/>';
function tdTall(ft){
var s=84/Math.max(ft,7),h=ft*s,w=h*116/87,y=96;
return '<div class="td-k"><svg viewBox="0 0 190 104" role="img" aria-label="'+tdBody(ft)+'"><svg x="'+(66-w/2).toFixed(1)+'" y="'+(y-h).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+h.toFixed(1)+'" '+TDWAVE
+'<path d="M4 '+y+'H186" stroke="#3a2415" stroke-width="1.5" stroke-linecap="round"/><g transform="translate(158 '+y+') scale('+(s/10).toFixed(3)+')" '+TDINK+'>'
+TDME+'</g></svg><p><b>'+tdSea({es:ft})+' waves</b>'+tdBody(ft)+', at the highest of the day</p></div>';
}
function tdMeter(what,v,lim,unit,air){
if(!lim)return '';
var a=lim[0],b=lim[1],end=Math.max((b||a)*(b?1.5:1.7),v*1.06),pc=function(n){return +(100*n/end).toFixed(1);},u=unit==='%'?'%':' '+unit,cuts=[a,b].filter(Boolean);
var parts=[[0,cuts[0],'y']].concat(a?[[a,b||end,'m']]:[]).concat(b?[[b,end,'n']]:[]),bad=air?'poor':'rough';
return '<div class="td-g" role="img" aria-label="'+what+' '+v+u+'. '+(a?'Mixed over '+a+u+'. ':'')+(b?tdCap(bad)+' over '+b+u+'.':'')+'"><p><span>'+what+'</span><b>'+v+u+'</b></p><div class="td-z">'
+parts.map(function(z){return '<i class="td-z'+z[2]+'" style="width:'+pc(z[1]-z[0])+'%"></i>';}).join('')+'<u style="left:'+Math.min(pc(v),99)+'%"></u></div><div class="td-e">'
+parts.map(function(z){return '<span style="left:'+pc((z[0]+z[1])/2)+'%">'+{y:'Good',m:'Mixed',n:tdCap(bad)}[z[2]]+'</span>';}).join('')+cuts.map(function(c){return '<b style="left:'+pc(c)+'%">'+c+'</b>';}).join('')+'</div></div>';
}
function tdNext(l,F,d0,air){
var day=function(j){return tdDay(F[j].date,{weekday:'long',month:'long',day:'numeric'});},j,mix=-1;
for(j=d0;j<7;j++){if(l[j].level==='yes')return j===d0?'':'Next good day in this forecast: '+day(j)+'.';if(mix<0&&l[j].level==='maybe')mix=j;}
return 'No good day in this forecast yet. '+(mix<0?'Every day in it is '+(air?'poor':'rough')+'.':mix===d0?'':'The first mixed day is '+day(mix)+'.');
}
function tdWeek(r,l,F,d0,top,air,named,told){
return '<div class="td-q">'+(named?'<h3>'+tdEsc(r.name)+'</h3>'+(l[d0].level==='yes'||told?'':'<p class="td-s">'+(/Alert|No data|No check/.test(tdCause(l[d0],r))?tdEsc(l[d0].reason)+'. ':'')+tdEsc(tdNext(l,F,d0,air))+'</p>'):'')+'<ol class="td-w7">'+(air?'':'<li class="td-me" aria-hidden="true"><b>&nbsp;</b><small>&nbsp;</small><span class="td-u"><svg style="height:calc(var(--w)*'+(.75*5.7/top).toFixed(3)+')" viewBox="-12 -57 24 57" '+TDINK+'>'+TDME+'</svg></span></li>')
+l.map(function(m,j){
if(j<d0)return '';
var v=air?F[j].wind:m.es,w=tdWord(m,air),c=tdCause(m,r),s=air?tdSky(F[j].precip,F[j].cloud):null;
return '<li class="td-l-'+m.level+'"><b>'+(j?tdDay(F[j].date,{weekday:'short'}):'Today')+'</b><small>'+tdDay(F[j].date,{month:'short',day:'numeric'})+'</small>'+(s?'<img src="/icons/drawn/'+s[0]+'.webp" alt="'+s[1]+'" width="44" height="44">':'')
+(air?'<em>':'<span class="td-u">'+(v==null?tdSign('maybe'):'<svg class="td-v7" style="width:calc(var(--w)*'+Math.max(.08,Math.min(1,v/top)).toFixed(3)+')" aria-hidden="true" '+TDWAVE)+'</span><em>')+(v==null?'&nbsp;':air?v+' mph':v.toFixed(1)+' ft')+'</em><strong>'+w+'</strong><small>'+(c||'&nbsp;')+'</small></li>';
}).join('')+'</ol></div>';
}
function tourDay(P,px,now){
var air=P.kind==='air',pts=P.rows.map(function(r){return r.at;}),first=pts[0],i,days=[],at={},hours={};
window.ACTIVE=ACTIVE={slug:P.isl};
for(i=0;i<pts.length;i++)if(!(pts[i] in at)){
if(!tdLoad(px[pts[i]]))return null;
at[pts[i]]=FORECAST;hours[pts[i]]=px[pts[i]].w;
}
var hst=new Date(now-36e6),d0=hst.getUTCHours()>=17?1:0;
var calls=P.rows.map(function(r){FORECAST=at[r.at];var l=[];for(var j=0;j<7;j++)l.push(tdCall(r.tour,j));return l;});
FORECAST=at[first];
var F=FORECAST,date=F[d0].date,lead=calls.map(function(l){return l[d0];}),sum=tdSum(P.rows,lead,air),halt=nwsHalt(d0);
var name=(d0?'Tomorrow, ':'')+tdDay(date,{weekday:'long',month:'long',day:'numeric'}),one=P.rows.length===1||P.focus,solo=one||sum.length===1;
var head=solo?{yes:'a good day for ',maybe:'a mixed day for ',no:air?'a poor day for ':'a rough day for '}[lead[0].level]+(one&&P.rows.length>1?P.rows[0].what:P.what)
:sum.map(function(s){return s[0]+' for '+tdList(s[1]);}).join(', ');
var same=lead.every(function(m){return m.reason===lead[0].reason;}),L0=P.rows[0].lim,x0=at[first][d0];
var h='<div class="td-c td-c-'+(solo?lead[0].level:'mix')+'">';
if(solo)h+='<p class="td-v" aria-hidden="true">'+tdSign(lead[0].level)+'<b>'+tdWord(lead[0],air)+'</b><img src="/icons/drawn/'+(air?'pin-helicopter':'tab-tours')+'.webp" alt="" width="64" height="64"></p><p class="td-a"><b>'+name+': '+head+(halt?'.':' by the forecast.')+'</b></p>';
else h+='<p class="td-a"><b>'+name+': </b></p>'+sum.map(function(s,i){return '<p class="td-r td-r-'+s[2]+'">'+tdSign(s[2])+'<span><b>'+tdCap(s[0])+' for</b> '+tdEsc(tdList(s[1]))+'</span></p>';}).join('');
if(solo&&(one||same))h+='<p class="td-p">'+tdEsc(lead[0].reason)+'.</p>';
if(halt)h+='<p class="td-p">'+tdEsc(NWS_WORDS[halt.ev].call+'. '+NWS_WORDS[halt.ev].act)+'</p>';
else if(one){
h+='<div data-nosnippet>';
if(air)h+=tdMeter('Wind',x0.wind,L0.windAbove,'mph',air)+tdMeter('Cloud',x0.cloud,L0.cloudAbove,'%',air)+tdMeter('Rain',+(x0.precip/25.4).toFixed(1),L0.rainActive&&L0.rainActive.map(function(v){return v&&+(v/25.4).toFixed(1);}),'in',air);
else{if(lead[0].es!=null)h+=tdTall(lead[0].es)+tdMeter('Sea',+lead[0].es.toFixed(1),L0.bigSurf,'ft',air);h+=tdMeter('Wind',x0.wind,L0.windAbove,'mph',air);}
h+='</div>';
}
if(!halt&&solo)h+='<p class="td-p td-d">'+tdEsc(tdNext(calls[0],F,d0,air))+'</p>';
if(!NWS.ok)h+='<p class="td-p td-w">'+(NWS.list.length?'The National Weather Service alerts could not be read again just now. The ones named here are from the last good check.':'The National Weather Service alerts could not be checked just now. Look at <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a> before you go.')+'</p>';
h+='</div><p class="td-s">A forecast, not a schedule: only the company knows whether '+(air?'a flight goes':'a boat goes out')+'.</p>';
h+='<div data-nosnippet>';
var top=air?34:Math.max.apply(null,[9].concat(calls.map(function(l){return Math.max.apply(null,l.slice(d0).map(function(m){return m.es||0;}));})));
if(!halt){
h+='<h2>'+(P.rows.length>1?'Which day for which trip':'Which day')+'</h2><p class="td-s">'+(air?'The sky and the strongest wind of each day.':'The waves grow with the sea, drawn to scale beside a person.')+'</p>'
+P.rows.map(function(r,n){return tdWeek(r,calls[n],at[r.at],d0,top,air,P.rows.length>1,one&&!n);}).join('');
P.rows.filter(function(r,n){return pts.indexOf(r.at)===n;}).forEach(function(r){
var w=hours[r.at],H=w.hourly||{},k=(H.time||[]).indexOf(date+'T00:00'),part=[['6 to 9 AM',6],['9 AM to noon',9],['Noon to 3 PM',12],['3 to 6 PM',15]];
if(k<0||!['wind_speed_10m','precipitation','cloud_cover'].every(function(n){return Array.isArray(H[n])&&H[n].slice(k+6,k+18).length===12&&H[n].slice(k+6,k+18).every(Number.isFinite);}))return;
var cut=function(n,a){return H[n].slice(k+a,k+a+3);},sumOf=function(l){return l.reduce(function(a,b){return a+b;},0);};
h+='<h2>'+(d0?'Tomorrow':'Today')+' by the hour at '+tdEsc(P.points[r.at])+'</h2><ul class="td-h">'
+part.map(function(p){var rain=sumOf(cut('precipitation',p[1])),cloud=Math.round(sumOf(cut('cloud_cover',p[1]))/3),s=tdSky(rain,cloud);
return '<li><b>'+p[0]+'</b><img src="/icons/drawn/'+s[0]+'.webp" alt="" width="52" height="52"><span>'+s[1]+'</span><small>Wind to '+Math.round(Math.max.apply(null,cut('wind_speed_10m',p[1]))+FEED_CAL.wind.addMph)+' mph</small><small>'+(tdIn(rain)==='none'?'No rain':'Rain '+tdIn(rain))+'</small></li>';}).join('')+'</ul>';
});
}
h+='<details class="td-f"><summary>All the numbers in a table</summary><table class="td-t td-7"><tr><th>Day</th>'+P.rows.map(function(r){return '<th>'+tdEsc(tdCap(r.head))+'</th>';}).join('')+'</tr>'
+F.map(function(f,j){
return j<d0?'': '<tr><td>'+(j?tdDay(f.date,{weekday:'short',month:'short',day:'numeric'}):'Today')+(air?'':'<small>Wind to '+f.wind+' mph</small>')+'</td>'
+P.rows.map(function(r,n){var m=calls[n][j],x=at[r.at][j];
return '<td>'+tdBadge(m,air)+'<small>'+(air?'Wind to '+x.wind+' mph<br>Cloud '+x.cloud+'%<br>Rain '+tdIn(x.precip):tdSea(m)?tdSea(m)+' sea':m.blind?'No sea reading':/ (Warning|Advisory|Watch)/.test(m.reason)?'Surf or weather alert':'')+'</small></td>';}).join('')+'</tr>';
}).join('')+'</table></details>';
var t=hours[first].current.time,hh=+t.slice(11,13);
h+='<p class="td-s">Read '+tdDay(t.slice(0,10),{month:'long',day:'numeric'})+' at '+(hh%12||12)+t.slice(13,16)+(hh<12?' AM':' PM')+' HST. Wind, rain and cloud: Open-Meteo, at '+tdEsc(tdList(Object.keys(at).map(function(k){return P.points[k];})))
+(air?'':'. The sea: its wave model off each coast, the highest of the day')+'. Alerts: National Weather Service.</p></div>';
var book=nwsHalt(0)||nwsBig()?'':P.rows.concat(P.more||[]).map(function(r){
FORECAST=at[r.at||first];
for(var j=r.tour.id?d0:7;j<7;j++){var m=tdCall(r.tour,j,1);if(m.level==='yes')return [r.tour,j,FORECAST[j].date];}
return null;
}).filter(Boolean).map(function(x){
var t=x[0];
return '<li><a href="/?island='+P.isl+'&amp;tour='+t.id+'">'+tdEsc(t.title)+'</a><small>'+tdEsc(t.place)+'. '+(x[1]?'Next good day in the forecast: '+tdDay(x[2],{weekday:'long',month:'long',day:'numeric'}):'The forecast for today is good')+'.</small></li>';
}).join('');
if(book)book='<h2>'+(air?'A flight':'Trips')+' with a good day in this forecast</h2><p class="note">Each opens in our free map, where you can book it. We earn a commission on those bookings, at no extra cost to you, and it changes nothing above.</p><ul class="list td-l">'+book+'</ul>';
var short=tdDay(date,{month:'short',day:'numeric'});
return {html:h,book:book,lead:nwsBig()||!NWS.ok?'':short+': '+head+' by the forecast. '};
}
Object.keys(PAGES).forEach(function(u){PAGES[u].rows.concat(PAGES[u].more||[]).forEach(function(r){var L=r.lim={},W=r.tour.why={};r.tour.rules.forEach(function(x){W[x[3]]=CAUSE[x[0]];if(typeof x[1][0]==='number'){var l=L[x[0]]=L[x[0]]||[0,0],k=x[2]==='no'?1:0;l[k]=l[k]?Math.min(l[k],x[1][0]):x[1][0];}});r.tour.rules=r.tour.rules.map(function(x){return {if:RULES[x[0]].apply(null,x[1]),level:x[2],reason:x[3]};});});});
var box=document.getElementById('tour-now'),shop=document.getElementById('tour-book'),P=PAGES[location.pathname.replace(/\.html$/,'').replace(/\/$/,'')];
if(!box||!P||!window.fetch)return;
var day0=box.getAttribute('data-day'),good=0;
function get(u,bad){return fetch(u).then(function(r){return r.ok?r.json():bad?r.json().catch(function(){return null;}):null;}).catch(function(){return null;});}
function ask(){
var pts=Object.keys(P.points);
Promise.all([get('/api/wx?k=alerts',1)].concat(pts.map(function(k){return get('/api/wx?'+POINTS[k]);}))).then(function(l){
var px={},now=Date.now(),r;
pts.forEach(function(k,i){px[k]=l[i+1];});
tdAlerts(l[0]);
try{r=tourDay(P,px,now);}catch(e){r=null;}
if(r){good=now;box.innerHTML=r.html;if(shop)shop.innerHTML=r.book;}
else if(good?now-good>54e5:day0!==new Date(now-36e6).toISOString().slice(0,10)){
box.innerHTML='<p class="td-p td-w">The forecast could not be read just now. Try again in a few minutes, or look at <a href="https://www.weather.gov/hfo/" rel="noopener">weather.gov</a>.</p>';
if(shop)shop.innerHTML='';
}
});
}
ask();
setInterval(function(){if(!document.hidden)ask();},9e5);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-good>9e5)ask();});
})();
