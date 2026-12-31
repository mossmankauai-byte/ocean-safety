/* store-flow.js: how the Store dashboard of a tour company looks and moves (tour.html), in the style of an iPhone app.
 *
 * Two open source projects, the copies in /assets/vendor that /sales uses as well:
 *   Motion  github.com/motiondivision/motion       cards spring in when a tab opens
 *   Lenis   github.com/darkroomengineering/lenis   smooth wheel scrolling on a computer (a phone keeps its own)
 * Both are extra. Without them, or with reduced motion, every tab, sheet and button works the same, only without the springs.
 *
 * osFlow.start(nav)              tabs with a sliding pill, on a phone a tab bar at the bottom
 * osFlow.enter(root, way)        the new tab comes in from the right (1), the left (-1) or below (0)
 * osFlow.sheet(title, html, run) a sheet from the bottom on a phone, in the middle on a computer. run(box, close)
 * Shops never load this file.
 */
window.osFlow = (function () {
  const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, CURVE = 'cubic-bezier(.32,.72,0,1)';
  const st = document.createElement('style'); st.textContent = `
body{--bg:#f2f2f7;--radius:18px;--line:#e4e6ea;padding-top:env(safe-area-inset-top)}
.wrap{padding-top:10px}
html,body{overflow-x:clip}
.bar{background:none;border:0;z-index:20}
.bar::before{content:"";position:absolute;inset:0;z-index:-1;background:rgba(250,250,252,.78);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-bottom:.5px solid rgba(60,60,67,.2)}
.bar .out{font-size:13px;font-weight:600;color:var(--ocean);text-decoration:none;padding:12px 4px 12px 10px}
#tour h1{font-size:30px;letter-spacing:-.022em;line-height:1.15}
#tour .card{border:0;box-shadow:0 1px 2px rgba(20,40,60,.05)}
#tour h2{letter-spacing:-.01em}
#tour input,#tour select,#tour textarea,.fl-sheet input,.fl-sheet select{font-size:16px;border-color:transparent;background:#f2f2f7;border-radius:12px;min-height:46px}
#tour input:focus,#tour select:focus,#tour textarea:focus,.fl-sheet input:focus,.fl-sheet select:focus{border-color:var(--ocean);background:#fff}
#tour .btn,.fl-sheet .btn{border-radius:13px;min-height:44px;transition:transform .3s ${CURVE},opacity .2s}
#tour .btn.ghost,.fl-sheet .btn.ghost{border-color:transparent;background:#eef2f4;color:var(--ocean)}
#tour .btn:active,.fl-sheet .btn:active,.fl-row:active{transform:scale(.97);opacity:.85}
#tour :focus-visible,.fl-sheet :focus-visible,.bar :focus-visible{outline:3px solid #e2a332;outline-offset:2px}
.nav{position:relative;gap:0;padding:3px;border-radius:12px;background:rgba(118,118,128,.14);flex-wrap:nowrap}
.nav a{position:relative;z-index:1;color:#3c4a52;padding:8px 13px;transition:color .3s}
.nav a.on{background:none;color:var(--ocean)}.nav a:hover{background:none}
.nav svg{display:none;width:25px;height:25px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.fl-pill{position:absolute;z-index:0;top:3px;bottom:3px;left:0;border-radius:9px;background:#fff;box-shadow:0 2px 7px rgba(0,0,0,.13);transition:transform .45s ${CURVE},width .45s ${CURVE}}
.fl-list{padding:0!important;margin-bottom:16px!important;overflow:hidden}
.fl-row{display:flex;align-items:center;gap:13px;width:100%;min-height:62px;padding:11px 16px;border:0;border-radius:0;background:#fff;color:var(--ink);font:inherit;text-align:left;text-decoration:none;cursor:pointer;transition:transform .3s ${CURVE}}
.fl-row+.fl-row{border-top:.5px solid rgba(60,60,67,.18)}
.fl-row span{flex:1;min-width:0;font-size:16px;font-weight:600}
.fl-row small{display:block;margin-top:2px;font-size:13px;font-weight:400;line-height:1.4;color:var(--mute)}
.fl-row>b{flex:none;font-size:16px;color:var(--ocean)}
.fl-row::after{content:"";flex:none;width:8px;height:8px;margin-right:3px;border:solid #b6bcc2;border-width:2px 2px 0 0;transform:rotate(45deg)}
.fl-row>i{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;border:2px solid #cfd5da;color:#fff}
.fl-row>i svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;opacity:0}
.fl-row.ok>i{background:#1c7a5a;border-color:#1c7a5a}.fl-row.ok>i svg{opacity:1}
.fl-row.dim span{opacity:.5}
.fl-prog{height:7px;margin:12px 2px 16px;border-radius:4px;background:#dfe4e8;overflow:hidden}
.fl-prog i{display:block;height:100%;border-radius:4px;background:#e2a332;transition:width .7s ${CURVE}}
.fl-sheet{width:min(470px,calc(100vw - 32px));max-width:none;max-height:min(88dvh,760px);margin:auto;padding:0 20px calc(22px + env(safe-area-inset-bottom));border:0;border-radius:24px;background:#fff;color:var(--ink);overflow:auto;overscroll-behavior:contain;opacity:0;transform:translateY(26px) scale(.97);transition:transform .5s ${CURVE},opacity .3s}
.fl-sheet::backdrop{background:rgba(10,39,49,.42);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);opacity:0;transition:opacity .35s}
.fl-sheet.on{opacity:1;transform:none}.fl-sheet.on::backdrop{opacity:1}
.fl-grab{position:sticky;top:0;z-index:1;margin:0 -20px;padding:16px 20px 8px;background:#fff;display:flex;align-items:center;justify-content:space-between;touch-action:none}
.fl-grab h2{margin:0;font-size:20px}
.fl-grab button{min-width:44px;min-height:44px;margin-right:-8px;border:0;background:none;color:var(--ocean);font:600 16px/1 inherit;font-family:inherit;cursor:pointer}
@media (max-width:760px){
.wrap{padding-bottom:calc(110px + env(safe-area-inset-bottom))}
.bar{padding-top:7px;padding-bottom:7px}
.nav{position:fixed;z-index:30;left:0;right:0;bottom:0;width:auto!important;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;overflow:visible!important;padding:5px 4px calc(5px + env(safe-area-inset-bottom));border-radius:0;background:rgba(250,250,252,.86);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-top:.5px solid rgba(60,60,67,.25)}
.nav a{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:48px;padding:3px 0!important;font-size:11px;color:#6b7682}
.nav svg{display:block}.fl-pill{display:none}
.fl-sheet{width:100%;margin:auto 0 0;border-radius:24px 24px 0 0;opacity:1;transform:translateY(100%)}
.fl-grab::before{content:"";position:absolute;top:7px;left:50%;width:38px;height:5px;margin-left:-19px;border-radius:3px;background:#d3d7db}
.fl-grab{padding-top:20px}}
@media (prefers-reduced-motion:reduce){.fl-sheet,.fl-sheet::backdrop,.fl-pill,.fl-prog i,.fl-row,#tour .btn{transition:none}}`;
  document.head.appendChild(st);

  const load = (src) => new Promise((res) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); });
  let M = null, nav = null, pill = null;
  if (!CALM) addEventListener('load', async () => {
    await load('/assets/vendor/motion-14.12.0.min.js'); M = window.Motion && Motion.animate ? Motion : null;
    if (matchMedia('(hover:hover) and (pointer:fine)').matches && await load('/assets/vendor/lenis-1.3.25.min.js')) {
      try { new Lenis({ autoRaf: true, lerp: .13, prevent: (n) => n.closest && !!n.closest('dialog,textarea') }); } catch (_) {}
    }
  });

  function place() {
    const on = nav && nav.querySelector('a.on'); if (!on) return;
    pill.style.width = on.offsetWidth + 'px'; pill.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  function start(n) { nav = n; pill = document.createElement('span'); pill.className = 'fl-pill'; nav.prepend(pill); addEventListener('resize', place); if (document.fonts) document.fonts.ready.then(place); }
  function enter(root, way) {
    place();
    if (!M) return;
    const els = [...root.children].filter((e) => e.offsetParent), from = way ? { x: [way * 44, 0] } : { y: [18, 0] };
    try {
      M.animate(els, { opacity: [0, 1], ...from }, { delay: M.stagger(.04), type: 'spring', stiffness: 300, damping: 32, opacity: { duration: .25 } })
        .finished.then(() => els.forEach((e) => { e.style.transform = e.style.opacity = ''; }), () => {});
    } catch (_) { els.forEach((e) => { e.style.transform = e.style.opacity = ''; }); }
  }

  function sheet(title, html, run) {
    const d = document.createElement('dialog'), back = document.activeElement; d.className = 'fl-sheet'; d.setAttribute('aria-label', title);
    d.innerHTML = '<div class="fl-grab"><h2></h2><button type="button">Close</button></div>' + html;
    d.querySelector('h2').textContent = title; document.body.appendChild(d); d.showModal();
    let gone = false;
    const close = () => {
      if (gone) return; gone = true; d.classList.remove('on'); d.style.transform = '';
      setTimeout(() => { d.close(); d.remove(); if (back && back.isConnected) back.focus({ preventScroll: true }); }, CALM ? 0 : 380);
    };
    d.querySelector('.fl-grab button').onclick = close;
    d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    d.addEventListener('mousedown', (e) => { if (e.target === d && (e.clientY < d.getBoundingClientRect().top || e.clientX < d.getBoundingClientRect().left || e.clientX > d.getBoundingClientRect().right || e.clientY > d.getBoundingClientRect().bottom)) close(); });
    // Pull it down by its head, as on a phone.
    const grab = d.querySelector('.fl-grab'); let y0 = null, dy = 0;
    grab.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); d.style.transition = 'none'; });
    grab.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${dy}px)`; });
    const drop = () => { if (y0 === null) return; y0 = null; d.style.transition = ''; if (dy > 110) close(); else d.style.transform = ''; };
    grab.addEventListener('pointerup', drop); grab.addEventListener('pointercancel', drop);
    void d.offsetHeight; d.classList.add('on');   // the reading before it makes the sheet travel
    run(d, close);
  }
  return { start, enter, sheet };
})();
