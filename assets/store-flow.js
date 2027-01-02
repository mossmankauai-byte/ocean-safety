/* store-flow.js: how the Store dashboard of a tour company looks (tour.html): the teal band, the tabs under a gold line and the
 * white cards of the hotel Dashboard. The values are those of dashboard.html (its :root, header.top and .viewtabs): change both.
 *
 * osFlow.enter()                 after a tab opens: on a phone the row of tabs moves so that the open one is in sight
 * osFlow.sheet(title, html, run) a window over the page with a Close button. run(box, close)
 * Shops never load this file.
 */
window.osFlow = (function () {
  const st = document.createElement('style'); st.textContent = `
:root{--bg:#f4f6f8;--ink:#0f2b36;--mute:#61798a;--line:#dfe5ea;--hair:#e6ebef;--ocean:#0e6e8c;--gold:#c9a84c;--radius:10px;--band:#0e3f4e}
body{font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;font-size:13.5px;line-height:1.5}
.bar{display:block;position:static;padding:calc(16px + env(safe-area-inset-top)) 24px 10px;border:0;background:var(--band);color:#eaf4f7}
.bar .in{max-width:1132px;margin:0 auto}
.bar .brand{display:flex;align-items:center;gap:11px}
.bar .brand img{width:34px;height:34px;border-radius:8px}
.bar .brand div{flex:1}
.bar .brand b{display:block;font-size:15px;font-weight:600;line-height:1.25}
.bar .brand span{display:block;font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:rgba(234,244,247,.72)}
.bar .out{padding:9px 13px;border:1px solid rgba(255,255,255,.24);border-radius:7px;background:rgba(255,255,255,.12);color:#eaf4f7;font-size:13px;font-weight:600;text-decoration:none}
.bar .out:hover{background:rgba(255,255,255,.2)}
.bar .co{margin-top:16px;color:#fff;font-size:22px;font-weight:600;line-height:1.22;letter-spacing:-.011em;overflow-wrap:anywhere}
.bar .brand .lg{flex:none;display:flex;align-items:center;height:34px;color:rgba(234,244,247,.72)}
.bar .brand .lg:not(:has(img)){padding:0 13px;border:1px dashed rgba(234,244,247,.6);border-radius:7px;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
.bar .brand .lg[hidden]{display:none}
.bar .lg img{width:auto;max-width:130px;height:34px;border-radius:6px;object-fit:contain}
.bar .cob{display:flex;align-items:center;justify-content:space-between;gap:10px 16px;flex-wrap:wrap;min-height:34px;margin-top:16px}
.bar .cob .co{margin:0;min-width:0}
.per{display:flex;gap:6px}
.per[hidden]{display:none}
.per button{min-height:32px;padding:5px 11px;border:1px solid var(--line);border-radius:8px;background:#fff;color:#33505d;font:inherit;font-size:12px;font-weight:600;cursor:pointer}
.per button[aria-pressed=true]{border-color:var(--ocean);background:var(--ocean);color:#fff}
.nav #tourBtn{flex:none;display:inline-flex;align-items:center;gap:7px;align-self:center;margin:0 0 4px auto;padding:8px 15px;border:0;border-radius:999px;background:var(--gold);color:#2b2208;font:inherit;font-size:13px;font-weight:700;white-space:nowrap;cursor:pointer}
.nav #tourBtn:hover{background:#d4b657}
.nav a{white-space:nowrap}
.nav{position:sticky;top:0;z-index:20;flex-wrap:nowrap;gap:0;overflow-x:auto;scrollbar-width:none;padding:0 max(24px,calc((100% - 1132px)/2));background:var(--band)}
.nav::-webkit-scrollbar{display:none}
.nav a,.nav a.on,.nav a:hover{flex:none;border-radius:0;background:none}
.nav a{padding:11px 15px 12px;border-bottom:2.5px solid transparent;color:rgba(234,244,247,.72);font-size:13.5px;transition:color .2s,border-color .2s}
.nav a:hover{color:#fff;border-bottom-color:rgba(255,255,255,.28)}
.nav a.on{color:#fff;border-bottom-color:var(--gold)}
.os-embed .nav{display:none}
.wrap{max-width:1180px;padding:20px 24px 44px}
#tour h1{margin:4px 0;font-size:20px;font-weight:600;letter-spacing:-.011em;line-height:1.3}
#tour h2,.fl-sheet h2{font-size:16px;font-weight:600;letter-spacing:-.012em}
#tour .card{padding:16px;box-shadow:0 1px 2px rgba(16,40,52,.06)}
#tour input,#tour select,#tour textarea,.fl-sheet input,.fl-sheet select{border:1px solid #cdd7de;border-radius:7px}
#tour input:focus,#tour select:focus,#tour textarea:focus,.fl-sheet input:focus,.fl-sheet select:focus{border-color:var(--ocean)}
#tour .btn,.fl-sheet .btn{min-height:40px;border-radius:7px;font-size:13.5px;font-weight:600}
#tour .btn.ghost,.fl-sheet .btn.ghost{border:1px solid #b9d3dc;color:var(--ocean)}
#tour :focus-visible,.fl-sheet :focus-visible{outline:2px solid #1b8cab;outline-offset:2px}
.nav a:focus-visible,.nav button:focus-visible,.per button:focus-visible,.bar .out:focus-visible{outline:2px solid #fff;outline-offset:-3px}
.fl-list{padding:0!important;margin-bottom:16px!important;overflow:hidden}
.fl-row{display:flex;align-items:center;gap:13px;width:100%;min-height:56px;padding:11px 16px;border:0;background:#fff;color:var(--ink);font:inherit;text-align:left;cursor:pointer}
.fl-row:hover{background:#f7fafb}
.fl-row+.fl-row{border-top:1px solid var(--hair)}
.fl-row span{flex:1;min-width:0;font-size:14px;font-weight:600}
.fl-row small{display:block;margin-top:2px;font-size:12.5px;font-weight:400;line-height:1.4;color:var(--mute)}
.fl-row>b{flex:none;font-size:14px;font-weight:600}
.fl-row::after{content:"";flex:none;width:7px;height:7px;margin-right:3px;border:solid #9fb0bb;border-width:1.5px 1.5px 0 0;transform:rotate(45deg)}
.fl-row.dim span{opacity:.5}
.fl-sheet{width:min(470px,calc(100vw - 32px));max-width:none;max-height:88vh;max-height:88dvh;margin:auto;padding:0 20px 20px;border:0;border-radius:10px;background:#fff;color:var(--ink);font-size:13.5px;overflow:auto;overscroll-behavior:contain;box-shadow:0 18px 50px rgba(16,40,52,.28)}
.fl-sheet::backdrop{background:rgba(10,39,49,.5)}
.fl-head{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;margin:0 -20px 12px;padding:8px 10px 8px 20px;border-bottom:1px solid var(--hair);background:#fff}
.fl-head h2{margin:0}
.fl-head button{min-width:44px;min-height:40px;border:0;background:none;color:var(--ocean);font:inherit;font-weight:600;cursor:pointer}
@media (max-width:560px){.bar{padding-left:16px;padding-right:16px}.per button{min-height:40px;min-width:48px}.nav #tourBtn{margin:0 12px 4px 8px}.nav{padding:0 4px}.nav a{padding-left:12px;padding-right:12px}.wrap{padding:16px 16px 40px}
#tour input,#tour select,#tour textarea,.fl-sheet input,.fl-sheet select{font-size:16px}#tour .btn,.fl-sheet .btn{min-height:44px}}`;
  document.head.appendChild(st);

  function enter() {
    const nav = document.querySelector('.nav'), on = nav && nav.querySelector('a.on');
    if (on) nav.scrollLeft = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  }

  function sheet(title, html, run) {
    const d = document.createElement('dialog'), back = document.activeElement; d.className = 'fl-sheet'; d.setAttribute('aria-label', title);
    d.innerHTML = '<div class="fl-head"><h2></h2><button type="button">Close</button></div>' + html;
    d.querySelector('h2').textContent = title; document.body.appendChild(d); d.showModal();
    const close = () => { if (!d.isConnected) return; d.close(); d.remove(); if (back && back.isConnected) back.focus({ preventScroll: true }); };
    d.querySelector('.fl-head button').onclick = close;
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    d.addEventListener('mousedown', (e) => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom)) close(); });
    run(d, close);
  }
  return { enter, sheet };
})();
