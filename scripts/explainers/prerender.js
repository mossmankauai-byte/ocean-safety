const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const N=path.resolve(__dirname,'../npmdl'), OUT=process.argv[2], DEST=process.argv[3];
const KD=N+'/katex-0.16.11/package/dist';
const FONTCSS=['400','500','600','700'].map(w=>`@font-face{font-family:'DM Sans';font-weight:${w};src:url(http://localhost:8765/_fonts/dm-sans-latin-${w}-normal.woff2) format('woff2')}`).join('')+
 ['600','700'].map(w=>`@font-face{font-family:'Fraunces';font-weight:${w};src:url(http://localhost:8765/_fonts/fraunces-latin-${w}-normal.woff2) format('woff2')}`).join('');
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1100,height:900}});
 await ctx.route('**/*',r=>{const u=r.request().url();
  if(u.includes('mermaid.min.js'))return r.fulfill({path:N+'/mermaid-11.4.1/package/dist/mermaid.min.js',contentType:'application/javascript'});
  const m=u.match(/katex@0\.16\.11\/dist\/(.*)$/); if(m)return r.fulfill({path:KD+'/'+m[1]});
  if(u.includes('fonts.googleapis.com/css2'))return r.fulfill({body:FONTCSS,contentType:'text/css'});
  if(u.startsWith('http://localhost'))return r.continue();
  return r.abort();});
 for(const f of fs.readdirSync(OUT).filter(x=>x.endsWith('.html'))){
  const pg=await ctx.newPage();await pg.goto('http://localhost:8765/'+f,{waitUntil:'load'});
  await pg.evaluate(()=>document.fonts.ready);
  const nm=await pg.$$eval('pre.mermaid',e=>e.length), nk=await pg.evaluate(()=>document.body.innerHTML.split('$$').length-1);
  if(nm) await pg.waitForFunction(n=>document.querySelectorAll('pre.mermaid svg').length===n,nm,{timeout:30000});
  if(nk) await pg.waitForFunction(()=>!document.body.innerHTML.includes('$$')&&document.querySelectorAll('.katex').length>0,null,{timeout:30000});
  await pg.waitForTimeout(300);
  const errs=await pg.evaluate(()=>[...document.querySelectorAll('pre.mermaid')].filter(e=>/error/i.test(e.querySelector('svg')?.getAttribute('aria-roledescription')||'')||/Syntax error/.test(e.textContent)).length+document.querySelectorAll('.katex-error').length);
  await pg.evaluate(()=>{document.querySelectorAll('pre.mermaid svg').forEach(sv=>{const vb=(sv.getAttribute('viewBox')||'').split(/\s+/).map(Number);const W=vb[2]||0;if(W){sv.style.minWidth=Math.min(Math.round(W*0.8),W)+'px';}});});
  let h=await pg.evaluate(()=>{document.querySelectorAll('script[src*="mermaid"],script[src*="katex"]').forEach(s=>s.remove());
    document.querySelectorAll('script').forEach(s=>{if(s.textContent.includes('mermaid.initialize'))s.remove();});
    const l=document.querySelector('link[href*="katex.min.css"]'); if(l) l.setAttribute('href','/vendor/katex/katex.min.css');
    return document.documentElement.outerHTML;});
  fs.writeFileSync(path.join(DEST,f),'<!DOCTYPE html>\n'+h);
  console.log(f,'mermaid',nm,'katexDelims',nk,'errors',errs);await pg.close();}
 await b.close();})();
