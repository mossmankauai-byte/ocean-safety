// Written by scripts/page_alert.mjs from scripts/page_alert.inc.js. Do not edit here.
import { nwsFind, nwsNext, nwsSoon } from './nws_surf.mjs';
const DAY = 864e5, TZ = 'Pacific/Honolulu';
function list(a){return a.length<3?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
function when(t,end){
  var d=new Date(t%DAY===36e6?t+(end?-6e4:6e4):t);
  return d.toLocaleDateString('en-US',{timeZone:TZ,weekday:'short',month:'short',day:'numeric'}).replace(/,/g,'')+', '+d.toLocaleTimeString('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'}).replace(':00','').replace(/\s/g,' ');
}
function till(a){return a.end?' until '+when(a.to,1):'';}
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
function line(m){
  var a=m.a,f=m.f,one=f&&f.ev===a.ev;
  return a?a.ev+till(one?f:a)+(f&&!one?', then a '+f.ev+till(f):'')+(m.n?', and a '+m.n.ev+' from '+when(m.n.from):''):m.n.ev+' from '+when(m.n.from);
}
function floodLine(a,now){return a.ev+(a.from<=now?till(a):' from '+when(a.from));}
export { list, till, mark, line, floodLine };
