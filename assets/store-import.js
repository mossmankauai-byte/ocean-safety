// "Bring your store over" on the Products page of the partner Store (portal-shop, portal, portal-demo).
// Paste the address of the old store (Shopify or WooCommerce), or drop its export file, look at what was found, bring it in.
//
// The file never leaves the browser. An address is read by netlify/functions/store-import.mjs, which writes nothing.
// What holds for everything brought in: it starts hidden, a second run refreshes prices and never doubles an item, and a photo, a
// name, a stock count or a switch that the owner has set here stays as it is. `import_key` on a product (migration 0040 in
// oceansafe-store) says which item of the old store it is. tests/store-import/run.mjs runs the part above "THE CARD" without a browser.
(function () {
  "use strict";
  const MAX_ROWS = 1000, GUESTS_SEE = 60;

  // ---- READING A FILE ----
  function parseCsv(s) {
    s = s.replace(/^\uFEFF/, "");
    const first = s.slice(0, (s.search(/\r|\n/) + 1 || s.length + 1) - 1);
    const sep = ["\t", ";", ","].map((c) => [first.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else if (c === '"' && cell === "") q = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const head = (rows.shift() || []).map((h) => h.trim());
    return { head, rows: rows.filter((r) => r.some((c) => c.trim() !== "")) };
  }

  // "$1,299.00", "24.99 USD" and "24,99" in cents. Null when there is no price in it, and for a second currency sign.
  function toCents(v) {
    let t = String(v ?? "").trim();
    if (!t || /[€£¥₩₹]|\b(CAD|AUD|NZD|EUR|GBP|JPY)\b/i.test(t)) return null;
    t = t.replace(/USD|US\$|\$|\s/gi, "");
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, "");
    else if (/^\d+,\d{1,2}$/.test(t)) t = t.replace(",", ".");
    return /^\d+(\.\d+)?$/.test(t) ? Math.round(Number(t) * 100) : null;
  }
  const toStock = (v) => (/^-?\d+(\.0+)?$/.test(String(v ?? "").trim()) ? Math.max(0, Math.trunc(Number(v))) : null);
  const firstUrl = (v) => (String(v || "").match(/https?:\/\/[^\s,;|"]+/) || [null])[0];
  const no = (v) => /^(false|0|-1|no|draft|archived|hidden|inactive|unpublished|n)$/i.test(String(v ?? "").trim());

  // The names each shop system gives its columns. The first one that is in the file counts.
  const COLS = {
    title: ["title", "name", "item name", "product name", "product title", "item", "product"],
    price: ["sale price", "variant price", "price", "regular price", "unit price", "price (usd)", "retail price"],
    regular: ["regular price", "price"],
    group: ["handle", "url handle", "handleid", "product id [non editable]"],
    choice: ["variation name", "variation"],
    sku: ["variant sku", "sku"],
    stock: ["variant inventory qty", "inventory quantity", "current quantity", "stock", "quantity", "inventory", "qty"],
    photo: ["image src", "product image url", "hosted image urls", "productimageurl", "images", "image1", "image url", "image", "photo"],
    vphoto: ["variant image", "variant image url"],
    type: ["type", "product type", "category", "categories", "collection", "product category"],
  };
  const OPTS = [/^option\s?(\d) value$/, /^option value (\d)$/, /^attribute (\d) value\(s\)$/];

  // A file from any shop in the same shape as the function gives for an address. `pick` holds the two columns when we could not tell.
  function fromCsv(textIn, pick) {
    const { head, rows } = parseCsv(textIn), low = head.map((h) => h.toLowerCase());
    const find = (k) => { for (const n of COLS[k]) { const i = low.findIndex((h) => h === n || (k === "stock" && n === "current quantity" && h.startsWith(n))); if (i >= 0) return i; } return -1; };
    const at = Object.fromEntries(Object.keys(COLS).map((k) => [k, find(k)]));
    if (pick) { at.title = pick.title; at.price = pick.price; at.regular = pick.price; }
    if (at.title < 0 || at.price < 0 || !rows.length) return { need: rows.length ? head : [], items: [] };
    const has = (...n) => n.every((x) => low.includes(x)), col = (n) => low.indexOf(n);
    const woo = has("type", "published", "regular price"), wix = has("handleid", "fieldtype"), shopify = !woo && !wix && at.group >= 0 && (has("handle") || has("url handle"));
    if (woo) at.type = col("categories");
    const opt = low.map((h, i) => (OPTS.some((r) => r.test(h)) ? i : -1)).filter((i) => i >= 0);
    const shown = ["published", "visible", "status"].map(col).filter((i) => i >= 0);
    const items = [], by = new Map(); let hidden = 0;
    for (const r of rows) {
      const g = (i) => (i >= 0 ? (r[i] || "").trim() : "");
      const kind = woo ? g(col("type")).toLowerCase() : wix ? g(col("fieldtype")).toLowerCase() : "";
      if (woo && /^(variable|grouped|external)/.test(kind.replace(/,.*/, ""))) { if (kind.startsWith("variable") && shown.some((i) => no(g(i)))) by.set("hidden:" + g(col("sku")), 1).set("hidden:id:" + g(col("id")), 1); continue; }
      if (wix && kind !== "product") continue;
      const id = at.group >= 0 ? g(at.group) : "", title = g(at.title);
      let it = id ? by.get(id) : null;
      if (!it) {
        if (!title) continue;
        it = { key: id ? "file:" + id : null, title, type: (g(at.type).split(/[>,|;]/).filter(Boolean)[0] || "").trim(), photo: firstUrl(g(at.photo)), choices: [], off: false };
        if (id) by.set(id, it);
        items.push(it);
      }
      const parent = woo ? g(col("parent")) : "";
      if (shown.some((i) => no(g(i))) || (parent && by.has("hidden:" + parent))) it.off = true;
      if (!it.photo) it.photo = firstUrl(g(at.photo));
      const sale = !(low.includes("on sale") && no(g(col("on sale"))));       // Squarespace writes a sale price of 0 for an item that is not on sale
      const c = (sale ? toCents(g(at.price)) : null) ?? toCents(g(at.regular)), sku = g(at.sku);
      if (c === null && it.choices.length) continue;                         // a row that only adds another photo
      if (shopify && c === null && !sku && !title) continue;
      const names = opt.map(g).filter((x) => x && !/^default( title)?$/i.test(x)), one = g(at.choice);
      const name = woo ? "" : names.length ? names.join(" / ") : /^(regular|default)?$/i.test(one) ? "" : one;
      const qty = toStock(g(at.stock));
      it.choices.push({ key: woo && g(col("id")) ? "file:" + g(col("id")) : id ? `file:${id}:${name}`.toLowerCase() : null, name, sku: sku || null, cents: c,
        photo: firstUrl(g(at.vphoto)), stock: qty, sold_out: woo && /^0$/.test(g(col("in stock?"))) });
    }
    const keep = items.filter((i) => i.choices.length && !(i.off && ++hidden));
    return { items: keep, hidden };
  }

  // ---- WHAT TO DO WITH WHAT WAS FOUND ----
  // One row for each thing a guest can buy, as with the items from Square: a shirt in three sizes is three rows.
  const same = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  function plan(items, have) {
    const byKey = new Map(), byTitle = new Map(), out = { add: [], update: [], left: { noprice: [], held: [], square: [], twice: [] }, cut: 0 }, seen = new Set();
    for (const p of have) { if (p.import_key) byKey.set(p.import_key, p); if (!byTitle.has(same(p.title))) byTitle.set(same(p.title), p); }
    for (const it of items) for (const c of it.choices) {
      const title = (it.title + (c.name ? ", " + c.name : "")).replace(/\s+/g, " ").trim().slice(0, 140), key = c.key || "file:" + same(title);
      if (seen.has(key) || seen.has(same(title))) { out.left.twice.push(title); continue; }
      seen.add(key).add(same(title));
      // Deposits stay in the shop's own Square, and a gift card of the old store cannot be honored by a sale here.
      if (/deposit|damage\s*hold|security\s*hold|gift\s*card/i.test(title + " " + (it.type || ""))) { out.left.held.push(title); continue; }
      if (c.cents === null || c.cents === undefined || c.cents < 50 || c.cents > 500000) { out.left.noprice.push(title); continue; }
      const old = byKey.get(key) || byTitle.get(same(title)), photo = c.photo || it.photo || null;
      if (old && old.square_variation_id) { out.left.square.push(title); continue; }
      if (old) { out.update.push({ id: old.id, title: old.title, price_cents: c.cents, was: old.price_cents, import_key: old.import_key || key, photo: old.image_url ? null : photo }); continue; }
      if (out.add.length >= MAX_ROWS) { out.cut++; continue; }
      out.add.push({ import_key: key, title, category: it.type ? it.type.slice(0, 80) : null, price_cents: c.cents, sku: c.sku || null, photo,
        stock: c.sold_out ? 0 : c.stock ?? null });
    }
    return out;
  }
  const rowOf = (a, partnerId) => ({ partner_id: partnerId, title: a.title, category: a.category, price_cents: a.price_cents, sku: a.sku, stock: a.stock,
    mode: "storefront", source: "manual", show_when: [], active: false, import_key: a.import_key });

  const api = { parseCsv, toCents, fromCsv, plan, rowOf };
  (typeof window === "undefined" ? globalThis : window).OSStoreImport = api;
  if (typeof document === "undefined") return;

  // ---- THE CARD ----
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const n = (c, one, many) => `${c} ${c === 1 ? one : many || one + "s"}`;
  const usd = (c) => "$" + (c / 100).toFixed(2);
  const WHY = {
    address: "That does not look like a store address. Try it the way you would type it in a browser, like yourshop.com.",
    password: "Your store has its password page on, so nobody can read it from outside. Turn that off for a minute, or use an export file below.",
    unreachable: "We could not open that address just now. Check it, or use an export file below.",
    unknown: "We could open that page, but it is not a Shopify or WooCommerce store we can read. An export file works from any shop: see below.",
    slow: "That store took too long to answer. Try again in a minute, or use an export file below.",
    too_big: "That store sent more than we can read in one go. Use an export file below.",
    "sign in": "Your sign in has run out. Reload this page and sign in again.",
  };
  const STEPS = [["Shopify", "Products, then Export, then All products and CSV."], ["WooCommerce", "Products, then Export, then Generate CSV."],
    ["Square", "Items, then Actions, then Export library."], ["Etsy", "Shop Manager, Settings, Options, then Download Data."],
    ["Wix or Squarespace", "Open your products and look for Export."], ["A spreadsheet", "Save it as CSV. A column with the name and one with the price are enough."]];
  const DEMO = [{ key: "d1", title: "Reef tee", type: "Apparel", choices: [{ key: "d1a", name: "S", cents: 2800 }, { key: "d1b", name: "M", cents: 2800 }] },
    { key: "d2", title: "Mineral sunscreen, 3 oz", type: "Sunscreen", choices: [{ key: "d2a", name: "", cents: 1900 }] },
    { key: "d3", title: "Dry bag, 10 L", type: "Gear", choices: [{ key: "d3a", name: "", cents: 2600, sold_out: true }] }];

  api.mount = function ({ card, partner, demo, reload }) {
    card.innerHTML = `
      <b>Bring your store over</b>
      <div class="muted small" style="margin-top:3px">Paste the address of your online store. We read the names, prices and photos that are public there. You look it over, and nothing shows to guests until you turn it on.</div>
      <form id="siForm" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px">
        <input id="siUrl" style="flex:1;min-width:200px" placeholder="yourshop.com" aria-label="Address of your online store" autocomplete="url" inputmode="url" autocapitalize="off" spellcheck="false">
        <button class="btn primary" id="siGo" style="min-height:44px">Find my items</button>
      </form>
      <details style="margin-top:10px"><summary class="small" style="cursor:pointer;color:var(--ocean);font-weight:600;min-height:28px">Or use an export file, from any shop</summary>
        <label class="f" for="siFile">CSV file</label>
        <input id="siFile" type="file" accept=".csv,.tsv,.txt,text/csv">
        <div class="hint" style="line-height:1.7">${STEPS.map(([a, b]) => `<b>${a}</b>: ${b}`).join("<br>")}</div>
      </details>
      <div id="siMsg" class="msg hide" role="status"></div>
      <div id="siOut"></div>`;
    const $ = (id) => card.querySelector("#" + id), msg = (kind, t) => { const m = $("siMsg"); m.className = "msg " + kind; m.textContent = t; }, out = $("siOut");
    let found = null, busy = false;

    const ask = async (body) => {
      const s = await currentSession();
      return fetch("/api/store-import", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${s?.access_token || ""}` }, body: JSON.stringify(body) });
    };
    const askJson = async (body) => { const r = await (await ask(body)).json().catch(() => ({})); if (!r.ok) throw new Error(WHY[r.reason] || WHY.unreachable); return r; };
    const wait = async (btn, label, work) => {
      if (busy) return;
      busy = true; btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
      try { await work(); } catch (e) { msg("err", errText(e.message || e)); } finally { busy = false; btn.disabled = false; btn.textContent = label; }
    };

    $("siForm").addEventListener("submit", (e) => {
      e.preventDefault();
      wait($("siGo"), "Find my items", async () => {
        out.innerHTML = "";
        if (demo) { await new Promise((r) => setTimeout(r, 600)); return review(DEMO, { from: "your store (demo)" }); }
        if (!$("siUrl").value.trim()) throw new Error("Type the address of your store first.");
        msg("info", "Looking at your store.");
        const s = await askJson({ do: "find", store: $("siUrl").value });
        if (s.currency && s.currency !== "USD") throw new Error(`That store sells in ${s.currency}. Prices here are in US dollars, so we did not bring anything in.`);
        const items = []; let page = 1, more = true;
        while (more && page <= 20 && items.length < MAX_ROWS) {
          const r = await askJson({ do: "page", platform: s.platform, host: s.host, page: page++ });
          items.push(...r.items); more = r.more;
          msg("info", `Found ${n(items.length, "product")} so far.`);
        }
        await review(items, { from: s.name, unsure: !s.currency, cut: more, link: true });
      });
    });
    $("siFile").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      out.innerHTML = "";
      if (/\.(xlsx?|numbers|ods)$/i.test(f.name)) return msg("err", "That is a spreadsheet file. Open it, save it as CSV, and choose that one.");
      if (f.size > 20e6) return msg("err", "That file is over 20 MB. Export your products only.");
      const t = await f.text();
      readFile(t, f.name);
      e.target.value = "";
    });
    function readFile(t, name, pick) {
      const r = fromCsv(t, pick);
      if (!r.need) return review(r.items, { from: name, unsure: true, hidden: r.hidden });
      if (!r.need.length) return msg("err", "We found no products in that file.");
      msg("info", "We could not tell which columns hold the name and the price. Pick them and we will do the rest.");
      const sel = (id, label) => `<div><label class="f" for="${id}">${label}</label><select id="${id}">${r.need.map((c, i) => `<option value="${i}">${h(c || "Column " + (i + 1))}</option>`).join("")}</select></div>`;
      out.innerHTML = `<div class="row2">${sel("siT", "Name")}${sel("siP", "Price")}</div><button class="btn primary" id="siPick" style="margin-top:12px">Use these</button>`;
      $("siPick").addEventListener("click", () => readFile(t, name, { title: Number($("siT").value), price: Number($("siP").value) }));
    }

    async function review(items, o) {
      let have = [];
      if (!demo) {
        const { data, error } = await sb.from("products").select("id,title,price_cents,image_url,square_variation_id,import_key").eq("partner_id", partner.id);
        if (error) return msg("err", /import_key/.test(error.message) ? "This is not switched on yet. Write to us and we will bring your items in for you." : error.message);
        have = data || [];
      }
      found = plan(items, have);
      const p = found, moved = p.update.filter((u) => u.was !== u.price_cents).length, L = p.left;
      if (!p.add.length && !p.update.length && !L.noprice.length && !L.held.length && !L.square.length) return msg("err", "We found no products there.");
      const note = [
        p.update.length && `${n(p.update.length, "item is", "items are")} here already${moved ? `, and ${n(moved, "price has", "prices have")} changed` : ""}.`,
        L.square.length && `${n(L.square.length, "item comes", "items come")} from your Square, so we leave ${L.square.length === 1 ? "it" : "them"} alone.`,
        L.noprice.length && `${n(L.noprice.length, "item has", "items have")} no single price between $0.50 and $5,000 and ${L.noprice.length === 1 ? "stays" : "stay"} out: ${L.noprice.slice(0, 3).join("; ")}${L.noprice.length > 3 ? " and more" : ""}.`,
        L.twice.length && `${n(L.twice.length, "item has", "items have")} the same name as another one, so only the first comes in: ${L.twice.slice(0, 3).join("; ")}${L.twice.length > 3 ? " and more" : ""}.`,
        L.held.length && `${n(L.held.length, "deposit or gift card stays", "deposits and gift cards stay")} out.`,
        o.hidden && `${n(o.hidden, "product is", "products are")} hidden or a draft in your old store and ${o.hidden === 1 ? "stays" : "stay"} out.`,
        (o.cut || p.cut) && `Your store is large: this takes the first ${MAX_ROWS}. Write to us for the rest.`,
        o.unsure && "We read every price as US dollars.",
        o.link && p.add.length && "Your old store does not show how many you have, so the counts stay blank, which means always available.",
      ].filter(Boolean);
      $("siMsg").className = "msg hide";
      out.innerHTML = `<div style="margin-top:14px"><b>${p.add.length ? `${n(p.add.length, "new item")} from ${h(o.from)}` : `Nothing new from ${h(o.from)}`}</b>
        ${note.length ? `<ul class="muted small" style="margin:6px 0 0;padding-left:18px;line-height:1.6">${note.map((x) => `<li>${h(x)}</li>`).join("")}</ul>` : ""}</div>
        ${p.add.length ? `<label class="small" style="display:flex;gap:8px;align-items:center;min-height:44px;margin-top:6px"><input type="checkbox" id="siAll" checked style="width:auto"> All of them</label>
        <div style="max-height:320px;overflow:auto;border:1px solid var(--line);border-radius:12px">${p.add.map((a, i) => `<label style="display:flex;gap:10px;align-items:center;padding:10px 12px;min-height:44px;border-bottom:1px solid var(--line)">
          <input type="checkbox" data-i="${i}" checked style="width:auto"><span style="flex:1;min-width:0">${h(a.title)}${a.category || a.stock === 0 ? `<span class="muted small" style="display:block">${h([a.category, a.stock === 0 && "Sold out"].filter(Boolean).join(" · "))}</span>` : ""}</span><b>${usd(a.price_cents)}</b></label>`).join("")}</div>` : ""}
        <label class="small" style="display:flex;gap:8px;align-items:center;min-height:44px;margin-top:8px"><input type="checkbox" id="siMine" style="width:auto"> This is my store, and I may use its photos.</label>
        <button class="btn primary" id="siBring" disabled style="min-height:44px"></button>`;
      const boxes = [...out.querySelectorAll("[data-i]")], go = $("siBring");
      const paint = () => {
        const c = boxes.filter((b) => b.checked).length;
        go.textContent = c ? `Bring in ${n(c, "item")}` : "Refresh prices";
        go.disabled = !$("siMine").checked || (!c && !p.update.length);
        if ($("siAll")) $("siAll").checked = c === boxes.length;
      };
      boxes.forEach((b) => b.addEventListener("change", paint));
      $("siAll")?.addEventListener("change", (e) => { boxes.forEach((b) => { b.checked = e.target.checked; }); paint(); });
      $("siMine").addEventListener("change", paint);
      go.addEventListener("click", () => wait(go, "Bring in", () => bring(boxes.filter((b) => b.checked).map((b) => p.add[b.dataset.i]), p.update)));
      paint();
    }

    async function bring(add, update) {
      const pics = [];
      if (demo) { reload(add.map((a) => ({ id: a.import_key, ...rowOf(a), image_url: "" }))); out.innerHTML = ""; return msg("ok", `${n(add.length, "item")} brought in. (Demo: nothing was saved.)`); }
      for (let i = 0; i < add.length; i += 50) {
        const part = add.slice(i, i + 50);
        const { data, error } = await sb.from("products").insert(part.map((a) => rowOf(a, partner.id))).select("id,import_key");
        // What went in before an error stays, and the next run picks up where this one stopped.
        if (error) { reload(); throw new Error(`${i ? `${n(i, "item")} came in, then it stopped. Run it again for the rest. ` : ""}${error.message}`); }
        for (const d of data) { const a = part.find((x) => x.import_key === d.import_key); if (a && a.photo) pics.push({ id: d.id, url: a.photo }); }
      }
      let bad = 0;
      for (const u of update) {
        if (u.photo) pics.push({ id: u.id, url: u.photo });
        const { error } = await sb.from("products").update({ price_cents: u.price_cents, import_key: u.import_key }).eq("id", u.id).eq("partner_id", partner.id);
        if (error) bad++;
      }
      reload();
      let done = 0, missed = 0; const kept = new Map();
      const copy = (url) => { if (!kept.has(url)) kept.set(url, (async () => {
        const r = await ask({ do: "photo", url });
        if (!r.ok) throw new Error("photo");
        const b = await r.blob();
        return uploadToBucket("product-images", partner.id, new File([b], `import-${Math.random().toString(36).slice(2, 10)}.${(b.type.split("/")[1] || "jpg").replace("jpeg", "jpg")}`, { type: b.type }));
      })()); return kept.get(url); };
      const line = pics.slice();
      const worker = async () => { for (let x; (x = line.shift());) {
        try { const { error } = await sb.from("products").update({ image_url: await copy(x.url) }).eq("id", x.id).eq("partner_id", partner.id); if (error) throw error; } catch (_) { missed++; }
        msg("info", `Copying photos: ${++done} of ${pics.length}. Keep this page open.`);
      } };
      await Promise.all([worker(), worker(), worker(), worker()]);
      out.innerHTML = "";
      reload();
      msg(bad ? "err" : "ok", [add.length && `${n(add.length, "item")} brought in, hidden for now. Look them over below, then turn them on.`,
        update.length && `${n(update.length - bad, "price")} checked.`, bad && `${n(bad, "price")} could not be saved. Run it again.`,
        missed && `${n(missed, "photo")} could not be copied. Run it again, or add ${missed === 1 ? "it" : "them"} by hand.`].filter(Boolean).join(" "));
    }
  };

  // Above the list while items that were brought in are still hidden: one tap for all of them.
  api.hiddenBar = function (rows, partner, reload) {
    const off = rows.filter((p) => p.import_key && !p.active && p.stock !== 0), list = document.getElementById("list");
    if (!off.length || !list) return;
    const on = rows.filter((p) => p.active).length, bare = off.filter((p) => !p.image_url).length, bar = document.createElement("div");
    bar.className = "msg info"; bar.style.cssText = "display:flex;gap:12px;align-items:center;flex-wrap:wrap";
    bar.innerHTML = `<span style="flex:1;min-width:200px">${n(off.length, "item")} from your old store ${off.length === 1 ? "is" : "are"} hidden from guests.${bare ? ` ${n(bare, "has", "have")} no photo yet.` : ""}${on + off.length > GUESTS_SEE ? ` Guests see the first ${GUESTS_SEE} items that are on, so turn on your best ones with Edit.` : ""}</span><button class="btn primary" style="min-height:44px">Turn ${off.length === 1 ? "it" : "them all"} on</button>`;
    bar.querySelector("button").addEventListener("click", async (e) => {
      e.target.disabled = true;
      for (let i = 0; i < off.length; i += 100) {
        const { error } = await sb.from("products").update({ active: true }).eq("partner_id", partner.id).in("id", off.slice(i, i + 100).map((p) => p.id));
        if (error) { bar.className = "msg err"; bar.textContent = error.message; return; }
      }
      reload();
    });
    list.prepend(bar);
  };
})();
