// Written by scripts/sync_nws_copies.py from scripts/state_water.inc.js. Do not edit here.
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
  // "State brown water advisory, posted October 9 for Hanamaʻulu Beach and still open on December 27, 2026". now: when it was read.
  function dohLine(a,now){
    var day=new Date(now-36e6).toISOString().slice(0,10),on=dohDay(day,0,1),at=(a.place?' for '+a.place:'')+(a.wide?' for the whole island':'');
    return DOH_WORDS[a.type][0]+(!a.posted?at+', open on '+on:a.posted===day?', posted on '+on+at:', posted '+dohDay(a.posted,now,1)+at+' and still open on '+on);
  }
export { DOH_WORDS, DOH_URL, dohRead, dohFor, dohStop, dohSays, dohLine };
