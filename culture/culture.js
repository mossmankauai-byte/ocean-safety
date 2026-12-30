  // CULTURE THEME, map layer only. One gate, window._isCulture(), the way _isPublicRef() gates the
  // public ref. On: the island is DRAWN, not photographed. One silhouette layer of the State GIS
  // ahupuaʻa polygons (pane culturePlate, z206) runs through a single SVG filter that gives it a
  // wobbled scalloped ink coast, concentric shore ripples, a paper land fill and a stipple relief,
  // and the same polygons ride above it (pane culture, z210) as the tappable sections whose shared
  // boundaries are the ridge lines. Above the basemap (200), below the rain blobs (250), swell waves
  // and every marker. Nothing here touches hazard rules, verdicts or flags. Off: no asset is requested.
  // Culture is off at every start. ?theme=culture on the URL is the only thing that opens it without a tap.
  // Short on purpose: it joins the CARTO credit control, which must stay one line on a phone. The
  // boundaries drawn on the plate are the State GIS ahupuaʻa layer; no survey sheet is drawn any more,
  // so no sheet is credited.
  window.CULTURE_CREDIT = 'Ahupuaʻa: Hawaiʻi State GIS';
  window._isCulture = function(){ return document.documentElement.getAttribute('data-theme') === 'culture'; };
  // Sections: every ahupuaʻa is a tinted, bounded, named piece of the island. The tint family follows the
  // moku, so neighbours in one moku read as kin. Names are the State GIS spellings (ʻokina, kahakō).
  // Moku names show at island zoom; ahupuaʻa names from z11 up, largest first, so labels never pile up.
  window.CULTURE_TINTS = ['#c9a86a','#8fae7e','#d39a7c','#9db8c4','#b9a3c9','#d9c07f','#93b9a8','#cfa48c','#a7b58a','#c4a4a4','#8fa9b8','#d1b48e'];
  window._culturePolyStats = function(geom){
    // Largest ring only: its shoelace area (deg²) and centroid. Enough for label placement and size ranking.
    var polys = geom.type === 'Polygon' ? [geom.coordinates] : (geom.type === 'MultiPolygon' ? geom.coordinates : []), best = null;
    polys.forEach(function(poly){
      var ring = poly[0] || [], a = 0, cx = 0, cy = 0, n = ring.length;
      for (var i = 0; i < n - 1; i++){ var x0 = ring[i][0], y0 = ring[i][1], x1 = ring[i+1][0], y1 = ring[i+1][1], f = x0*y1 - x1*y0; a += f; cx += (x0+x1)*f; cy += (y0+y1)*f; }
      a = a / 2; if (!a) return;
      var c = [cy/(6*a), cx/(6*a)]; a = Math.abs(a);
      if (!best || a > best.area) best = {area:a, center:c};
    });
    return best;
  };
  // THE PLATE. The island as an engraver would cut it: one silhouette of every ahupuaʻa, filled flat,
  // with all of the look coming from a single SVG filter so there is exactly one pass over one layer.
  // In order: turbulence wobbles the silhouette into a scalloped coast; a flood fills the land in paper;
  // a fine fractal grain stipples the relief inside it; a blur of the silhouette is a distance field that
  // feComponentTransfer slices into concentric shore ripples, wobbled again and pushed off the land, and
  // faded outward by that same field; feMorphology minus the silhouette is the heavy coast line.
  // The filter region is userSpaceOnUse and tracks the viewport, so the cost never grows with the zoom.
  window.CULTURE_PLATE_Z = 13;   // past this the plate steps aside and the street basemap fades in
  window._cultureEngrave = function(){
    if (document.getElementById('osPlateDefs')) return;
    var ring = []; for (var i = 0; i < 64; i++) ring.push(i % 4 === 1 ? 1 : 0);
    var d = document.createElement('div');
    d.id = 'osPlateDefs'; d.setAttribute('aria-hidden','true');
    d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    d.innerHTML = '<svg width="0" height="0"><defs>'
      + '<filter id="osPlateF" filterUnits="userSpaceOnUse" x="-2000" y="-2000" width="4000" height="4000" color-interpolation-filters="sRGB">'
      +   '<feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="11" result="w1"/>'
      +   '<feDisplacementMap in="SourceAlpha" in2="w1" scale="7" xChannelSelector="R" yChannelSelector="G" result="isl"/>'
      +   '<feFlood flood-color="#f3e8cd" result="landC"/>'
      +   '<feComposite in="landC" in2="isl" operator="in" result="land"/>'
      +   '<feTurbulence type="fractalNoise" baseFrequency="0.035 0.75" numOctaves="3" seed="5" result="g1"/>'
      +   '<feColorMatrix in="g1" type="matrix" values="0 0 0 0 .33  0 0 0 0 .24 0 0 0 0 .12  1.5 .7 0 0 -1.02" result="g2"/>'
      +   '<feComposite in="g2" in2="isl" operator="in" result="relief"/>'
      +   '<feGaussianBlur in="isl" stdDeviation="17" result="dist"/>'
      +   '<feComponentTransfer in="dist" result="bands"><feFuncA type="discrete" tableValues="' + ring.join(' ') + '"/></feComponentTransfer>'
      +   '<feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="4" result="w2"/>'
      +   '<feDisplacementMap in="bands" in2="w2" scale="4" xChannelSelector="R" yChannelSelector="G" result="bandsW"/>'
      +   '<feComposite in="bandsW" in2="isl" operator="out" result="seaA"/>'
      +   '<feComposite in="seaA" in2="dist" operator="in" result="seaB"/>'
      +   '<feFlood flood-color="#5f4a28" result="seaC"/>'
      +   '<feComposite in="seaC" in2="seaB" operator="in" result="sea"/>'
      +   '<feMorphology in="isl" operator="dilate" radius="2" result="dil"/>'
      +   '<feComposite in="dil" in2="isl" operator="out" result="coastA"/>'
      +   '<feFlood flood-color="#45331c" result="coastC"/>'
      +   '<feComposite in="coastC" in2="coastA" operator="in" result="coast"/>'
      +   '<feMerge><feMergeNode in="sea"/><feMergeNode in="land"/><feMergeNode in="relief"/><feMergeNode in="coast"/></feMerge>'
      + '</filter>'
      + '<filter id="osInkF" filterUnits="userSpaceOnUse" x="-2000" y="-2000" width="4000" height="4000" color-interpolation-filters="sRGB">'
      +   '<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="17" result="iw"/>'
      +   '<feDisplacementMap in="SourceGraphic" in2="iw" scale="1.2" xChannelSelector="R" yChannelSelector="G"/>'
      + '</filter>'
      + '</defs></svg>';
    document.body.appendChild(d);
  };
  // The filter works in screen pixels, so its box is the viewport grown by half a screen on each side:
  // enough to cover a drag between repaints, small enough that a z16 island costs no more than a z9 one.
  window._culturePlateRegion = function(){
    var d = document.getElementById('osPlateDefs');
    if (!d || !window.map || window._culturePlateBaked) return;   // a baked plate has no live filter to move
    var sz = map.getSize(), tl = map.containerPointToLayerPoint([-sz.x / 2, -sz.y / 2]);
    var box = [Math.round(tl.x), Math.round(tl.y), Math.round(sz.x * 2), Math.round(sz.y * 2)];
    ['#osPlateF', '#osInkF'].forEach(function(id){
      var f = d.querySelector(id); if (!f) return;
      f.setAttribute('x', box[0]); f.setAttribute('y', box[1]);
      f.setAttribute('width', box[2]); f.setAttribute('height', box[3]);
    });
  };
  // Close in, a drawn island is no help: the plate fades out and the sepia street basemap fades in.
  window._culturePlateZoom = function(){
    if (!window.map) return;
    var root = document.documentElement, close = window._isCulture() && map.getZoom() >= window.CULTURE_PLATE_Z;
    if (close) root.setAttribute('data-plate','close'); else root.removeAttribute('data-plate');
  };
  // SPEED (Nick, 2026-12-13: "cultural layer lags"). The plate filter is three noise passes, a wide blur
  // and a morphology step, and as a live SVG filter the phone ran all of it again after every pan and
  // zoom. So the plate is drawn once into a picture and laid on the map as an image, which the phone
  // only has to move and scale. The live SVG plate below stays as the fallback if the bake fails.
  window._cultureBakePlate = function(g){
    var f = document.getElementById('osPlateF'); if (!f || !window.map) return;
    var z = (window.ACTIVE && ACTIVE.map && ACTIVE.map.zoom) || map.getZoom(), pad = 90;
    var b = L.geoJSON(g).getBounds(), nw = map.project(b.getNorthWest(), z), se = map.project(b.getSouthEast(), z);
    var ox = nw.x - pad, oy = nw.y - pad, W = Math.ceil(se.x - nw.x + pad * 2), H = Math.ceil(se.y - nw.y + pad * 2);
    var k = Math.max(1, Math.min(6, 2400 / Math.max(W, H))), paths = '';
    var ring = function(r){ return 'M' + r.map(function(c){ var q = map.project([c[1], c[0]], z); return (Math.round((q.x - ox) * 10) / 10) + ' ' + (Math.round((q.y - oy) * 10) / 10); }).join('L') + 'Z'; };
    g.features.forEach(function(ft){
      var gm = ft.geometry; if (!gm) return;
      var polys = gm.type === 'Polygon' ? [gm.coordinates] : (gm.type === 'MultiPolygon' ? gm.coordinates : []);
      polys.forEach(function(pl){ paths += '<path fill-rule="evenodd" d="' + pl.map(ring).join('') + '"/>'; });
    });
    var fm = f.outerHTML.replace(/ x="[^"]*"/, ' x="0"').replace(/ y="[^"]*"/, ' y="0"').replace(/ width="[^"]*"/, ' width="' + W + '"').replace(/ height="[^"]*"/, ' height="' + H + '"');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(W * k) + '" height="' + Math.round(H * k) + '" viewBox="0 0 ' + W + ' ' + H + '"><defs>' + fm + '</defs><g filter="url(#osPlateF)" fill="#000">' + paths + '</g></svg>';
    var img = new Image(), bounds = L.latLngBounds(map.unproject([ox, oy + H], z), map.unproject([ox + W, oy], z));
    window._culturePlateBaking = true;
    var fail = function(){ window._culturePlateBaking = false; if (window._isCulture()) window._culturePlateOn(); };
    img.onerror = fail;
    img.onload = function(){
      try {
        var cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        cv.toBlob(function(blob){
          if (!blob) return fail();
          var old = window._culturePlate, on = old && map.hasLayer(old);
          if (on) map.removeLayer(old);
          if (window._culturePlateR && map.hasLayer(window._culturePlateR)) map.removeLayer(window._culturePlateR);
          window._culturePlate = L.imageOverlay(URL.createObjectURL(blob), bounds, {pane:'culturePlate', interactive:false, attribution:window.CULTURE_CREDIT});
          window._culturePlateBaked = true; window._culturePlateBaking = false;
          if (window._isCulture()) window._culturePlateOn();
        }, 'image/png');
      } catch(e){ fail(); }
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  };
  window._cultureBuildPlate = function(g){
    window._cultureEngrave();
    try { window._cultureBakePlate(g); } catch(e){ window._culturePlateBaking = false; }
    var r = window._culturePlateR = L.svg({pane:'culturePlate', padding:0.6});
    window._culturePlate = L.geoJSON(g, {pane:'culturePlate', renderer:r, interactive:false,
      attribution:window.CULTURE_CREDIT,
      style:function(){ return {stroke:false, fill:true, fillColor:'#000', fillOpacity:1}; }});
    map.on('moveend zoomend', window._culturePlateRegion);
    map.on('zoomend', window._culturePlateZoom);
  };
  // ROADS ON THE PLATE, drawn not photographed. A raster basemap cannot do this cleanly: on every CARTO
  // style the road ink and the open sea sit in the same tonal band, so the threshold that inks a highway
  // inks the ocean with it. So the roads are their own line work: OpenStreetMap's motorway, trunk and
  // primary ways, simplified to 50 m, clipped to the island's own ahupuaʻa union at build time, and
  // stroked in the plate's ink through the same pen wobble. Two weights, one MultiLineString each, so a
  // whole island is two paths and 6 to 32 KB. Rebuild with tools/fetch-roads.js.
  // Loaded only when the theme is on, and put away past z13 where the street basemap takes over.
  // ODbL, not just a courtesy line: culture/roads/*.geojson is an EXTRACTED and clipped OSM database,
  // so the notice names the contributors and the licence, not only the project.
  // With a CARTO key the basemap line already names the OSM contributors and ODbL; repeating it doubled
  // the credit on a phone. The Esri basemap names neither, so the roads carry their own line there.
  window.CULTURE_ROAD_CREDIT = window.OS_CARTO_KEY ? null : window.OS_OSM_CREDIT;
  // Drawn twice: a paper casing wide enough to clear the hachure, then the ink on top. Without the
  // casing a road is indistinguishable from an ahupuaʻa boundary, which is the same ink on the same
  // paper. It is how a printed sheet separates a route from a line of survey, and it costs one path.
  window._cultureBuildRoads = function(g){
    var r = window._cultureRoadsR = L.svg({pane:'cultureRoads', padding:0.4});
    var mk = function(cased){ return L.geoJSON(g, {pane:'cultureRoads', renderer:r, interactive:false,
      attribution:cased ? null : window.CULTURE_ROAD_CREDIT,
      style:function(f){ var big = f.properties.c === 1;
        if (cased) return {color:'#f2e8cf', weight:big ? 4.4 : 3, opacity:.9, lineCap:'round', lineJoin:'round', fill:false};
        return big ? {color:'#4a3720', weight:1.5, opacity:.95, lineCap:'round', lineJoin:'round', fill:false}
                   : {color:'#6d5838', weight:.9, opacity:.7, lineCap:'round', lineJoin:'round', fill:false}; }}); };
    window._cultureRoadsCase = mk(true);
    window._cultureRoads = mk(false);
  };
  window._cultureRoadsOn = function(){
    var slug = (window.ACTIVE && ACTIVE.slug) || 'kauai';
    if (window._cultureRoads){
      window._cultureRoadsCase.addTo(map);
      window._cultureRoads.addTo(map);
      // The pen wobble filter is left off: it re-ran over two screens of pixels after every move for a 1 px effect.
      return;
    }
    if (window._cultureRoadsLoading) return;
    window._cultureRoadsLoading = true;
    fetch('/culture/roads/' + slug + '.geojson').then(function(r){ return r.ok ? r.json() : null; }).then(function(g){
      if (!g || !window._isCulture()) return;
      window._cultureBuildRoads(g);
      window._cultureRoadsOn();
    }).catch(function(){});
  };
  window._culturePlateOn = function(){
    if (!window._culturePlate) return;
    if (window._culturePlateBaking){ window._cultureRoadsOn(); window._culturePlateZoom(); return; }   // the baked picture adds itself when it is ready
    window._culturePlate.addTo(map);
    if (!window._culturePlateBaked){ try { window._culturePlateR._rootGroup.setAttribute('filter','url(#osPlateF)'); } catch(e){} }
    window._cultureRoadsOn();
    window._culturePlateRegion(); window._culturePlateZoom();
  };
  window._cultureBuildSections = function(g){
    var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]; }); };
    var mokus = []; (g.features || []).forEach(function(f){ var m = f.properties && f.properties.moku; if (m && mokus.indexOf(m) < 0) mokus.push(m); });
    mokus.sort();
    var ahu = [], mk = {};
    var idx = {byId:{}, byMoku:{}};
    // Every section and every label is tappable: an ahupuaʻa opens its card, a moku name opens the group.
    window._cultureLines = L.geoJSON(g, {pane:'culture', interactive:true,
      style:function(f){ var i = Math.max(0, mokus.indexOf(f.properties.moku)); return {color:'#57452a', weight:.9, opacity:.72, fillColor:window.CULTURE_TINTS[i % window.CULTURE_TINTS.length], fillOpacity:.14}; },
      onEachFeature:function(f, layer){
        var s = window._culturePolyStats(f.geometry); if (!s) return;
        var p = f.properties || {}, name = p.ahupuaa || '', moku = p.moku || '', id = String(p.id != null ? p.id : name);
        var entry = {id:id, name:name, moku:moku, acres:+p.acres || 0, area:s.area, center:s.center, layer:layer};
        idx.byId[id] = entry; (idx.byMoku[moku] = idx.byMoku[moku] || []).push(entry);
        layer.on('click', function(ev){ L.DomEvent.stop(ev); window._cultureOpenAhupuaa(id); });
        var m = L.marker(s.center, {pane:'cultureLabels', interactive:true, keyboard:false, icon:L.divIcon({className:'os-culture-label-anchor', iconSize:null, html:'<span class="os-ahu-label">' + esc(name) + '<small>' + esc(moku) + '</small></span>'})});
        m.on('click', function(ev){ L.DomEvent.stop(ev); window._cultureOpenAhupuaa(id); });
        ahu.push({area:s.area, len:name.length, mlen:moku.length, m:m, key:name + '|' + moku});
        if (moku){ var e = mk[moku] || (mk[moku] = {a:0, x:0, y:0}); e.a += s.area; e.x += s.center[1]*s.area; e.y += s.center[0]*s.area; }
      }});
    window._cultureIdx = idx;
    window._cultureAhuLabels = ahu;
    window._cultureMokuLabels = Object.keys(mk).map(function(name){
      var e = mk[name], m = L.marker([e.y/e.a, e.x/e.a], {pane:'cultureLabels', interactive:true, keyboard:false, icon:L.divIcon({className:'os-culture-label-anchor', iconSize:null, html:'<span class="os-moku-label">' + esc(name) + '</span>'})});
      m.on('click', function(ev){ L.DomEvent.stop(ev); window._cultureOpenMoku(name); });
      return {area:e.a, len:name.length, m:m};
    });
    window._cultureLabelGroup = L.layerGroup();
    map.on('zoomend', window._cultureRelabel);
    try { window._cultureRibbon(!!window._isCulture()); } catch(e){}
  };
  window._cultureRelabel = function(){
    if (!window._cultureLabelGroup || !window._isCulture()) return;
    var z = map.getZoom(), grp = window._cultureLabelGroup; grp.clearLayers();
    // Type scales with zoom, the smallest pieces wait a zoom level (screen area quadruples per level, so each
    // size cut-off shrinks 4x), and labels are placed largest-first with a screen-space overlap check, so
    // twelve Maui moku on a phone at island zoom never pile onto each other.
    var fs = z < 9.5 ? 10 : z < 10.5 ? 12 : 14;
    try { map.getContainer().style.setProperty('--os-moku-fs', fs + 'px'); } catch(e){}
    var placed = [];
    var fits = function(ll, w, h){
      var p = map.latLngToContainerPoint(ll), b = [p.x - w/2, p.y - h/2, p.x + w/2, p.y + h/2];
      for (var i = 0; i < placed.length; i++){ var q = placed[i]; if (b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) return false; }
      placed.push(b); return true;
    };
    var moku = z < 11, list = moku ? (window._cultureMokuLabels || []) : (window._cultureAhuLabels || []);
    var gain = Math.pow(4, z - (moku ? 9 : 11)), cut = moku ? 0.006 : 0.00055;
    // An ahupuaʻa drawn as two pieces (Kauaʻi's Niumalu) is named once, on its larger piece.
    var named = {};
    list.slice().sort(function(a, b){ return b.area - a.area; }).forEach(function(o){
      if (o.area * gain <= cut || (o.key && named[o.key])) return;
      var w = moku ? o.len * fs * 0.95 : Math.max(o.len * 7, o.mlen * 6.5), h = moku ? fs * 1.4 : 24;
      if (fits(o.m.getLatLng(), w + 6, h + 4)){ grp.addLayer(o.m); if (o.key) named[o.key] = 1; }
    });
  };
  window._cultureLabelsOn = function(on){
    if (!window._cultureLabelGroup) return;
    if (on){ window._cultureLabelGroup.addTo(map); window._cultureRelabel(); } else { map.removeLayer(window._cultureLabelGroup); }
  };
  // THE SECTION CARD. Facts come from the State layer (acres, moku, rank), the app's own beach list, and
  // culture/sources/<island>.json (built by culture/sources/build_sources.py), which holds only what named
  // sources say about each ahupuaʻa. Every sourced line carries a number into the card's Sources list, and the
  // card says up front that it is gathered from published sources and not yet reviewed. Moʻolelo and guest
  // protocol stay a slot that only the cultural review partner fills. Nothing on the card is in our own voice.
  window.CULTURE_LEARN = {
    system: {text:'Each island (mokupuni) is divided into moku, each moku into ahupuaʻa, and those into ʻili and kuleana.',
             quote:'“The foundation of Kīpuka is the traditional land system, mokupuni divided into moku, ahupuaʻa, ili and kuleana.”',
             cite:'Office of Hawaiian Affairs, Kīpuka Database.'},
    bounds: {quote:'“Although not survey grade, and not checked for legal validity, the boundaries correspond to the 19th century survey maps.”',
             note:'The State layer stops at the shore. Its notes add: “Ahupuaa boundaries extend into the ocean and do not end at the coastline as depicted here.”',
             cite:'State of Hawaiʻi Statewide GIS Program, Ahupuaa layer metadata. Names per Pukui, Elbert and Mookini, diacritical notations edited by the State Historic Preservation Division, 2017 to 2026.'}
  };
  // Every source a card can cite. A card numbers the ones it uses in the order it first uses them.
  window.CULTURE_SRC = {
    soe:   {t:'Lloyd J. Soehren, Catalog of Hawaiʻi Place Names. University of Hawaiʻi at Mānoa Library.', u:'https://manoa.hawaii.edu/hawaiiancollection/soehren/'},
    pem:   {t:'Mary Kawena Pukui, Samuel H. Elbert and Esther T. Mookini, Place Names of Hawaii. University of Hawaiʻi Press, 1974. Meanings as the Soehren catalog quotes them.', u:'https://uhpress.hawaii.edu/title/place-names-of-hawaii/'},
    pe:    {t:'Mary Kawena Pukui and Samuel H. Elbert, Hawaiian Dictionary. University of Hawaiʻi Press, 1986. Word meanings as the Soehren catalog quotes them.', u:'https://uhpress.hawaii.edu/title/hawaiian-dictionary/'},
    mah:   {t:'Māhele Book, 1848, and Land Commission Award records, Hawaiʻi State Archives, as indexed in the Soehren catalog. People are named as the record spells them.', u:'https://manoa.hawaii.edu/hawaiiancollection/soehren/'},
    usgs:  {t:'U.S. Geological Survey, 3D Elevation Program: lowest and highest ground inside the State boundary.', u:'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer'},
    rain:  {t:'Rainfall Atlas of Hawaiʻi (Giambelluca and others, 2013), mean yearly rain lines, via the Hawaiʻi Statewide GIS Program.', u:'https://rainfall.geography.hawaii.edu/', also:[['The State layer', 'https://files.hawaii.gov/dbedt/op/gis/data/isohyets.pdf']]},
    dar:   {t:'DLNR Division of Aquatic Resources, streams layer (2008), via the Hawaiʻi Statewide GIS Program.', u:'https://files.hawaii.gov/dbedt/op/gis/data/streams_dar.pdf'},
    gis:   {t:'Hawaiʻi Statewide GIS Program, Ahupuaa layer and notes. Office of Hawaiian Affairs 2009; names edited by the State Historic Preservation Division, 2017 to 2026.', u:'https://files.hawaii.gov/dbedt/op/gis/data/ahupuaa.pdf'},
    bg:    {t:'Kamanamaikalani Beamer and Lorenz Gonschor, “Toward an Inventory of Ahupuaʻa in the Hawaiian Kingdom.” The Hawaiian Journal of History 48 (2014): 53 to 88.', u:'https://evols.library.manoa.hawaii.edu/server/api/core/bitstreams/12aa1365-53ea-4b5d-9bdc-0510d85ec418/content'},
    malo:  {t:'David Malo, Hawaiian Antiquities (Moolelo Hawaii), translated by N. B. Emerson. Honolulu, 1903. Chapter VII, pages 36 to 38.', u:'https://archive.org/details/hawaiianantiquit00malo/page/37/mode/1up'},
    con:   {t:'Constitution of the State of Hawaiʻi, Article XII, Section 7 (added 1978).', u:'https://lrb.hawaii.gov/constitution#articlexii'},
    hrs7:  {t:'Hawaiʻi Revised Statutes §7-1.', u:'https://www.capitol.hawaii.gov/hrscurrent/Vol01_Ch0001-0042F/HRS0007/HRS_0007-0001.htm'},
    hrs187:{t:'Hawaiʻi Revised Statutes §187A-23.', u:'https://www.capitol.hawaii.gov/hrscurrent/Vol03_Ch0121-0200D/HRS0187A/HRS_0187A-0023.htm'},
    oha:   {t:'Office of Hawaiian Affairs, Kīpuka Database.', u:'https://www.kipukadatabase.com/kipuka/'},
    inat:  {t:'iNaturalist, research-grade observations of species endemic to Hawaiʻi. Sightings with hidden locations are left out. Names as iNaturalist lists them.', u:'https://www.inaturalist.org/observations?place_id=11&endemic=true&quality_grade=research'}
  };
  window.CULTURE_REC = {award:'Land Commission record', boundary:'Boundary Commission', survey:'Government Survey map', grant:'royal land grant', usgs:'USGS map', geology:'geologic map'};
  window._cultureCtx = function(){ return {used:[]}; };
  window._cultureCite = function(ctx, key){
    var i = ctx.used.indexOf(key); if (i < 0){ ctx.used.push(key); i = ctx.used.length - 1; }
    return '<sup class="cc-n" role="link" tabindex="0" aria-label="Source ' + (i + 1) + '" onclick="_cultureToSrc(' + (i + 1) + ')">[' + (i + 1) + ']</sup>';
  };
  window._cultureToSrc = function(n){
    if (document.querySelector('#cultureCard [data-cc-pane="sources"]')) window._cultureShowTab('sources');
    var el = document.getElementById('cc-src-' + n), card = document.getElementById('cultureCard'); if (!el || !card) return;
    card.scrollTo({top: Math.max(0, el.offsetTop - 16), behavior: 'smooth'}); el.classList.add('hit'); setTimeout(function(){ el.classList.remove('hit'); }, 1600);
  };
  window._cultureSourcesHTML = function(ctx){
    if (!ctx.used.length) return '';
    var esc = window._cultureEsc, S = window.CULTURE_SRC;
    return window._cultureH3('Sources', 'shore') + '<ol class="cc-srcs">' + ctx.used.map(function(k, i){
      var o = S[k], deep = (k === 'soe' || k === 'mah') && ctx.soeUrl, also = (o.also || []).slice();
      if ((k === 'pem' || k === 'pe') && ctx.soeUrl) also.push(['The quote in the catalog', ctx.soeUrl]);
      return '<li id="cc-src-' + (i + 1) + '"><a href="' + esc(deep ? ctx.soeUrl : o.u) + '" target="_blank" rel="noopener">' + esc(o.t) + (deep ? ' Entries for this ahupuaʻa.' : '') + '</a>'
        + also.map(function(a){ return ' <a class="cc-also" href="' + esc(a[1]) + '" target="_blank" rel="noopener">' + esc(a[0]) + '</a>'; }).join('') + '</li>';
    }).join('') + '</ol>';
  };
  // The Sources tab opens with one line saying where the card comes from. A culture/review/<island>.json
  // file, if one is ever added, can still hide a part by marking it "no" (see _cultureOk).
  window.CULTURE_PARTS = ['name', 'land', 'mahele', 'life', 'places'];
  window._cultureVerdict = function(id){ var R = window._cultureRev; return (R && R.ahupuaa && R.ahupuaa[id]) || {}; };
  window._cultureOk = function(id, part){ return window._cultureVerdict(id)[part] !== 'no'; };
  window._cultureAggHTML = function(id){
    var v = id != null ? window._cultureVerdict(id) : {}, done = id != null && window.CULTURE_PARTS.every(function(k){ return v[k] === 'ok' || v[k] === 'no' || v[k] === 'na'; });
    return '<div class="cc-agg cc-done"><b class="cc-flag">From published sources</b>Every line on this card is copied or counted from a named public source, numbered below. Heiau, burials and other sacred sites are never listed.</div>';
  };
  window._cultureLoadExtra = function(slug){
    window._cultureLoadPhotos(); window._cultureSlug = slug; window._cultureLoadIsle();
    [['life', '_cultureLife']].forEach(function(x){
      fetch('/culture/' + x[0] + '/' + slug + '.json').then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
        window[x[1]] = (d && d.ahupuaa) ? d : {ahupuaa:{}};
        var el = document.getElementById('cultureCard');
        if (el && el.classList.contains('open') && window._cultureCardAhu != null) window._cultureOpenAhupuaa(window._cultureCardAhu, true);
      }).catch(function(){ window[x[1]] = {ahupuaa:{}}; });
    });
  };
  // Real photos (Nick, 2026-12-13): one openly licensed iNaturalist photo per species, shown on tap
  // beside the drawing with its credit. culture/life/photos.json: {scientific name: [taxon id, url, licence, credit]}.
  window._cultureLoadPhotos = function(){
    if (window._culturePhotos) return;
    window._culturePhotos = {};
    fetch('/culture/life/photos.json').then(function(r){ return r.ok ? r.json() : null; }).then(function(d){ if (d) window._culturePhotos = d; }).catch(function(){});
  };
  window.CULTURE_LIC = {'cc0':'CC0', 'cc-by':'CC BY', 'cc-by-sa':'CC BY-SA'};
  window._cultureRealHTML = function(tx){
    var ph = (window._culturePhotos || {})[tx[2]], esc = window._cultureEsc; if (!ph) return '';
    var page = 'https://www.inaturalist.org/taxa/' + ph[0];
    if (!ph[1]) return '<div class="cc-real"><a href="' + page + '" target="_blank" rel="noopener">See real photos on iNaturalist</a></div>';
    return '<div class="cc-real"><button type="button" class="cc-realbtn" onclick="_cultureRealShow(this)" data-src="' + esc(ph[1]) + '" data-alt="' + esc('Photo of ' + (tx[0] || tx[1] || tx[2])) + '">'
      + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>See the real thing</button>'
      + '<small class="cc-realcred" hidden>Photo: ' + esc(ph[3]) + ', ' + (window.CULTURE_LIC[ph[2]] || esc(ph[2])) + ', via <a href="' + page + '" target="_blank" rel="noopener">iNaturalist</a></small></div>';
  };
  window._cultureRealShow = function(btn){
    var wrap = btn.parentNode, img = document.createElement('img');
    img.className = 'cc-realimg'; img.alt = btn.getAttribute('data-alt'); img.loading = 'lazy'; img.src = btn.getAttribute('data-src');
    img.onerror = function(){ img.remove(); };
    wrap.insertBefore(img, btn); btn.remove();
    var c = wrap.querySelector('.cc-realcred'); if (c) c.hidden = false;
    window._cultureCount('culture_real_photo', img.alt);
  };
  window._cultureLoadSources = function(slug){
    if (window._cultureSrc || window._cultureSrcLoading) return;
    window._cultureSrcLoading = true;
    fetch('/culture/sources/' + slug + '.json').then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
      window._cultureSrc = (d && d.ahupuaa) ? d : {ahupuaa:{}};
      var el = document.getElementById('cultureCard');
      if (el && el.classList.contains('open') && window._cultureCardAhu != null) window._cultureOpenAhupuaa(window._cultureCardAhu, true);
    }).catch(function(){ window._cultureSrc = {ahupuaa:{}}; });
  };
  // The three tiles answer what visitors ask first about a place: what the name means, how wet it is, and
  // which beaches are in it. Each falls back to another sourced fact when its own is missing, and size moves to
  // one line under them. Before the sources load, the name tile waits and the other two still show.
  window._cultureRainText = function(rain){ return rain[0] === rain[1] ? 'About ' + rain[0] : rain[0] + ' to ' + rain[1]; };
  window._cultureTilesHTML = function(ctx, e, rank, sibs, beaches){
    var esc = window._cultureEsc, C = function(k){ return window._cultureCite(ctx, k); }, n = window._cultureNum;
    var row = window._cultureSrc && window._cultureSrc.ahupuaa[e.id], ok = function(k){ return window._cultureOk(e.id, k); };
    var tile = function(v, label, key){ return '<div class="cc-fact' + (/[a-z]{4}/i.test(v) ? ' cc-ft' : '') + '"><b>' + v + '</b><span>' + esc(label) + (key ? C(key) : '') + '</span></div>'; };
    var mokuAcres = 0; sibs.forEach(function(x){ mokuAcres += x.acres; });
    var share = mokuAcres ? e.acres / mokuAcres * 100 : 0, pct = (share > 0 && share < 1 ? 'under 1' : Math.round(share)) + '% of the moku';
    var place = rank === 1 ? 'largest' : (rank === sibs.length && rank > 1 ? 'smallest' : window._cultureOrd(rank) + ' largest');
    var size = n(e.acres) + ' acres · ' + (e.acres * 0.00404686).toFixed(1) + ' km² · ' + place + ' of ' + sibs.length + ' in ' + e.moku + ' · ' + pct;
    var parts = (row && row.s) || [], many = parts.length > 1, t = [];
    var named = parts.filter(function(p){ return p.mean && p.mean.length <= 28; })[0];
    var count = 0; parts.forEach(function(p){ count += p.count || 0; });
    if (named && ok('name')) t.push(tile('“' + esc(named.mean) + '”', (many ? named.n + ' means' : 'the name means'), named.by === 'PE' ? 'pe' : 'pem'));
    else if (count && ok('places')) t.push(tile(n(count), 'place names on record', 'soe'));
    else if (!row) t.push(tile('…', 'the name means'));
    if (row && row.rain && ok('land')) t.push(tile(window._cultureRainText(row.rain), 'inches of rain a year', 'rain'));
    else if (row && row.wai && row.wai.length && ok('land')){ var yr = row.wai.filter(function(w){ return w.p; }).length; t.push(tile(row.wai.length + (row.wai.length === 1 ? ' stream' : ' streams'), row.wai.length === 1 ? (yr ? 'flows all year' : 'not year-round') : (yr ? yr + ' flow' + (yr === 1 ? 's' : '') + ' all year' : 'none flows all year'), 'dar')); }
    var bn = (beaches || []).map(function(b){ return window._cultureShortName ? window._cultureShortName(b) : b.name; });
    if (bn.length) t.push(tile(bn.length + (bn.length === 1 ? ' beach' : ' beaches'), bn.slice(0, 2).join(', ') + (bn.length > 2 ? ' +' + (bn.length - 2) : '')));
    else t.push(tile(row && row.ft && row.ft[0] >= 20 ? 'Inland' : 'None listed', row && row.ft && row.ft[0] >= 20 ? 'does not reach the shore' : 'beaches in this app', row && row.ft && row.ft[0] >= 20 ? 'usgs' : null));
    return '<div class="cc-facts">' + t.slice(0, 3).join('') + '</div><p class="cc-size">' + esc(size) + C('gis') + '</p>';
  };
  // About this place: one paragraph a visitor can read in ten seconds, built only from the sourced facts below it,
  // each clause cited. Then the species found only in Hawaiʻi that people have seen inside the boundary.
  window.CULTURE_LIFE_GROUP = {P:'Plants', B:'Birds', F:'Fish', S:'Snails and shells', I:'Insects and spiders', O:'Other life'};
  window._cultureLifeName = function(x){ return x[0] || x[1] || x[2]; };
  // Field guide drawings, one per species, named by scientific name. Only species listed here have one so far.
  window.CULTURE_LIFE_ART = 'abudefduf-abdominalis acacia-koa acanthurus-sandvicensis adenophorus-tamariscinus adenophorus-tenellus aegolipton-reflexum amphioctopus-arenicola anampses-cuvier anax-strenuus argemone-glauca astelia-argyrocoma astelia-menziesiana bidens-wailele bobea-elatior bodianus-albotaeniatus branta-sandvicensis buteo-solitarius caconemobius-fori calcinus-pictus canthigaster-jactator cellana-exarata cellana-sandwicensis cellana-talcosa centropyge-potteri chaetodon-fremblii chaetodon-miliaris chaetodon-multicinctus cheirodendron-platyphyllum cheirodendron-trigynum chenopodium-oahuense chlorodrepanis-virens chromis-ovalis cibotium-chamissoi cibotium-glaucum cibotium-menziesii cirripectes-vanderbilti coleotichus-blackburniae conger-marginatus coprosma-ernodeoides coprosma-menziesii coprosma-montana coprosma-rhynchocarpa cribrarula-gaskoini cryptophlebia-illepida ctenochaetus-strigosus cyclograpsus-henshawi cyrtandra-platyphylla dascyllus-albisella diplopterygium-pinnatum doodia-kunthiana doryopteris-decora drepanis-coccinea dubautia-laxa dubautia-menziesii dubautia-scabra elaeocarpus-bifidus eragrostis-variabilis erythrina-sandwicensis euphorbia-celastroides fulica-alai gahnia-beecheyi gallinula-galeata-sandvicensis halgerda-terramtuentis halobates-hawaiiensis halocaridina-rubra himantopus-mexicanus-knudseni huperzia-erosa hyalopeplus-pellucidus hydrangea-arguta hyles-calida hyles-perkinsi hyles-wilsoni hymenophyllum-lanceolatum hymenophyllum-obtusum istiblennius-zebra jacquemontia-sandwicensis kadua-affinis korthalsella-complanata kuhlia-xenura labroides-phthirophagus ligia-hawaiensis ligia-kamehameha ligia-mauinuiensis ligia-rolliensis luzula-hawaiiensis lybia-edmondsoni macropharyngodon-geoffroy megalagrion-calliphya megalagrion-hawaiiense melicope-clusiifolia metrosideros-polymorpha metrosideros-tremuloides microvelia-vagans mithrodia-fisheri morelotia-gahniiformis myadestes-obscurus myoporum-sandwicense myrsine-lessertiana myrsine-sandwicensis neripteron-cariosum neripteron-neglectum omiodes-blackburni peperomia-leptostachya perrottetia-sandwicensis pervagor-spilosoma phytolacca-sandwicensis pipturus-albidus pittosporum-glabrum plectroglyphidodon-marginatus polypodium-pellucidum psychotria-mariniana pycnochromis-hanui rubus-hawaiensis rumex-skottsbergii sadleria-cyatheoides sadleria-pallida sapindus-thurstonii sargocentron-xantherythrum scaevola-chamissoniana scaevola-gaudichaudiana scaevola-glabra scleria-testacea scorpaenopsis-cacopsis scotorythra-paludicola sicyos-pachycarpus smilax-melastomifolia sophora-chrysophylla stethojulis-balteata sticherus-owhyhensis syzygium-sandwicense thalassoma-duperrey theridion-grallator trisetum-glomeratum udara-blackburni vaccinium-calycinum vaccinium-dentatum vaccinium-reticulatum vandenboschia-cyrtotheca vandenboschia-davallioides wikstroemia-oahuensis wikstroemia-uva-ursi wilkesia-gymnoxiphium'.split(' ');
  window._cultureLifeArt = function(x){ var k = String(x[2]).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); return window.CULTURE_LIFE_ART.indexOf(k) > -1 ? '/culture/life/art/' + k + '.webp' : (window._cultureCommonArt ? window._cultureCommonArt(x[2]) : ''); };
  window._cultureAboutHTML = function(ctx, e){
    var S = window._cultureSrc, row = S && S.ahupuaa[e.id], esc = window._cultureEsc, C = function(k){ return window._cultureCite(ctx, k); }, ok = function(k){ return window._cultureOk(e.id, k); };
    var L = window._cultureLife, lr = L && L.ahupuaa[e.id], out = [], nm = esc(e.name), r10 = function(x){ return window._cultureNum(Math.round(x / 10) * 10); };
    var parts = (row && row.s) || [];
    var named = parts.filter(function(p){ return p.mean; })[0];
    if (named && ok('name')) out.push((parts.length > 1 ? esc(named.n) : nm) + ' means “' + esc(named.mean) + '.”' + C(named.by === 'PE' ? 'pe' : 'pem'));
    if (row && ok('land')){
      var land = '';
      if (row.ft) land = (row.ft[0] < 20 ? 'It runs from the shore up to about ' + r10(row.ft[1]) + ' ft' : 'It lies inland, from about ' + r10(row.ft[0]) + ' to ' + r10(row.ft[1]) + ' ft') + C('usgs');
      if (row.rain) land += (land ? ', with ' : 'It gets ') + (row.rain[0] === row.rain[1] ? 'about ' + row.rain[0] : 'under ' + row.rain[0] + ' to over ' + row.rain[1]) + ' inches of rain a year' + C('rain');
      if (land) out.push(land + '.');
      if (row.wai && row.wai.length){ var yr = row.wai.filter(function(w){ return w.p; }).length; out.push((row.wai.length === 1 ? 'One stream crosses it' : row.wai.length + ' streams cross it') + (yr ? (row.wai.length === 1 ? ', flowing all year' : (yr === row.wai.length ? ', all flowing all year' : ', ' + yr + ' flowing all year')) : '') + '.' + C('dar')); }
    }
    var mh = parts.filter(function(p){ return p.mahele; })[0];
    if (mh && ok('mahele')) out.push('At the 1848 Māhele ' + (parts.length > 1 ? esc(mh.n) : 'it') + ' became ' + {gov:'Government land', crown:'Crown land', kept:'konohiki land, kept by ' + esc(mh.mahele.who)}[mh.mahele.k] + '.' + C('mah'));
    if (lr && lr.t.length && ok('life')){
      var top = lr.t.slice().sort(function(a, b){ return b[1] - a[1]; }).slice(0, 3).map(function(x){ return esc(window._cultureLifeName(L.taxa[x[0]])); });
      out.push('Species found only in Hawaiʻi that people have seen here include ' + (top.length > 1 ? top.slice(0, -1).join(', ') + ' and ' + top[top.length - 1] : top[0]) + '.' + C('inat'));
    }
    if (!S) return window._cultureH3('About this place', 'hibiscus') + '<div class="cc-empty">Loading the published record for ' + nm + '.</div>';
    return window._cultureH3('About this place', 'hibiscus') + (out.length ? '<p class="cc-about">' + out.join(' ') + '</p>' : '<div class="cc-empty">The published record says little about ' + nm + ' yet.</div>');
  };
  window._cultureLifeHTML = function(ctx, e){
    var L = window._cultureLife, lr = L && L.ahupuaa[e.id]; if (!lr || !lr.t.length || !window._cultureOk(e.id, 'life')) return '';
    var esc = window._cultureEsc, n = window._cultureNum, by = {};
    lr.t.forEach(function(x){ var tx = L.taxa[x[0]]; (by[tx[3]] = by[tx[3]] || []).push(tx); });
    return window._cultureH3('Found only in Hawaiʻi, seen here', 'kalo')
      + '<p>iNaturalist users have logged ' + n(lr.o) + ' checked sighting' + (lr.o === 1 ? '' : 's') + ' of ' + lr.k + ' species found nowhere else on Earth inside ' + esc(e.name) + '. The most seen:' + window._cultureCite(ctx, 'inat') + '</p>'
      + '<div class="cc-list">' + 'PBFSIO'.split('').filter(function(g){ return by[g]; }).map(function(g){
          var drawn = by[g].some(window._cultureLifeArt);
          return '<div class="cc-pl"><div><b>' + window.CULTURE_LIFE_GROUP[g] + '</b></div><small' + (drawn ? ' class="cc-drawn"' : '') + '>' + by[g].map(function(tx){
            var main = window._cultureLifeName(tx), sub = tx[0] ? tx[1] : (tx[1] ? tx[2] : '');
            var art = window._cultureLifeArt(tx), name = esc(main) + (sub && sub !== main ? ' (' + esc(sub) + ')' : '');
            return drawn ? '<span class="cc-sp">' + (art ? '<img src="' + art + '" alt="" width="40" height="40" loading="lazy">' : '') + name + '</span>' : name;
          }).join(drawn ? '' : ' · ') + '</small></div>';
        }).join('') + '</div>'
      + '<p class="cc-cite">Rare species whose locations iNaturalist hides are never listed. Sightings follow where people walk, so trails and shorelines count more than remote ridges.</p>';
  };
  // What the sources say about one ahupuaʻa: the name, the Māhele, ridge to shore, and the names inside.
  window._cultureSourcedHTML = function(ctx, e){
    var S = window._cultureSrc;
    if (!S) return '';   // About this place shows the loading line
    var row = S.ahupuaa[e.id]; if (!row) return '';
    var esc = window._cultureEsc, C = function(k){ return window._cultureCite(ctx, k); }, q = function(m){ return '“' + esc(m) + '”'; };
    var parts = row.s || [], h = '', many = parts.length > 1;
    var withQ = parts.filter(function(p){ return p.q; }); if (withQ.length) ctx.soeUrl = withQ[0].q;
    var ok = function(k){ return window._cultureOk(e.id, k); };
    var meant = parts.filter(function(p){ return p.mean; });
    if (meant.length && ok('name')){
      h += window._cultureH3(meant.length > 1 ? 'The names' : 'The name', 'ahupuaa')
        + meant.map(function(p){ return '<p class="cc-kv"><b>' + esc(p.n) + '</b> <i>' + q(p.mean) + '</i>' + C(p.by === 'PE' ? 'pe' : 'pem') + '</p>'; }).join('')
        + '<p class="cc-cite">' + (meant.every(function(p){ return p.by === 'PE'; }) ? 'The meaning of the words, from the Hawaiian Dictionary.' : 'The meaning Place Names of Hawaii gives for the name.') + '</p>';
    }
    parts.filter(function(p){ return p.okana; }).forEach(function(p){
      h += '<p>Called an ahupuaʻa today, ' + esc(p.n) + ' is recorded as an ʻokana, a larger division' + (typeof p.okana === 'string' ? ' holding ' + esc(p.okana) + ' lands' : ' holding several lands') + '.' + C('soe') + '</p>';
    });
    var mh = parts.filter(function(p){ return p.mahele; });
    if (mh.length && ok('mahele')){
      h += window._cultureH3('At the 1848 Māhele', 'mokupuni') + mh.map(function(p){
        var m = p.mahele, who = esc(m.who), it = many ? esc(p.n) : 'this land';
        return '<p>' + (m.k === 'gov' ? who + ' returned ' + it + ' to the King, and it became Government land.'
          : m.k === 'crown' ? (m.who ? who + ' returned ' + it + ' to the King, who kept it as Crown land.' : (many ? esc(p.n) : 'It') + ' was claimed as Crown land.')
          : (many ? esc(p.n) : 'It') + ' stayed with ' + who + (m.lca ? ', confirmed as Land Commission Award ' + esc(m.lca) : '') + (m.kul ? ', apart from ' + m.kul + ' kuleana' : '') + '.') + C('mah') + '</p>';
      }).join('') + '<p class="cc-cite">In the Māhele the King and 252 konohiki divided the lands between them, and most ahupuaʻa became Crown, Government or konohiki land.' + (mh.some(function(p){ return p.mahele.kul; }) ? ' Kuleana were small plots awarded to native tenants.' : '') + C('bg') + '</p>';
    }
    var env = [], n = function(x){ return window._cultureNum(Math.round(x / 10) * 10); };
    if (row.ft){ var lo = row.ft[0], hi = row.ft[1];
      env.push((lo < 20 ? 'Ground rises from the shore to about ' + n(hi) + ' ft.' : 'Ground runs from about ' + n(lo) + ' to ' + n(hi) + ' ft.' + (lo >= 100 ? ' It does not reach the shore.' : '')) + C('usgs')); }
    if (row.rain) env.push((row.rain[0] === row.rain[1] ? 'Average yearly rain is about ' + row.rain[0] + ' inches.' : 'Average yearly rain runs from under ' + row.rain[0] + ' inches where it is driest to over ' + row.rain[1] + ' where it is wettest.') + C('rain'));
    if (row.wai && row.wai.length) env.push('Streams: ' + row.wai.map(function(w){ return esc(w.n) + (w.p ? ' (flows all year)' : ' (not year-round)'); }).join(', ') + '.' + C('dar'));
    if (env.length && ok('land')) h += window._cultureH3('From ridge to shore', 'moku') + env.map(function(t){ return '<p>' + t + '</p>'; }).join('');
    var withPl = parts.filter(function(p){ return p.places && p.places.length; });
    if (withPl.length && ok('places')){
      var total = 0; parts.forEach(function(p){ total += p.count || 0; });
      h += window._cultureH3('Names recorded inside', 'ahupuaa_site')
        + '<p>The Soehren catalog lists ' + total + ' place name' + (total === 1 ? '' : 's') + ' inside ' + esc(withPl.map(function(p){ return p.n; }).join(' and ')) + '. Some of them, with the record each one appears in:' + C('soe') + '</p>'
        + '<div class="cc-list">' + withPl.map(function(p){ return p.places.map(function(x){
            return '<div class="cc-pl"><div><b>' + esc(x.n) + '</b>' + (x.mean ? ' <i>' + q(x.mean) + '</i>' + C(x.by === 'PE' ? 'pe' : 'pem') : '') + '</div><small>' + esc([x.f, window.CULTURE_REC[x.r]].filter(Boolean).join(' · ')) + '</small></div>';
          }).join(''); }).join('') + '</div>'
        + '<p class="cc-more">' + withPl.map(function(p){ return '<a href="' + esc(p.q) + '" target="_blank" rel="noopener">Every name recorded in ' + esc(p.n) + '</a>'; }).join(' · ') + '</p>';
    }
    return h;
  };
  window._cultureEsc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]; }); };
  window._cultureNum = function(n){ return Math.round(n).toLocaleString('en-US'); };
  window._cultureOrd = function(n){ var s = ['th','st','nd','rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  // One stroke style for the whole theme: 24-unit viewBox, 1.8 stroke, round caps and joins, currentColor
  // so a glyph on a filled chip flips to parchment. Land, water, plants, birds and geometry only. Every glyph and
  // its meaning is listed in CULTURE-OLD-MAPS-2026-09-19.md for the cultural review partner to approve.
  window.CULTURE_ICON = (function(){
    var g = function(d, w){ return '<svg viewBox="0 0 24 24" width="' + (w || 18) + '" height="' + (w || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
    var M = function(d){ return d + '<g transform="translate(24,0) scale(-1,1)">' + d + '</g>'; };
    var CREST = '<path d="M2.6 8.8L7.4 4.4l4.6 4.2 4.4-4.2 4.4 4.4"/>';
    var WEDGE = CREST + '<path d="M10.8 10.4h2.4l1.8 7.6c-2.2 1-4.4 1-6.6 0Z"/>';
    var WEDGE_WAVE = '<path d="M5 20.4c1.4-1.2 2.8-1.2 4.2 0s2.8 1.2 4.2 0 2.8-1.2 4.2 0"/>';
    var WEDGE_SITE = '<circle cx="12" cy="14.4" r="1"/>';
    var ULU_HALF = '<path d="M12 3.2C13.2 4.8 14 6.4 14.2 8c.2.9-.7 1.2-1.6 1.3 2.4.5 4.8 1.7 5.6 3.3.5 1.1-1.2 1.5-5 1.6 2.4 1 3.4 2.4 3 3.8-.5 1.3-2.2 1.8-4.2 1.6"/>';
    var NIU_HALF = '<path d="M12 18.2C8.8 15.4 5.6 11.4 4 7c3.6 1.8 6.6 5.6 8 11.2ZM12 18.2c-2.6-1.4-6-2.4-9-3.6 3.2-.6 6.4.6 9 3.6Z"/>';
    var KOAE_WING = '<path d="M12.8 8.6C15.6 7.8 18.6 9.4 20.8 13.6 17.4 13.6 14.6 11.8 12.8 9.6Z"/>';

    var ICON = {
      x:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
      speaker: g('<path d="M11 5L6 9H2.2v6H6l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.6 5.4a8.6 8.6 0 0 1 0 13.2"/>', 16),

      // Structure. These carry data, so they stay plain.
      wave: g('<path d="M2.6 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2.6 16c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>'),
      mokupuni: g('<path d="M3.6 13.8c-.8-3.4 2.4-6.6 6.8-6.8 2.6-.1 4 .8 6.2 1 2.4.2 4.4 1.2 4.6 3 .2 2.4-2.6 4.8-6.8 5.6-5 1-10-.2-10.8-2.8Z"/><path d="M6.4 13.2L9.6 8.8l2.8 3 2.4-2.2 3 3.4"/>'),
      moku: g('<path d="M2.8 12L7.6 5.4l4.4 5.4 4.4-5.6 4.8 6.8-.6 5.2c-5.6 1.8-11.6 1.8-17.2 0Z"/>'),
      ahupuaa: function(o){ o = o || {}; return g(WEDGE + (o.beach ? WEDGE_WAVE : '') + (o.site ? WEDGE_SITE : ''), o.w); },
      land: g(WEDGE),
      lokoia: g('<path d="M2.6 19h18.8"/><path d="M6.4 19c-1.7-5.6 1.2-11 5.6-11 3.5 0 6.2 3.4 5.9 7.4"/><path d="M8.4 14.6c1.2-1 2.4-1 3.6 0s2.4 1 3.6 0"/>'),
      step: [
        g('<path class="cf" d="M2.8 19.6L8.6 8.2l3.6 6 3.2-4.4 5.8 9.8Z"/>', 20),
        g('<path class="cf" d="M2.8 11.6L7.4 5.6l4.6 5.2 4.6-5.4 4.6 6.2-.6 5c-5.6 1.8-11.6 1.8-17.2 0Z"/>', 20),
        g('<path class="cf" d="M9.6 9.8h4.8l2.8 7.4c-3.2 1.4-6.8 1.4-10 0Z"/><path d="M3.2 8L7.6 4.4l4.4 3.4 4.4-3.4 4.4 3.6"/>', 20),
        g('<path class="cf" d="M2.8 12.6c2-2 4-2 6 0s4 2 6 0 4-2 6 0v7H2.8Z"/><path d="M2.8 8.2c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>', 20)
      ],

      // Plants
      kalo: g('<path d="M12 20.6c2.4-3.2 4.4-6.8 5-9.8.4-2.6-.4-5.2-2.2-5.2-1.6 0-2.4 1.4-2.8 3-.4-1.6-1.2-3-2.8-3-1.8 0-2.6 2.6-2.2 5.2.6 3 2.6 6.6 5 9.8Z"/><path d="M12 3.4v9"/><path d="M12 12.4v6.6M12 12.4L8.4 9.8M12 12.4l3.6-2.6"/>'),
      ulu: g(M(ULU_HALF) + '<path d="M12 4.8v16.6"/>'),
      ohia: g('<path d="M12.2 13.2L6.9 12.3M12.2 13.2L7.9 10M12.2 13.2L9.8 8.4M12.2 13.2V7.8M12.2 13.2L14.7 8.4M12.2 13.2L16.5 10M12.2 13.2L17.5 12.3"/><path d="M12.2 13.2v5.4"/><path d="M12.2 16c-1.8-1.4-4.4-1.2-5.6.6 1.4 1.6 4 1.6 5.6-.6Z"/>'),
      ilima: g('<path d="M11.3 10.7Q9.8 7.3 12 5.4Q14.2 7.3 12.7 10.7ZM10.5 12.3Q6.8 12.6 5.7 10Q8.2 8.5 11 10.9ZM11.8 13.5Q11 17.1 8.1 17.3Q7.5 14.5 10.6 12.6ZM13.4 12.6Q16.5 14.5 15.9 17.3Q13 17.1 12.2 13.5ZM13 10.9Q15.8 8.5 18.3 10Q17.2 12.6 13.5 12.3Z"/><circle cx="12" cy="12" r="1"/>'),
      mokihana: g('<circle cx="14.6" cy="7.2" r="2.2"/><circle cx="17.8" cy="9.8" r="2.1"/><circle cx="14.2" cy="11.4" r="2.1"/><path d="M11.6 13.2C8.6 12.6 5 14.2 3.6 17c3 .8 6.6-.8 8-3.8Z"/>'),
      hibiscus: g('<path d="M9.9 10.6Q6.5 7.8 9.4 4.7Q13.5 5.8 12.1 10ZM10 12.7Q6.3 15.1 4.2 11.3Q6.5 7.8 10.1 10.4ZM12 13.3Q13.1 17.6 8.9 18.4Q6.3 15.1 9.8 12.5ZM13.2 11.5Q17.6 11.8 17.1 16Q13.1 17.6 11.8 13.4ZM11.9 9.9Q13.5 5.8 17.4 7.6Q17.6 11.8 13.2 11.8Z"/><path d="M12.6 12.6L18.6 18.6"/><circle cx="19.8" cy="19.8" r="1.2"/>'),
      niu: g(M(NIU_HALF) + '<path d="M12 18.2v3"/>'),
      naupaka: g('<path d="M10.1 9.9Q6.9 11.5 5.3 10.7Q6.2 9.2 9.8 8.8ZM11.2 10.8Q9.5 14.1 7.8 14.4Q7.6 12.6 10.3 10.2ZM12.6 10.9Q13.2 14.5 12 15.8Q10.8 14.5 11.4 10.9ZM13.7 10.2Q16.4 12.6 16.2 14.4Q14.5 14.1 12.8 10.8ZM14.2 8.8Q17.8 9.2 18.7 10.7Q17.1 11.5 13.9 9.9Z"/><path d="M12 8.6V3.4"/>'),
      maile: g('<path d="M12 21.4C11 16.4 11 9.4 12.6 3.8"/><path d="M11.5 15.6C9.6 14.2 7.6 13 5.6 12.8 7 13.8 9 15.2 11.5 15.6ZM11.5 15.6C13.4 14.2 15.4 13 17.4 12.8 16 13.8 14 15.2 11.5 15.6Z"/><path d="M11.5 9.6C9.8 8.6 8.2 7.4 6.6 7 7.6 8 9.4 9.2 11.5 9.6ZM11.5 9.6C13.2 8.6 14.8 7.4 16.4 7 15.4 8 13.6 9.2 11.5 9.6Z"/>'),
      hala: g('<ellipse cx="12" cy="13.4" rx="6.4" ry="5.8"/><path d="M5.8 13c2.6 1.4 9.8 1.4 12.4 0"/><path d="M10 8.4v4.2M14 8.4v4.2M12 13.8v5"/><path d="M12 7.6V4.4M12 6L8.8 3.4M12 6l3.2-2.6"/>'),

      // Birds
      nene: g('<path d="M4.2 15.4c0-2.6 2.4-4 5.4-3.8 3.4.2 5.6 2 5.4 4.2-.2 2.2-3 3.4-6 3.2-3.2-.2-4.8-1.4-4.8-3.6Z"/><path d="M4.4 13.2L2.4 12"/><path d="M13.4 12.4c1.2-2.4 1.8-4 2.2-5.6"/><circle cx="16.6" cy="5.6" r="2"/><path d="M18.4 6.2L21 7"/><path d="M8.6 19v2.4M11.6 19v2.4"/>'),
      iiwi: g('<path d="M7.4 9.6c1.6-1.4 4.2-1.2 6.2.2 2.2 1.6 3 4 2 5.6-1.2 1.8-4.2 2.2-6.6 1-2.4-1.2-3.4-3.4-2.6-5.2.2-.6.6-1.2 1-1.6Z"/><path d="M7.8 9.8C5.4 10.2 3.6 12.4 3.2 15.4"/><path d="M15.6 15.2L19.8 18.8"/><path d="M10.4 16.4v3M13 16.2v3"/>'),
      pueo: g('<path d="M12 4.4c3.4 0 6 3 6 7 0 4.4-2.4 8.2-6 8.2s-6-3.8-6-8.2c0-4 2.6-7 6-7Z"/><circle cx="9.9" cy="9.6" r="1.4"/><circle cx="14.1" cy="9.6" r="1.4"/><path d="M11 11.8L12 13.2l1-1.4"/><path d="M10.2 19.4v1.8M13.8 19.4v1.8"/>'),
      koae: g(M(KOAE_WING) + '<path d="M12 5.6c.9 0 1.3.9 1.3 2.6 0 2.9-.6 5.6-1.3 7.2-.7-1.6-1.3-4.3-1.3-7.2 0-1.7.4-2.6 1.3-2.6Z"/><path d="M12 5.6V3.2"/><path d="M11.7 15.2C11.2 17.6 10.6 19.6 9.8 21.4M12.3 15.2c.5 2.4 1.1 4.4 1.9 6.2"/>'),
      kolea: g('<path d="M4.6 14.4c0-2.2 2.2-3.6 5-3.4 2.8.2 4.8 1.8 4.8 4 0 2-2.4 3-5.2 2.8-2.8-.2-4.6-1.4-4.6-3.4Z"/><path d="M5 12.6L2.6 11.2"/><circle cx="15.6" cy="9.2" r="2.6"/><path d="M18 10L20.6 10.8"/><path d="M8.8 17.8v3.4M11.4 17.8v3.4"/>'),
      strelitzia: g('<path d="M3.2 14.4c3-1.6 7-2 10.6-1-2 2.8-5.6 4-9.2 3.2-1-.2-1.4-1-1.4-2.2Z"/><path d="M13.2 13.2C13.6 10 14.4 7 15.6 4.4c.8 3 .6 6.2-.6 9.2ZM13.4 13.4C15 11 17 9 19.2 7.4c-.6 3-2.4 5.6-4.8 7.2ZM13.6 13.8C15.6 12.8 18 12.4 20.4 12.6c-1.8 1.8-4.4 2.6-6.8 2Z"/><path d="M3.6 16.4c-.2 1.8.4 3.4 1.6 4.8"/>'),

      island: {}
    };
    ICON.island.kauai = ICON.mokihana;
    ICON.island.oahu = ICON.ilima;
    ICON.island.maui = g('<path d="M12 6.8Q8.5 5.3 8 9.1Q5 11.4 8 13.7Q8.5 17.5 12 16Q15.5 17.5 16 13.7Q19 11.4 16 9.1Q15.5 5.3 12 6.8Z"/><path d="M14.2 13.2C11.6 14.4 9 12.8 9.4 10.4 9.8 8.2 12.6 7.2 14.6 8.6"/><path d="M12 16.2v5"/><path d="M12.2 19.2c-1.4-1.3-3.4-1.2-4.6.2 1.2 1.3 3.2 1.3 4.6-.2Z"/>');
    ICON.island.hawaii = ICON.ohia;
    ICON.leaf = ICON.kalo;
    return ICON;
  })();
  // THE DRAWN SET, traced. These are the artwork sheet's own strokes run through potrace, not a redraw
  // of them: the paths ARE the drawing. Filled rather than stroked, so one colour still follows
  // currentColor and a glyph on an ink chip flips to parchment the way the line set did. They carry real
  // detail, so they are asked for at 20px and up; below that the line set reads better and still serves
  // the map pins and the tab bar, which the theme does not touch.
  window.CULTURE_ART = (function(){
    var G = {"wave":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M830 1690 c-8 -5 -36 -14 -62 -20 -26 -7 -53 -19 -59 -26 -6 -8 -17 -14 -24 -14 -6 0 -54 -39 -106 -86 -90 -82 -114 -99 -169 -124 -66 -30 -75 -37 -78 -59 -6 -38 73 -73 93 -41 3 6 14 10 24 10 10 0 37 15 61 33 24 17 50 37 59 42 9 6 47 38 85 73 97 88 160 117 256 117 100 0 145 -23 265 -135 102 -94 115 -100 219 -100 102 0 127 12 230 111 90 86 95 89 140 89 43 0 51 -5 121 -69 132 -120 257 -163 320 -108 29 25 30 25 11 46 -12 14 -31 21 -53 21 -54 0 -135 43 -206 110 -90 84 -148 114 -209 107 -58 -7 -80 -22 -166 -106 -37 -37 -74 -70 -82 -74 -8 -4 -26 -14 -40 -22 -68 -40 -142 -13 -240 89 -24 25 -48 46 -52 46 -4 0 -28 16 -53 35 -25 19 -61 37 -80 41 -19 3 -35 10 -35 15 0 11 -150 11 -170 -1z\"/> <path d=\"M830 1241 c-8 -5 -40 -20 -70 -35 -49 -23 -119 -77 -216 -164 -17 -16 -46 -34 -65 -41 -19 -7 -43 -17 -54 -22 -11 -4 -36 -10 -55 -11 -29 -3 -35 -7 -35 -27 0 -74 144 -77 231 -5 24 19 45 34 49 34 4 0 35 28 69 61 76 77 150 114 226 114 57 0 134 -29 159 -59 8 -9 17 -16 22 -16 5 0 33 -24 61 -52 75 -75 108 -91 206 -96 101 -6 158 9 211 54 21 19 43 34 48 34 4 0 13 10 18 22 15 32 102 83 119 69 7 -6 16 -8 19 -5 4 4 36 -21 73 -55 95 -89 155 -114 261 -109 87 5 123 22 123 58 0 30 -22 38 -122 42 -81 3 -103 8 -127 26 -17 12 -33 22 -37 22 -3 0 -33 25 -66 55 -94 84 -184 86 -263 5 -21 -22 -43 -40 -48 -40 -5 0 -27 -16 -48 -35 -22 -19 -48 -35 -58 -35 -11 0 -23 -4 -26 -10 -25 -40 -164 12 -240 90 -65 68 -123 107 -168 115 -21 4 -40 11 -43 16 -7 11 -134 11 -154 0z\"/>"},"mokupuni":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1063 2025 c-34 -35 -65 -81 -85 -124 -28 -63 -34 -70 -72 -81 -22 -7 -50 -16 -61 -21 -11 -4 -31 -11 -43 -14 -42 -12 -140 -119 -153 -167 -25 -95 -87 -198 -118 -198 -9 0 -30 -13 -46 -30 -16 -16 -38 -30 -50 -30 -80 0 -154 -144 -108 -210 13 -18 18 -46 18 -105 0 -90 14 -117 83 -164 20 -13 39 -27 42 -30 13 -16 68 -32 133 -37 40 -4 79 -12 87 -18 24 -18 83 -46 115 -54 20 -6 32 -16 35 -33 26 -114 126 -219 209 -219 30 0 110 38 127 60 9 11 32 14 95 12 67 -2 91 2 119 17 40 22 67 36 125 62 23 11 50 35 64 56 37 57 63 83 81 83 10 0 30 10 45 22 24 18 46 23 135 28 59 4 114 12 121 18 73 62 119 95 144 106 42 18 94 72 100 104 3 15 15 44 25 64 29 53 27 128 -3 156 -13 12 -27 22 -31 22 -11 0 -76 51 -76 60 0 10 -59 70 -67 70 -4 0 -14 7 -24 16 -9 8 -53 22 -97 29 -79 14 -159 51 -209 98 -19 17 -23 31 -23 85 0 61 -2 66 -36 98 -19 19 -41 34 -48 34 -7 0 -47 33 -90 74 -62 60 -86 76 -126 86 -35 8 -67 27 -117 71 -63 55 -71 59 -117 59 -47 0 -53 -3 -103 -55z m171 -68 c17 -18 47 -39 66 -47 19 -8 37 -17 40 -20 3 -3 24 -12 47 -19 28 -9 67 -37 111 -80 38 -36 81 -74 95 -84 23 -15 27 -25 27 -65 0 -65 51 -162 85 -162 6 0 26 -11 44 -24 17 -13 52 -27 76 -31 25 -3 47 -10 50 -14 2 -5 31 -12 62 -16 60 -7 122 -56 138 -106 4 -11 12 -19 18 -19 16 0 87 -59 87 -72 0 -5 -11 -23 -25 -40 -14 -16 -25 -39 -25 -51 0 -37 -10 -62 -29 -72 -10 -6 -35 -19 -57 -30 -21 -11 -43 -26 -47 -32 -4 -7 -13 -13 -19 -13 -7 0 -24 -12 -39 -26 -25 -23 -36 -26 -117 -29 -58 -2 -98 -8 -113 -18 -13 -8 -35 -18 -49 -22 -37 -12 -99 -55 -105 -75 -8 -25 -76 -90 -94 -90 -8 0 -33 -12 -55 -28 -34 -23 -51 -27 -125 -30 -47 -2 -90 -8 -95 -13 -6 -5 -16 -9 -24 -9 -8 0 -36 -11 -64 -25 -61 -31 -60 -31 -98 2 -43 36 -75 90 -83 137 -8 51 -30 73 -80 82 -23 3 -64 18 -90 31 -34 18 -66 26 -112 28 -58 2 -69 6 -118 44 -30 22 -59 41 -64 41 -6 0 -21 17 -33 37 -20 35 -21 39 -6 64 22 37 20 71 -5 103 -22 28 -20 96 2 96 6 0 22 9 36 20 14 11 33 20 42 20 9 0 29 14 44 30 16 17 35 30 43 30 21 0 74 41 74 58 0 8 11 27 25 44 14 16 25 40 25 53 0 51 14 85 54 129 24 25 46 46 50 46 4 0 19 8 32 19 13 10 44 22 69 26 26 3 49 13 52 21 3 8 12 14 19 14 8 0 18 10 23 23 5 13 23 44 40 69 17 25 31 50 31 55 0 5 16 26 35 47 43 47 80 45 129 -7z\"/> <path d=\"M1263 1744 c-16 -7 -163 -180 -163 -192 0 -10 -143 -152 -154 -152 -5 0 -30 -16 -56 -35 -26 -19 -50 -35 -54 -35 -3 0 -15 -8 -25 -17 -23 -22 -109 -84 -173 -125 -55 -35 -60 -48 -18 -48 17 0 30 5 30 10 0 6 7 10 16 10 20 0 150 64 164 81 3 3 34 22 70 42 110 62 320 261 320 303 0 4 16 22 36 41 42 39 57 33 89 -33 9 -19 19 -34 23 -34 4 0 13 -14 21 -31 18 -41 148 -171 189 -190 17 -7 32 -17 32 -20 0 -3 19 -12 43 -19 23 -8 54 -22 69 -32 14 -10 32 -18 40 -18 7 0 22 -7 32 -15 11 -8 26 -15 33 -15 8 0 33 -9 55 -20 44 -21 88 -26 88 -11 0 5 -10 13 -22 16 -13 4 -47 26 -77 48 -61 47 -79 58 -138 87 -24 12 -43 24 -43 28 0 5 -15 13 -34 20 -18 7 -41 21 -51 32 -10 11 -23 20 -30 20 -13 0 -85 72 -85 85 0 6 -20 35 -44 66 -24 31 -51 69 -59 85 -27 53 -85 85 -124 68z\"/>"},"island_fill":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1580 2020 c-56 -29 -82 -38 -142 -51 -32 -7 -58 -15 -58 -19 0 -4 -27 -13 -60 -20 -33 -7 -60 -16 -60 -20 0 -4 -18 -13 -40 -20 -22 -7 -40 -17 -40 -21 0 -4 -24 -10 -52 -14 -29 -4 -60 -13 -68 -20 -54 -47 -80 -75 -80 -87 -1 -33 -140 -64 -167 -37 -9 9 -21 8 -46 -5 -19 -9 -41 -16 -49 -16 -8 0 -23 -7 -34 -15 -10 -8 -33 -15 -50 -15 -53 0 -169 -45 -193 -74 -8 -9 -19 -16 -26 -16 -12 0 -35 -41 -35 -62 0 -19 -41 -98 -51 -98 -19 0 -10 -86 11 -105 11 -10 20 -23 20 -30 0 -7 9 -20 20 -30 16 -14 20 -31 20 -77 0 -32 4 -58 10 -58 6 0 10 -32 10 -76 0 -82 -3 -78 91 -160 13 -12 31 -34 39 -50 30 -57 50 -68 123 -72 51 -3 74 -9 88 -23 11 -11 32 -19 47 -19 16 0 36 -8 46 -19 13 -14 37 -19 118 -25 62 -4 108 -12 117 -20 41 -34 108 -55 199 -60 52 -3 99 -9 105 -14 23 -17 135 -35 181 -28 38 6 52 15 78 47 17 22 42 42 55 45 13 4 23 10 23 15 0 5 8 9 19 9 10 0 26 11 35 25 10 15 26 25 41 25 15 0 39 15 64 40 22 22 47 40 55 40 9 0 16 4 16 8 0 5 23 35 50 66 48 54 50 60 50 115 0 58 16 103 52 150 10 13 18 31 18 41 0 9 16 25 36 36 20 10 40 26 44 34 4 8 12 25 18 37 17 33 15 65 -8 114 -11 24 -20 64 -20 89 0 27 -7 54 -18 67 -18 24 -87 63 -110 63 -8 0 -32 16 -55 35 -29 25 -50 35 -74 35 -48 0 -66 12 -117 79 -37 47 -46 67 -46 99 0 29 -7 47 -27 70 -16 16 -40 49 -55 71 -32 47 -58 51 -118 21z\"/>"},"moku":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1410 1770 c-23 -23 -45 -51 -49 -63 -5 -12 -32 -53 -60 -90 -28 -37 -51 -72 -51 -77 0 -5 -9 -14 -20 -20 -11 -6 -20 -16 -20 -23 -1 -16 -78 -97 -93 -97 -7 0 -37 27 -68 60 -52 56 -58 60 -101 60 -48 0 -37 9 -181 -150 -12 -14 -24 -30 -27 -37 -8 -20 -172 -183 -184 -183 -6 0 -33 -24 -61 -53 -27 -30 -58 -57 -68 -60 -9 -4 -20 -14 -24 -24 -4 -10 -21 -32 -37 -49 -62 -63 -72 -106 -33 -142 33 -31 127 -41 465 -49 156 -3 285 -10 288 -15 8 -12 484 -10 484 2 0 6 59 10 156 10 224 0 442 17 481 37 61 30 56 92 -16 186 -26 35 -50 71 -54 80 -3 9 -11 17 -16 17 -6 0 -18 16 -27 36 -10 20 -49 67 -88 103 -161 152 -276 279 -276 305 0 14 -128 196 -164 234 -56 58 -99 59 -156 2z m114 -75 c6 -11 32 -50 59 -86 26 -37 47 -72 47 -78 0 -6 7 -14 15 -17 8 -4 15 -11 15 -16 0 -6 16 -32 35 -58 19 -26 35 -51 35 -54 0 -8 106 -112 199 -194 39 -35 71 -69 71 -75 0 -7 9 -18 20 -25 11 -7 20 -17 20 -22 0 -6 24 -43 54 -83 76 -101 76 -111 1 -115 -32 -2 -66 -8 -74 -15 -21 -18 -1455 -17 -1473 1 -6 6 -35 12 -63 12 -104 0 -93 18 171 256 82 75 214 222 240 268 6 11 23 24 39 29 31 11 23 17 112 -86 24 -29 39 -37 65 -37 46 1 59 14 210 201 7 8 21 31 32 50 10 19 36 55 57 81 22 26 39 51 39 55 0 35 56 41 74 8z\"/>"},"moku_fill":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1473 1723 c-15 -16 -57 -66 -93 -112 -36 -47 -75 -95 -87 -108 -13 -13 -23 -27 -23 -31 0 -12 -89 -102 -101 -102 -13 0 -89 75 -89 88 0 15 -75 79 -99 85 -38 9 -65 -7 -142 -90 -41 -43 -179 -185 -307 -315 -216 -220 -233 -240 -230 -270 2 -25 9 -33 33 -40 44 -13 1853 -15 1890 -2 38 13 46 56 17 88 -11 11 -31 41 -43 66 -13 25 -41 72 -64 105 -22 33 -47 74 -56 90 -9 17 -61 71 -117 120 -55 50 -100 94 -101 98 -1 5 -21 35 -46 67 -25 32 -45 63 -45 69 0 6 -4 11 -9 11 -6 0 -16 11 -23 24 -21 39 -127 165 -148 176 -36 19 -86 12 -117 -17z\"/>"},"ahupuaa":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1080 2040 c-41 -22 -82 -40 -92 -40 -9 0 -18 -5 -20 -11 -2 -6 -36 -11 -87 -11 -46 0 -88 5 -94 11 -17 17 -168 13 -191 -4 -11 -8 -27 -15 -35 -15 -9 0 -29 -7 -45 -15 -15 -8 -32 -15 -36 -15 -5 0 -21 -5 -37 -12 -15 -6 -46 -16 -67 -22 -55 -15 -67 -38 -36 -71 23 -25 54 -33 64 -16 3 5 26 12 51 15 24 4 47 11 50 17 4 5 14 9 23 9 10 0 36 10 57 22 48 26 191 32 218 10 10 -9 39 -13 82 -11 l67 2 25 -49 c14 -27 31 -62 39 -77 8 -16 17 -46 20 -68 4 -22 10 -42 15 -45 4 -2 6 -11 2 -19 -3 -9 -1 -21 5 -28 5 -6 12 -37 16 -67 4 -30 11 -59 15 -65 5 -5 11 -35 15 -65 4 -30 11 -59 15 -65 4 -5 14 -39 21 -75 7 -36 16 -69 21 -75 4 -5 10 -28 14 -50 4 -22 11 -44 15 -50 4 -5 14 -37 21 -70 7 -33 15 -64 19 -70 4 -5 11 -28 15 -50 4 -22 10 -44 15 -50 4 -5 10 -26 14 -46 19 -107 119 -92 146 22 7 30 16 59 20 64 5 6 11 27 15 48 4 20 11 37 15 37 4 0 11 17 15 38 4 20 11 42 17 49 5 7 7 17 4 22 -4 5 -2 12 3 15 5 4 12 24 16 46 4 22 10 42 15 45 4 3 11 25 14 50 4 24 11 47 16 50 4 3 14 29 20 57 7 29 16 58 20 63 4 6 11 26 15 45 4 19 11 40 15 45 4 6 13 28 19 50 13 41 22 66 47 120 7 17 18 49 24 72 6 23 15 45 20 48 6 3 10 14 10 24 0 9 6 26 14 36 13 19 16 18 76 -13 34 -18 82 -35 108 -39 26 -3 49 -10 52 -14 3 -4 50 -11 105 -15 88 -6 102 -4 115 11 20 24 2 48 -46 60 -21 6 -43 13 -49 16 -5 4 -43 10 -83 13 -61 6 -90 16 -179 62 l-106 54 -113 0 c-62 0 -115 4 -118 9 -3 4 -37 11 -76 15 -38 4 -70 11 -70 15 0 4 -17 13 -37 20 -21 8 -41 19 -45 25 -4 6 -40 12 -80 13 -68 2 -78 -1 -148 -37z m240 -95 c75 -37 76 -38 223 -43 177 -6 179 -8 123 -116 -20 -37 -38 -83 -42 -102 -3 -19 -10 -37 -15 -40 -5 -2 -13 -24 -19 -47 -10 -37 -21 -67 -50 -128 -4 -8 -13 -42 -20 -75 -7 -32 -16 -63 -20 -69 -4 -5 -11 -25 -15 -43 -4 -18 -13 -45 -21 -60 -8 -15 -14 -35 -14 -44 0 -9 -4 -19 -9 -22 -4 -3 -14 -34 -21 -68 -6 -35 -15 -67 -20 -73 -4 -5 -11 -25 -15 -43 -3 -17 -11 -32 -16 -32 -5 0 -9 -13 -9 -29 0 -17 -4 -33 -10 -36 -5 -3 -10 1 -10 9 0 9 -4 16 -9 16 -5 0 -11 23 -15 50 -4 28 -10 50 -15 50 -5 0 -14 28 -21 63 -7 34 -17 67 -21 72 -4 6 -11 30 -15 53 -4 23 -10 45 -15 47 -4 3 -13 39 -20 80 -7 41 -16 75 -20 75 -4 0 -10 30 -14 68 -4 37 -10 72 -15 77 -4 6 -13 42 -20 80 -7 39 -16 75 -20 80 -4 6 -11 26 -15 45 -4 19 -11 41 -16 50 -18 33 -49 113 -49 126 0 8 8 14 18 14 9 0 40 12 67 25 28 14 58 25 68 25 9 0 17 5 17 10 0 6 7 7 18 2 9 -5 51 -26 92 -47z\"/> <path d=\"M412 824 c-12 -8 -22 -26 -22 -39 0 -24 1 -24 93 -24 91 1 94 0 177 -44 178 -95 242 -126 275 -133 19 -3 35 -10 35 -15 0 -4 21 -11 48 -14 26 -3 55 -10 64 -15 19 -11 205 -30 286 -30 28 0 52 -4 52 -10 0 -13 107 -13 115 0 3 6 35 10 70 10 84 0 157 15 225 46 93 43 124 60 172 97 20 15 40 27 45 26 4 -1 21 3 36 9 16 7 35 12 43 12 21 0 64 30 64 45 0 20 -50 49 -63 36 -6 -6 -22 -11 -36 -11 -29 0 -91 -21 -91 -31 0 -4 -13 -10 -30 -14 -16 -4 -30 -10 -30 -14 0 -12 -162 -91 -187 -91 -12 0 -25 -5 -29 -11 -3 -6 -17 -9 -30 -6 -14 2 -27 0 -30 -4 -6 -11 -378 -12 -388 -2 -4 4 -25 6 -47 4 -22 -1 -45 2 -52 7 -7 5 -41 12 -76 16 -35 3 -69 10 -75 15 -6 5 -27 12 -46 16 -19 4 -41 12 -47 17 -7 6 -13 8 -13 5 0 -3 -33 12 -72 33 -40 22 -98 52 -128 67 -30 15 -57 31 -60 35 -21 28 -212 37 -248 12z\"/>"},"ahupuaa_beach":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1065 2209 c-27 -16 -62 -35 -77 -41 -16 -7 -28 -16 -28 -20 0 -4 -21 -10 -47 -14 -27 -3 -54 -11 -60 -16 -9 -7 -18 -6 -30 3 -30 26 -231 19 -270 -8 -17 -13 -36 -23 -41 -23 -6 0 -23 -7 -39 -14 -41 -22 -66 -29 -88 -27 -38 2 -71 -33 -57 -63 10 -23 17 -26 66 -26 30 0 67 6 83 14 159 79 165 81 221 79 30 -2 60 -7 66 -12 6 -5 31 -11 56 -13 36 -2 47 -8 56 -28 36 -78 44 -98 50 -125 4 -16 10 -34 14 -40 5 -5 14 -39 20 -75 7 -36 16 -69 21 -75 4 -5 10 -28 14 -50 4 -22 11 -44 15 -50 5 -5 14 -45 21 -87 7 -43 16 -78 20 -78 4 0 10 -25 14 -55 3 -30 10 -57 15 -60 4 -2 13 -35 20 -72 7 -38 16 -72 20 -78 5 -5 14 -39 20 -75 6 -36 15 -69 20 -75 4 -5 11 -26 15 -45 4 -19 11 -41 16 -50 5 -8 13 -27 19 -42 17 -49 79 -54 100 -8 4 8 12 24 17 35 6 12 16 47 23 78 7 31 17 57 22 57 4 0 8 12 8 28 0 15 7 40 15 56 8 15 13 32 10 36 -3 5 -1 11 4 14 5 3 12 23 16 43 4 21 11 43 16 49 5 6 14 38 20 70 9 54 20 86 55 154 7 14 15 42 19 63 4 20 11 39 15 42 5 3 11 23 15 45 4 22 10 40 14 40 4 0 13 25 20 55 7 30 16 55 21 55 4 0 11 17 15 38 4 20 10 42 14 47 4 6 13 28 20 50 7 22 19 54 26 70 8 17 16 38 20 49 5 17 7 17 23 4 9 -8 40 -25 67 -37 28 -12 58 -27 67 -32 10 -5 57 -12 105 -15 49 -4 93 -10 98 -14 22 -16 123 -19 144 -4 49 35 7 77 -90 90 -27 4 -52 11 -55 15 -3 5 -34 9 -70 9 -70 0 -154 17 -154 31 0 5 -5 9 -11 9 -6 0 -24 9 -39 20 -16 11 -42 23 -59 26 -17 4 -31 10 -31 14 0 5 -84 10 -187 12 l-188 3 -67 38 c-85 47 -132 48 -203 6z m192 -106 l68 -37 157 0 157 -1 -6 -25 c-3 -14 -9 -29 -13 -35 -4 -5 -13 -28 -19 -50 -7 -22 -16 -49 -21 -60 -5 -11 -15 -36 -24 -55 -8 -19 -20 -54 -26 -77 -6 -23 -15 -45 -19 -48 -5 -3 -12 -23 -16 -45 -4 -22 -10 -42 -15 -45 -4 -3 -11 -22 -15 -42 -4 -21 -15 -57 -26 -80 -10 -23 -19 -48 -19 -55 0 -7 -6 -25 -14 -40 -8 -15 -17 -42 -21 -60 -4 -18 -11 -38 -15 -43 -5 -6 -14 -33 -21 -60 -6 -28 -15 -54 -20 -60 -4 -5 -10 -27 -14 -48 -4 -20 -11 -39 -15 -42 -5 -3 -14 -30 -21 -60 -14 -65 -24 -70 -33 -17 -3 21 -12 51 -20 68 -8 16 -17 53 -21 81 -4 29 -11 55 -15 58 -5 3 -11 24 -15 48 -4 23 -12 48 -17 54 -6 7 -8 19 -5 28 4 8 2 17 -2 20 -5 2 -12 25 -15 50 -4 24 -11 47 -16 50 -4 3 -13 43 -20 90 -7 47 -16 87 -20 90 -5 3 -11 23 -15 45 -4 22 -10 40 -14 40 -4 0 -13 34 -20 75 -8 41 -18 75 -22 75 -5 0 -9 7 -9 16 0 8 -8 34 -19 57 -39 86 -42 80 61 131 113 55 128 56 215 9z\"/> <path d=\"M405 953 c-31 -8 -45 -23 -45 -49 0 -23 3 -24 74 -24 46 0 84 -6 102 -15 16 -8 37 -15 47 -15 9 0 17 -4 17 -10 0 -5 15 -16 33 -25 45 -21 141 -76 147 -84 3 -4 26 -13 53 -21 26 -7 50 -16 53 -21 3 -5 27 -11 54 -15 28 -4 50 -10 50 -13 0 -9 160 -31 219 -31 22 0 41 -4 41 -10 0 -6 55 -10 144 -10 86 0 147 4 151 10 3 6 19 10 34 10 54 0 174 48 286 115 72 43 119 64 154 67 75 7 62 68 -14 68 -41 0 -65 -8 -155 -55 -25 -13 -74 -38 -110 -55 -36 -18 -73 -36 -82 -41 -70 -36 -537 -36 -583 0 -5 5 -34 11 -64 14 -29 4 -58 10 -65 15 -6 5 -36 15 -66 22 -30 7 -57 16 -60 19 -3 4 -16 12 -30 19 -14 7 -47 25 -75 42 -27 16 -70 39 -95 51 -25 12 -54 26 -64 31 -23 12 -122 19 -151 11z\"/> <path d=\"M1115 495 c-22 -12 -61 -34 -87 -49 -52 -29 -84 -28 -127 6 -30 23 -44 23 -67 -3 -18 -21 -18 -21 23 -60 26 -24 52 -39 68 -39 14 0 34 -6 45 -12 15 -9 23 -10 28 -2 4 6 20 14 36 18 17 4 42 16 57 27 15 10 32 19 38 19 6 0 11 5 11 10 0 18 74 10 100 -10 14 -11 29 -20 33 -20 5 0 25 -12 44 -27 31 -24 46 -28 103 -28 64 0 140 26 140 48 0 4 12 12 26 17 20 8 25 16 22 36 -4 39 -28 50 -64 31 -27 -15 -52 -27 -99 -49 -15 -6 -32 -3 -66 15 -71 38 -94 51 -99 59 -3 4 -33 13 -65 21 -57 13 -62 13 -100 -8z\"/>"},"ahupuaa_site":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1108 2063 c-10 -2 -18 -9 -18 -14 0 -5 -6 -9 -14 -9 -7 0 -24 -8 -37 -19 -13 -10 -40 -22 -59 -26 -19 -4 -41 -12 -49 -19 -9 -7 -69 -11 -170 -11 -128 0 -161 -3 -186 -17 -16 -9 -41 -22 -55 -29 -14 -6 -37 -17 -51 -25 -14 -7 -46 -16 -70 -20 -66 -10 -92 -47 -57 -82 14 -14 94 -16 102 -3 3 5 22 12 41 15 19 4 70 24 113 45 l77 39 104 -11 105 -12 22 -45 c45 -92 62 -136 74 -190 7 -30 16 -59 20 -65 4 -5 11 -29 15 -52 4 -24 11 -45 15 -48 5 -3 7 -12 3 -20 -3 -9 -1 -21 5 -28 5 -6 13 -32 17 -57 4 -24 11 -51 16 -60 4 -8 13 -44 19 -80 7 -36 15 -69 20 -75 4 -5 13 -39 20 -75 6 -36 15 -69 20 -75 4 -5 13 -40 20 -78 7 -37 16 -70 21 -73 5 -3 9 -13 9 -22 0 -9 10 -37 23 -62 20 -40 26 -45 57 -45 31 0 37 5 57 45 13 25 23 53 23 62 0 9 4 19 9 22 4 3 14 34 21 68 7 35 19 72 26 83 7 11 16 37 19 58 4 20 11 37 15 37 4 0 13 27 20 60 7 33 17 60 21 60 5 0 9 6 9 14 0 8 5 27 12 43 6 15 12 30 12 33 1 3 4 10 7 15 4 6 10 26 14 45 4 19 11 40 15 45 5 6 14 33 21 60 7 28 18 59 25 70 6 11 15 36 19 55 4 19 11 40 14 45 4 6 13 30 20 55 14 51 25 79 52 132 10 20 19 44 19 52 0 24 18 19 75 -19 29 -18 65 -39 81 -46 16 -6 38 -15 49 -20 11 -4 50 -10 88 -13 37 -3 96 -9 131 -12 71 -7 81 -1 71 46 -6 26 -11 29 -63 36 -31 3 -61 10 -67 14 -5 4 -45 11 -87 15 -68 6 -83 11 -125 43 -98 75 -99 75 -301 78 -100 1 -188 6 -195 12 -7 5 -30 13 -52 17 -22 3 -54 15 -71 26 -30 18 -109 24 -156 12z m92 -83 c0 -5 8 -10 18 -10 10 0 36 -9 57 -21 43 -22 169 -38 308 -39 80 0 85 -3 64 -35 -7 -11 -19 -40 -27 -65 -7 -25 -17 -49 -20 -55 -4 -5 -13 -32 -20 -60 -7 -27 -16 -54 -20 -60 -4 -5 -11 -26 -15 -45 -4 -19 -13 -45 -21 -57 -8 -12 -14 -28 -14 -35 0 -7 -6 -24 -13 -38 -7 -14 -19 -45 -27 -70 -7 -25 -17 -49 -21 -55 -4 -5 -10 -26 -14 -45 -4 -19 -16 -54 -26 -78 -11 -23 -22 -57 -26 -75 -3 -17 -9 -36 -14 -42 -4 -5 -10 -27 -14 -48 -4 -20 -11 -39 -15 -42 -5 -3 -14 -30 -21 -61 -7 -30 -16 -57 -21 -60 -4 -3 -8 -14 -8 -25 0 -10 -4 -19 -10 -19 -5 0 -10 13 -10 29 0 16 -7 42 -15 57 -8 16 -15 40 -15 54 0 14 -7 37 -14 52 -8 16 -18 49 -22 75 -4 27 -10 50 -15 53 -4 3 -13 39 -20 80 -6 41 -15 80 -19 85 -4 6 -13 40 -21 78 -7 37 -16 67 -21 67 -4 0 -8 10 -8 22 0 22 -16 80 -30 108 -4 9 -11 31 -15 50 -4 19 -12 41 -17 48 -6 6 -7 12 -3 12 4 0 3 6 -3 13 -5 6 -13 28 -17 47 -4 19 -11 40 -15 45 -4 6 -12 23 -17 40 -9 28 -8 31 36 54 25 13 69 36 96 51 53 29 85 37 85 20z\"/> <path d=\"M1260 1450 c-43 -43 -1 -118 59 -103 34 8 32 5 38 51 8 62 -53 96 -97 52z\"/> <path d=\"M411 783 c-40 -32 -3 -82 40 -55 23 15 66 16 74 2 3 -5 17 -10 31 -10 26 0 80 -24 190 -84 34 -19 76 -37 93 -41 17 -4 31 -10 31 -15 0 -4 17 -11 38 -15 20 -4 42 -10 47 -15 12 -9 152 -30 205 -30 22 0 40 -4 40 -10 0 -13 237 -13 245 0 3 6 23 10 43 10 47 1 118 16 157 35 17 7 51 23 78 35 26 12 47 26 47 31 0 5 6 9 14 9 7 0 24 8 37 19 13 10 42 24 64 30 22 7 49 16 60 21 11 5 42 11 70 12 62 4 73 28 24 52 -35 17 -94 21 -103 7 -3 -4 -23 -11 -45 -15 -21 -3 -92 -33 -157 -66 -65 -33 -125 -60 -135 -60 -10 0 -19 -4 -21 -9 -8 -23 -248 -35 -406 -21 -83 7 -152 16 -152 20 0 4 -23 10 -51 13 -44 5 -133 44 -239 102 -92 51 -117 59 -205 63 -78 4 -93 2 -114 -15z\"/>"},"wedge_fill":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1126 2071 c-4 -6 -22 -11 -39 -12 -18 0 -54 -14 -82 -30 -27 -16 -66 -36 -85 -44 -19 -9 -44 -21 -55 -28 -13 -8 -70 -12 -165 -12 l-145 -1 -80 -42 c-44 -23 -89 -42 -101 -42 -21 0 -54 -28 -54 -47 0 -14 43 -49 60 -47 8 0 28 6 43 12 16 7 34 12 41 12 8 0 19 7 26 15 7 8 19 15 28 15 8 0 30 9 48 21 31 19 43 20 133 14 l100 -8 25 -36 c14 -20 29 -51 32 -69 4 -17 10 -32 14 -32 4 0 13 -28 20 -62 7 -35 16 -67 20 -73 4 -5 13 -44 20 -85 7 -41 16 -81 20 -90 5 -8 14 -49 20 -90 7 -41 16 -79 20 -85 4 -5 13 -44 20 -85 7 -41 16 -79 20 -85 4 -5 14 -46 20 -90 7 -44 16 -84 20 -90 5 -5 11 -31 15 -58 4 -26 11 -50 16 -52 4 -3 6 -12 2 -20 -3 -9 -1 -21 5 -28 5 -6 13 -28 16 -47 4 -19 11 -44 15 -55 5 -11 14 -39 21 -62 24 -78 94 -65 119 23 8 27 17 54 22 59 4 6 13 33 20 60 6 28 15 55 19 60 4 6 13 33 20 60 7 28 16 55 20 60 4 6 13 33 20 60 7 28 17 55 21 60 4 6 10 28 14 50 4 22 11 45 16 50 4 6 13 33 20 60 6 28 15 55 20 60 4 6 13 33 20 60 7 28 18 59 25 70 6 11 15 36 19 55 4 19 11 40 15 45 4 6 11 28 14 50 4 22 15 56 25 75 10 20 22 51 26 70 4 19 11 40 15 45 4 6 13 33 20 60 7 28 22 62 32 77 l18 26 40 -19 c21 -10 46 -19 55 -19 8 0 15 -4 15 -9 0 -4 56 -10 125 -13 70 -3 131 -10 137 -16 6 -6 16 -8 23 -6 7 3 16 1 20 -5 9 -16 81 -13 95 4 31 37 -14 73 -120 95 -36 7 -69 16 -75 20 -5 4 -53 10 -105 12 -78 4 -104 10 -146 31 -29 15 -58 27 -66 27 -8 0 -19 5 -25 11 -7 7 -54 10 -124 10 -107 -1 -192 10 -231 30 -10 5 -26 9 -36 9 -11 0 -40 11 -66 25 -26 14 -55 25 -65 25 -9 0 -22 5 -28 11 -8 8 -13 8 -17 0z m72 -111 c5 -15 82 -50 111 -50 27 0 96 -21 107 -33 4 -4 53 -7 110 -7 111 0 118 -5 77 -65 -7 -11 -13 -26 -13 -33 0 -8 -7 -29 -16 -48 -9 -18 -22 -52 -28 -76 l-13 -43 -64 -2 c-82 -3 -197 -22 -205 -34 -7 -11 -97 -12 -109 -1 -10 9 -99 30 -145 34 -22 3 -27 11 -40 65 -9 34 -19 65 -23 69 -4 4 -7 14 -7 22 0 8 -11 36 -24 62 -27 53 -25 59 29 77 17 6 57 27 90 47 53 32 65 36 110 31 27 -2 51 -9 53 -15z\"/>"},"shore":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1410 1567 c-14 -6 -31 -20 -38 -29 -7 -10 -18 -18 -23 -18 -6 0 -27 -14 -48 -30 -96 -77 -188 -92 -263 -42 -63 42 -81 54 -128 90 -36 27 -52 32 -96 32 -72 0 -88 -8 -169 -82 -90 -83 -141 -108 -230 -115 -76 -6 -92 -13 -90 -41 2 -27 14 -42 36 -42 10 0 19 -4 19 -10 0 -5 18 -10 40 -10 22 0 40 4 40 8 0 5 26 15 57 22 57 12 136 63 194 124 13 14 29 26 35 26 6 0 17 7 24 15 14 17 70 21 70 5 0 -5 5 -10 11 -10 6 0 33 -18 59 -40 26 -22 51 -40 54 -40 4 0 21 -10 37 -22 27 -21 42 -23 137 -23 112 0 164 17 200 67 7 10 18 18 23 18 6 0 30 16 53 35 32 26 53 35 80 35 27 0 45 -8 75 -35 21 -19 43 -35 49 -35 6 0 17 -8 24 -17 32 -43 108 -68 208 -68 105 0 125 7 212 77 26 21 50 38 53 38 13 0 62 56 69 78 9 27 -8 52 -36 52 -11 0 -49 -25 -86 -55 -159 -130 -254 -137 -389 -28 -23 18 -46 33 -52 33 -5 0 -14 6 -18 13 -22 34 -139 49 -193 24z\"/> <path d=\"M2116 1231 c-38 -38 -80 -75 -95 -82 -14 -8 -29 -19 -34 -26 -4 -6 -26 -14 -50 -18 -23 -4 -48 -12 -55 -18 -10 -8 -19 -8 -31 0 -9 6 -36 14 -59 18 -23 3 -52 15 -66 26 -13 10 -27 19 -31 19 -4 0 -27 18 -52 40 -25 22 -52 40 -59 40 -7 0 -14 5 -16 10 -4 14 -70 24 -103 16 -14 -4 -58 -38 -98 -76 -40 -38 -85 -72 -100 -75 -15 -4 -30 -11 -33 -16 -21 -34 -172 10 -225 65 -13 14 -28 26 -33 26 -4 0 -21 11 -38 25 -16 14 -36 25 -44 25 -8 0 -14 5 -14 10 0 6 -18 10 -40 10 -22 0 -40 -4 -40 -10 0 -5 -7 -10 -16 -10 -8 0 -41 -25 -73 -55 -88 -84 -141 -108 -221 -102 -35 3 -66 10 -68 16 -5 16 -70 25 -86 12 -40 -34 54 -108 149 -118 98 -10 154 10 245 89 102 88 115 89 201 22 181 -140 322 -141 475 -2 82 74 101 84 123 64 10 -9 21 -16 25 -16 5 0 30 -18 56 -40 26 -22 53 -40 59 -40 6 0 11 -4 11 -8 0 -4 17 -14 38 -21 20 -8 40 -18 44 -24 9 -15 184 -15 199 1 7 6 21 12 30 12 10 0 40 18 68 40 28 22 54 40 59 40 12 0 52 44 52 58 0 7 9 17 20 24 11 7 20 18 20 24 0 6 6 17 13 23 15 11 16 38 3 59 -15 25 -43 10 -110 -57z\"/>"},"shore_fill":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1440 1601 c-29 -9 -65 -30 -142 -83 -32 -22 -77 -42 -109 -49 -30 -6 -64 -16 -76 -22 -17 -7 -29 -7 -45 1 -13 6 -39 14 -58 18 -19 3 -46 14 -60 24 -14 10 -41 25 -60 33 -19 9 -48 24 -65 33 -53 30 -64 34 -98 34 -37 0 -106 -32 -160 -72 -56 -44 -145 -87 -190 -94 -52 -8 -67 -19 -67 -50 0 -78 174 -45 300 56 51 41 91 60 124 60 27 0 96 -27 96 -38 0 -4 10 -12 23 -18 12 -6 36 -18 52 -27 83 -45 110 -52 208 -52 61 0 100 4 105 11 4 6 24 17 45 25 20 7 37 17 37 21 0 4 6 8 13 8 7 0 28 11 47 25 100 73 119 75 215 16 59 -37 104 -59 144 -72 20 -6 40 -15 46 -20 12 -12 162 -12 169 0 3 4 24 11 47 15 39 6 130 51 137 68 2 4 8 8 14 8 5 0 34 21 64 47 101 85 47 138 -62 61 -160 -113 -299 -134 -445 -65 -42 19 -79 40 -83 45 -9 15 -104 62 -123 61 -10 0 -29 -4 -43 -8z\"/> <path d=\"M1440 1341 c-30 -10 -99 -48 -120 -66 -29 -24 -105 -52 -161 -59 -85 -9 -155 9 -273 69 -121 62 -174 70 -219 35 -14 -11 -30 -20 -36 -20 -5 0 -14 -7 -19 -16 -15 -27 -124 -83 -162 -84 -15 0 -31 -5 -38 -12 -8 -8 -15 -8 -26 1 -36 30 -84 -5 -72 -52 10 -40 102 -134 139 -142 18 -4 38 -12 46 -19 20 -15 1462 -16 1482 0 8 6 36 17 62 24 81 22 205 156 196 211 -1 8 1 21 5 30 4 9 6 36 4 60 -3 43 -4 44 -36 42 -18 0 -50 -13 -71 -27 -20 -14 -42 -26 -48 -26 -6 0 -24 -7 -40 -15 -81 -42 -109 -49 -194 -49 -48 0 -93 4 -100 10 -8 6 -35 17 -61 24 -27 7 -48 16 -48 20 0 31 -160 78 -210 61z\"/>"},"kalo":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M878 2240 c-97 -29 -210 -158 -289 -330 -11 -25 -24 -54 -29 -65 -19 -40 -30 -112 -30 -194 0 -88 17 -211 29 -211 4 0 13 -24 21 -52 26 -102 193 -386 247 -421 7 -4 13 -13 13 -18 0 -13 115 -144 229 -261 118 -121 153 -124 250 -24 61 63 65 56 57 -116 -4 -84 -11 -157 -16 -162 -25 -25 6 -76 47 -76 37 0 46 26 51 143 2 62 9 117 14 124 5 7 8 58 7 114 l-3 102 40 36 c237 214 364 347 364 380 0 6 4 11 9 11 9 0 85 150 96 190 4 14 14 41 22 59 31 69 26 383 -7 426 -4 6 -15 35 -25 65 -10 30 -24 59 -31 63 -8 4 -14 13 -14 19 0 16 -99 135 -135 162 -66 50 -205 59 -277 19 -17 -10 -41 -24 -55 -31 -13 -8 -28 -25 -33 -38 -5 -13 -14 -24 -19 -24 -9 0 -16 -11 -61 -100 -42 -82 -50 -101 -50 -116 0 -30 -18 -12 -25 24 -3 20 -15 54 -26 75 -10 21 -19 44 -19 51 0 34 -114 159 -161 175 -37 13 -151 13 -191 1z m184 -94 c51 -39 104 -122 118 -186 7 -30 17 -65 23 -77 19 -42 -2 -36 -51 15 -63 65 -180 122 -248 122 -54 0 -48 -23 9 -35 73 -15 267 -163 267 -204 0 -11 -70 -3 -84 10 -13 12 -191 12 -214 0 -9 -5 -44 -17 -76 -27 -59 -18 -106 -47 -95 -58 5 -6 55 8 98 28 35 16 286 15 302 -1 7 -7 20 -13 29 -13 8 0 32 -5 54 -11 38 -11 38 -11 14 -23 -13 -7 -39 -16 -58 -19 -18 -4 -59 -19 -89 -33 -31 -14 -70 -33 -88 -41 -42 -19 -160 -127 -178 -164 -28 -53 -15 -50 62 16 42 36 82 65 90 65 7 0 13 5 13 10 0 6 5 10 10 10 6 0 27 10 48 23 20 13 71 34 112 47 41 13 81 28 88 33 9 7 12 -1 12 -33 0 -41 -4 -47 -94 -134 -110 -108 -160 -180 -181 -265 -19 -73 -14 -102 8 -49 9 21 27 53 41 71 15 19 26 39 26 45 0 7 5 12 10 12 6 0 10 6 10 13 0 14 146 167 160 167 11 0 0 -151 -11 -166 -22 -27 -37 -381 -20 -458 13 -61 30 0 46 169 9 94 21 174 26 180 5 5 9 24 9 41 0 18 5 36 10 39 5 3 10 -1 10 -10 0 -8 9 -34 20 -58 22 -48 50 -150 50 -184 0 -12 5 -25 10 -28 6 -3 10 -21 10 -38 0 -24 3 -28 10 -17 20 31 4 208 -21 235 -5 5 -9 17 -9 27 0 11 -16 53 -35 94 -33 70 -35 80 -29 140 l7 66 64 -64 c36 -35 77 -80 91 -102 55 -79 93 -148 106 -188 9 -29 26 -21 26 12 0 17 -4 30 -10 30 -5 0 -10 10 -10 23 0 13 -12 46 -26 73 -14 27 -35 67 -46 89 -12 22 -58 77 -103 123 -46 45 -79 85 -74 88 5 3 9 14 9 25 0 23 10 23 70 5 104 -33 195 -91 303 -195 51 -50 67 -61 67 -46 0 78 -204 253 -338 291 -91 26 -96 39 -20 53 36 6 76 11 91 11 14 0 29 5 32 10 3 6 28 10 55 10 27 0 52 -4 55 -10 3 -5 25 -10 49 -10 23 0 66 -7 95 -16 67 -20 72 -14 20 22 -66 45 -266 69 -374 44 -22 -5 -41 -7 -43 -6 -6 7 171 148 197 158 14 5 39 15 56 23 16 8 53 21 80 29 l50 15 -70 0 c-38 0 -87 -4 -109 -8 -63 -15 -216 -127 -216 -158 0 -7 -4 -13 -10 -13 -12 0 -13 6 -1 28 6 9 18 44 27 77 10 33 28 77 41 97 13 21 23 40 23 42 0 10 66 69 102 92 53 34 134 33 187 0 78 -49 171 -205 192 -322 6 -33 15 -67 20 -76 12 -23 12 -93 0 -116 -5 -9 -14 -53 -21 -97 -11 -75 -41 -150 -108 -270 -53 -93 -185 -234 -362 -384 -47 -39 -101 -85 -120 -101 -87 -74 -123 -100 -141 -100 -21 0 -53 30 -167 160 -46 52 -94 106 -108 120 -13 14 -24 29 -24 34 0 4 -19 31 -43 59 -72 86 -118 158 -158 247 -11 25 -25 53 -30 64 -59 106 -65 407 -10 515 10 20 26 52 36 71 39 75 116 158 195 208 49 32 123 26 172 -12z\"/>"},"ulu":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1238 2233 c-13 -21 -23 -41 -23 -45 0 -4 -6 -13 -12 -19 -7 -7 -13 -17 -13 -21 0 -4 -12 -32 -26 -61 -33 -69 -43 -172 -20 -217 35 -71 17 -67 -66 15 -77 75 -84 77 -132 31 -35 -32 -36 -36 -36 -104 0 -94 27 -155 122 -272 35 -44 38 -66 6 -48 -32 18 -78 60 -78 71 0 5 -22 31 -50 58 -27 27 -50 53 -50 58 0 12 -67 51 -88 51 -31 0 -43 -16 -58 -76 -9 -32 -19 -63 -24 -69 -16 -21 -30 -143 -21 -183 14 -67 149 -201 226 -226 27 -9 100 -74 92 -83 -14 -14 -126 21 -207 65 -132 71 -139 74 -160 67 -42 -13 -53 -49 -47 -143 9 -113 21 -155 59 -198 74 -84 153 -113 316 -114 45 0 53 -3 50 -17 -4 -19 -47 -31 -123 -33 -103 -3 -131 -41 -90 -121 17 -33 89 -89 114 -89 9 0 29 -7 45 -15 30 -16 141 -21 150 -6 3 4 20 11 38 14 18 3 42 9 52 13 18 7 19 4 13 -42 -4 -27 -15 -70 -24 -96 -16 -45 -16 -48 2 -68 36 -40 78 -4 90 77 4 27 11 53 15 58 5 6 10 24 12 40 l3 30 101 2 c167 2 295 53 384 150 46 51 51 60 48 97 l-3 41 -141 -4 c-102 -2 -144 0 -149 9 -14 22 13 32 132 50 91 13 128 23 160 43 24 15 47 27 53 27 6 0 14 8 17 18 4 9 19 34 34 55 41 56 57 203 26 234 -20 21 -91 10 -152 -23 -25 -13 -50 -24 -56 -24 -5 0 -33 -11 -61 -25 -58 -28 -128 -43 -128 -28 0 11 32 43 43 43 24 0 201 96 240 130 71 63 81 88 80 205 -1 134 -17 179 -65 183 -28 2 -43 -3 -71 -27 -19 -17 -40 -31 -46 -31 -6 0 -18 -12 -28 -26 -9 -14 -33 -37 -52 -50 -135 -92 -141 -95 -141 -72 0 6 38 51 85 98 95 97 105 117 105 199 0 75 -16 120 -47 132 -51 19 -71 11 -149 -63 l-77 -73 7 40 c29 187 15 246 -89 365 -79 90 -88 93 -117 43z m106 -168 c43 -61 41 -45 20 -263 -8 -73 3 -92 52 -92 27 0 48 13 113 71 86 75 95 77 105 28 12 -60 -10 -106 -87 -182 -110 -107 -133 -162 -90 -209 18 -20 113 -27 113 -8 0 6 6 10 14 10 7 0 49 30 92 68 44 37 98 82 121 100 l41 32 7 -64 c10 -87 0 -121 -48 -173 -38 -41 -145 -113 -169 -113 -5 0 -31 -10 -57 -22 -82 -37 -125 -125 -84 -170 23 -26 131 -25 187 1 23 11 68 29 101 41 33 13 73 29 89 38 l29 15 -6 -58 c-3 -32 -10 -61 -14 -64 -4 -3 -12 -14 -18 -24 -8 -16 -55 -44 -127 -78 -9 -4 -56 -13 -105 -20 -165 -22 -236 -91 -162 -160 31 -29 32 -29 152 -29 l121 0 -35 -36 c-73 -75 -186 -114 -332 -114 l-67 0 0 138 c1 116 3 140 18 157 23 26 113 69 177 85 59 15 89 29 64 30 -28 0 -143 -38 -193 -65 -70 -37 -69 -39 -65 94 4 116 18 161 49 161 5 0 43 24 86 53 44 29 98 64 122 77 23 13 42 30 42 38 0 10 -7 9 -32 -6 -18 -11 -62 -35 -97 -53 -35 -19 -85 -53 -112 -77 l-48 -43 -3 103 c-6 191 -4 197 85 293 94 102 91 109 -9 19 l-74 -66 -1 154 c-1 84 -5 218 -9 298 l-6 145 -2 -122 c-1 -67 -6 -124 -11 -127 -4 -3 -11 -74 -15 -158 -4 -84 -10 -156 -12 -159 -2 -4 -31 21 -63 54 -82 85 -86 66 -7 -34 l66 -83 0 -97 c0 -53 -3 -124 -6 -157 l-7 -62 -34 30 c-18 17 -38 30 -44 30 -5 0 -38 18 -71 40 -34 22 -69 40 -77 39 -10 0 -8 -3 6 -9 12 -5 27 -18 33 -29 6 -12 17 -21 25 -21 7 0 48 -28 89 -62 l75 -63 0 -55 c1 -93 -11 -220 -21 -220 -6 0 -24 10 -40 22 -31 22 -122 48 -168 48 -20 0 -22 -2 -10 -10 8 -5 23 -10 33 -10 11 0 33 -6 50 -14 18 -7 47 -19 65 -26 71 -27 82 -44 81 -123 -1 -142 -4 -149 -81 -167 -37 -8 -70 -18 -74 -22 -11 -12 -94 -10 -94 2 0 6 -8 10 -18 10 -19 0 -107 58 -100 66 3 2 40 9 84 15 83 11 135 36 152 74 12 26 -10 85 -32 85 -8 0 -16 5 -18 10 -4 13 -105 30 -178 30 -132 1 -219 97 -220 243 0 46 9 45 107 -9 34 -19 66 -34 73 -34 6 0 30 -9 52 -20 90 -43 188 -16 188 52 0 47 -24 81 -90 128 -152 110 -186 137 -212 175 -28 41 -36 89 -17 101 6 3 9 15 6 25 -3 10 -2 21 3 24 4 2 10 22 14 44 3 22 10 42 15 45 5 4 44 -33 88 -80 137 -152 191 -180 238 -126 44 49 32 95 -51 207 -60 82 -84 133 -84 182 0 58 25 53 96 -20 74 -75 95 -85 129 -63 22 14 25 24 25 76 0 32 -4 61 -10 65 -5 3 -7 12 -4 19 3 8 1 17 -5 21 -14 8 -14 52 0 61 6 3 9 14 6 23 -2 10 2 26 9 36 8 10 14 25 14 33 0 8 9 30 21 49 25 40 29 38 83 -42z\"/>"},"ohia":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1315 2241 c-37 -21 -44 -60 -17 -85 20 -17 21 -86 2 -111 -4 -5 -13 -44 -20 -85 -7 -41 -16 -81 -20 -90 -5 -8 -16 -60 -26 -115 -9 -55 -20 -104 -25 -110 -11 -15 -20 -73 -29 -196 -6 -79 -7 -12 -4 216 l4 330 30 26 c36 30 37 38 9 73 -24 30 -65 35 -85 9 -18 -24 -17 -70 1 -81 14 -7 14 -26 5 -153 -14 -183 -13 -179 -28 -151 -7 12 -18 64 -23 115 -6 51 -19 111 -30 134 -21 48 -24 69 -9 78 14 9 13 58 -2 73 -20 20 -86 15 -98 -7 -20 -39 -12 -68 25 -90 20 -11 35 -28 35 -39 0 -10 4 -22 8 -27 9 -10 26 -100 38 -202 4 -29 10 -53 14 -53 19 0 29 -88 27 -248 -2 -179 -14 -202 -16 -30 -1 53 -5 100 -11 103 -5 3 -10 23 -10 43 0 44 -21 124 -45 170 -12 24 -15 45 -11 73 7 44 -15 99 -39 99 -7 0 -24 -14 -36 -31 l-21 -31 34 -36 c33 -34 37 -46 53 -152 10 -63 22 -119 27 -124 11 -13 10 -66 -1 -66 -4 0 -14 21 -21 48 -7 26 -18 56 -24 67 -7 11 -18 40 -26 65 -14 43 -72 163 -91 186 -5 7 -5 24 2 42 28 80 -75 112 -113 35 -19 -38 1 -73 41 -73 30 0 48 -26 71 -97 7 -24 16 -43 19 -43 4 0 13 -21 20 -47 8 -27 17 -52 21 -58 4 -5 15 -35 24 -65 10 -30 23 -66 30 -80 8 -14 19 -49 26 -79 7 -30 19 -66 26 -80 8 -14 14 -33 14 -41 0 -29 -27 13 -45 70 -10 30 -21 57 -25 60 -4 3 -23 36 -43 73 -20 38 -46 80 -57 94 -11 14 -20 31 -20 37 0 7 -11 27 -25 46 -14 19 -25 47 -25 65 0 50 -52 85 -78 53 -31 -40 -16 -98 26 -98 21 0 33 -19 102 -160 34 -69 84 -170 111 -225 28 -55 46 -95 41 -90 -25 26 -112 135 -112 139 0 3 -20 34 -45 69 -25 36 -45 68 -45 72 0 4 -20 34 -45 66 -25 33 -45 62 -45 65 0 3 -14 19 -31 36 -25 25 -30 37 -25 60 7 34 -22 68 -57 68 -26 0 -67 -38 -67 -62 0 -43 39 -79 64 -59 15 13 60 -39 121 -141 5 -9 28 -43 51 -75 22 -32 43 -65 47 -73 7 -16 84 -129 117 -172 29 -38 25 -44 -11 -14 -17 14 -35 26 -40 26 -5 0 -14 11 -19 25 -5 14 -15 25 -22 25 -13 0 -68 53 -68 65 0 4 -36 45 -80 92 -44 47 -80 94 -80 103 0 26 -39 70 -61 70 -13 0 -26 -15 -41 -46 l-22 -47 24 -19 c16 -13 33 -18 51 -14 39 7 79 -35 55 -59 -17 -17 -21 -35 -8 -35 4 0 13 5 20 12 9 9 46 -24 160 -143 82 -85 161 -160 175 -168 14 -8 29 -20 32 -29 4 -12 1 -12 -19 2 -14 9 -30 16 -37 16 -6 0 -31 14 -56 30 -24 17 -47 30 -50 30 -9 0 -83 60 -158 127 -38 35 -73 63 -79 63 -5 0 -33 16 -62 35 -43 29 -53 41 -56 68 -3 30 -6 32 -43 35 -44 4 -65 -14 -65 -58 0 -37 18 -50 67 -50 24 0 43 -4 43 -10 0 -5 6 -10 13 -10 7 0 63 -45 124 -100 62 -55 114 -100 117 -100 3 0 26 -15 50 -34 51 -39 173 -100 231 -116 66 -17 118 -60 131 -105 6 -22 13 -47 17 -55 10 -24 37 -200 37 -241 0 -21 4 -40 9 -43 4 -3 11 -40 15 -83 10 -104 40 -139 81 -93 14 15 16 29 11 64 -9 61 16 143 57 188 29 32 39 36 122 47 49 7 94 16 100 20 5 4 30 13 55 20 59 17 147 58 186 88 17 13 34 23 37 23 29 0 201 217 217 274 7 25 16 46 20 46 4 0 15 37 24 83 10 45 21 89 26 98 5 9 11 57 15 107 11 132 -9 150 -96 87 -27 -19 -51 -35 -54 -35 -2 0 -34 -13 -70 -30 -36 -16 -70 -30 -75 -30 -9 0 -65 -26 -140 -66 -14 -8 -40 -21 -57 -29 -18 -8 -33 -20 -33 -25 0 -6 -5 -10 -12 -10 -6 0 -35 -18 -63 -40 -92 -71 -195 -221 -211 -305 -4 -22 -11 -43 -16 -46 -6 -4 -12 -46 -15 -95 -5 -84 -19 -144 -35 -144 -3 0 -8 -8 -10 -17 -3 -10 -8 7 -12 37 -5 30 -12 60 -16 65 -14 19 -33 165 -27 208 6 43 63 165 92 197 8 9 15 20 15 25 0 10 6 16 111 128 45 48 86 87 90 87 4 0 30 21 57 48 28 26 82 74 122 107 39 33 92 79 118 103 26 24 59 49 73 57 15 8 29 22 33 31 5 12 14 14 45 9 35 -6 41 -4 61 26 34 47 11 84 -52 84 -40 0 -43 -2 -46 -30 -5 -40 -10 -45 -121 -119 -119 -80 -382 -315 -417 -372 -7 -11 -15 -16 -19 -12 -8 7 34 76 64 102 11 11 21 25 21 33 0 7 4 13 9 13 5 0 19 16 31 35 11 19 59 76 106 127 46 51 84 97 84 103 0 6 12 24 28 41 15 17 44 51 65 77 30 37 45 47 68 47 41 0 73 34 64 68 -21 87 -125 81 -125 -7 0 -20 -8 -40 -23 -54 -13 -12 -27 -30 -30 -40 -4 -11 -16 -21 -27 -24 -11 -3 -20 -10 -20 -17 0 -6 -29 -40 -63 -76 -82 -85 -177 -197 -177 -209 0 -5 -8 -16 -17 -23 -21 -16 -83 -102 -83 -116 0 -5 -7 -12 -15 -16 -8 -3 -15 -14 -15 -25 0 -11 -4 -23 -10 -26 -16 -10 2 71 20 85 3 3 12 25 20 49 8 24 20 45 27 48 7 3 13 11 13 18 0 7 14 30 31 51 17 22 35 49 40 62 5 12 13 22 19 22 5 0 10 6 10 13 0 6 14 30 30 51 17 22 30 45 30 51 0 7 16 32 35 57 19 25 32 48 29 50 -2 3 2 18 11 34 8 16 15 37 15 46 0 12 10 18 32 20 51 5 71 48 39 82 -14 15 -34 26 -46 26 -40 0 -84 -67 -55 -85 5 -3 -1 -24 -16 -48 -13 -23 -33 -60 -44 -82 -11 -22 -35 -60 -54 -85 -19 -25 -35 -50 -35 -56 -1 -7 -22 -34 -47 -60 -26 -27 -60 -78 -76 -112 -16 -35 -32 -61 -35 -58 -7 6 18 107 30 123 11 16 37 146 37 190 0 17 4 34 9 37 5 3 14 35 21 72 8 42 22 76 38 96 49 58 6 132 -54 93 -24 -16 -25 -20 -19 -74 7 -60 -13 -153 -42 -197 -7 -12 -18 -50 -25 -85 -6 -35 -14 -69 -19 -74 -4 -6 -15 -52 -25 -103 -9 -51 -21 -92 -26 -92 -13 0 0 164 13 168 5 2 9 14 9 28 0 28 19 112 31 136 4 9 15 85 24 170 l16 153 35 28 c47 40 48 88 2 111 -17 9 -32 16 -32 15 -1 0 -14 -8 -31 -18z m-5 -811 c0 -5 -4 -10 -10 -10 -5 0 -10 5 -10 10 0 6 5 10 10 10 6 0 10 -4 10 -10z m-37 -82 c-5 -26 -23 -40 -23 -18 0 10 23 51 26 47 1 -1 0 -14 -3 -29z m822 -10 c-15 -100 -28 -158 -35 -158 -4 0 -11 -16 -15 -37 -8 -42 -48 -121 -96 -188 -37 -51 -165 -165 -186 -165 -7 0 -13 -3 -13 -7 0 -5 -21 -16 -48 -27 -26 -10 -60 -24 -77 -31 -16 -7 -50 -16 -75 -20 -25 -4 -49 -11 -55 -15 -22 -16 -75 -20 -75 -5 0 21 239 259 279 279 19 9 51 16 73 16 21 0 38 5 38 11 0 7 -10 9 -25 7 -14 -3 -25 -3 -25 -1 0 2 54 58 120 123 66 66 120 126 120 134 0 7 7 17 16 20 9 4 14 9 10 13 -3 4 -19 -5 -34 -19 -15 -14 -56 -49 -92 -77 -36 -28 -74 -59 -85 -69 -11 -9 -32 -23 -47 -31 -65 -33 -308 -243 -308 -266 0 -7 -7 -15 -15 -19 -9 -3 -20 -16 -25 -28 -9 -23 -9 -23 -9 2 -1 41 28 140 49 170 11 16 20 33 20 39 0 19 159 178 196 196 18 9 34 20 34 25 0 6 5 10 10 10 12 0 162 71 170 80 3 4 25 12 50 19 25 7 56 20 69 28 22 14 64 30 84 32 5 1 6 -18 2 -41z m-925 -58 c0 -11 -4 -20 -10 -20 -5 0 -10 9 -10 20 0 11 5 20 10 20 6 0 10 -9 10 -20z\"/> <path d=\"M1542 2167 c-28 -30 -28 -38 3 -67 l25 -23 -30 -52 c-17 -29 -30 -59 -30 -66 -1 -8 -9 -32 -20 -54 -11 -22 -19 -44 -20 -48 0 -5 -11 -23 -25 -42 -14 -18 -29 -49 -32 -69 -3 -20 -10 -36 -14 -36 -14 0 -10 -37 5 -50 12 -9 17 -5 26 29 6 22 15 43 20 46 16 10 98 187 117 254 12 44 28 73 51 95 37 35 40 54 12 84 -27 28 -61 28 -88 -1z\"/> <path d=\"M1690 1882 c0 -10 -5 -23 -12 -30 -9 -9 -8 -12 8 -13 52 -3 72 15 47 43 -21 23 -43 23 -43 0z\"/> <path d=\"M1823 1768 c-26 -30 -20 -57 12 -50 25 4 34 24 27 55 -6 23 -14 22 -39 -5z\"/>"},"pua":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1350 2211 c0 -4 -19 -11 -41 -14 -23 -3 -45 -10 -48 -15 -3 -5 -17 -13 -31 -17 -14 -4 -35 -18 -47 -31 -12 -13 -27 -24 -32 -24 -6 0 -19 -12 -28 -27 -10 -16 -27 -37 -38 -48 -35 -35 -95 -146 -95 -176 0 -10 -4 -19 -9 -19 -4 0 -12 -36 -15 -81 l-7 -80 -32 7 c-18 3 -38 11 -46 18 -21 16 -303 15 -308 -1 -3 -7 -16 -13 -29 -13 -14 0 -27 -7 -30 -15 -4 -8 -11 -15 -18 -15 -15 0 -106 -92 -106 -107 0 -6 -5 -13 -10 -15 -6 -2 -13 -21 -17 -43 -3 -22 -11 -43 -16 -47 -7 -4 -7 -11 0 -20 6 -7 13 -33 16 -58 9 -70 39 -120 115 -190 89 -83 95 -88 126 -96 14 -3 26 -10 26 -15 0 -5 14 -9 30 -9 39 0 38 -8 -10 -55 -46 -45 -97 -140 -107 -197 -3 -21 -10 -41 -14 -44 -12 -7 -12 -81 0 -88 4 -3 11 -29 14 -58 7 -60 69 -133 141 -169 43 -21 199 -28 234 -10 9 5 38 18 63 30 25 11 67 39 92 61 25 22 49 40 54 40 13 0 46 39 63 74 14 27 15 28 18 8 2 -12 7 -22 12 -22 4 0 11 -12 15 -27 3 -15 17 -37 31 -50 13 -12 24 -26 24 -30 0 -13 94 -103 108 -103 7 0 12 -4 12 -9 0 -13 54 -39 96 -47 19 -3 37 -10 40 -15 7 -12 131 -11 139 1 3 6 17 10 29 10 13 0 35 9 49 20 14 11 28 20 32 20 9 0 65 56 65 65 0 4 9 18 20 32 11 14 20 36 20 49 0 12 6 24 12 26 17 6 18 209 2 229 -7 8 -15 30 -19 49 -9 40 -20 61 -57 111 -40 53 -31 68 40 69 12 0 22 5 22 10 0 6 9 10 20 10 24 0 100 39 100 51 0 5 6 9 13 9 16 0 107 91 107 108 0 7 4 12 9 12 5 0 12 12 16 27 3 15 11 31 17 34 31 20 2 219 -32 219 -6 0 -10 6 -10 13 0 16 -62 77 -78 77 -7 0 -12 4 -12 9 0 15 -60 41 -107 48 -24 3 -43 10 -43 14 0 12 -157 11 -165 -1 -3 -5 -17 -10 -31 -10 l-24 0 0 124 c0 69 -4 127 -9 130 -5 3 -12 22 -15 41 -4 19 -11 35 -16 35 -4 0 -11 14 -15 30 -4 17 -11 30 -16 30 -5 0 -9 6 -9 13 0 28 -126 137 -159 137 -16 0 -33 5 -36 10 -8 12 -55 13 -55 1z m84 -119 c50 -27 84 -65 102 -114 3 -10 10 -18 15 -18 4 0 11 -16 15 -35 3 -19 10 -38 15 -41 12 -7 12 -171 0 -178 -4 -3 -11 -24 -15 -47 -6 -36 -22 -57 -121 -158 -63 -65 -115 -122 -115 -128 0 -5 -8 -17 -17 -26 -17 -15 -18 -8 -17 129 0 151 -5 170 -38 137 -17 -18 -18 -23 -7 -42 12 -17 12 -25 0 -43 -7 -12 -16 -59 -19 -105 -2 -46 -8 -83 -13 -83 -10 0 -49 50 -49 63 0 6 -18 32 -39 57 -22 26 -43 63 -46 84 -4 20 -11 39 -16 42 -12 7 -11 201 1 209 6 3 10 17 10 30 0 30 43 115 70 140 11 10 20 24 20 32 0 7 5 13 12 13 7 0 25 12 40 27 69 66 151 88 212 55z m-554 -487 c19 -10 45 -27 57 -38 12 -11 32 -25 44 -31 12 -6 27 -20 33 -31 6 -11 22 -36 36 -55 14 -19 34 -53 44 -75 11 -22 29 -50 40 -62 19 -23 19 -23 0 -23 -10 0 -32 7 -47 15 -15 8 -43 17 -62 21 -19 3 -39 12 -46 20 -14 17 -45 18 -54 3 -9 -14 24 -49 45 -49 10 0 32 -13 49 -29 17 -16 46 -32 66 -35 19 -4 35 -10 35 -14 -1 -8 -70 -42 -86 -42 -5 0 -22 -7 -39 -16 -16 -8 -58 -18 -93 -21 -34 -3 -65 -10 -68 -14 -7 -12 -54 -12 -54 0 0 4 -25 11 -57 14 -31 3 -59 10 -62 15 -3 5 -17 13 -30 17 -14 4 -29 11 -35 16 -56 43 -86 73 -86 85 0 8 -4 14 -10 14 -21 0 -45 76 -45 141 0 78 25 110 129 166 59 32 64 33 161 29 71 -2 110 -8 135 -21z m944 -24 c3 -4 33 -11 67 -14 34 -3 65 -9 68 -14 3 -5 13 -13 21 -17 59 -28 87 -54 96 -90 3 -14 10 -26 15 -26 12 0 12 -65 0 -88 -5 -9 -12 -24 -16 -32 -22 -54 -80 -116 -119 -126 -14 -3 -26 -10 -26 -14 0 -4 -12 -11 -27 -15 -15 -3 -31 -12 -35 -18 -10 -17 -243 -16 -259 1 -7 6 -20 12 -29 12 -8 0 -27 6 -42 14 -15 8 -41 17 -59 21 -19 4 -40 11 -49 16 -8 4 -23 10 -32 13 -34 10 -18 24 37 31 30 3 57 11 60 16 4 5 25 9 49 9 53 0 89 31 65 55 -12 12 -18 13 -40 1 -14 -7 -54 -16 -88 -20 -35 -4 -72 -12 -82 -19 -14 -9 -21 -9 -30 0 -21 21 211 263 250 263 10 0 22 5 28 11 6 6 38 13 72 16 34 3 64 10 67 14 3 5 11 9 19 9 8 0 16 -4 19 -9z m-689 -451 c4 -6 -19 -38 -49 -72 -31 -34 -56 -66 -56 -71 0 -6 -7 -19 -16 -29 -14 -14 -14 -20 -4 -33 18 -22 29 -19 43 13 24 54 49 83 67 77 18 -6 80 60 80 84 0 6 4 11 9 11 16 0 23 -20 13 -33 -5 -7 -12 -57 -15 -111 -4 -55 -11 -104 -17 -110 -5 -5 -10 -16 -10 -24 0 -34 -57 -127 -113 -185 -66 -68 -108 -94 -169 -104 -21 -3 -41 -10 -44 -14 -7 -12 -104 -11 -104 1 0 6 -10 10 -23 10 -28 0 -67 26 -67 45 0 7 -6 15 -12 18 -9 2 -13 32 -13 103 0 92 3 105 32 164 49 99 132 169 220 186 18 3 35 10 38 14 3 5 23 11 45 15 22 4 42 10 45 15 3 5 23 11 45 15 22 4 42 11 46 16 7 12 21 11 29 -1z m281 -5 c16 -8 39 -15 51 -15 12 0 25 -4 28 -10 3 -5 13 -10 21 -10 77 0 276 -171 289 -248 4 -23 11 -44 16 -48 13 -7 12 -194 -1 -194 -5 0 -10 -11 -10 -25 0 -13 -6 -28 -13 -32 -7 -4 -20 -20 -30 -35 -10 -16 -24 -28 -32 -28 -8 0 -15 -4 -15 -10 0 -5 -16 -12 -35 -16 -19 -3 -38 -10 -41 -15 -7 -12 -51 -12 -58 0 -3 5 -21 12 -39 15 -66 12 -197 105 -197 140 0 5 -11 24 -25 42 -14 18 -28 53 -32 79 -3 25 -10 48 -14 51 -12 7 -11 141 1 149 6 3 10 49 10 103 0 108 4 109 53 11 30 -60 34 -64 65 -63 31 2 32 1 32 -42 0 -36 3 -44 19 -44 29 0 45 24 26 40 -8 7 -15 20 -15 30 0 29 -31 83 -73 127 -51 54 -41 80 19 48z\"/> <path d=\"M1507 1364 c-15 -15 -7 -45 11 -42 9 2 17 12 17 22 0 20 -16 31 -28 20z\"/>"},"mokihana":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M2035 2235 c-5 -2 -28 -6 -49 -10 -30 -5 -55 -21 -101 -66 -34 -32 -66 -59 -72 -59 -6 0 -25 -16 -42 -35 -17 -19 -33 -35 -36 -35 -4 0 -36 -29 -72 -65 -71 -71 -89 -78 -99 -41 -12 50 -93 96 -168 96 -99 0 -176 -67 -176 -153 0 -58 -52 -67 -112 -19 -54 44 -173 31 -228 -23 -34 -34 -35 -38 -35 -110 l0 -74 -49 -7 c-41 -5 -57 -15 -102 -58 l-54 -52 0 -75 0 -74 -39 -19 c-76 -36 -105 -77 -109 -156 -4 -57 -1 -76 16 -105 13 -21 17 -37 11 -41 -18 -11 -59 -112 -59 -144 0 -69 63 -143 140 -165 3 0 15 -5 28 -9 14 -4 28 -3 36 3 17 14 26 4 26 -32 0 -67 79 -160 147 -173 94 -18 209 51 226 134 6 32 7 32 66 32 33 0 61 4 63 9 2 5 14 12 29 16 24 6 26 4 38 -59 7 -37 16 -68 20 -71 4 -2 14 -30 21 -62 7 -32 17 -63 21 -69 5 -6 11 -36 15 -67 4 -32 12 -61 18 -64 17 -11 35 -12 42 -2 3 5 12 9 20 9 8 0 37 16 64 35 27 19 54 35 60 35 5 0 15 9 22 20 7 11 17 20 23 20 30 0 285 293 285 328 0 2 16 37 34 76 19 39 40 94 46 121 7 28 17 61 23 74 16 32 16 323 1 342 -7 8 -15 30 -19 49 -10 48 -58 152 -79 169 -9 7 -16 20 -16 27 0 8 -6 14 -12 14 -7 1 -34 20 -60 43 l-48 43 14 54 c13 48 24 63 113 148 119 114 127 122 138 122 24 0 95 73 95 99 0 28 -46 81 -65 76z m-571 -319 c49 -45 47 -120 -5 -157 l-31 -21 -32 31 c-17 17 -38 31 -44 31 -33 0 -63 33 -57 62 17 75 114 106 169 54z m206 -118 c-1 -17 -21 -40 -49 -56 -37 -21 -37 -5 -1 33 36 37 50 43 50 23z m-583 -22 c28 -25 28 -25 11 -56 -10 -18 -18 -40 -18 -51 0 -22 -10 -24 -29 -6 -11 10 -14 10 -18 0 -3 -7 -17 -13 -32 -13 -15 0 -32 -5 -38 -11 -29 -29 -57 77 -32 122 23 44 112 53 156 15z m220 -47 c57 -31 66 -43 66 -89 0 -54 -39 -95 -100 -105 -39 -6 -44 -4 -52 17 -5 12 -21 34 -35 47 -40 38 -26 98 31 133 37 22 46 22 90 -3z m331 -153 c2 -63 -1 -94 -11 -110 -11 -16 -11 -25 -3 -38 8 -13 8 -23 -1 -37 -7 -11 -15 -64 -19 -118 -4 -54 -10 -102 -14 -108 -4 -5 -13 -41 -21 -79 -12 -64 -18 -74 -67 -123 -61 -60 -67 -90 -8 -41 l39 32 -7 -59 c-3 -32 -10 -63 -15 -69 -5 -6 -14 -41 -21 -79 -7 -37 -16 -69 -20 -72 -4 -3 -13 -27 -20 -55 -7 -27 -16 -50 -20 -50 -5 0 -11 -18 -15 -40 -9 -55 -20 -50 -34 15 -7 31 -19 68 -27 83 -7 14 -16 46 -20 69 -3 24 -10 46 -15 49 -12 7 -11 71 1 79 6 3 10 27 10 52 0 49 18 72 56 73 20 0 74 47 74 64 0 5 7 14 15 20 24 18 20 139 -5 171 -20 24 -15 70 8 80 16 7 22 18 22 40 0 17 5 36 11 42 8 8 8 13 0 17 -6 4 -11 18 -11 31 0 13 -15 40 -35 60 -33 36 -34 38 -21 70 17 40 104 105 142 105 8 0 14 5 14 11 0 6 8 9 18 7 14 -3 17 -17 20 -92z m118 46 c49 -47 101 -125 115 -172 7 -25 17 -51 23 -59 14 -19 14 -309 0 -319 -6 -4 -16 -33 -23 -64 -6 -31 -31 -94 -55 -140 -58 -114 -68 -131 -88 -146 -10 -7 -18 -19 -18 -25 0 -15 -141 -157 -156 -157 -6 0 -20 -11 -32 -25 -12 -14 -26 -25 -32 -25 -17 0 -15 9 25 105 7 17 16 46 20 65 4 19 11 40 15 45 4 6 13 36 20 67 6 32 15 60 19 63 5 2 11 32 15 64 4 33 11 63 15 66 5 3 15 44 21 92 7 49 17 92 21 97 5 6 9 20 9 32 0 54 23 33 50 -46 7 -19 16 -44 21 -55 4 -11 10 -36 13 -55 2 -19 3 5 2 54 -2 58 -7 91 -14 94 -7 2 -12 9 -12 16 0 18 -24 66 -32 66 -5 0 -8 18 -8 40 0 22 5 40 10 40 6 0 10 58 10 155 0 85 4 155 9 155 4 0 21 -12 37 -28z m-633 -76 c32 -42 34 -74 6 -110 -23 -29 -41 -33 -58 -12 -7 8 -26 18 -42 21 -53 12 -64 105 -16 125 47 19 81 12 110 -24z m-265 -2 c28 -13 32 -21 32 -55 0 -21 4 -39 9 -39 27 0 12 -38 -30 -77 -44 -41 -48 -43 -75 -31 -49 22 -66 44 -71 93 -5 43 -4 48 36 85 47 45 55 47 99 24z m518 -125 c26 -25 31 -57 12 -92 -19 -33 -26 -35 -101 -32 -67 3 -70 4 -85 35 -14 30 -14 33 1 42 9 5 17 14 17 20 0 56 105 75 156 27z m-313 -101 c63 -41 58 -100 -14 -162 -47 -40 -55 -42 -92 -23 -85 44 -99 102 -41 167 44 48 91 54 147 18z m-318 -51 c58 -32 63 -92 11 -128 -20 -13 -36 -27 -36 -31 0 -5 -23 -8 -50 -8 -98 0 -135 87 -68 157 39 40 82 43 143 10z m635 -84 c60 -68 25 -152 -67 -160 -46 -5 -51 -3 -76 27 -39 46 -35 94 12 153 27 33 94 23 131 -20z m-260 -103 c0 -13 -7 -20 -20 -20 -23 0 -26 10 -8 28 18 18 28 15 28 -8z m-218 -12 c43 -13 89 -81 68 -102 -5 -5 -10 -17 -10 -26 0 -20 -37 -55 -67 -64 -96 -30 -173 95 -107 173 28 34 53 38 116 19z m-267 -58 c3 -5 14 -10 24 -10 15 0 19 -10 23 -55 3 -31 12 -63 21 -73 23 -25 22 -29 -19 -48 -26 -13 -38 -14 -47 -5 -6 6 -19 11 -29 11 -20 0 -68 69 -68 98 0 42 78 109 95 82z m564 -36 c48 -40 44 -148 -7 -172 -88 -41 -185 13 -160 89 29 88 37 98 76 102 20 2 42 4 49 5 6 1 25 -10 42 -24z m-229 -217 c25 -48 21 -73 -19 -116 -49 -53 -121 -42 -160 24 -26 45 -26 55 -1 98 21 35 22 35 90 35 l69 -1 21 -40z\"/> <path d=\"M1552 1303 c-7 -3 -17 -14 -23 -25 -9 -18 -8 -18 10 -9 32 18 43 44 13 34z\"/>"},"hibiscus":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1975 2223 c-28 -7 -36 -23 -31 -58 4 -26 -2 -36 -42 -70 -49 -42 -52 -46 -52 -70 0 -8 -7 -15 -16 -15 -12 0 -15 7 -12 24 7 34 -25 49 -64 32 -34 -15 -9 -86 30 -86 16 0 15 -15 -2 -29 -10 -9 -16 -8 -26 4 -15 18 -61 20 -78 3 -16 -16 -15 -50 2 -73 12 -17 9 -25 -31 -75 -58 -71 -59 -71 -66 0 -8 72 -61 160 -97 160 -5 0 -38 29 -75 65 -36 36 -74 65 -85 65 -10 0 -22 5 -25 10 -3 6 -30 10 -58 10 -56 0 -102 -18 -164 -66 -25 -19 -55 -30 -96 -36 -75 -10 -131 -53 -170 -128 -30 -57 -36 -135 -15 -170 17 -27 11 -29 -53 -18 -100 19 -161 4 -224 -54 -30 -27 -58 -62 -61 -77 -4 -14 -31 -50 -61 -80 -30 -31 -57 -67 -60 -83 -3 -16 -10 -31 -14 -34 -11 -6 -12 -68 -2 -78 17 -17 33 -87 33 -146 0 -104 58 -194 143 -220 23 -8 46 -17 51 -22 15 -12 70 -10 84 4 23 23 25 -3 4 -46 -12 -23 -25 -57 -28 -75 -4 -17 -11 -34 -15 -37 -16 -10 -9 -99 10 -137 27 -54 37 -63 87 -87 29 -15 44 -28 44 -41 0 -69 86 -149 160 -149 17 0 30 -5 30 -12 0 -9 3 -9 12 0 7 7 24 12 38 12 14 0 42 8 62 19 20 10 62 21 93 25 80 9 156 60 191 128 17 33 34 37 34 8 0 -27 76 -109 117 -126 18 -8 50 -14 72 -14 22 0 41 -5 43 -12 8 -23 172 -23 210 0 50 31 88 75 102 118 9 26 24 44 45 55 46 24 58 36 80 83 22 45 29 142 12 174 -5 9 -14 37 -21 62 -7 25 -19 53 -28 63 -14 16 -13 17 22 17 73 0 179 96 191 173 4 23 13 52 21 64 19 29 18 98 -1 127 -10 14 -17 53 -19 95 -3 68 -5 74 -41 111 -23 24 -52 42 -72 46 -18 3 -33 10 -33 14 0 4 -9 10 -21 13 -11 3 -23 15 -26 27 -14 53 -161 85 -250 55 -29 -9 -30 9 -3 32 11 10 20 22 20 29 0 21 38 46 67 43 53 -6 74 39 34 75 -19 17 -18 56 0 56 6 0 14 10 19 23 9 22 9 22 9 -4 2 -62 81 -71 81 -10 0 16 -4 33 -10 36 -28 17 -9 40 32 40 40 0 43 2 46 29 4 34 -4 43 -43 50 -34 6 -51 -5 -83 -51 -21 -29 -21 -32 -5 -36 12 -3 8 -5 -9 -6 -19 -1 -38 -14 -65 -48 -21 -26 -53 -61 -72 -79 -18 -18 -38 -41 -45 -51 -37 -62 -76 -120 -108 -163 -21 -27 -38 -54 -38 -59 0 -6 -7 -14 -15 -18 -16 -9 -75 -98 -75 -113 0 -6 -4 -10 -10 -10 -5 0 -10 -5 -10 -12 0 -6 -11 -26 -25 -44 -14 -18 -25 -37 -25 -43 0 -5 -6 -14 -12 -18 -16 -10 -33 -37 -54 -83 -22 -48 -62 -100 -78 -100 -49 0 -30 55 48 143 9 9 16 20 16 23 0 3 11 19 25 36 14 16 25 35 25 41 0 7 9 18 20 25 11 7 20 17 20 23 0 7 25 41 55 76 30 36 55 70 55 77 0 7 25 40 55 73 30 34 55 66 55 72 0 6 9 16 20 23 11 7 20 17 20 22 0 4 18 30 40 56 22 26 40 51 40 55 0 14 151 174 169 180 11 3 21 15 24 25 3 11 12 20 21 20 35 0 66 31 66 65 0 45 -36 69 -85 58z m-720 -183 c3 -5 17 -10 29 -10 13 0 35 -12 50 -27 47 -50 90 -92 134 -132 l42 -39 0 -82 c0 -59 -5 -91 -17 -113 -18 -32 -90 -128 -118 -158 -8 -9 -15 -19 -15 -23 0 -4 -11 -22 -25 -40 -14 -18 -25 -38 -25 -44 0 -7 -4 -12 -10 -12 -12 0 -13 53 -1 66 5 5 12 29 16 54 7 40 6 43 -9 31 -9 -7 -16 -21 -16 -30 0 -14 -2 -14 -10 -1 -5 8 -10 45 -10 83 0 37 -4 67 -9 67 -5 0 -12 8 -14 18 -3 9 -5 -38 -6 -106 -1 -93 -4 -123 -13 -120 -7 3 -16 21 -20 42 -10 46 -25 76 -39 76 -11 0 -3 -58 11 -75 5 -6 14 -32 20 -58 7 -26 16 -47 21 -47 15 0 10 -47 -6 -60 -12 -10 -15 -9 -15 7 0 11 -8 31 -18 44 -10 13 -23 35 -30 49 -39 80 -153 213 -194 226 -9 3 -31 35 -49 72 -60 128 -16 228 110 243 32 3 65 11 73 17 7 6 29 25 49 42 20 16 44 30 52 30 9 0 19 5 22 10 3 6 12 10 20 10 8 0 17 -4 20 -10z m-457 -424 c15 -8 38 -19 52 -25 61 -29 86 -47 154 -115 66 -67 103 -122 121 -184 l6 -22 -33 20 c-18 11 -44 25 -58 31 -14 6 -34 16 -45 21 -13 8 -20 7 -23 -1 -2 -6 -25 -12 -50 -12 l-47 -2 48 -10 c26 -6 47 -14 47 -19 0 -4 13 -8 28 -8 31 0 71 -24 59 -36 -4 -4 -13 -2 -19 4 -18 18 -78 15 -78 -3 0 -11 11 -15 38 -15 36 0 108 -39 126 -68 3 -5 -32 -12 -82 -15 -51 -3 -99 -11 -117 -21 -16 -9 -38 -16 -47 -16 -10 0 -18 -5 -18 -10 0 -6 -8 -13 -17 -17 -10 -3 -39 -24 -66 -45 -26 -22 -62 -42 -82 -45 -19 -3 -35 -10 -35 -14 0 -15 -85 -10 -121 7 -43 21 -79 53 -79 71 0 7 -4 13 -10 13 -14 0 -13 86 2 109 9 15 9 23 -1 35 -25 30 -51 91 -51 119 0 22 16 44 70 98 42 42 70 78 70 91 0 11 17 38 39 59 38 39 40 39 116 39 46 0 88 -6 103 -14z m1140 -44 c15 -15 31 -35 35 -45 4 -10 22 -19 47 -23 22 -4 40 -10 40 -15 0 -5 5 -9 12 -9 34 0 58 -43 58 -106 0 -42 5 -65 15 -74 19 -16 20 -96 1 -103 -7 -3 -16 -27 -19 -55 -6 -55 -38 -102 -68 -102 -10 0 -21 -4 -24 -10 -14 -22 -96 -11 -134 18 -37 29 -108 69 -171 95 -19 9 -86 18 -147 22 -117 8 -132 15 -85 39 15 8 44 28 65 44 21 17 52 34 70 38 18 3 35 10 38 15 3 5 27 12 55 15 64 7 72 17 12 13 -27 -2 -53 2 -59 8 -7 7 -18 8 -28 3 -9 -4 -35 -14 -58 -21 -24 -7 -43 -16 -43 -21 0 -4 -5 -8 -11 -8 -6 0 -24 -9 -40 -21 -36 -25 -38 -9 -4 35 14 18 25 37 25 43 0 5 26 41 58 80 31 38 62 78 68 88 24 42 124 83 206 84 50 1 61 -3 86 -27z m-311 -476 c4 -3 15 -6 26 -6 24 0 127 -51 127 -62 0 -4 7 -8 15 -8 21 0 115 -94 115 -115 0 -8 4 -15 10 -15 5 0 15 -19 21 -42 7 -24 16 -47 21 -53 4 -5 8 -30 8 -57 0 -60 -25 -103 -79 -135 -26 -15 -41 -31 -41 -44 0 -10 -4 -19 -9 -19 -5 0 -12 -11 -15 -24 -3 -13 -24 -40 -46 -60 -47 -42 -79 -46 -143 -17 -23 11 -65 21 -92 23 -100 9 -155 114 -155 297 0 37 -4 71 -8 76 -5 6 -15 37 -22 70 -7 33 -16 65 -20 70 -14 19 -20 75 -8 75 23 0 88 -53 110 -89 17 -27 24 -32 26 -18 2 9 -6 33 -18 53 -12 19 -20 38 -16 41 3 4 6 1 6 -5 0 -7 5 -12 11 -12 15 0 63 -37 115 -89 24 -25 47 -42 50 -38 4 4 3 7 -2 7 -6 0 -16 16 -24 35 -8 19 -18 35 -22 35 -5 0 -14 13 -19 29 -10 29 -56 71 -92 84 -37 14 -6 22 78 20 48 -1 89 -4 92 -7z m-493 -21 c-9 -14 -22 -25 -29 -25 -26 0 -47 -37 -34 -58 11 -18 10 -24 -3 -39 -22 -24 -40 -73 -28 -73 6 0 10 4 10 10 0 5 16 27 35 49 19 21 35 44 35 50 0 6 6 11 14 11 8 0 22 10 30 22 14 20 16 20 22 3 4 -10 3 -25 -3 -34 -6 -9 -14 -32 -18 -51 -4 -19 -12 -38 -18 -42 -6 -4 -8 -10 -4 -14 10 -10 57 43 57 65 0 9 7 26 15 37 8 10 15 27 15 37 0 9 4 17 10 17 18 0 38 -45 45 -103 4 -31 11 -60 16 -63 12 -7 12 -214 0 -214 -5 0 -11 -18 -15 -40 -13 -80 -131 -172 -199 -155 -14 4 -34 -3 -56 -20 -19 -14 -41 -25 -48 -25 -7 0 -22 -6 -33 -12 -16 -10 -24 -10 -40 0 -11 6 -26 12 -34 12 -20 0 -55 51 -62 92 -8 39 -30 68 -53 68 -21 0 -71 46 -71 65 0 8 -4 15 -10 15 -15 0 -12 74 4 107 8 15 24 49 36 75 66 145 227 255 378 257 l52 1 -16 -25z\"/> <path d=\"M1842 2158 c-16 -16 -15 -55 2 -61 21 -8 56 21 56 49 0 27 -36 34 -58 12z\"/>"},"niu":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1612 2095 c-55 -24 -159 -132 -192 -199 -16 -34 -39 -72 -50 -86 l-22 -25 7 30 c4 17 22 61 41 99 19 39 34 75 34 82 0 6 7 17 15 24 17 14 20 40 5 40 -5 0 -27 -15 -48 -34 -62 -56 -121 -190 -137 -311 -6 -47 -65 -142 -65 -105 1 42 41 284 49 294 14 18 25 80 12 72 -24 -16 -89 -124 -101 -171 -7 -27 -16 -117 -19 -200 -6 -131 -10 -155 -29 -185 l-22 -35 0 213 c0 116 -3 212 -8 212 -4 0 -18 -24 -31 -52 -31 -66 -40 -225 -21 -368 9 -78 9 -105 -1 -141 l-13 -44 -7 102 c-3 57 -12 109 -18 117 -6 7 -17 50 -23 94 -11 77 -28 102 -28 42 0 -16 -4 -32 -10 -35 -13 -8 -13 -92 0 -100 6 -3 10 -26 10 -50 0 -24 7 -72 15 -107 8 -35 15 -88 17 -118 2 -54 -26 -205 -42 -225 -4 -5 -13 -39 -19 -75 -6 -36 -17 -101 -25 -145 -9 -44 -15 -97 -16 -117 0 -90 -17 -25 -31 120 l-15 157 23 37 c35 58 63 180 63 280 0 86 -13 117 -26 61 -3 -16 -8 -35 -11 -43 -4 -8 -7 -17 -8 -20 -1 -3 -4 -12 -8 -20 -7 -19 -35 -153 -41 -200 -2 -19 -3 10 -1 65 3 55 9 116 15 135 14 42 26 291 16 317 -10 25 -21 4 -31 -57 -4 -25 -11 -49 -15 -55 -11 -15 -29 -185 -25 -236 3 -24 2 -35 -1 -24 -2 11 -10 39 -16 63 -11 43 2 141 25 186 14 28 9 224 -7 270 -12 35 -14 36 -19 15 -4 -13 -7 -45 -7 -71 0 -26 -5 -50 -11 -53 -6 -4 -9 -49 -8 -116 1 -61 -1 -112 -4 -115 -14 -15 -27 70 -21 139 11 126 -54 369 -103 385 -15 4 -7 -86 8 -102 12 -14 11 -116 -1 -116 -5 0 -13 12 -17 28 -19 79 -82 182 -151 250 -38 36 -72 54 -72 37 0 -15 87 -164 112 -192 20 -23 48 -78 48 -95 0 -7 -24 12 -53 42 -43 46 -121 100 -142 100 -36 0 150 -203 197 -215 25 -7 38 -24 58 -79 10 -27 7 -26 -28 15 -22 24 -53 51 -68 59 -16 8 -33 20 -39 26 -15 17 -125 58 -133 49 -8 -8 137 -145 155 -145 7 0 18 -9 25 -20 7 -11 17 -20 22 -20 23 0 115 -93 127 -128 6 -20 16 -43 22 -49 28 -37 -12 -3 -91 77 -50 50 -97 90 -106 90 -8 0 -19 6 -23 13 -10 16 -77 44 -123 51 l-35 6 46 -43 c25 -23 67 -58 93 -77 26 -19 57 -45 69 -57 11 -13 25 -23 31 -23 6 0 38 -23 71 -50 33 -28 63 -50 67 -50 11 0 35 -51 42 -92 8 -46 4 -47 -21 -9 -30 48 -175 173 -223 192 -25 11 -52 23 -60 28 -25 14 -100 24 -100 13 0 -10 20 -29 50 -47 9 -5 52 -34 94 -62 43 -29 79 -53 82 -53 2 0 45 -31 96 -70 93 -69 109 -91 123 -160 7 -34 4 -32 -73 50 -44 47 -97 94 -118 104 -22 10 -56 27 -76 37 -21 11 -66 22 -100 25 l-63 6 25 -22 c14 -12 39 -28 56 -35 17 -8 59 -32 92 -55 34 -22 66 -40 72 -40 5 0 10 -4 10 -10 0 -5 15 -16 33 -25 67 -33 148 -117 157 -163 9 -53 10 -53 -57 18 -70 76 -232 159 -310 160 -22 0 -14 -16 15 -30 15 -8 62 -38 104 -67 43 -29 80 -53 84 -53 9 0 124 -83 157 -113 24 -23 27 -33 27 -90 0 -34 4 -67 9 -73 6 -5 11 -29 13 -54 3 -45 3 -45 41 -46 39 -1 57 15 57 53 0 20 45 113 77 159 11 16 32 50 47 75 41 75 176 213 190 195 7 -8 40 -16 84 -20 103 -9 231 -36 272 -58 19 -10 42 -18 50 -18 8 0 28 -7 44 -15 42 -22 43 -11 4 29 -104 107 -205 136 -388 113 l-65 -9 40 36 c22 19 45 35 52 36 6 0 18 8 25 18 7 9 33 28 58 41 25 13 52 30 61 38 18 15 82 10 105 -8 6 -5 45 -14 87 -20 71 -11 94 -22 65 -31 -7 -3 -8 -10 -3 -17 6 -10 11 -6 20 15 7 19 14 24 19 16 4 -7 2 -12 -4 -12 -6 0 -8 -5 -5 -10 4 -6 10 -8 15 -5 13 8 39 -5 36 -18 -1 -7 -1 -9 1 -4 3 4 9 5 14 2 16 -11 -5 30 -26 48 -20 18 -20 19 5 13 14 -3 32 -6 41 -6 9 0 39 -15 65 -33 49 -32 97 -57 113 -57 13 0 -25 70 -54 100 -15 15 -51 40 -81 55 -30 15 -54 32 -54 37 0 21 74 -5 196 -68 69 -36 128 -63 131 -61 8 9 -43 85 -77 114 -19 16 -56 37 -82 47 -26 10 -50 22 -53 27 -8 12 10 12 33 0 9 -5 58 -19 107 -31 50 -13 110 -31 133 -42 59 -26 64 -16 16 33 -41 43 -124 89 -161 89 -12 0 -25 5 -28 10 -3 6 -30 11 -58 11 l-52 1 65 14 c36 7 80 13 98 14 39 0 41 12 5 31 -32 17 -157 16 -179 -1 -7 -7 -14 -10 -14 -6 0 8 -48 -21 -80 -50 -22 -19 -100 -43 -100 -30 0 7 131 97 170 117 l35 18 -47 1 c-26 0 -67 -8 -90 -17 -42 -16 -118 -81 -118 -100 0 -15 -42 -50 -67 -56 -32 -7 -30 -2 32 65 96 104 108 136 38 100 -56 -30 -183 -169 -167 -185 3 -3 -16 -21 -42 -41 -53 -41 -67 -40 -34 1 138 177 167 240 87 184 -63 -43 -103 -93 -138 -169 -17 -37 -35 -77 -41 -88 -6 -12 -20 -26 -33 -32 -12 -6 -39 -25 -59 -42 -21 -19 -36 -26 -36 -19 0 21 15 40 40 52 13 7 35 32 48 57 66 119 100 190 93 190 -4 0 -50 -44 -102 -97 -96 -99 -135 -160 -146 -230 -6 -38 -25 -68 -95 -154 -21 -25 -38 -51 -38 -57 0 -7 -4 -12 -10 -12 -5 0 -16 -15 -24 -32 -10 -23 -15 -27 -15 -14 -1 29 19 148 29 171 5 11 16 52 25 90 25 106 25 105 67 151 52 57 284 221 345 244 45 18 39 33 -11 27 -75 -11 -190 -74 -267 -147 -38 -36 -67 -59 -63 -50 3 8 10 26 14 40 4 14 17 42 29 63 11 21 21 44 21 52 0 7 20 44 45 81 25 36 45 70 45 73 0 4 29 13 65 20 36 7 68 17 70 22 3 5 38 18 78 29 40 11 79 25 89 30 9 5 47 14 85 20 93 16 105 21 63 31 -55 12 -182 12 -213 0 -16 -6 -34 -11 -41 -11 -7 0 -39 -16 -72 -36 -113 -69 -114 -68 -35 23 34 39 49 49 58 41 9 -7 22 -6 45 5 18 8 65 23 103 32 39 9 77 20 85 24 8 4 52 14 98 21 45 8 82 16 82 19 0 31 -185 43 -236 16 -16 -8 -36 -15 -45 -15 -9 0 -31 -10 -50 -23 -61 -41 -65 -40 -20 6 25 26 47 44 49 42 3 -3 10 -1 16 4 6 5 43 17 81 26 39 10 84 23 100 30 17 7 57 18 90 25 70 15 102 29 68 30 -12 0 -25 5 -28 10 -8 12 -69 13 -93 1 -18 -9 -105 -31 -123 -31 -32 0 73 59 263 150 26 12 45 27 42 32 -9 14 -122 -1 -169 -22 -22 -10 -53 -23 -68 -29 -16 -6 -46 -25 -68 -43 -59 -47 -58 -27 1 42 55 63 55 68 2 45z m-938 -627 c6 -4 7 -10 3 -15 -10 -9 -27 16 -26 37 1 13 1 13 6 0 3 -8 11 -18 17 -22z m1161 -238 c4 -6 -7 -10 -25 -10 -18 0 -29 4 -25 10 3 6 15 10 25 10 10 0 22 -4 25 -10z m-95 -14 c0 -2 2 -10 5 -18 4 -10 -6 -12 -45 -10 -28 2 -56 -1 -63 -7 -7 -5 -33 -13 -57 -16 -39 -5 -42 -5 -25 7 47 30 185 63 185 44z\"/> <path d=\"M1416 1548 c-44 -8 -149 -66 -187 -103 -9 -8 -20 -15 -25 -15 -8 0 -44 -70 -44 -84 0 -10 42 8 53 23 14 19 168 96 212 107 17 4 39 12 50 18 11 5 22 11 25 12 3 0 12 3 20 6 8 3 35 11 59 18 93 25 -45 41 -163 18z\"/> <path d=\"M1390 1064 c-19 -10 -37 -19 -40 -21 -11 -9 27 -22 62 -21 51 1 198 -21 220 -33 10 -5 27 -9 38 -9 21 0 113 -41 118 -52 6 -12 50 -9 58 4 5 7 11 5 21 -7 8 -12 13 -14 13 -5 0 7 -11 28 -26 47 -14 18 -22 38 -19 43 3 6 -2 10 -13 10 -10 0 -24 -10 -31 -22 -11 -23 -11 -23 -6 -1 6 24 -25 49 -50 39 -7 -2 -19 2 -25 10 -15 17 -34 19 -24 2 4 -7 -2 -4 -15 6 -32 29 -229 35 -281 10z\"/> <path d=\"M1200 874 c-34 -7 -74 -39 -66 -53 4 -6 36 -11 77 -11 39 0 69 -4 69 -10 0 -5 9 -10 20 -10 30 0 176 -39 208 -56 15 -7 34 -14 42 -14 9 0 21 -5 28 -12 6 -6 15 -8 19 -4 11 11 -88 99 -135 121 -20 10 -50 24 -67 33 -30 15 -147 24 -195 16z\"/> <path d=\"M1125 753 c-11 -2 -27 -7 -35 -10 -8 -3 -18 -6 -21 -5 -4 1 -15 -8 -24 -18 -18 -20 -17 -20 38 -20 65 0 203 -18 232 -30 61 -25 147 -51 153 -46 12 13 -52 65 -123 100 -72 36 -146 46 -220 29z\"/>"},"lokelani":{"w":256,"h":256,"t":"translate(0.000000,256.000000) scale(0.100000,-0.100000)","d":"<path d=\"M1121 2214 c-67 -33 -109 -68 -121 -99 -7 -18 -17 -20 -96 -20 -145 0 -216 -54 -231 -176 -7 -54 -16 -66 -54 -74 -17 -4 -33 -13 -36 -21 -3 -8 -11 -14 -18 -14 -19 0 -64 -65 -72 -102 -3 -18 -11 -39 -16 -46 -7 -9 -7 -16 0 -20 5 -4 13 -22 16 -40 4 -19 20 -51 37 -72 29 -36 29 -39 18 -91 -18 -88 -5 -140 47 -188 25 -23 53 -41 64 -41 11 0 23 -4 26 -10 3 -5 30 -10 58 -10 52 0 53 0 77 -46 14 -25 34 -50 45 -55 11 -6 31 -16 45 -24 32 -18 91 -19 115 -2 15 12 21 12 34 0 9 -8 37 -30 64 -49 l47 -35 0 -102 c0 -163 -20 -226 -43 -136 -5 19 -15 41 -23 50 -8 8 -14 19 -14 23 0 10 -97 106 -108 106 -5 0 -15 6 -21 13 -6 8 -39 22 -73 32 -35 10 -67 22 -73 26 -22 15 -151 21 -162 7 -12 -14 192 -212 252 -245 83 -45 100 -53 111 -53 20 0 74 -31 74 -42 0 -6 8 -20 17 -30 19 -21 21 -81 5 -101 -6 -7 -16 -33 -22 -59 -7 -26 -18 -49 -26 -52 -8 -3 -14 -12 -14 -19 0 -8 -7 -20 -15 -27 -14 -12 -13 -16 5 -35 28 -30 70 -20 89 21 22 47 75 107 136 154 l56 43 105 5 c57 3 107 9 110 13 3 5 20 9 38 9 118 0 366 168 366 248 0 7 4 12 9 12 17 0 87 142 82 164 -1 6 2 19 8 30 15 33 31 87 31 107 0 20 -28 26 -45 11 -6 -5 -30 -14 -55 -21 -25 -7 -52 -17 -61 -21 -9 -5 -54 -14 -100 -20 -46 -7 -92 -16 -101 -21 -10 -5 -38 -13 -64 -19 -25 -6 -66 -24 -89 -40 -24 -17 -48 -30 -54 -30 -15 0 -131 -115 -131 -130 0 -6 -13 -30 -28 -53 -16 -23 -34 -64 -41 -90 -6 -27 -19 -61 -29 -75 -21 -34 -67 -79 -59 -58 3 8 9 49 13 91 4 42 11 78 15 81 5 3 9 61 9 128 l0 123 48 49 c46 48 48 49 112 50 102 3 158 46 179 139 6 27 11 30 49 33 23 2 42 7 42 13 0 5 6 9 13 9 16 0 77 61 77 77 0 6 6 13 13 16 8 2 12 31 12 96 0 82 2 95 21 110 45 36 52 161 13 226 -19 33 -62 68 -94 78 -17 6 -20 16 -20 59 0 62 -35 125 -81 147 -16 7 -37 18 -48 23 -10 5 -49 8 -87 7 -68 -4 -69 -3 -111 37 -24 23 -56 46 -73 52 -16 5 -39 13 -50 17 -42 15 -84 9 -144 -21z m139 -54 c0 -5 6 -10 13 -10 47 0 107 -64 107 -115 l0 -28 24 22 c62 58 215 23 230 -52 10 -49 7 -84 -9 -97 -19 -16 -10 -30 20 -30 60 0 145 -80 145 -136 0 -26 -43 -95 -76 -121 l-37 -30 21 -35 c51 -83 4 -176 -95 -185 -48 -5 -51 -4 -71 30 -27 43 -27 43 1 52 l22 8 -22 4 c-13 2 -23 9 -23 14 0 5 -9 9 -21 9 -19 0 -19 1 5 33 15 19 26 41 26 51 0 22 20 56 51 86 49 47 62 87 42 131 -10 21 -26 41 -35 44 -10 4 -18 11 -18 16 0 5 -11 14 -25 19 -16 6 -25 17 -25 31 0 38 -69 96 -125 105 -28 4 -60 14 -73 22 -26 17 -262 29 -262 13 0 -16 25 -29 60 -33 35 -3 52 -32 20 -34 -34 -2 -80 -17 -91 -30 -6 -8 -23 -14 -38 -14 -39 0 -69 -26 -81 -70 -10 -38 -31 -52 -45 -30 -3 6 -10 10 -16 10 -15 0 -11 -22 8 -42 12 -14 17 -34 15 -70 -2 -46 1 -54 38 -94 21 -23 42 -54 46 -68 3 -14 13 -26 20 -26 8 0 17 -7 20 -15 4 -9 19 -15 40 -15 27 0 36 -5 43 -24 14 -34 47 -39 69 -11 l19 24 21 -22 c14 -13 40 -23 69 -27 44 -5 48 -7 45 -30 -5 -49 -28 -60 -120 -60 -83 0 -84 0 -120 36 -34 34 -38 35 -73 25 -95 -29 -155 3 -153 80 1 22 7 46 13 52 30 30 3 81 -28 53 -56 -51 -102 72 -51 137 11 14 20 32 20 41 0 22 -42 5 -56 -23 -7 -13 -17 -28 -23 -34 -24 -24 -13 -112 19 -146 17 -17 35 -31 40 -31 6 0 10 -20 10 -45 0 -107 34 -140 147 -141 79 -2 87 -4 116 -31 42 -39 110 -61 132 -43 10 8 30 11 61 6 34 -4 46 -2 50 9 4 8 12 15 18 15 25 0 56 47 62 92 6 46 22 58 78 58 33 0 74 -142 57 -199 -21 -72 -57 -83 -173 -55 -23 5 -28 2 -33 -19 -8 -30 -51 -72 -83 -82 -40 -12 -132 38 -132 72 0 17 -15 17 -30 -2 -18 -21 -93 -30 -126 -13 -36 17 -58 61 -56 111 1 45 -17 57 -52 33 -67 -43 -181 -14 -200 52 -12 44 2 118 29 150 l24 28 -28 17 c-42 25 -101 94 -101 118 0 62 97 149 166 149 l41 0 -10 39 c-13 49 5 120 40 153 22 21 33 23 116 22 51 -1 101 -3 111 -5 14 -3 21 4 27 26 8 30 60 86 109 118 27 18 110 23 110 7z m36 -215 c17 -18 36 -25 62 -25 52 -1 83 -31 105 -101 3 -10 21 -18 48 -22 81 -11 101 -67 44 -124 -37 -37 -38 -37 -46 -15 -5 12 -13 22 -19 22 -5 0 -10 9 -10 19 0 12 -9 23 -22 27 -13 4 -26 11 -30 17 -4 7 -11 7 -21 -1 -12 -11 -17 -5 -28 34 -20 66 -75 114 -132 114 -92 0 -91 77 1 79 13 1 34 -10 48 -24z m-140 -61 c35 -9 34 -61 -1 -74 -14 -5 -45 -28 -70 -51 -35 -33 -53 -42 -83 -43 -37 -1 -37 -1 -40 43 -4 48 25 91 59 91 10 0 23 9 29 19 10 20 43 31 68 25 8 -2 25 -7 38 -10z m143 -78 c27 -28 33 -42 34 -82 2 -62 -23 -69 -35 -10 -9 40 -25 59 -67 77 -23 9 -23 10 -6 29 25 27 36 25 74 -14z m-109 -61 c0 -3 -12 -16 -27 -29 -24 -21 -26 -26 -14 -40 11 -13 11 -20 3 -28 -16 -16 -35 37 -27 74 5 23 12 28 36 28 16 0 29 -2 29 -5z m-240 -50 c7 -8 9 -23 5 -32 -6 -17 -7 -17 -21 1 -26 36 -12 64 16 31z m110 -36 c0 -10 4 -19 9 -19 5 0 11 -9 14 -20 7 -28 53 -42 120 -38 48 4 55 2 44 -9 -21 -22 -72 -32 -151 -30 -114 3 -148 48 -86 115 31 34 50 35 50 1z m410 -63 c0 -66 -77 -136 -149 -136 -49 0 -101 16 -101 31 0 4 12 11 28 17 26 9 92 68 92 83 0 5 11 20 25 35 14 15 25 33 25 40 0 23 35 22 58 -3 16 -17 22 -36 22 -67z m510 -540 c0 -2 -9 -21 -20 -43 -10 -21 -26 -54 -34 -73 -53 -121 -182 -239 -296 -270 -25 -6 -52 -15 -60 -20 -9 -4 -54 -11 -100 -14 l-85 -7 40 35 c21 19 63 42 92 51 39 12 53 21 51 33 -2 14 7 18 47 20 28 2 54 7 60 13 5 5 17 9 28 9 10 0 15 5 11 11 -4 6 -21 8 -43 5 l-36 -6 30 25 c17 14 36 25 43 25 6 0 12 5 12 10 0 6 6 10 13 10 7 0 31 13 53 30 21 16 44 30 50 30 10 0 90 80 81 80 -3 0 -49 -23 -103 -50 -78 -40 -100 -47 -102 -35 -5 22 -16 18 -41 -16 -12 -16 -32 -34 -44 -40 -24 -10 -50 -27 -121 -76 -26 -18 -50 -33 -54 -33 -4 0 -20 -14 -36 -30 -40 -43 -44 -30 -10 37 44 89 146 176 234 202 25 7 52 17 62 22 9 4 47 13 85 19 37 6 75 14 83 18 41 16 110 34 110 28z m-1116 -150 c17 -13 41 -26 53 -30 29 -9 129 -109 114 -114 -7 -2 -29 8 -50 22 -20 14 -42 26 -49 26 -7 0 -12 5 -12 10 0 6 -6 10 -13 10 -7 0 -35 23 -62 50 -54 54 -41 72 19 26z\"/>"}};
    return function(key, px){
      var g = G[key]; if (!g) return '';
      var s = px || 24;
      return '<svg viewBox="0 0 ' + g.w + ' ' + g.h + '" width="' + s + '" height="' + s + '" fill="currentColor" aria-hidden="true">'
        + '<g transform="' + g.t + '">' + g.d + '</g></svg>';
    };
  })();
  // The island's customary flower or lei material, picked by the island the app is on, never by a word on
  // screen: mokihana for Kauaʻi, ʻilima for Oʻahu, lokelani for Maui, lehua for Hawaiʻi. It marks every
  // culture card and the start-here pill. Birds and the other plants are in the set for the review partner
  // and are wired to nothing until a data field asks for them.
  window.CULTURE_ART_FLOWER = {kauai:'mokihana', oahu:'pua', maui:'lokelani', hawaii:'ohia'};
  window._cultureIslandMark = function(px){
    var k = (window.ACTIVE && ACTIVE.slug) || '';
    return window.CULTURE_ART(window.CULTURE_ART_FLOWER[k] || 'mokupuni', px || 26);
  };
  // A heading in the card carries the glyph its subject already owns in the set.
  window._cultureH3 = function(label, key){
    var svg = window.CULTURE_ART(key, 20);
    return '<h3>' + (svg ? '<span class="cc-h3i" aria-hidden="true">' + svg + '</span>' : '') + window._cultureEsc(label) + '</h3>';
  };
  window._cultureCardEl = function(){
    var el = document.getElementById('cultureCard');
    if (!el){ el = document.createElement('div'); el.id = 'cultureCard'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Land division'); document.body.appendChild(el); }
    return el;
  };
  window._cultureLandAt = function(lat, lon){
    // The ahupuaʻa a point sits in. Inside a polygon wins; otherwise the nearest boundary vertex within about a
    // kilometre, because the State layer stops at a 19th-century shoreline while many pins sit on today's sand.
    if (typeof lat !== 'number' || typeof lon !== 'number') return null;
    var idx = window._cultureIdx || {byId:{}};
    var pip = function(x, y, ring){ var inside = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++){ var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside; } return inside; };
    var best = null, bestD = 0.01, k = Math.cos(lat * Math.PI / 180), ids = Object.keys(idx.byId);
    for (var n = 0; n < ids.length && bestD > 0; n++){
      var e = idx.byId[ids[n]], geom = e.layer.feature.geometry, polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
      for (var p = 0; p < polys.length && bestD > 0; p++){
        var ring = polys[p][0];
        if (pip(lon, lat, ring)){ best = ids[n]; bestD = 0; break; }
        for (var i = 0; i < ring.length; i++){ var dx = (ring[i][0] - lon) * k, dy = ring[i][1] - lat, d = Math.sqrt(dx*dx + dy*dy); if (d < bestD){ bestD = d; best = ids[n]; } }
      }
    }
    return best;
  };
  window._cultureBeachMap = function(){
    // Nearest ahupuaʻa per beach, computed once per page (the island switch reloads the page).
    if (window._cultureBeachMapCache) return window._cultureBeachMapCache;
    var out = {};
    (typeof B !== 'undefined' ? B : []).forEach(function(b){ var id = window._cultureLandAt(b.lat, b.lon); if (id) out[b.id] = id; });
    window._cultureBeachMapCache = out; return out;
  };
  window._cultureHikeMap = function(){
    // The same for trails, by the trailhead pin.
    if (window._cultureHikeMapCache) return window._cultureHikeMapCache;
    var out = {};
    (typeof HIKES !== 'undefined' ? HIKES : []).forEach(function(h){ var id = window._cultureLandAt(h.lat, h.lon); if (id) out[h.id] = id; });
    window._cultureHikeMapCache = out; return out;
  };
  window._cultureHikeEntry = function(h){ var idx = window._cultureIdx; if (!idx) return null; var hm = window._cultureHikeMap(); return hm[h.id] ? idx.byId[hm[h.id]] : null; };
  window._cultureEntryAt = function(o){
    // Any place with a pin: a Town row, or a vendor that shares its venue's pin.
    var idx = window._cultureIdx; if (!idx || !o) return null;
    var lat = o.lat, lon = o.lon;
    if ((typeof lat !== 'number' || typeof lon !== 'number') && o.venue && typeof VENUES !== 'undefined'){ var v = VENUES.find(function(x){ return x.id === o.venue; }); if (v){ lat = v.lat; lon = v.lon; } }
    var id = window._cultureLandAt(lat, lon); return id ? idx.byId[id] : null;
  };
  window._cultureEvChips = function(opts){
    // The GoHawaii event chips in the theme: parchment and ink, the picked one filled. Lei carries the maile
    // glyph because a lei is a plant. Hula and Makahiki carry no glyph: any mark for them would be ours.
    var esc = window._cultureEsc, I = window.CULTURE_ICON;
    return opts.map(function(o){
      var on = o[0] === window._ghEvRange, glyph = o[0] === 'lei' ? I.maile.replace('width="18" height="18"', 'width="14" height="14"') : '';
      return '<button type="button" onclick="_ghSetEvRange(\'' + esc(o[0]) + '\')" style="display:inline-flex;align-items:center;gap:5px;border:1px solid ' + (on ? '#3f2e1c' : 'rgba(63,46,28,.45)') + ';background:' + (on ? '#3f2e1c' : '#f6efdf') + ';color:' + (on ? '#f6efdf' : '#3f2e1c') + ';border-radius:999px;padding:6px 11px;font:600 12px \'DM Sans\',system-ui,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.08)">' + glyph + esc(o[1]) + '</button>';
    }).join('');
  };
  window._cultureAhuMarks = function(){
    // Which sections hold a beach and which hold a Cultural place, read from the app's own data so the
    // wedge icon's variants are chosen from what is there, never from a name. Point in polygon, the same
    // helper as _cultureBeachMap, computed once per island load.
    if (window._cultureAhuMarkCache) return window._cultureAhuMarkCache;
    var idx = window._cultureIdx || {byId:{}}, out = {}, bm = window._cultureBeachMap();
    Object.keys(bm).forEach(function(bid){ (out[bm[bid]] = out[bm[bid]] || {}).beach = true; });
    var pip = function(x, y, ring){ var inside = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++){ var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside; } return inside; };
    var ids = Object.keys(idx.byId);
    (typeof ACTS !== 'undefined' ? ACTS : []).forEach(function(a){
      if (a.type !== 'cultural' || typeof a.lat !== 'number' || typeof a.lon !== 'number') return;
      for (var n = 0; n < ids.length; n++){
        var e = idx.byId[ids[n]], geom = e.layer.feature.geometry, polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
        for (var pp = 0; pp < polys.length; pp++) if (pip(a.lon, a.lat, polys[pp][0])){ (out[ids[n]] = out[ids[n]] || {}).site = true; return; }
      }
    });
    window._cultureAhuMarkCache = out; return out;
  };
  window._cultureAhuIcon = function(id, px){
    var m = window._cultureAhuMarks()[id] || {};
    return window.CULTURE_ART(m.beach ? 'ahupuaa_beach' : (m.site ? 'ahupuaa_site' : 'ahupuaa'), px || 20);
  };
  window._cultureHighlight = function(entries){
    (window._cultureLit || []).forEach(function(e){ try { window._cultureLines.resetStyle(e.layer); } catch(x){} });
    window._cultureLit = entries || [];
    window._cultureLit.forEach(function(e){ e.layer.setStyle({weight:2.4, color:'#7a2f12', fillOpacity:.34}); if (e.layer.bringToFront) e.layer.bringToFront(); });
  };
  window._cultureCloseCard = function(){ window._cultureDwellEnd(); window._cultureCardAhu = null; var el = document.getElementById('cultureCard'); if (el){ el.classList.remove('open'); el.classList.remove('cp-open'); } window._culturePath.step = 0; window._cultureHighlight([]); try { window._cultureRibbon(!!window._isCulture()); } catch(e){} };
  window._cultureLearnHTML = function(ctx){
    ctx = ctx || window._cultureCtx();
    var Lr = window.CULTURE_LEARN, C = function(k){ return window._cultureCite(ctx, k); };
    var d = function(title, body){ return '<details class="cc-det"><summary>' + title + '</summary>' + body + '</details>'; };
    return window._cultureH3('How the land system works', 'kalo')
      + d('How the land is divided',
          '<p>David Malo set out the order of the land: the island (mokupuni), its districts (moku), sections called ʻokana or kalana, then the ahupuaʻa, divided into ʻili, and those into moʻo, paukū and kīhāpai, down to a single farm plot.' + C('malo') + '</p>'
        + '<p>The word joins ahu, an altar, and puaʻa, a pig: the altar at the boundary where tribute and hoʻokupu were laid during the yearly makahiki. Konohiki, resource managers appointed by the ruler, looked after each ahupuaʻa. Tradition credits rulers who unified an island, such as Māʻilikūkahi on Oʻahu and ʻUmi on Hawaiʻi Island, with setting the divisions in order.' + C('bg') + '</p>'
        + '<p class="cc-cite">The Office of Hawaiian Affairs says of its Kīpuka database: ' + Lr.system.quote + C('oha') + '</p>')
      + d('From the ridge to the reef',
          '<p>Malo named the belts of land from the top down: the kuahiwi, the mountain backbone, and its kualono ridges; forest belts called wao, among them the wao akua; the wao kanaka, where people farmed; the open kula near the houses; and the kahakai at the edge of the sea.' + C('malo') + '</p>'
        + '<p>Surveyor C. J. Lyons wrote in 1875: “The main idea of the Ahupuaa, or primary division, was to run a strip from the shore to the summit of the mountain, in order to give equitable share of all the different products of the soil and sea.”' + C('bg') + '</p>'
        + '<p>Most ahupuaʻa, about 8 in 10, run from the uplands to the sea. About 1 in 7 are cut off from the coast, and only about 1 in 20 follow a single watershed, so an ahupuaʻa is not simply a stream valley.' + C('bg') + '</p>')
      + d('How these lines were drawn',
          '<p>Knowledge of the boundaries was kept in memory and passed on by word of mouth. In the 1848 Māhele the King and the konohiki divided the lands. From 1862 the Boundary Commission settled lines by taking testimony from kamaʻāina who knew them, and from 1870 the Hawaiian Government Survey mapped them. All of it drew on traditional knowledge of the land divisions.' + C('bg') + '</p>'
        + '<p>The lines on this map are the State layer, which says: ' + Lr.bounds.quote + ' Its shoreline is the 19th century one, drawn when fishponds still lined the coast.' + C('gis') + '</p>')
      + d('The sea beyond the shore',
          '<p>' + Lr.bounds.note + C('gis') + '</p>'
        + '<p>Hawaiʻi fishing law still carries the rule for a konohiki fishery that a court has confirmed: the fishing grounds out to the reef, or one geographical mile from the low-water mark where there is no reef, belong to the land behind them, held for the equal use of the konohiki and the tenants of that land.' + C('hrs187') + '</p>')
      + d('Still in Hawaiʻi law',
          '<p>The State Constitution protects the customary and traditional rights of ahupuaʻa tenants who descend from Native Hawaiians living in the islands before 1778, for subsistence, cultural and religious purposes, subject to State regulation.' + C('con') + '</p>'
        + '<p>A law carried since the Kingdom’s Civil Code of 1859 keeps the right of people on a land to take firewood, house timber, aho cord, thatch and kī leaf from the land where they live, for their own use.' + C('hrs7') + '</p>');
  };
  window._cultureHead = function(title, sub){
    // The X comes first and sticks to the top, so it stays in reach after a scroll (Nick, 2026-12-15).
    return '<button class="cc-x" aria-label="Close" onclick="_cultureCloseCard()">' + window.CULTURE_ICON.x + '</button><button class="cc-x cc-bk" id="cc-bk" hidden aria-label="Back one step" onclick="_cultureBack()"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><div class="cc-head"><span class="cc-mark">' + window._cultureIslandMark() + '</span><div><h2>' + window._cultureEsc(title) + '</h2><div class="cc-sub">' + window._cultureEsc(sub) + '</div></div></div><div class="cc-band" aria-hidden="true"></div>';
  };
  // ── THE CARD'S PICTURE HEADER (Nick, 2026-12-13): flora and fauna lead. Two bands split by a shoreline:
  //    mauka, the plants, birds and insects seen on the land, and makai, the fish, shells and other sea
  //    life. Up to four each, drawn species first, then the most seen. A species with no drawing yet
  //    shows its group mark, never a stand-in picture. Same iNaturalist record as the Life tab.
  window.CULTURE_TABS = [['life','Life'],['land','Land'],['names','Names'],['customs','Customs'],['stories','Stories'],['sources','Sources']];
  window.CULTURE_BAND = {P:'mauka', B:'mauka', I:'mauka', F:'makai', S:'makai', O:'makai'};
  window.CULTURE_GROUP_ONE = {P:'Plant', B:'Bird', F:'Fish', S:'Shell or snail', I:'Insect or spider', O:'Sea life'};
  window.CULTURE_GROUP_MARK = (function(){
    var g = function(d){ return '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
    return {
      P: g('<path d="M12 21V10"/><path d="M12 13C8 13 5.5 10.5 5 6.5c4 0 6.5 2.5 7 6.5Z"/><path d="M12 10c0-3.5 2-6 5.5-6.5.5 3.5-1.5 6-5.5 6.5Z"/>'),
      B: g('<path d="M4 15c0-4 3-7 7-7 2 0 3.5 1 4.5 2.5L20 12l-4 1c-.5 3-3 5-6 5-3.5 0-6-1-6-3Z"/><circle cx="13.5" cy="11" r=".6"/><path d="M9 18v3M12 18v3"/>'),
      F: g('<path d="M3 12c3-4 7-6 11-6 3 0 5.5 2 7 6-1.5 4-4 6-7 6-4 0-8-2-11-6Z"/><path d="M3 12l-1-4M3 12l-1 4"/><circle cx="16.5" cy="11" r=".7"/><path d="M11 8.5c1 2 1 5 0 7"/>'),
      S: g('<path d="M12 4c5 0 8 4 8 9H4c0-5 3-9 8-9Z"/><path d="M12 4v9M8 5.5 9.5 13M16 5.5 14.5 13M4 13l2 4h12l2-4"/>'),
      I: g('<ellipse cx="12" cy="13" rx="3" ry="5"/><circle cx="12" cy="6.5" r="1.5"/><path d="M9 11 4 8M15 11l5-3M9 14H4M15 14h5M9.5 17 6 20M14.5 17 18 20"/>'),
      O: g('<path d="M5 14c0-4 3-7 7-7s7 3 7 7c0 2.5-3 4-7 4s-7-1.5-7-4Z"/><path d="M8 7 6.5 4M16 7l1.5-3M5 15l-2.5 2M19 15l2.5 2M7 17.5 5.5 20M17 17.5l1.5 2.5"/>')
    };
  })();
  window._cultureBandPick = function(e){
    var L = window._cultureLife, lr = L && L.ahupuaa[e.id], out = {mauka:[], makai:[], total:0};
    if (!lr || !lr.t.length) return out;
    out.total = lr.t.length;
    lr.t.forEach(function(x){ var tx = L.taxa[x[0]], band = window.CULTURE_BAND[tx[3]]; if (band) out[band].push({i:x[0], n:x[1], tx:tx, art:window._cultureLifeArt(tx)}); });
    ['mauka', 'makai'].forEach(function(k){ out[k].sort(function(a, b){ return (b.art ? 1 : 0) - (a.art ? 1 : 0) || b.n - a.n; }); });
    return out;
  };
  window._cultureBandsHTML = function(e){
    var pick = window._cultureBandPick(e), esc = window._cultureEsc;
    var tile = function(o){
      var main = window._cultureLifeName(o.tx);
      return '<button type="button" class="cc-tile' + (o.cm ? ' cc-cm' : '') + (window._cultureSeen()[window._cultureLife.taxa[o.i][2]] ? ' cc-seen-on' : '') + '" onclick="_cultureSpecies(' + o.i + ',' + o.n + ')" aria-label="' + esc(main) + '">'
        + '<span class="cc-pic' + (o.art ? '' : ' cc-nopic') + '">' + (o.art ? '<img src="' + o.art + '" alt="" width="72" height="72" loading="lazy">' : window.CULTURE_GROUP_MARK[o.tx[3]]) + '</span>'
        + '<b>' + esc(main) + '</b></button>';
    };
    var band = function(k, label){
      var list = pick[k]; if (!list.length) return '';
      return '<div class="cc-bandrow cc-' + k + '"><em>' + label + '</em><div class="cc-strip">' + list.slice(0, 4).map(tile).join('')
        + (list.length > 4 ? '<button type="button" class="cc-tile cc-moretile" onclick="_cultureShowTab(\'life\', true)"><span class="cc-pic cc-nopic">+' + (list.length - 4) + '</span><b>more</b></button>' : '') + '</div></div>';
    };
    var isle = window._cultureIsleHTML(e, tile); if (isle) return isle;
    if (!pick.total) return '';
    var up = band('mauka', 'Mauka · on the land'), down = band('makai', 'Makai · shore and sea');
    return '<div class="cc-bands">' + up + (up && down ? '<div class="cc-shoreline" aria-hidden="true"></div>' : '') + down + '<div id="cc-species" class="cc-species" hidden></div><div id="cc-seen" class="cc-seen">' + window._cultureSeenLine(e.id) + '</div></div>';
  };
  // One species, opened from its picture: every name the record carries, its group, and how often it has
  // been seen inside this ahupuaʻa. Nothing here is written by us.
  window._cultureSpecies = function(i, seen, stay){
    var L = window._cultureLife, tx = L && L.taxa[i], box = document.getElementById('cc-species'); if (!tx || !box) return;
    if (!stay && !box.hidden && box.getAttribute('data-i') === String(i)){ box.hidden = true; return; }
    var esc = window._cultureEsc, art = window._cultureLifeArt(tx), names = [tx[0], tx[1]].filter(Boolean), cm = window._cultureCommonOf && window._cultureCommonOf(i);
    box.setAttribute('data-i', String(i));
    box.innerHTML = (art ? '<img src="' + art + '" alt="" width="96" height="96">' : '<span class="cc-pic cc-nopic">' + window.CULTURE_GROUP_MARK[tx[3]] + '</span>')
      + '<div><b>' + esc(names[0] || tx[2]) + '</b>' + (names[1] && names[1] !== names[0] ? '<span>' + esc(names[1]) + '</span>' : '')
      + '<i>' + esc(tx[2]) + '</i>' + (cm ? window._cultureCommonLine(cm) + '</div>' : '<small>' + window.CULTURE_GROUP_ONE[tx[3]] + ' found only in Hawaiʻi · ' + (!seen && (window._cultureNearby || {})[i] ? 'not yet recorded in this ahupuaʻa · ' + window._cultureNearby[i][0] + ' checked sighting' + (window._cultureNearby[i][0] === 1 ? '' : 's') + ' elsewhere in the moku of ' + esc(window._cultureNearby[i][1]) + ' on iNaturalist' : seen + ' checked sighting' + (seen === 1 ? '' : 's') + ' here on iNaturalist') + (art ? '' : ' · drawing to come') + '</small></div>')
      + window._cultureRealHTML(tx) + window._cultureMoreHTML(tx)
      + '<div class="cc-real"><button type="button" class="cc-seenbtn" aria-pressed="' + (window._cultureSeen()[tx[2]] ? 'true' : 'false') + '" onclick="_cultureSeenTap(this,' + i + ')">'
      + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>' + (window._cultureSeen()[tx[2]] ? 'Spotted' : 'I spotted it') + '</span></button></div>';
    box.hidden = false;
    if (stay && box.scrollIntoView) box.scrollIntoView({block:'nearest', behavior:'smooth'});
    window._cultureCount('culture_species', tx[2]);
  };
  // Spotted it (Nick, 2026-12-13): the visitor marks a species they saw. Kept on this phone only, in
  // localStorage. Nothing is sent anywhere and there is no account.
  window._cultureSeen = function(){ try { return JSON.parse(localStorage.getItem('os_culture_seen') || '{}') || {}; } catch(e){ return {}; } };
  window._cultureSeenLine = function(id){
    var L = window._cultureLife, lr = L && L.ahupuaa[id]; if (!lr || !lr.t.length) return '';
    var seen = window._cultureSeen(), n = lr.t.filter(function(x){ return seen[L.taxa[x[0]][2]]; }).length;
    return n ? 'You have spotted ' + n + ' of ' + lr.t.length + ' here. Saved on this phone only.' : 'Tap a drawing, then mark what you spot.';
  };
  window._cultureSeenTap = function(btn, i){
    var L = window._cultureLife, tx = L && L.taxa[i]; if (!tx) return;
    var seen = window._cultureSeen(), on = !seen[tx[2]];
    if (on) seen[tx[2]] = 1; else delete seen[tx[2]];
    try { localStorage.setItem('os_culture_seen', JSON.stringify(seen)); } catch(e){}
    btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.querySelector('span').textContent = on ? 'Spotted' : 'I spotted it';
    var tile = document.querySelector('#cultureCard .cc-tile[onclick^="_cultureSpecies(' + i + ',"]'); if (tile) tile.classList.toggle('cc-seen-on', on);
    var line = document.getElementById('cc-seen'); if (line && window._cultureCardAhu != null) line.textContent = window._cultureSeenLine(window._cultureCardAhu);
    if (on) window._cultureCount('culture_spotted', tx[2]);
  };
  window._cultureShowTab = function(t, scroll){
    var card = document.getElementById('cultureCard'); if (!card) return;
    if (window._cultureTab !== t) window._cultureCount('culture_tab', t);
    window._cultureTab = t;
    Array.prototype.forEach.call(card.querySelectorAll('[data-cc-tab]'), function(b){ b.setAttribute('aria-selected', b.getAttribute('data-cc-tab') === t ? 'true' : 'false'); });
    Array.prototype.forEach.call(card.querySelectorAll('[data-cc-pane]'), function(p){ p.hidden = p.getAttribute('data-cc-pane') !== t; });
    if (scroll){ var tabs = card.querySelector('.cc-tabs'); if (tabs) card.scrollTo({top: Math.max(0, tabs.offsetTop - 8), behavior: 'smooth'}); }
  };
  // ── CARED FOR BY (Nick, 2026-12-13): the people who looked after the land, in up to three steps.
  //    Then: the konohiki role, as Beamer and Gonschor describe it. 1848: who held this ahupuaʻa at the
  //    Māhele, from the Māhele Book and Land Commission records. Today: a group that publicly describes
  //    itself as caring for this place, listed in CULTURE_CARE_NOW only once checked against its own
  //    site. The list ships empty, so the third step shows nowhere until an entry is added.
  window.CULTURE_CARE_NOW = {};   // 'kauai|Hāʻena': {n:'Group name', u:'https://...'}
  window._cultureCareHTML = function(ctx, e){
    var S = window._cultureSrc, row = S && S.ahupuaa[e.id], esc = window._cultureEsc, C = function(k){ return window._cultureCite(ctx, k); };
    var parts = (row && row.s) || [], mh = parts.filter(function(p){ return p.mahele; })[0], steps = [];
    steps.push('<div class="cc-care"><small>Before 1848</small><b>Konohiki</b><span>A manager named by the ruler looked after each ahupuaʻa.' + C('bg') + '</span></div>');
    if (mh && window._cultureOk(e.id, 'mahele')){
      var m = mh.mahele, held = m.k === 'gov' ? 'Government land' : (m.k === 'crown' ? 'Crown land' : esc(m.who));
      var line = m.k === 'kept' ? 'Kept this land as konohiki at the Māhele.' : (m.who ? 'Returned to the King by ' + esc(m.who) + '.' : 'Claimed for the Crown at the Māhele.');
      steps.push('<div class="cc-care"><small>1848</small><b>' + held + '</b><span>' + line + C('mah') + '</span></div>');
    }
    var now = window.CULTURE_CARE_NOW[((window.ACTIVE && ACTIVE.slug) || '') + '|' + e.name];
    if (now) steps.push('<div class="cc-care"><small>Today</small><b>' + esc(now.n) + '</b><span><a href="' + esc(now.u) + '" target="_blank" rel="noopener">In their own words</a></span></div>');
    return '<div class="cc-carewrap"><em>Cared for by</em><div class="cc-cares">' + steps.join('') + '</div></div>';
  };
  // ── STORIES: the story Shorts, the same on every card. The list is OS_STORIES in index.html and a tap opens
  //    the videos drawer on that Short, so nothing plays from YouTube until then.
  window._cultureStoriesHTML = function(){
    var esc = window._cultureEsc, list = window.OS_STORIES || [];
    if (!list.length) return '<div class="cc-empty">The first stories are being made now.</div>';
    return '<p class="cc-story-d">Short videos about the people who shaped these islands.</p>' + list.map(function(v){
      return '<button type="button" class="cc-story" onclick="_cultureStory(\'' + v.id + '\')"><span class="cc-story-t"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/' + v.yt + '/mqdefault.jpg" onerror="this.remove()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>'
        + '<span><b>' + esc(v.t) + '</b><small>' + esc(v.d) + '</small></span></button>';
    }).join('');
  };
  window._cultureStory = function(id){ window._cultureCount('culture_story', id); if (typeof videoTap === 'function') videoTap(id); };
  window._cultureOpenAhupuaa = function(id, again){
    var idx = window._cultureIdx, e = idx && idx.byId[id]; if (!e) return;
    if (!again && window._cultureTourTap('ahu', id)) return;   // the tour is open: this tap is the answer to its step
    window._culturePath.step = 0; try { window._cultureCardEl().classList.remove('cp-open'); } catch(e){}
    window._cultureCardAhu = id; var ctx = window._cultureCtx(), keep = again ? window._cultureCardEl().scrollTop : 0;
    var esc = window._cultureEsc, sibs = (idx.byMoku[e.moku] || []).slice().sort(function(a, b){ return b.acres - a.acres; }), rank = sibs.indexOf(e) + 1;
    var bm = window._cultureBeachMap(), beaches = (typeof B !== 'undefined' ? B : []).filter(function(b){ return bm[b.id] === id; });
    var island = (window.ACTIVE && ACTIVE.name) || '';
    if (!again) window._cultureCount('culture_card', 'ahupuaa|' + e.name);
    var beachHTML = window._cultureH3('In this ahupuaʻa','ahupuaa')
      + (beaches.length ? '<div class="cc-list">' + beaches.map(function(b){ var row = window._culturePlaceRow ? window._culturePlaceRow(b.id) : null, nm = window._cultureShortName ? window._cultureShortName(b) : b.name; return '<div class="cc-row" role="button" tabindex="0" onclick="_cultureCloseCard();openSheet(' + esc(JSON.stringify(b.id)) + ')">' + window.CULTURE_ICON.wave + '<span>' + esc(nm) + '</span><small>' + (row && /^y/i.test(row.wahi_pana || '') ? 'wahi pana · ' : '') + esc(b.r || '') + '</small></div>'; }).join('') + '</div>'
                       : '<div class="cc-empty">No beach in this app sits inside this ahupuaʻa.</div>');
    // Panels are all built, in reading order, so the source numbers run the same whichever tab is showing.
    var bands = window._cultureBandsHTML(e), care = window._cultureCareHTML(ctx, e);
    var life = window._cultureLifeHTML(ctx, e);
    var panels = {
      life: life || '<div class="cc-empty">No checked sightings of species found only in Hawaiʻi are on record inside ' + esc(e.name) + ' yet.</div>',
      land: window._cultureTilesHTML(ctx, e, rank, sibs, beaches) + beachHTML + window._cultureAboutHTML(ctx, e),
      names: window._cultureSourcedHTML(ctx, e) || '<div class="cc-empty">Loading the published record for ' + esc(e.name) + '.</div>',
      customs: window._cultureLearnHTML(ctx),
      stories: window._cultureStoriesHTML()
    };
    panels.sources = window._cultureAggHTML(e.id) + window._cultureSourcesHTML(ctx);
    var tab = again && window._cultureTab ? window._cultureTab : (life ? 'life' : 'land'); window._cultureTab = tab;
    var html = window._cultureHead(e.name, 'Ahupuaʻa · moku of ' + e.moku + ' · ' + island)
      + bands + care
      + '<div class="cc-tabs" role="tablist">' + window.CULTURE_TABS.map(function(t){ return '<button type="button" role="tab" data-cc-tab="' + t[0] + '" aria-selected="' + (t[0] === tab) + '" onclick="_cultureShowTab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>'
      + window.CULTURE_TABS.map(function(t){ return '<div class="cc-pane" role="tabpanel" data-cc-pane="' + t[0] + '"' + (t[0] === tab ? '' : ' hidden') + '>' + panels[t[0]] + '</div>'; }).join('')
      + '<p style="margin-top:12px"><button class="cc-link" onclick="_cultureOpenMoku(' + esc(JSON.stringify(e.moku)) + ')">All ' + sibs.length + ' ahupuaʻa of ' + esc(e.moku) + '</button></p>';
    var el = window._cultureCardEl(); el.innerHTML = html; el.classList.add('open'); el.scrollTop = keep;
    window._cultureHighlight([e]);
  };
  window._cultureOpenMoku = function(name){
    if (window._cultureTourTap('moku', name)) return;   // same for a moku label while the tour is running
    window._culturePath.step = 0; try { window._cultureCardEl().classList.remove('cp-open'); } catch(e){}
    window._cultureCardAhu = null; var ctx = window._cultureCtx();
    var idx = window._cultureIdx, list = idx && idx.byMoku[name]; if (!list || !list.length) return;
    var esc = window._cultureEsc, sorted = list.slice().sort(function(a, b){ return b.acres - a.acres; }), acres = 0; sorted.forEach(function(e){ acres += e.acres; });
    var bm = window._cultureBeachMap(), nb = (typeof B !== 'undefined' ? B : []).filter(function(b){ return list.some(function(e){ return bm[b.id] === e.id; }); }).length;
    var island = (window.ACTIVE && ACTIVE.name) || '';
    window._cultureCount('culture_card', 'moku|' + name);
    var html = window._cultureHead(name, 'Moku · ' + island) + window._cultureAggHTML()
      + '<div class="cc-facts"><div class="cc-fact"><b>' + sorted.length + '</b><span>ahupuaʻa</span></div><div class="cc-fact"><b>' + window._cultureNum(acres) + '</b><span>acres</span></div><div class="cc-fact"><b>' + nb + '</b><span>beaches in app</span></div></div>'
      + window._cultureH3('Its ahupuaʻa, largest first','ahupuaa') + '<div class="cc-list">' + sorted.map(function(e){ return '<div class="cc-row" role="button" tabindex="0" onclick="_cultureZoomTo(' + esc(JSON.stringify(e.id)) + ')">' + window._cultureAhuIcon(e.id) + '<span>' + esc(e.name) + '</span><small>' + window._cultureNum(e.acres) + ' ac</small></div>'; }).join('') + '</div>'
      + window._cultureLearnHTML(ctx) + window._cultureSourcesHTML(ctx);
    var el = window._cultureCardEl(); el.innerHTML = html; el.classList.add('open'); el.scrollTop = 0;
    window._cultureHighlight(list);
  };
  window._cultureZoomTo = function(id){
    var e = window._cultureIdx && window._cultureIdx.byId[id]; if (!e) return;
    try { map.fitBounds(e.layer.getBounds(), {paddingTopLeft:[16, 80], paddingBottomRight:[16, Math.round(map.getSize().y * .45)], maxZoom:13}); } catch(x){}
    window._cultureOpenAhupuaa(id);
  };
  /* culture-lint:start */
  // ── THE REST OF THE THEME. Names lead Hawaiian, the beach sheet's About slot, tabs re-weighted, moku chips,
  //    a pronunciation slot, and the counts. Every function here returns '' or does nothing while the theme is
  //    off, so a theme-off render is the app as it was. checks/culture-offtest.js proves that per island.
  window.CULTURE_HAW = /^[aeiouhklmnpwāēīōūʻ\s-]+$/i;
  window._cultureHawaiian = function(s){ return !!s && window.CULTURE_HAW.test(String(s).trim()); };
  window._culturePlaceRow = function(id){ var p = window._culturePlaces; return p && p.byId ? (p.byId[String(id)] || null) : null; };
  window._cultureNames = function(b){
    // {name, n}. The review partner's place_name and also_called win. Otherwise a "Hawaiian (nickname)" or
    // "Nickname (Hawaiian)" pair is put Hawaiian first, "Mākua, also called Tunnels". Anything else is left alone.
    var row = window._culturePlaceRow(b.id), name = b.name || '', n = b.n || name;
    if (row && row.place_name) return {name: row.place_name + (row.also_called ? ', also called ' + row.also_called : ''), n: row.place_name};
    var m = /^(.+?)\s*\((.+?)\)\s*$/.exec(name);
    if (m){
      var a = m[1].trim(), c = m[2].trim(), ha = window._cultureHawaiian(a), hc = window._cultureHawaiian(c);
      if (ha && !hc) return {name: a + ', also called ' + c, n: a};
      if (hc && !ha) return {name: c + ', also called ' + a, n: c};
    }
    return {name: name, n: n};
  };
  window._cultureAlias = function(b){ var nm = window._cultureNames(b); if (nm.name === b.name && nm.n === b.n) return b; var c = Object.assign({}, b); c.name = nm.name; c.n = nm.n; return c; };
  window._cultureBeachEntry = function(b){ var idx = window._cultureIdx; if (!idx) return null; var bm = window._cultureBeachMap(); return bm[b.id] ? idx.byId[bm[b.id]] : null; };
  window._cultureSheetSub = function(b){
    if (!(window._isCulture && window._isCulture())) return '';
    // The hero title carries the Hawaiian name alone (a long title collides with the activity chips), so the
    // nickname leads the subtitle: "Also called Tunnels · Hāʻena ahupuaʻa, ma kai · moku of Haleleʻa".
    var esc = window._cultureEsc, island = (window.ACTIVE && ACTIVE.name) || 'Kauaʻi', e = window._cultureBeachEntry(b), nm = window._cultureNames(b);
    var also = nm.name !== nm.n && nm.name.indexOf(nm.n + ', also called ') === 0 ? 'Also called ' + esc(nm.name.slice(nm.n.length + 14)) + ' · ' : '';
    if (!e) return also + esc(b.r) + ' · ' + esc(island);
    return also + esc(e.name) + ' ahupuaʻa, ma kai · moku of ' + esc(e.moku) + ' · ' + esc(island);
  };
  window._cultureParseCSV = function(text){
    var rows = [], row = [], cur = '', q = false, i, ch;
    for (i = 0; i < text.length; i++){
      ch = text[i];
      if (q){ if (ch === '"'){ if (text[i + 1] === '"'){ cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === ','){ row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r'){ if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur.length || row.length){ row.push(cur); rows.push(row); }
    if (!rows.length) return [];
    var head = rows[0].map(function(h){ return h.trim(); });
    return rows.slice(1).filter(function(r){ return r.length > 1 || (r[0] && r[0].trim()); }).map(function(r){ var o = {}; head.forEach(function(h, j){ o[h] = (r[j] || '').trim(); }); return o; });
  };
  window._cultureLintText = function(s){
    // The Maʻemaʻe rules the kit checks, run on every row before it can show: the island nickname the
    // kit bans, the a-word for a living practice, and a straight apostrophe standing in for an ʻokina inside
    // a Hawaiian word. The words are assembled so checks/culture-lint.py does not trip on this function.
    var out = [], t = String(s || ''), big = new RegExp('big ' + 'island', 'i'), anc = new RegExp('\\b' + 'anc' + 'ient\\b', 'i');
    if (big.test(t)) out.push(big.source);
    if (anc.test(t)) out.push('anc' + 'ient');
    (t.match(/[A-Za-zāēīōūĀĒĪŌŪ]+'[A-Za-zāēīōū]+/g) || []).forEach(function(w){
      if (/^[aeiouhklmnpwāēīōū']+$/i.test(w)) out.push('apostrophe as ʻokina: ' + w);
    });
    return out;
  };
  window._cultureLoadPlaces = function(slug){
    // culture/places/<island>.csv: the kit's 19-column layer, filled only by the cultural review partner.
    // A row shows when status is approved/reviewed/final/published, do_not_publish is not yes, no field still
    // carries SAMPLE text, and every field passes the lint. Anything else stays invisible and is logged.
    if (window._culturePlaces || window._culturePlacesLoading) return;
    window._culturePlacesLoading = true;
    fetch('/culture/places/' + slug + '.csv').then(function(r){ return r.ok ? r.text() : ''; }).then(function(t){
      var byId = {}, dropped = 0;
      window._cultureParseCSV(t).forEach(function(row){
        if (!row.place_id) return;
        if (/^y/i.test(row.do_not_publish || '') || !/^(approved|reviewed|final|published)$/i.test(row.status || '')) return;
        var bad = [];
        Object.keys(row).forEach(function(k){ if (/^SAMPLE:/i.test(row[k])) bad.push('sample text in ' + k); bad = bad.concat(window._cultureLintText(row[k])); });
        if (bad.length){ dropped++; try { console.warn('[culture] row not shown, ' + row.place_id + ': ' + bad.join('; ')); } catch(e){} return; }
        byId[row.place_id] = row;
      });
      window._culturePlaces = {byId:byId, dropped:dropped};
      window._cultureRepaint();
    }).catch(function(){ window._culturePlaces = {byId:{}, dropped:0}; });
  };
  window._cultureSay = function(u){ try { var a = new Audio(u); a.play(); window._cultureCount('culture_voice', u); } catch(e){} };
  window._cultureCount = function(ev, label){
    // The HTA number: theme on, cards read, protocol taps, voice taps. Rides whichever counter this load already
    // has (PostHog on the apex, the partner collector on a ?ref link). Both are inert on the public ref by design.
    // _partnerTrack already sends to PostHog through OSA.track, so calling posthog here as well counted every
    // culture event twice (seen in PostHog 2026-12-15). One path only: _partnerTrack when the app has it.
    if (ev === 'culture_card'){ window._cultureDwellEnd(); window._cultureDwell = {label:String(label || ''), t:Date.now()}; }
    try {
      if (typeof _partnerTrack === 'function') _partnerTrack(ev, String(label || ''));
      else if (window.posthog && typeof posthog.capture === 'function') posthog.capture(ev, {label:String(label || '')});
    } catch(e){}
  };
  // Time spent on one ahupuaʻa or moku card, sent when the card closes, another card opens, or the page goes away.
  // Same event shape as the app's poi_dwell (engaged_seconds), capped at 30 minutes so a phone left open does not skew it.
  window._cultureDwell = null;
  window._cultureDwellEnd = function(){
    var d = window._cultureDwell; window._cultureDwell = null;
    if (!d) return;
    var secs = Math.min(1800, Math.round((Date.now() - d.t) / 1000));
    if (secs < 1) return;
    try { if (window.OSA && typeof OSA.track === 'function') OSA.track('culture_card_dwell', {label:d.label, engaged_seconds:secs}); } catch(e){}
  };
  window.addEventListener('pagehide', function(){ window._cultureDwellEnd(); });
  window._cultureSheetBlock = function(b, pos){
    // pos 'protocol': the guest-protocol lines, shown above Get Directions for a wahi pana. pos 'about': the
    // About block (meaning, moʻolelo, protocol for other places, pronunciation, credit) or its empty state.
    if (!(window._isCulture && window._isCulture())) return '';
    var esc = window._cultureEsc, row = window._culturePlaceRow(b.id), e = window._cultureBeachEntry(b);
    var proto = row ? [row.guest_protocol_1, row.guest_protocol_2, row.guest_protocol_3].filter(Boolean) : [];
    var wahi = !!(row && /^y/i.test(row.wahi_pana || ''));
    var protoHTML = proto.length ? '<details class="cc-block cc-proto-block" ontoggle="if(this.open)_cultureCount(\'culture_protocol\',' + esc(JSON.stringify(b.id)) + ')"><summary>' + window.CULTURE_ICON.kalo + '<span>' + (wahi ? 'Wahi pana · before you go' : 'Before you go') + '</span><small>' + proto.length + '</small></summary>' + proto.map(function(t){ return '<div class="cc-proto"><span>' + esc(t) + '</span></div>'; }).join('') + '</details>' : '';
    if (pos === 'protocol') return wahi ? protoHTML : '';
    var nearby = window._cultureNearbyHTML(b, e);
    var whatRow = e ? '<button class="cc-link cc-what" onclick="closeSheet();setTimeout(function(){_cultureOpenAhupuaa(' + esc(JSON.stringify(e.id)) + ')},320)">What an ahupuaʻa is</button>' : '';
    var h = '<div class="cc-block cc-about"><h4>About this place</h4>';
    if (row){
      if (row.name_meaning) h += '<p><b>' + esc(row.place_name || b.name) + '</b>: ' + esc(row.name_meaning) + '</p>';
      if (row.moolelo) h += '<p>' + esc(row.moolelo) + '</p>';
      var pr = row.pronunciation || '';
      if (/^(https?:\/\/|culture\/voice\/).+\.(mp3|m4a|ogg|wav)(\?|$)/i.test(pr)) h += '<p><button class="cc-say" onclick="_cultureSay(' + esc(JSON.stringify(pr)) + ')">' + window.CULTURE_ICON.speaker + 'Hear it said</button></p>';
      else if (pr) h += '<p class="cc-credit">Say it: ' + esc(pr) + '</p>';
      h += '<div class="cc-credit">' + esc(row.author_org || '') + (row.reviewed_on ? ', reviewed ' + esc(row.reviewed_on) : '') + (row.sources ? '. Sources: ' + esc(row.sources) : '') + '</div>';
      h += nearby + '</div>' + (wahi ? '' : protoHTML);
    } else {
      h += whatRow + nearby + '</div>';
    }
    if (e) h += '<p class="cc-credit" style="margin:-4px 0 12px"><button class="cc-link" onclick="closeSheet();setTimeout(function(){_cultureOpenAhupuaa(' + esc(JSON.stringify(e.id)) + ')},320)">The ' + esc(e.name) + ' ahupuaʻa, moku of ' + esc(e.moku) + '</button></p>';
    return h;
  };
  window._culturePlanHTML = function(){
    // Plan's Learn slot: the island mark, where you stand if located, the island's moku (each a tap into its
    // group card), and a way into the start-here path.
    if (!(window._isCulture && window._isCulture()) || !window._cultureIdx) return '';
    var esc = window._cultureEsc, I = window.CULTURE_ICON, names = Object.keys(window._cultureIdx.byMoku).sort();
    var island = (window.ACTIVE && ACTIVE.name) || '', here = window._cultureWhereAmI ? window._cultureWhereAmI() : null;
    return '<div class="cc-block cc-plan"><div class="cc-plan-head">' + window._cultureIslandMark() + '<h4>Learn · ' + esc(island) + '</h4></div><div class="cc-band"></div>'
      + '<p>The land your days cross, by moku. Tap one for its ahupuaʻa.</p>'
      + (here ? window._cultureLandRow('You are here', here, 2) : '')
      + '<div class="cc-nearby">' + names.map(function(n){ return '<button class="cc-say" onclick="closeSheet();setTimeout(function(){_cultureOpenMoku(' + esc(JSON.stringify(n)) + ')},320)">' + window.CULTURE_ART('moku', 20) + esc(n) + '</button>'; }).join('') + '</div>'
      // A band between the chips and the tour: browsing the moku and taking the tour are two different
      // offers, and without the divider the last chip's name runs straight into the link in extracted text.
      + '<div class="cc-band" aria-hidden="true"></div>'
      + '<p class="cc-credit" style="margin:10px 0 0"><button class="cc-link" onclick="closeSheet();setTimeout(function(){_culturePathOpen(1)},320)">' + I.mokupuni + 'Start here: the land, step by step</button></p></div>';
  };
  window._cultureEvMatch = function(a, kw){
    var t = [a.name, a.n, a.desc, a.tip, a.type, (a.tags || []).join(' ')].join(' ').toLowerCase();
    if (kw === 'hula') return /hula|hālau|halau/.test(t);
    if (kw === 'lei') return /\blei\b/.test(t);
    if (kw === 'makahiki') return /makahiki/.test(t);
    return true;
  };
  // ── START HERE: the path and the ribbon. The ribbon is one pill over the map. Located, it reads "You are in
  //    Kōloa ahupuaʻa, moku of Kona" and opens the path at that step; not located, it reads "Start here" and opens
  //    step one. The path walks island, moku, ahupuaʻa, the beach, lighting the map at each level. Every sentence
  //    is structural or a cited quotation; nothing here is cultural interpretation.
  window._cultureWhereAmI = function(){
    var loc = window._userLocation, idx = window._cultureIdx; if (!loc || !idx) return null;
    var pip = function(x, y, ring){ var inside = false; for (var i = 0, j = ring.length - 1; i < ring.length; j = i++){ var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside; } return inside; };
    var ids = Object.keys(idx.byId);
    for (var n = 0; n < ids.length; n++){ var e = idx.byId[ids[n]], g = e.layer.feature.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; for (var p = 0; p < polys.length; p++) if (pip(loc.lon, loc.lat, polys[p][0])) return e; }
    return null;
  };
  window._cultureWhereTap = function(){
    window._cultureWantHere = true; window._cultureCount('culture_where', 'tap');
    try { if (!window._userLocation && typeof locateMe === 'function') locateMe(); } catch(e){}
    window._cultureRibbon(true);
  };
  // The Hawaiian night sky (culture/sky.js), fetched on the first tap.
  window._cultureSky = function(){
    var go = window._skyOpen ? Promise.resolve() : new Promise(function(ok, no){
      var s = document.createElement('script'); s.src = '/culture/sky.js?v=' + (window.OS_CULTURE_V || ''); s.onload = ok; s.onerror = function(){ s.remove(); no(new Error('sky')); }; document.head.appendChild(s);
    });
    return go.then(function(){ return window._skyOpen(); }).catch(function(){
      var b = document.querySelector('#cultureRibbon .cr-tile:last-child b'); if (b) b.textContent = 'No signal. Try again';
    });
  };
  // Top of the map, right of the list button. The bottom of the map belongs to the shore strip.
  window._cultureRibbonPlace = function(){
    var el = document.getElementById('cultureRibbon'), ln = document.getElementById('liveNow'); if (!el) return;
    var a = (document.getElementById('app') || document.body).getBoundingClientRect(), m = document.getElementById('map').getBoundingClientRect();
    var r = ln && ln.getClientRects().length ? ln.getBoundingClientRect() : null, w = el.offsetWidth || 130;
    // A wide list button (an advisory is named in it) pushes the tiles under it, beside the layers button.
    var under = r && r.right + 8 + w > a.right - 80;
    el.style.top = Math.round((r ? (under ? r.bottom + 8 : r.top) : m.top + 8) - a.top) + 'px';
    el.style.left = Math.round(r ? (under ? r.left - a.left + 48 : r.right - a.left + 8) : 12) + 'px';
  };
  window._cultureRibbon = function(show){
    var el = document.getElementById('cultureRibbon');
    if (!show || !window._cultureIdx){ if (el) el.remove(); if (window._cultureRibbonTimer){ clearInterval(window._cultureRibbonTimer); window._cultureRibbonTimer = null; } return; }
    var esc = window._cultureEsc, here = window._cultureWhereAmI();
    if (!el){ el = document.createElement('div'); el.id = 'cultureRibbon'; (document.getElementById('app') || document.body).appendChild(el); }
    var key = here ? here.id : 'start';
    if (el.getAttribute('data-key') !== key){
      el.setAttribute('data-key', key);
      // Start here stays put. Once the phone knows where you are, the second tile names the place in
      // place of asking.
      var tile = function(act, img, label){ return '<button type="button" class="cr-tile" onclick="' + act + '"><img src="/culture/path/' + img + '" alt="" width="62" height="40"><span>' + label + '</span></button>'; };
      el.innerHTML = tile('_culturePathOpen(1)', 'tile-start.webp', '<b>Start here</b>')
        + (here ? tile('_culturePathHere()', 'tile-where.webp', '<i>You are in</i><b>' + esc(here.name) + '</b>')
          : tile('_cultureWhereTap()', 'tile-where.webp', '<b>Where am I standing?</b>'))
        + tile('_cultureSky()', 'tile-sky.webp', '<b>Night sky</b>');
    }
    window._cultureRibbonPlace();
    // Asked by the tile above: once the phone has a fix inside an ahupuaʻa, open its card.
    if (here && window._cultureWantHere){ window._cultureWantHere = false; window._cultureOpenAhupuaa(here.id); }
    if (!window._cultureRibbonTimer) window._cultureRibbonTimer = setInterval(function(){ if (window._isCulture && window._isCulture()) window._cultureRibbon(true); }, 3000);   // Locate Me can land later
  };
  // The land system as one plate, drawn in the culture theme's ink on cream: steps one to three show the
  // wedges that run from ridge to shore with one lit, step four is the shore itself, a loko iʻa wall at the
  // water. No text in the art, so nothing in it can misspell a Hawaiian word.
  window._cultureDiagram = function(level){
    return '<img class="cd cd-path" src="/culture/path/step-' + level + '.webp?v=' + (window.OS_CULTURE_V || '') + '" width="1200" height="670" alt="" decoding="async">';
  };
  window._cultureStrip = function(step){
    // The four levels in place of four dots: the one you are on is filled in ink, the ones behind you in
    // earth brown, the ones ahead outlined.
    var lv = [['mokupuni','island_fill'], ['moku','moku_fill'], ['ahupuaa','wedge_fill'], ['shore','shore_fill']];
    return '<div class="cp-strip" aria-hidden="true">' + lv.map(function(pair, i){
      var n = i + 1, state = n === step ? ' on' : (n < step ? ' done' : '');
      return '<span class="cs' + state + '">' + window.CULTURE_ART(state ? pair[1] : pair[0], 26) + '</span>';
    }).join('') + '</div>';
  };
  // ── START HERE. A descent, not a picker. The map is the instrument: while the tour is open a tap on a
  //    moku label or an ahupuaʻa section IS the answer to the step you are on, and the card stays short
  //    so the land you just lit is still on screen. Each step has its own shape rather than the same
  //    paragraph-plus-chip-wall four times, the shortlists lead with where you are standing, and the two
  //    citations live in one Sources disclosure at the foot instead of a block of small print per step.
  window.CULTURE_STEPS = ['Island', 'Moku', 'Ahupuaʻa', 'Shore'];
  window._culturePath = {step:0, moku:null, ahu:null, all:false, src:false};
  window._cultureTourOpen = function(){ return window._culturePath.step > 0 && (document.getElementById('cultureCard') || {}).classList && document.getElementById('cultureCard').classList.contains('open') && document.getElementById('cultureCard').classList.contains('cp-open'); };
  window._culturePathHere = function(){
    var h = window._cultureWhereAmI();
    if (!h){ try { if (typeof locateMe === 'function') locateMe(); } catch(e){} return window._culturePathOpen(1); }
    window._culturePath.moku = h.moku; window._culturePath.ahu = h.id; window._culturePathOpen(3);
  };
  window._culturePathPick = function(kind, v){
    var P = window._culturePath;
    if (kind === 'moku'){ P.moku = v; P.ahu = null; P.all = false; window._culturePathOpen(3); }
    else { P.ahu = v; window._culturePathOpen(4); }
  };
  window._culturePathAll = function(){ window._culturePath.all = !window._culturePath.all; window._culturePathOpen(window._culturePath.step); };
  window._culturePathSrc = function(){ window._culturePath.src = !window._culturePath.src; window._culturePathOpen(window._culturePath.step); };
  // A tap on the map while the tour is open answers the step instead of opening a card of its own.
  window._cultureTourTap = function(kind, v){
    if (!window._cultureTourOpen()) return false;
    var P = window._culturePath;
    if (kind === 'moku'){ window._culturePathPick('moku', v); return true; }
    var e = window._cultureIdx && window._cultureIdx.byId[v]; if (!e) return false;
    if (e.moku !== P.moku){ P.moku = e.moku; P.all = false; }
    window._culturePathPick('ahu', v); return true;
  };
  // One row that scrolls sideways, never a wall that wraps. Where you are standing comes first and says so.
  window._cultureScroller = function(items){
    return '<div class="cp-row">' + items.map(function(it){
      return '<button class="cc-say' + (it.on ? ' on' : '') + (it.here ? ' here' : '') + '" onclick="' + it.act + '">'
        + it.icon + '<span>' + window._cultureEsc(it.label) + '</span>' + (it.here ? '<i>you</i>' : '') + '</button>';
    }).join('') + '</div>';
  };
  window._cultureSources = function(){
    var Lr = window.CULTURE_LEARN, open = window._culturePath.src;
    return '<div class="cp-src"><button class="cc-link" aria-expanded="' + open + '" onclick="_culturePathSrc()">Sources</button>'
      + (open ? '<p class="cc-cite">' + Lr.system.quote + ' ' + Lr.system.cite + '</p><p class="cc-cite">' + Lr.bounds.quote + ' ' + Lr.bounds.cite + '</p>' : '') + '</div>';
  };
  window._culturePathOpen = function(step){
    var idx = window._cultureIdx; if (!idx) return;
    var esc = window._cultureEsc, P = window._culturePath, I = window.CULTURE_ICON;
    var island = (window.ACTIVE && ACTIVE.name) || 'Kauaʻi', here = window._cultureWhereAmI();
    var mokus = Object.keys(idx.byMoku).sort();
    if (!P.moku || !idx.byMoku[P.moku]) P.moku = here ? here.moku : mokus.slice().sort(function(a, b){ return idx.byMoku[b].length - idx.byMoku[a].length; })[0];
    var list = (idx.byMoku[P.moku] || []).slice().sort(function(a, b){ return b.acres - a.acres; });
    var ahu = (P.ahu && idx.byId[P.ahu]) || (here && here.moku === P.moku ? here : list[0]); if (!ahu) return; P.ahu = ahu.id;
    var prev = P.step; P.step = Math.max(1, Math.min(4, step));
    window._cultureCount('culture_path', 'step' + P.step);
    var body = '', title = '', onMap = null;
    var pad = {paddingTopLeft:[16, 80], paddingBottomRight:[16, Math.round(map.getSize().y * .5)]};

    if (P.step === 1){
      // The island, and the one thing worth doing first: find out where you are standing on it.
      title = island;
      var nAhu = Object.keys(idx.byId).length, nB = (typeof B !== 'undefined' ? B : []).length;
      body = '<p><b>' + esc(island) + '</b> is a mokupuni. It is cut into ' + mokus.length + ' moku, and those into ahupuaʻa that each run from the ridge to the sea.</p>'
        + '<div class="cc-facts"><div class="cc-fact"><b>' + mokus.length + '</b><span>moku</span></div>'
        + '<div class="cc-fact"><b>' + window._cultureNum(nAhu) + '</b><span>ahupuaʻa</span></div>'
        + '<div class="cc-fact"><b>' + nB + '</b><span>beaches in app</span></div></div>'
        + (here
            ? '<button class="cc-say cp-hero" onclick="_culturePathHere()">' + window._cultureAhuIcon(here.id) + '<span>You are in ' + esc(here.name) + ', moku of ' + esc(here.moku) + '</span></button>'
            : '<button class="cc-say cp-hero" onclick="_culturePathHere()">' + I.mokupuni + '<span>Find where I am standing</span></button>');
      onMap = function(){ window._cultureHighlight([]);
        // Fit the island into the half of the map the card leaves visible, not the whole map.
        try { map.fitBounds(window._cultureLines.getBounds(), pad); }
        catch(e){ if (typeof frameIsland === 'function') frameIsland(true); } };

    } else if (P.step === 2){
      title = 'Moku';
      body = '<p>A moku is a district. <b>' + esc(island) + '</b> has ' + mokus.length + '. <b>Tap one on the map</b>, or pick it here.</p>'
        + window._cultureScroller(mokus.slice().sort(function(a, b){ return (here && here.moku === a ? -1 : 0) - (here && here.moku === b ? -1 : 0); }).map(function(n){
            return {label:n, icon:I.moku, on:n === P.moku, here:!!(here && here.moku === n), act:'_culturePathPick(\'moku\',' + esc(JSON.stringify(n)) + ')'};
          }));
      onMap = function(){ window._cultureHighlight(list); map.fitBounds(L.featureGroup(list.map(function(e){ return e.layer; })).getBounds(), pad); };

    } else if (P.step === 3){
      title = P.moku;
      var rank = list.indexOf(ahu) + 1;
      var shown = P.all ? list : list.slice(0, 8);
      body = '<p><b>' + esc(P.moku) + '</b> holds ' + list.length + ' ahupuaʻa, each one a slice of the district from ridge to shore. <b>Tap one on the map</b>, or pick it here.</p>'
        + window._cultureScroller(shown.map(function(e){
            return {label:e.name, icon:window._cultureAhuIcon(e.id), on:e.id === ahu.id, here:!!(here && here.id === e.id), act:'_culturePathPick(\'ahu\',' + esc(JSON.stringify(e.id)) + ')'};
          }))
        + (list.length > 8 ? '<button class="cc-link cp-all" onclick="_culturePathAll()">' + (P.all ? 'Show the largest eight' : 'Show all ' + list.length) + '</button>' : '')
        + '<p class="cp-now"><b>' + esc(ahu.name) + '</b> · ' + window._cultureNum(ahu.acres) + ' acres · ' + window._cultureOrd(rank) + ' of ' + list.length + ' by size</p>';
      onMap = function(){ window._cultureHighlight([ahu]); map.fitBounds(ahu.layer.getBounds(), Object.assign({maxZoom:13}, pad)); };

    } else {
      // The end of the descent is the water, so the step is the beaches of this ahupuaʻa and how they
      // read right now. Every status word below is the app's own string, passed through untouched.
      title = ahu.name;
      var bm = window._cultureBeachMap(), beaches = (typeof B !== 'undefined' ? B : []).filter(function(b){ return bm[b.id] === ahu.id; });
      // The seaward claim is the source's, not ours, so it is quoted and cited rather than asserted:
      // this screen reaches the state tourism authority before the cultural review partner has seen it.
      body = '<p>' + (here && here.id === ahu.id ? 'You are standing in <b>' + esc(ahu.name) + '</b>. ' : '')
        + 'Its lower end is the shore.</p>'
        + (beaches.length
            ? '<div class="cc-list">' + beaches.map(function(b){
                var r = (typeof scored !== 'undefined' && scored[b.id]) || null;
                var st = r && r.status ? r.status : '';
                return '<div class="cc-row" role="button" tabindex="0" onclick="_cultureCloseCard();openSheet(' + esc(JSON.stringify(b.id)) + ')">'
                  + window.CULTURE_ART('wave', 20) + '<span>' + esc(window._cultureShortName(b)) + '</span>'
                  + (st ? '<em class="cp-st cp-' + esc(st) + '"></em>' : '') + '<small>' + esc(b.r || '') + '</small></div>';
              }).join('') + '</div>'
            : '<div class="cc-empty">No beach in this app sits inside ' + esc(ahu.name) + '.</div>')
        + '<p class="cp-note">' + window.CULTURE_LEARN.bounds.note + '</p>'
        + '<p class="cc-cite">' + window.CULTURE_LEARN.bounds.cite + '</p>';
      onMap = function(){ window._cultureHighlight([ahu]); map.fitBounds(ahu.layer.getBounds(), Object.assign({maxZoom:14}, pad)); };
    }

    // The stepper reads as four named levels, not four dots, and says which one you are on out loud.
    var strip = '<div class="cp-tabs" role="group" aria-label="The four steps">' + window.CULTURE_STEPS.map(function(n, i){
          return '<button type="button" class="' + (i + 1 === P.step ? 'on' : (i + 1 < P.step ? 'done' : '')) + '"' + (i + 1 === P.step ? ' aria-current="step"' : '') + ' onclick="_culturePathOpen(' + (i + 1) + ')"><i>' + (i + 1) + '</i>' + esc(n) + '</button>'; }).join('') + '</div>';
    var nav = '<div class="cp-nav">' + (P.step > 1 ? '<button class="cc-say" onclick="_culturePathOpen(' + (P.step - 1) + ')">Back</button>' : '<span class="cp-gap"></span>')
      + '<em>Step ' + P.step + ' of 4</em>'
      + (P.step < 4 ? '<button class="cc-say cp-next" onclick="_culturePathOpen(' + (P.step + 1) + ')">Next</button>'
                    : '<button class="cc-say cp-next" onclick="_culturePath.step=0;_cultureOpenAhupuaa(' + esc(JSON.stringify(ahu.id)) + ')">Open the card</button>') + '</div>';

    var el = window._cultureCardEl();
    el.classList.add('cp-open');
    el.innerHTML = window._cultureHead(title, 'Start here · step ' + P.step + ' of 4 · ' + island)
      + '<div class="cp-body' + (prev && prev !== P.step ? (P.step > prev ? ' cp-in' : ' cp-back') : '') + '">'
      + strip + window._cultureDiagram(P.step) + body + window._cultureSources() + '</div>' + nav;
    el.classList.add('open'); el.scrollTop = 0;
    var live = document.getElementById('cpLive');
    if (!live){ live = document.createElement('div'); live.id = 'cpLive'; live.className = 'sr-only'; live.setAttribute('aria-live','polite'); document.body.appendChild(live); }
    live.textContent = 'Step ' + P.step + ' of 4, ' + window.CULTURE_STEPS[P.step - 1] + ': ' + title;
    try { onMap(); } catch(e){}
  };
  window._cultureDefaultSub = function(){
    // Family opens on Cultural, Town on Crafts: by tapping the subtab the way a guest would, only if it exists.
    var want = window._activeTab === 'acts' ? 'cultural' : (window._activeTab === 'shopping' ? 'crafts' : null); if (!want) return;
    var el = document.querySelector('#subtabs .subtab[data-sub="' + want + '"]'); if (el && !el.classList.contains('active')) el.click();
  };
  window._cultureWrapSubtabs = function(){
    if (window._cultureSubtabsWrapped || typeof buildSubtabs !== 'function') return;
    window._cultureSubtabsWrapped = true;
    var orig = buildSubtabs;
    buildSubtabs = function(t){ orig(t); try { if (window._isCulture && window._isCulture()){ window._cultureDefaultSub(); window._cultureRibbon(true); } else window._cultureRibbon(false); } catch(e){} };
  };
  window._cultureRepaint = function(){
    try { if (typeof rescore === 'function') rescore(); } catch(e){}
    try { if (typeof renderActs === 'function') renderActs(); } catch(e){}
    try { if (typeof renderHikes === 'function') renderHikes(); } catch(e){}
  };
  window._cultureChrome = function(on){
    var slug = (window.ACTIVE && ACTIVE.slug) || 'kauai';
    if (on){
      window._cultureLoadPlaces(slug);
      // Trails: heiau, historic and other cultural sites first; everything else keeps its order. Undone on off.
      try {
        if (typeof HIKES !== 'undefined' && !window._cultureHikesOrig){
          window._cultureHikesOrig = HIKES.slice();
          var rk = function(h){ return /heiau|historic|petroglyph|sacred|cultural|wahi pana|temple|royal|aliʻi/i.test([h.name, h.n, h.tip, (h.tags || []).join(' ')].join(' ')) ? 0 : 1; };
          var s = HIKES.slice().sort(function(a, b){ return rk(a) - rk(b); });
          HIKES.splice.apply(HIKES, [0, HIKES.length].concat(s));
        }
      } catch(e){}
      window._cultureWrapSubtabs();
      window._cultureRibbon(true);
      window._cultureDefaultSub();
    } else {
      try { if (window._cultureHikesOrig){ HIKES.splice.apply(HIKES, [0, HIKES.length].concat(window._cultureHikesOrig)); window._cultureHikesOrig = null; } } catch(e){}
      window._cultureRibbon(false);
      if (/^(hula|lei|makahiki)$/.test(String(window._ghEvRange || ''))) window._ghEvRange = 'all';
    }
    window._cultureRepaint();
  };
  // ── THE BEACHES IN THE THEME. The outlook list groups by moku then ahupuaʻa, the sheet gains a
  //    mauka-to-makai line under the subtitle, and the About block carries the other beaches on the same
  //    land. Every status badge, verdict word and color below is the app's own string, passed through
  //    untouched. The icon set has no ahupuaʻa, moku or step glyph yet, so the land glyph stands for the
  //    upland level and the wave glyph for the beach level, which is the one lit.
  window._cultureShortName = function(b){
    // The short name to lead with, with its marks. _cultureNames().n falls back to the app's plain short
    // field where a beach has no Hawaiian-and-nickname pair, and that field drops the ʻokina and the
    // kahōkō: Anini for ʻAnini Beach, and a straight apostrophe where the full name carries an ʻokina.
    // A straight apostrophe standing in for an ʻokina is the exact thing the Maʻemaʻe lint bans.
    // So the full name is stripped of a trailing English descriptor and kept only when it is the SAME word
    // as the short field once the marks are taken off. That restores the marks without ever lengthening the
    // title or inventing a name. Anything that does not match that test is left exactly as it was.
    var nm = window._cultureNames(b), n = nm.n || '', full = b.name || n;
    var bare = function(t){ return String(t || '').toLowerCase()
      .replace(/[\u02bb\u02bc'\u2018\u2019`]/g, '')
      .replace(/\u0101/g, 'a').replace(/\u0113/g, 'e').replace(/\u012b/g, 'i').replace(/\u014d/g, 'o').replace(/\u016b/g, 'u')
      .replace(/\s+/g, ' ').trim(); };
    if (bare(n) === bare(full)) return full;
    var cut = full.replace(/\s+(Beach Park|Beach|Bay|Park|Point|Landing|Cove|Pier|Harbor)$/i, '');
    if (bare(n) === bare(cut)) return cut;
    if (/[A-Za-z]['][A-Za-z]/.test(n)) return full;
    return n;
  };
  window._cultureLandRow = function(name, e, lit){
    // The ridge to shore strip with one level lit, then where the place sits. Tapping it opens the section card.
    var esc = window._cultureEsc;
    var strip = '<span class="cl-strip" aria-hidden="true">' + window.CULTURE_ICON.step.map(function(sv, i){
      return '<span class="cs' + (i === lit ? ' on' : '') + '">' + sv + '</span>';
    }).join('') + '</span>';
    return '<div class="cc-land" role="button" tabindex="0" onclick="closeSheet();setTimeout(function(){_cultureOpenAhupuaa(' + esc(JSON.stringify(e.id)) + ')},320)">' + strip + '<span>' + esc(name)
      + ' · ' + esc(e.name) + ' ahupuaʻa · moku of ' + esc(e.moku) + '</span></div>';
  };
  window._cultureLandLine = function(b){
    if (!(window._isCulture && window._isCulture())) return '';
    var e = window._cultureBeachEntry(b); if (!e) return '';
    return window._cultureLandRow(window._cultureShortName(b), e, 3);
  };
  window._cultureTrailLine = function(hk){
    // A trail sits on the land side of the same strip, so the ridge end is the lit one.
    if (!(window._isCulture && window._isCulture())) return '';
    var e = window._cultureHikeEntry(hk); if (!e) return '';
    return window._cultureLandRow(hk.name, e, 0);
  };
  window._cultureNearbyHTML = function(b, e){
    // The other beaches inside the same ahupuaʻa, so a guest sees that two beaches share one piece of land.
    if (!e) return '';
    var esc = window._cultureEsc, bm = window._cultureBeachMap();
    var others = (typeof B !== 'undefined' ? B : []).filter(function(o){ return o.id !== b.id && bm[o.id] === e.id; });
    if (!others.length) return '';
    return '<div class="cc-credit">Also in ' + esc(e.name) + ' ahupuaʻa</div><div class="cc-nearby">'
      + others.map(function(o){ return '<button class="cc-say" onclick="closeSheet();setTimeout(function(){openSheet(' + esc(JSON.stringify(o.id)) + ')},320)">' + window.CULTURE_ICON.wave + esc(window._cultureShortName(o)) + '</button>'; }).join('') + '</div>';
  };
  window._cultureOutlookGroups = function(picks, rowHTML, entryOf){
    // Same beaches (or trails), same rows, same order: only the headers are new, so the calmer beaches still
    // lead and every row the flat list shows appears exactly once. entryOf maps a pick to its ahupuaʻa; the
    // default is the beach pick shape {b}.
    if (!(window._isCulture && window._isCulture()) || !window._cultureIdx) return null;
    var esc = window._cultureEsc, order = [], by = {}, out = '', lastMoku = null;
    picks.forEach(function(p){
      var e = entryOf ? entryOf(p) : window._cultureBeachEntry(p.b), k = e ? e.id : '';
      if (!by[k]){ by[k] = {e:e, rows:[]}; order.push(k); }
      by[k].rows.push(p);
    });
    order.forEach(function(k){
      var g = by[k], e = g.e;
      if (e && e.moku !== lastMoku){ out += '<div class="cb-moku">' + window.CULTURE_ART('moku', 18) + '<span>Moku of ' + esc(e.moku) + '</span></div>'; lastMoku = e.moku; }
      if (!e) lastMoku = null;
      out += '<div class="cb-ahu">' + (e ? window._cultureAhuIcon(e.id) : window.CULTURE_ICON.land) + '<span>' + (e ? esc(e.name) + ' ahupuaʻa' : 'Not inside a mapped ahupuaʻa') + '</span></div>'
           + g.rows.map(rowHTML).join('');
    });
    return out;
  };
  /* culture-lint:end */
  window._cultureApply = function(on){
    var root = document.documentElement, btn = document.getElementById('cultureToggle');
    var slug = (window.ACTIVE && ACTIVE.slug) || 'kauai';
    if (on){
      root.setAttribute('data-theme','culture');
      if (btn){ btn.classList.add('on'); btn.setAttribute('aria-pressed','true'); }
      try { localStorage.setItem('os_theme','culture'); } catch(e){}
      if (window.map){
        // Panes keep Leaflet's default pointer rules: only layers marked interactive (the sections, the labels)
        // take taps; the plate never does, so drags and pin taps behave as before.
        if (!map.getPane('culturePlate')){ var pp = map.createPane('culturePlate'); pp.style.zIndex = 206; }
        if (!map.getPane('cultureRoads')){ var pr = map.createPane('cultureRoads'); pr.style.zIndex = 208; }
        if (!map.getPane('culture')){ var p = map.createPane('culture'); p.style.zIndex = 210; }
        if (!map.getPane('cultureLabels')){ var pl = map.createPane('cultureLabels'); pl.style.zIndex = 215; }
        if (window._cultureLines){ window._culturePlateOn(); window._cultureLines.addTo(map); window._cultureLabelsOn(true); }
        else if (!window._cultureLinesLoading){
          window._cultureLinesLoading = true;
          fetch('/culture/ahupuaa/' + slug + '.geojson').then(function(r){ return r.ok ? r.json() : null; }).then(function(g){
            if (!g) return;
            window._cultureBuildPlate(g);
            window._cultureBuildSections(g);
            window._cultureLoadSources(slug); window._cultureLoadExtra(slug);
            if (window._isCulture()){ window._culturePlateOn(); window._cultureLines.addTo(map); window._cultureLabelsOn(true); }
          }).catch(function(){});
        }
      }
    } else {
      root.removeAttribute('data-theme');
      if (btn){ btn.classList.remove('on'); btn.setAttribute('aria-pressed','false'); }
      try { localStorage.setItem('os_theme','default'); } catch(e){}
      root.removeAttribute('data-plate');
      if (window._culturePlate && window.map) map.removeLayer(window._culturePlate);
      if (window._culturePlateR && window.map) map.removeLayer(window._culturePlateR);
      if (window._cultureRoads && window.map){ map.removeLayer(window._cultureRoadsCase); map.removeLayer(window._cultureRoads); map.removeLayer(window._cultureRoadsR); }
      if (window._cultureLines && window.map) map.removeLayer(window._cultureLines);
      window._cultureLabelsOn(false);
      window._cultureCloseCard();
    }
    try { var u = new URL(location.href); if (on) u.searchParams.set('theme','culture'); else u.searchParams.delete('theme'); history.replaceState(null, '', u); } catch(e){}
    // The chrome (names, subtabs, chips, trails order) needs the app booted; at parse time it waits for load.
    if (document.readyState === 'complete') window._cultureChrome(on);
    else window.addEventListener('load', function(){ setTimeout(function(){ window._cultureChrome(window._isCulture()); }, 400); }, {once:true});
  };
  window.toggleCulture = function(){ var on = !window._isCulture(); window._cultureApply(on); window._cultureCount(on ? 'culture_on' : 'culture_off', (window.ACTIVE && ACTIVE.slug) || ''); };
  (function(){
    try {
      // Only a link that asks for it opens in Culture. A saved choice from an earlier visit does not.
      var q = new URLSearchParams(location.search).get('theme');
      if (q === 'culture') window._cultureApply(true);
    } catch(e){}
  })();

// Island view (Nick, 2026-12-14): the picture header becomes one drawing of the island from the sky to
// the sea, with each species placed where it lives. Tapping a part of the island steps into it: the
// picture eases in, that part takes on colour, and its species are listed below. A switch swaps the
// island for a plain scroll of the same zones. Zone per species, bird recordings and the species notes
// come from culture/life/island.json. An island with no drawing yet keeps the two row header.
window.CULTURE_ZONE_ORDER = ['K', 'W', 'S', 'H', 'R', 'D'];
window.CULTURE_ZONE_NAME = {K:'Sky', W:'Upland forest', S:'Stream and wetland', H:'Shore', R:'Reef', D:'Reef slope'};
// box: the part of the drawing a zone covers, as [left, top, right, bottom] fractions. pts: where its
// species sit, in the order they are filled.
window.CULTURE_ISLAND_ZONES = {
  K:{box:[.42,.02,.99,.38], pts:[[.68,.16],[.84,.27],[.56,.29],[.90,.12]]},
  W:{box:[.0,.13,.60,.52], pts:[[.09,.45],[.21,.41],[.33,.45],[.45,.46],[.14,.33],[.27,.31],[.39,.37],[.06,.24],[.19,.21],[.31,.21],[.53,.47],[.05,.36]]},
  S:{box:[.12,.45,.60,.62], pts:[[.47,.535],[.27,.55],[.37,.50],[.19,.525],[.54,.50],[.33,.585],[.43,.58],[.24,.49]]},
  H:{box:[.16,.52,.72,.68], pts:[[.31,.625],[.43,.605],[.55,.58],[.24,.60],[.64,.555],[.37,.655],[.49,.635],[.69,.585]]},
  R:{box:[.28,.56,1,.82], pts:[[.56,.67],[.69,.63],[.80,.67],[.63,.735],[.49,.71],[.88,.635],[.74,.715],[.92,.69],[.57,.78],[.43,.665]]},
  D:{box:[.40,.68,1,.97], pts:[[.84,.81],[.76,.875],[.92,.765],[.66,.82],[.56,.86],[.70,.91],[.88,.87],[.48,.80]]}
};
// Three bands split the island for the first tap. Each band holds two of the six habitats.
window.CULTURE_BANDS = [
  {k:'U', name:'Uplands', y:[0,.47], z:['K','W'], lab:'left:2%;top:7.5%', shape:[[0,.12],[.12,.14],[.2,.135],[.31,.2],[.36,.265],[.41,.27],[.5,.4],[.6,.49],[.4,.5],[.2,.5],[0,.5]]},
  {k:'L', name:'Lowlands and shore', y:[.47,.66], z:['S','H'], lab:'left:50%;top:44%', shape:[[0,.5],[.2,.5],[.4,.5],[.6,.49],[.68,.55],[.5,.6],[.3,.665],[.3,.7],[.42,.9],[0,.78]]},
  {k:'M', name:'Sea', y:[.66,1], z:['R','D'], lab:'right:2%;top:58%', shape:[[.3,.665],[.5,.6],[.68,.55],[1,.645],[1,.84],[.7,.985],[.42,.9],[.3,.7]]}
];
// An island whose skyline differs from the shared layout gets its own outline for that band.
// The sea part of the picture, veiled on an inland ahupuaʻa.
window.CULTURE_INLAND_VEIL = [[.3,.665],[.5,.6],[.68,.55],[1,.5],[1,1],[0,1],[0,.78],[.42,.9],[.3,.7]];
window.CULTURE_BAND_ISLE = {hawaii:{U:[[0,.13],[.1,.11],[.3,.12],[.45,.17],[.7,.25],[.93,.33],[.95,.375],[.8,.4],[.66,.44],[.6,.49],[.4,.5],[.2,.5],[0,.5]]}};
window._cultureBandOf = function(z){ var r = ''; window.CULTURE_BANDS.forEach(function(b){ if (b.z.indexOf(z) >= 0) r = b.k; }); return r; };
// A closer drawing of each habitat, shared by all four islands, shown once a zone is stepped into.
// pts: where that zone's species sit on its scene.
window.CULTURE_SCENE_PTS = {
  K:[[.3,.26],[.7,.5],[.5,.72],[.25,.6]],
  W:[[.5,.78],[.3,.62],[.7,.6],[.5,.48],[.18,.84],[.82,.84],[.34,.36],[.68,.34],[.14,.46],[.86,.48],[.5,.2],[.27,.18]],
  S:[[.5,.86],[.24,.76],[.76,.7],[.66,.44],[.3,.5],[.5,.62],[.8,.26],[.2,.28]],
  H:[[.56,.5],[.3,.7],[.76,.62],[.2,.48],[.6,.84],[.42,.32],[.82,.4],[.36,.9]],
  R:[[.5,.56],[.3,.34],[.7,.34],[.5,.8],[.24,.72],[.76,.72],[.5,.2],[.14,.5],[.86,.5],[.62,.92]],
  D:[[.7,.5],[.4,.62],[.8,.76],[.55,.84],[.3,.4],[.76,.26],[.5,.28],[.24,.82]]
};
// The four drawings share one layout, so one set of zones serves them all.
window.CULTURE_ISLAND = {};
['kauai', 'oahu', 'maui', 'hawaii'].forEach(function(k){ window.CULTURE_ISLAND[k] = {ink:'/culture/island/' + k + '-ink.webp', color:'/culture/island/' + k + '-color.webp', zones:window.CULTURE_ISLAND_ZONES}; });
// Islands that have a land only drawing for inland ahupuaʻa. Without one, the sea is veiled.
window.CULTURE_ISLAND_INLAND = {maui:1, hawaii:1, kauai:1};
window.CULTURE_INLAND_L = [[0,.5],[.2,.5],[.4,.5],[.6,.49],[.68,.55],[1,.645],[1,.84],[.7,.985],[.42,.9],[0,.78]];
window._cultureLoadIsle = function(){
  if (window._cultureIsle) return;
  window._cultureIsle = {zones:{}, sound:{}, notes:{}};
  fetch('/culture/life/island.json').then(function(r){ return r.ok ? r.json() : null; }).then(function(d){
    if (!d) return;
    window._cultureIsle = d;
    var el = document.getElementById('cultureCard');
    if (el && el.classList.contains('open') && window._cultureCardAhu != null) window._cultureOpenAhupuaa(window._cultureCardAhu, true);
  }).catch(function(){});
};
// An ahupuaʻa whose lowest ground is 20 ft or more above the sea does not reach the shore (same rule as
// the Inland fact tile). Its island shows land only: no shore, reef or reef slope species, own or borrowed.
window._cultureInland = function(e){ var r = window._cultureSrc && window._cultureSrc.ahupuaa[e.id]; return !!(r && r.ft && r.ft[0] >= 20); };
window._cultureIslePick = function(e){
  var L = window._cultureLife, lr = L && L.ahupuaa[e.id], Z = (window._cultureIsle || {}).zones || {}, out = {n:0, nb:0};
  if (!L) return out;
  var inland = out.inland = window._cultureInland(e), wet = {H:1, R:1, D:1};
  var have = {};
  ((lr && lr.t) || []).forEach(function(x){
    var tx = L.taxa[x[0]], z = Z[tx[2]]; if (!z) return;
    have[x[0]] = 1;
    if (inland && wet[z]) return;
    (out[z] = out[z] || []).push({i:x[0], n:x[1], tx:tx, art:window._cultureLifeArt(tx)}); out.n++;
  });
  // A place with few checked sightings of its own borrows from the rest of its moku, up to four a habitat.
  // Borrowed species are marked (nb) and are never counted as seen in this ahupuaʻa.
  var near = window._cultureNearby = {}, idx = window._cultureIdx, mates = (idx && e.moku && idx.byMoku[e.moku]) || [], tally = {};
  mates.forEach(function(m){
    var r = m.id !== e.id && L.ahupuaa[m.id]; if (!r) return;
    r.t.forEach(function(x){ if (!have[x[0]]) tally[x[0]] = (tally[x[0]] || 0) + x[1]; });
  });
  Object.keys(tally).map(Number).sort(function(a, b){ return (L.taxa[a][3] === 'P' ? 1 : 0) - (L.taxa[b][3] === 'P' ? 1 : 0) || tally[b] - tally[a]; }).forEach(function(i){
    var tx = L.taxa[i], z = Z[tx[2]], art = window._cultureLifeArt(tx); if (!z || !art || (inland && wet[z])) return;
    if ((out[z] || []).length >= 4) return;
    (out[z] = out[z] || []).push({i:i, n:0, nb:tally[i], tx:tx, art:art}); near[i] = [tally[i], e.moku]; out.n++; out.nb++;
  });
  window.CULTURE_ZONE_ORDER.forEach(function(z){ if (out[z]) out[z].sort(function(a, b){ return (a.nb ? 1 : 0) - (b.nb ? 1 : 0) || (b.art ? 1 : 0) - (a.art ? 1 : 0) || b.n - a.n; }); });
  if (window._cultureCommonAdd) window._cultureCommonAdd(out);
  return out;
};
window._cultureIsleView = function(){ try { return localStorage.getItem('os_culture_view') === 'scroll' ? 'scroll' : 'island'; } catch(e){ return 'island'; } };
window._cultureIsleHTML = function(e, tile){
  var cfg = window.CULTURE_ISLAND[window._cultureSlug], pick = window._cultureIslePick(e), esc = window._cultureEsc;
  if (!cfg || !pick.n) return '';
  var view = window._cultureIsleView(), order = window.CULTURE_ZONE_ORDER.filter(function(z){ return pick[z] && cfg.zones[z]; });
  var seen = window._cultureSeen(); window._cultureIslePicked = pick;
  var drawn = pick.inland && window.CULTURE_ISLAND_INLAND[window._cultureSlug] ? '/culture/island/' + window._cultureSlug + '-inland.webp?v=' + (window.OS_CULTURE_V || '') : '';
  var zones = window.CULTURE_BANDS.map(function(bd, k){
    var n = 0; bd.z.forEach(function(z){ if (order.indexOf(z) >= 0) n += pick[z].length; });
    if (!n) return '';
    return '<button type="button" class="ci-zone" style="left:0;top:' + (bd.y[0] * 100) + '%;width:100%;height:' + ((bd.y[1] - bd.y[0]) * 100) + '%" onclick="_cultureIsleBand(\'' + bd.k + '\')" aria-label="' + (pick.inland && bd.k === 'L' ? 'Lowlands' : bd.name) + ', ' + n + ' species"></button>'
      + '<button type="button" class="ci-lab ci-lab' + bd.k + '" style="' + bd.lab + '" onclick="_cultureIsleBand(\'' + bd.k + '\')">' + (pick.inland && bd.k === 'L' ? 'Lowlands' : bd.name) + '</button>';
  }).join('');
  var poly = function(bd, cls){ return '<polygon class="' + cls + ' ci-sh' + bd.k + '" points="' + (drawn && bd.k === 'L' ? window.CULTURE_INLAND_L : ((window.CULTURE_BAND_ISLE[window._cultureSlug] || {})[bd.k] || bd.shape)).map(function(q){ return (q[0] * 1000) + ',' + (q[1] * 1345); }).join(' ') + '" onclick="_cultureIsleBand(\'' + bd.k + '\')"/>'; };
  zones += '<svg class="ci-shapes" viewBox="0 0 1000 1345" preserveAspectRatio="none" aria-hidden="true">' + (pick.inland && !drawn ? '<polygon class="ci-veil" points="' + window.CULTURE_INLAND_VEIL.map(function(q){ return (q[0] * 1000) + ',' + (q[1] * 1345); }).join(' ') + '"/>' : '') + window.CULTURE_BANDS.map(function(bd){ return poly(bd, 'ci-shc'); }).join('') + window.CULTURE_BANDS.map(function(bd){ return poly(bd, 'ci-sh'); }).join('') + '</svg>';
  var badges = order.map(function(z){
    var pts = cfg.zones[z].pts;
    return pick[z].slice(0, Math.min(pts.length, 8)).map(function(o, k){
      if (!o.art) return '';
      return '<button type="button" class="ci-b ci-g' + o.tx[3] + (o.nb ? ' ci-nb' : '') + (o.cm ? ' ci-cm' : '') + (seen[o.tx[2]] ? ' ci-seen' : '') + '" data-z="' + z + '" data-bd="' + window._cultureBandOf(z) + '" style="left:' + (pts[k][0] * 100) + '%;top:' + (pts[k][1] * 100) + '%;animation-delay:-' + ((k * 1.7) % 6) + 's" onclick="_cultureIsleZone(\'' + z + '\', true);_cultureSpecies(' + o.i + ',' + o.n + ', true)" aria-label="' + esc(window._cultureLifeName(o.tx)) + '"><img src="' + o.art + '" alt="" loading="lazy"></button>';
    }).join('');
  }).join('');
  var strips = order.map(function(z){
    return '<div class="ci-row" data-z="' + z + '"><em>' + window.CULTURE_ZONE_NAME[z] + '</em><div class="cc-strip">' + pick[z].map(tile).join('') + '</div></div>';
  }).join('');
  return '<div class="cc-bands ci-wrap ci-v-' + view + (pick.inland ? ' ci-inland' : '') + (window._cultureIntroOn() ? ' ci-intro-on' : '') + '" id="ci-wrap">'
    + '<div class="ci-sw" role="group" aria-label="How to show what lives here"><button type="button" aria-pressed="' + (view === 'island') + '" onclick="_cultureIsleSwitch(\'island\')">Island</button><button type="button" aria-pressed="' + (view === 'scroll') + '" onclick="_cultureIsleSwitch(\'scroll\')">Scroll</button></div>' + window._cultureIntroTg() + window._cultureCommonTg()
    + '<div class="ci-frame"><div class="ci-stage" id="ci-stage"><img class="ci-ink" src="' + (drawn || cfg.ink) + '" alt="Drawing of the island from the sky down to the sea" width="1000" height="1345"><img class="ci-color" id="ci-color" src="' + (drawn || cfg.color) + '" alt="" width="1000" height="1345">' + zones + badges + window._cultureIntroBadges(pick) + '</div><div class="ci-scene" id="ci-scene" hidden></div></div>'
    + '<div class="ci-bar"><b id="ci-zname">Tap a part of the island</b><button type="button" id="ci-back" hidden onclick="_cultureIsleBack()">Back</button></div>' + (pick.inland ? '<p class="ci-nbnote ci-inote">' + esc(e.name) + ' lies inland and does not reach the sea, so only its land is shown.</p>' : '') + (pick.nb ? '<p class="ci-nbnote"><i></i>Dashed squares are recorded elsewhere in the moku of ' + esc(e.moku) + ', not yet in ' + esc(e.name) + '.</p>' : '') + (pick.cm ? '<p class="ci-nbnote ci-cmnote"><i></i>Dotted rings are common plants and animals people brought to Hawaiʻi.</p>' : '') + '<div class="ci-choose" id="ci-choose" hidden></div>'
    + '<div class="ci-rows">' + strips + window._cultureIntroRow(pick) + '</div>'
    + '<div id="cc-species" class="cc-species" hidden></div><div id="cc-seen" class="cc-seen">' + window._cultureSeenLine(e.id) + '</div></div>';
};
window._cultureIsleSwitch = function(v){
  try { localStorage.setItem('os_culture_view', v); } catch(e){}
  var w = document.getElementById('ci-wrap'); if (!w) return;
  window._cultureIsleZone('');
  w.classList.toggle('ci-v-island', v === 'island'); w.classList.toggle('ci-v-scroll', v === 'scroll');
  [].forEach.call(w.querySelectorAll('.ci-sw button'), function(b, k){ b.setAttribute('aria-pressed', String((k === 0) === (v === 'island'))); });
  window._cultureCount('culture_view', v);
};
// Step into one zone, or back out with ''. keep leaves an open zone open (a species tap inside it).
window._cultureIsleZone = function(z, keep){
  var w = document.getElementById('ci-wrap'), st = document.getElementById('ci-stage'), col = document.getElementById('ci-color');
  var cfg = window.CULTURE_ISLAND[window._cultureSlug]; if (!w || !st || !cfg) return;
  if (!keep && z && w.getAttribute('data-z') === z) z = '';
  if (keep && w.getAttribute('data-z') === z) return;
  w.setAttribute('data-z', z);
  var name = document.getElementById('ci-zname'), back = document.getElementById('ci-back');
  if (!z){
    st.style.transform = '';
    name.textContent = 'Tap a part of the island'; back.hidden = true; w.setAttribute('data-band', ''); document.getElementById('ci-choose').hidden = true;
    var box = document.getElementById('cc-species'); if (box) box.hidden = true;
    window._cultureIsleScene('');
    return;
  }
  var b = cfg.zones[z].box, s = Math.min(2.4, 1 / (b[2] - b[0]), 1 / (b[3] - b[1])), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  var tx = Math.max(1 - s, Math.min(0, .5 - cx * s)), ty = Math.max(1 - s, Math.min(0, .5 - cy * s));
  st.style.transform = 'translate(' + (tx * 100) + '%,' + (ty * 100) + '%) scale(' + s + ')';
  name.textContent = window.CULTURE_ZONE_NAME[z]; back.hidden = false; w.setAttribute('data-band', window._cultureBandOf(z)); document.getElementById('ci-choose').hidden = true;
  window._cultureIsleScene(z);
  window._cultureCount('culture_zone', z);
};
// Step into one of the three bands: the island eases in on it and its habitats are offered below.
window._cultureIsleBand = function(k){
  var w = document.getElementById('ci-wrap'), st = document.getElementById('ci-stage'), pick = window._cultureIslePicked;
  var cfg = window.CULTURE_ISLAND[window._cultureSlug], bd = null; if (!w || !st || !cfg || !pick) return;
  window.CULTURE_BANDS.forEach(function(b){ if (b.k === k) bd = b; });
  if (!bd){ window._cultureIsleZone(''); return; }
  var zs = bd.z.filter(function(z){ return pick[z] && cfg.zones[z]; }); if (!zs.length) return;
  if (zs.length === 1){ window._cultureIsleZone(zs[0], true); return; }
  var x0 = 1, x1 = 0; zs.forEach(function(z){ var b = cfg.zones[z].box; x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[2]); });
  var y0 = bd.y[0], y1 = bd.y[1], s = Math.min(2.2, 1 / (x1 - x0), 1 / (y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  var tx = Math.max(1 - s, Math.min(0, .5 - cx * s)), ty = Math.max(1 - s, Math.min(0, .5 - cy * s));
  w.setAttribute('data-z', ''); w.setAttribute('data-band', k); window._cultureIsleScene('');
  st.style.transform = 'translate(' + (tx * 100) + '%,' + (ty * 100) + '%) scale(' + s + ')';
  var box = document.getElementById('cc-species'); if (box) box.hidden = true;
  document.getElementById('ci-zname').textContent = bd.name; document.getElementById('ci-back').hidden = false;
  var ch = document.getElementById('ci-choose');
  ch.innerHTML = zs.map(function(z){
    return '<button type="button" onclick="_cultureIsleZone(\'' + z + '\', true)"><img src="/culture/island/scene-' + z + '-color.webp" alt="" loading="lazy"><b>' + window.CULTURE_ZONE_NAME[z] + '</b><small>' + pick[z].length + ' species</small></button>';
  }).join('');
  ch.hidden = false;
  window._cultureCount('culture_band', k);
};
// Back goes one step: habitat scene, then band, then the whole island.
window._cultureIsleBack = function(){
  var w = document.getElementById('ci-wrap'); if (!w) return;
  var z = w.getAttribute('data-z'), k = w.getAttribute('data-band');
  if (z && k){ window._cultureIsleBand(k); if (w.getAttribute('data-z')) window._cultureIsleZone(''); return; }
  window._cultureIsleZone('');
};
// The closer habitat drawing: it fades in over the island once the picture has eased in, in brown ink
// first, then takes on colour. Its species are placed on it with their names.
window._cultureIsleScene = function(z){
  var sc = document.getElementById('ci-scene'), pick = window._cultureIslePicked; if (!sc) return;
  var tok = window._cultureSceneTok = (window._cultureSceneTok || 0) + 1;
  sc.classList.remove('ci-on');
  if (!z || !pick || !pick[z]){ setTimeout(function(){ if (tok === window._cultureSceneTok){ sc.hidden = true; sc.innerHTML = ''; } }, 450); return; }
  var pts = window.CULTURE_SCENE_PTS[z], esc = window._cultureEsc, seen = window._cultureSeen();
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(function(){
    if (tok !== window._cultureSceneTok) return;
    sc.innerHTML = '<img class="ci-sink" src="/culture/island/scene-' + z + '-ink.webp" alt="' + window.CULTURE_ZONE_NAME[z] + ', drawn close up" width="1000" height="1345"><img class="ci-scol" src="/culture/island/scene-' + z + '-color.webp" alt="" width="1000" height="1345" onload="var t=this;setTimeout(function(){t.classList.add(\'ci-on\')},0)">'
      + pick[z].slice(0, Math.min(pts.length, 8)).map(function(o, k){
        return '<button type="button" class="ci-sb ci-g' + o.tx[3] + (o.nb ? ' ci-nb' : '') + (o.cm ? ' ci-cm' : '') + (seen[o.tx[2]] ? ' ci-seen' : '') + '" style="left:' + (pts[k][0] * 100) + '%;top:' + (pts[k][1] * 100) + '%;animation-delay:-' + ((k * 1.7) % 6) + 's" onclick="_cultureSpecies(' + o.i + ',' + o.n + ', true)">'
          + (o.art ? '<img src="' + o.art + '" alt="" loading="lazy">' : '<span>' + window.CULTURE_GROUP_MARK[o.tx[3]] + '</span>') + '<b>' + esc(window._cultureLifeName(o.tx)) + '</b></button>';
      }).join('');
    sc.hidden = false;
    requestAnimationFrame(function(){ requestAnimationFrame(function(){ if (tok === window._cultureSceneTok) sc.classList.add('ci-on'); }); });
  }, still ? 0 : 600);
};
// Bird recordings and the two part species note, added under the species detail.
window._cultureMoreHTML = function(tx){
  var D = window._cultureIsle || {}, esc = window._cultureEsc, out = '';
  var s = (D.sound || {})[tx[2]], n = (D.notes || {})[tx[2]];
  if (s) out += '<div class="cc-real"><button type="button" class="cc-realbtn" onclick="_cultureHear(this)" data-src="' + esc(s[3]) + '">'
    + '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg><span>Hear it</span></button>'
    + '<small class="cc-realcred">Recording: ' + (s[2] ? esc(s[2]) + ', ' : '') + (window.CULTURE_LIC[s[1]] || esc(s[1])) + ', via <a href="https://www.inaturalist.org/observations/' + s[0] + '" target="_blank" rel="noopener">iNaturalist</a></small></div>';
  if (n){
    var li = function(a){ return '<ul>' + a.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'; };
    out += '<div class="ci-notes">' + (n.hk && n.hk.length ? '<h4>Hawaiian knowledge</h4>' + li(n.hk) : '') + (n.wild && n.wild.length ? '<h4 class="ci-wild">Natural history</h4>' + li(n.wild) : '')
      + '<small>Source: <a href="' + esc(n.url) + '" target="_blank" rel="noopener">' + esc(n.src) + '</a></small></div>';
  }
  return out;
};
window._cultureHear = function(btn){
  var a = window._cultureAudio, lab = btn.querySelector('span');
  if (a){ a.pause(); window._cultureAudio = null; if (a._btn) a._btn.querySelector('span').textContent = 'Hear it'; if (a._btn === btn) return; }
  a = new Audio(btn.getAttribute('data-src')); a._btn = btn; window._cultureAudio = a;
  a.onended = a.onerror = function(){ lab.textContent = 'Hear it'; if (window._cultureAudio === a) window._cultureAudio = null; };
  lab.textContent = 'Stop'; a.play().catch(function(){ lab.textContent = 'Hear it'; });
  window._cultureCount('culture_sound', btn.getAttribute('data-src'));
};

// A back button beside the close X: one step back (habitat scene, then section, then whole island; or the
// previous Start here step). It shows only when there is a step to go back to.
window._cultureBackStep = function(){
  var card = document.getElementById('cultureCard'), w = document.getElementById('ci-wrap'); if (!card) return '';
  if (w && card.contains(w) && (w.getAttribute('data-z') || w.getAttribute('data-band'))) return 'isle';
  if (card.classList.contains('cp-open') && window._culturePath && window._culturePath.step > 1) return 'path';
  return '';
};
window._cultureBackSync = function(){ var b = document.getElementById('cc-bk'); if (b) b.hidden = !window._cultureBackStep(); };
window._cultureBack = function(){
  var k = window._cultureBackStep();
  if (k === 'isle') window._cultureIsleBack(); else if (k === 'path') window._culturePathOpen(window._culturePath.step - 1);
  window._cultureBackSync();
};
['_cultureIsleZone', '_cultureIsleBand', '_cultureIsleBack', '_culturePathOpen', '_cultureOpenAhupuaa', '_cultureIsleSwitch'].forEach(function(n){
  var f = window[n]; if (typeof f !== 'function') return;
  window[n] = function(){ var r = f.apply(this, arguments); window._cultureBackSync(); setTimeout(window._cultureBackSync, 60); return r; };
});

// Introduced animals (Nick, 2026-12-17): the animals visitors ask about that people brought to Hawaiʻi,
// drawn on fal in the same engraving style and placed in their habitat on the island view. Off by default;
// the Introduced toggle beside Island and Scroll shows them, and the choice is kept on this phone.
// Each links to its page at /introduced-species/, where every fact names its State or federal source.
window.CULTURE_INTRO = [
  {s:'feral-chickens-kauai', n:'Feral chicken', hw:'moa', z:'H', isl:['kauai'], a:'Wild junglefowl brought by early Polynesians, mixed with farm chickens that got loose.'},
  {s:'mongoose', n:'Small Indian mongoose', z:'S', isl:['hawaii', 'oahu', 'maui'], a:'Brought from India in 1883 to fight rats in cane fields. It eats bird eggs and sea turtle hatchlings.'},
  {s:'coqui-frog', n:'Coquí frog', z:'W', isl:['hawaii', 'oahu', 'maui'], a:'A tiny frog from Puerto Rico that came in nursery plants. Its call can reach 95 decibels at night.'},
  {s:'little-fire-ant', n:'Little fire ant', z:'W', isl:['hawaii', 'oahu', 'maui'], a:'A South American ant that drops from trees and stings. Welts can last for weeks.'},
  {s:'jacksons-chameleon', n:"Jackson's chameleon", z:'W', isl:['hawaii', 'maui', 'oahu'], a:'Let go as pets in 1972. Moving one between islands or off island is illegal.'},
  {s:'rose-ringed-parakeet', n:'Rose-ringed parakeet', z:'K', isl:['kauai', 'oahu'], a:'Escaped or released pets from the 1980s and 1990s, now in large flocks that eat crops.'},
  {s:'mosquitoes', n:'Mosquito', hw:'makika', z:'S', isl:['kauai', 'oahu', 'maui', 'hawaii'], a:'Arrived on ships. It spreads avian malaria, which kills native forest birds.'},
  {s:'axis-deer', n:'Axis deer', z:'S', isl:['maui'], a:'Spotted deer from India, on Maui since 1959. About 26,000 on Maui Nui in 2025.'},
  {s:'roi-peacock-grouper', n:'Roi, peacock grouper', z:'R', isl:['kauai', 'oahu', 'maui', 'hawaii'], a:'Stocked as a sport fish in 1956, now a top predator on the reef.'},
  {s:'taape-bluestripe-snapper', n:'Taʻape, bluestripe snapper', z:'D', isl:['kauai', 'oahu', 'maui', 'hawaii'], a:'Stocked from French Polynesia, first found here in 1955. Large schools crowd native fish.'}
];
window._cultureIntroOn = function(){ try { return localStorage.getItem('os_culture_intro') === '1'; } catch(e){ return false; } };
window._cultureIntroHere = function(pick){
  var slug = window._cultureSlug, wet = {H:1, R:1, D:1};
  return window.CULTURE_INTRO.filter(function(o){ return o.isl.indexOf(slug) >= 0 && !(pick && pick.inland && wet[o.z]); });
};
window._cultureIntroArt = function(o){ return '/culture/life/intro/' + o.s + '.webp?v=' + (window.OS_CULTURE_V || ''); };
window._cultureIntroTg = function(){
  return '<button type="button" class="ci-intro-tg" aria-pressed="' + window._cultureIntroOn() + '" onclick="_cultureIntroToggle()"><i aria-hidden="true"></i>Introduced</button>';
};
// Introduced animals take the last points of their habitat, away from the native ones that fill it from the first.
window._cultureIntroBadges = function(pick){
  var cfg = window.CULTURE_ISLAND[window._cultureSlug], esc = window._cultureEsc, used = {};
  if (!cfg) return '';
  return window._cultureIntroHere(pick).map(function(o){
    var pts = cfg.zones[o.z] && cfg.zones[o.z].pts; if (!pts) return '';
    var k = used[o.z] = (used[o.z] || 0) + 1, p = pts[Math.max(0, pts.length - k)];
    return '<button type="button" class="ci-b ci-in" data-z="' + o.z + '" data-bd="' + window._cultureBandOf(o.z) + '" style="left:' + (p[0] * 100) + '%;top:' + (p[1] * 100) + '%" onclick="_cultureIsleZone(\'' + o.z + '\', true);_cultureIntroCard(\'' + o.s + '\')" aria-label="' + esc(o.n) + ', introduced"><img src="' + window._cultureIntroArt(o) + '" alt="" loading="lazy"></button>';
  }).join('');
};
window._cultureIntroRow = function(pick){
  var here = window._cultureIntroHere(pick), esc = window._cultureEsc; if (!here.length) return '';
  return '<div class="ci-row ci-introrow"><em>Introduced, not native</em><div class="cc-strip">' + here.map(function(o){
    return '<button type="button" class="cc-tile ci-intile" onclick="_cultureIntroCard(\'' + o.s + '\')"><span class="cc-pic"><img src="' + window._cultureIntroArt(o) + '" alt="" width="72" height="72" loading="lazy"></span><b>' + esc(o.n) + '</b></button>';
  }).join('') + '</div></div>';
};
window._cultureIntroToggle = function(){
  var on = !window._cultureIntroOn(), w = document.getElementById('ci-wrap');
  try { localStorage.setItem('os_culture_intro', on ? '1' : '0'); } catch(e){}
  if (w){ w.classList.toggle('ci-intro-on', on); var b = w.querySelector('.ci-intro-tg'); if (b) b.setAttribute('aria-pressed', String(on)); }
  var box = document.getElementById('cc-species'); if (!on && box && (box.getAttribute('data-i') || '').indexOf('in:') === 0) box.hidden = true;
  window._cultureCount('culture_intro', on ? 'on' : 'off');
};
window._cultureIntroCard = function(s){
  var o = null, box = document.getElementById('cc-species'), esc = window._cultureEsc;
  window.CULTURE_INTRO.forEach(function(x){ if (x.s === s) o = x; }); if (!o || !box) return;
  if (!box.hidden && box.getAttribute('data-i') === 'in:' + s){ box.hidden = true; return; }
  box.setAttribute('data-i', 'in:' + s);
  box.innerHTML = '<img src="' + window._cultureIntroArt(o) + '" alt="" width="96" height="96">'
    + '<div><b>' + esc(o.n) + '</b>' + (o.hw ? '<span>' + esc(o.hw) + '</span>' : '') + '<small class="ci-insm">Introduced, not native to Hawaiʻi</small><p class="ci-ina">' + esc(o.a) + '</p>'
    + '<a class="ci-inlink" href="/introduced-species/' + o.s + '" target="_blank" rel="noopener">Why it is here and what to do</a></div>';
  box.hidden = false;
  if (box.scrollIntoView) box.scrollIntoView({block:'nearest', behavior:'smooth'});
  window._cultureCount('culture_intro_card', s);
};

// Common non-native plants and animals (Nick, 2026-12-19): the ones visitors see every day, drawn on fal in
// the same engraving style. They work like the native species: a place on the island and in the habitat
// scene, a tile in Scroll, the same card with its real photo, and I spotted it. Off by default; the
// Non-native toggle beside Introduced shows them, and the choice is kept on this phone. They are placed by
// island and habitat, not by checked sightings in each ahupuaʻa, and the card says so.
// v:1 marks a canoe plant or animal, brought by the first voyagers.
window.CULTURE_COMMON = [
  {sci:'Cocos nucifera', hw:'Niu', n:'Coconut palm', g:'P', z:'H', v:1, a:'A canoe plant. Falling nuts and fronds can hurt, so sit away from palms heavy with coconuts.'},
  {sci:'Plumeria rubra', hw:'Melia', n:'Plumeria', g:'P', z:'H', a:'From tropical America, brought in 1860. One of the flowers most used in lei.'},
  {sci:'Hibiscus × rosa-sinensis', n:'Chinese hibiscus', g:'P', z:'H', a:'The big garden hibiscus is not the State flower. That is the native yellow maʻo hau hele.'},
  {sci:'Neltuma pallida', hw:'Kiawe', n:'Kiawe, mesquite', g:'P', z:'H', a:'A thorny tree of dry coasts, first planted in 1828. Wear shoes: its thorns hide in the sand under it.'},
  {sci:'Casuarina equisetifolia', n:'Ironwood', g:'P', z:'H', a:'Planted as windbreaks along beaches. Its fallen needles carpet the sand under the trees.'},
  {sci:'Samanea saman', n:'Monkeypod tree', g:'P', z:'H', a:'An umbrella shaped shade tree from Central and South America, first brought in 1847.'},
  {sci:'Ficus benghalensis', n:'Indian banyan', g:'P', z:'H', a:'Its branches drop roots that grow into new trunks. The Lahaina banyan was planted in 1873.'},
  {sci:'Bougainvillea spectabilis', n:'Bougainvillea', g:'P', z:'H', a:'From Brazil. The color comes from papery leaves around tiny white flowers.'},
  {sci:'Colocasia esculenta', hw:'Kalo', n:'Taro', g:'P', z:'S', v:1, a:'A canoe plant grown in wet loʻi. Its corm is cooked and pounded into poi.'},
  {sci:'Musa × paradisiaca', hw:'Maiʻa', n:'Banana', g:'P', z:'S', v:1, a:'A canoe plant, with many Hawaiian kinds grown long before other bananas arrived.'},
  {sci:'Cordyline fruticosa', hw:'Kī', n:'Ti plant', g:'P', z:'S', v:1, a:'A canoe plant. Its leaves wrap food, make hula skirts, and it is often planted near homes.'},
  {sci:'Artocarpus altilis', hw:'ʻUlu', n:'Breadfruit', g:'P', z:'S', v:1, a:'A canoe plant grown for its large starchy fruit, cooked like a potato.'},
  {sci:'Mangifera indica', hw:'Manakō', n:'Mango', g:'P', z:'S', a:'Brought in the early 1800s. Trees fruit in late spring and summer.'},
  {sci:'Ardea ibis', n:'Cattle egret', g:'B', z:'S', a:'Brought in 1959 to eat flies and other pests around cattle. It now follows mowers in parks.'},
  {sci:'Rhinella marina', hw:'Poloka', n:'Cane toad', g:'O', z:'S', a:'Brought in 1932 to eat pests in cane fields. Its skin is poisonous to dogs.'},
  {sci:'Aleurites moluccanus', hw:'Kukui', n:'Candlenut', g:'P', z:'W', v:1, a:'A canoe plant and the State tree. Its oily nuts were burned for light.'},
  {sci:'Eucalyptus deglupta', n:'Rainbow eucalyptus', g:'P', z:'W', a:'Planted for timber and its bark, which peels in streaks of green, orange and purple.'},
  {sci:'Psidium cattleyanum', hw:'Waiawī ʻulaʻula', n:'Strawberry guava', g:'P', z:'W', a:'From Brazil, brought in 1825. It forms thickets that crowd out native forest.'},
  {sci:'Spathodea campanulata', n:'African tulip tree', g:'P', z:'W', a:'Orange flowers high in the canopy. From tropical Africa, now spreading through wet valleys.'},
  {sci:'Hedychium gardnerianum', n:'Kāhili ginger', g:'P', z:'W', a:'Yellow flower spikes from the Himalaya. One of the worst weeds in native rain forest.'},
  {sci:'Sus scrofa', hw:'Puaʻa', n:'Wild pig', g:'O', z:'W', v:1, a:'Polynesians brought small pigs; larger European pigs came later. They dig up native forest.'},
  {sci:'Zosterops japonicus', n:'Japanese white-eye', g:'B', z:'W', a:'Released on Oʻahu in 1929. Now the most common land bird in Hawaiʻi.'},
  {sci:'Acridotheres tristis', hw:'Piha ʻekelo', n:'Common myna', g:'B', z:'K', a:'Brought from India in 1865 to eat cutworms. Loud and bold around parks and parking lots.'},
  {sci:'Geopelia striata', n:'Zebra dove', g:'B', z:'K', a:'A small barred dove from Southeast Asia, brought in 1922. Often walks right up to picnic tables.'},
  {sci:'Paroaria coronata', n:'Red-crested cardinal', g:'B', z:'K', isl:['kauai', 'oahu', 'maui'], a:'From South America, released on Oʻahu around 1930. A red head on a grey and white bird.'}
];
window._cultureCommonSlug = function(s){ return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
window._cultureCommonOn = function(){ try { return localStorage.getItem('os_culture_common') === '1'; } catch(e){ return false; } };
// The species join the island's taxa list once per load, so every native code path can open them by index.
window._cultureCommonInit = function(L){
  if (!L || L._cm) return;
  L._cm = {};
  window.CULTURE_COMMON.forEach(function(o){ L._cm[L.taxa.length] = o; L.taxa.push([o.hw || '', o.n, o.sci, o.g]); });
};
window._cultureCommonOf = function(i){ var L = window._cultureLife; return (L && L._cm && L._cm[i]) || null; };
window._cultureCommonArt = function(sci){
  var k = window._cultureCommonSlug(sci), ok = false;
  window.CULTURE_COMMON.forEach(function(o){ if (window._cultureCommonSlug(o.sci) === k) ok = true; });
  return ok ? '/culture/life/common/' + k + '.webp?v=' + (window.OS_CULTURE_V || '') : '';
};
// Up to three a habitat on the island and in the scene, after the native ones; all of them in Scroll.
window._cultureCommonAdd = function(out){
  var L = window._cultureLife, cfg = window.CULTURE_ISLAND[window._cultureSlug], slug = window._cultureSlug, wet = {H:1, R:1, D:1};
  if (!L || !cfg || !window._cultureCommonOn()) return;
  window._cultureCommonInit(L);
  var add = {};
  Object.keys(L._cm).forEach(function(i){
    var o = L._cm[i]; if (o.isl && o.isl.indexOf(slug) < 0) return;
    if (out.inland && wet[o.z]) return;
    (add[o.z] = add[o.z] || []).push({i:+i, n:0, cm:1, tx:L.taxa[i], art:window._cultureCommonArt(o.sci)});
  });
  Object.keys(add).forEach(function(z){
    var list = out[z] = out[z] || [], cap = Math.min(cfg.zones[z] ? cfg.zones[z].pts.length : 8, (window.CULTURE_SCENE_PTS[z] || []).length || 8, 8);
    var show = Math.min(3, add[z].length), at = Math.max(0, Math.min(list.length, cap - show));
    list.splice.apply(list, [at, 0].concat(add[z].slice(0, show)));
    add[z].slice(show).forEach(function(o){ list.push(o); });
    out.n += add[z].length; out.cm = (out.cm || 0) + add[z].length;
  });
};
window._cultureCommonTg = function(){
  return '<button type="button" class="ci-intro-tg ci-cm-tg" aria-pressed="' + window._cultureCommonOn() + '" onclick="_cultureCommonToggle()"><i aria-hidden="true"></i>Non-native</button>';
};
window._cultureCommonToggle = function(){
  var on = !window._cultureCommonOn();
  try { localStorage.setItem('os_culture_common', on ? '1' : '0'); } catch(e){}
  window._cultureCount('culture_common', on ? 'on' : 'off');
  if (window._cultureCardAhu != null) window._cultureOpenAhupuaa(window._cultureCardAhu, true);
};
window._cultureCommonLine = function(o){
  return '<small>' + (o.v ? 'Canoe plant or animal, brought by the first voyagers' : 'Not native, brought to Hawaiʻi') + ' · placed by island and habitat, not by sightings here</small>'
    + '<p class="ci-ina">' + window._cultureEsc(o.a) + '</p>';
};
