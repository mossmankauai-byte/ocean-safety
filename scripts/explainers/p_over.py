from common import chart, page

SYS = """
flowchart TD
  IN["Public data<br/>Open-Meteo, NOAA tides, USGS gauges"]:::src
  REC["Beach records<br/>four islands"]:::src
  WX["/api/wx cache"]:::step
  SC["Conditions engine<br/>calibrate, adjust per beach,<br/>hazards, gate, scores"]:::check
  APP["Guest app and kiosks"]:::good
  TD["Beach pages"]:::good
  AI["AI connector<br/>for ChatGPT, Claude"]:::good
  DASH["Partner Dashboard"]:::good
  M["Money<br/>bookings, shop sales, plans"]:::money
  IN --> WX --> SC
  REC --> SC
  REC --> TD
  REC --> AI
  SC --> APP
  APP --> M
  DASH --> M
"""

WHO = """
flowchart TD
  P["Partners<br/>hotels, rentals, shops,<br/>concierges, fleets"]:::step
  C["Creators"]:::step
  V["Visitors<br/>free, no sign in"]:::good
  O["OceanSafe"]:::src
  P -- "QR codes and links" --> V
  C -- "tagged links" --> V
  V -- "opens the app" --> O
  O -- "Dashboard, shop,<br/>share of commission" --> P
  O -- "half the tour<br/>commission" --> C
"""

body = f"""
<p class="lede">OceanSafe is a free ocean safety guide for visitors to Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. It turns public weather, wave, tide and river data into a plain reading for each beach, then helps visitors plan the rest of their day. Partners put it in front of their guests and earn from it. This page ties the whole system together.</p>

<h2 id="system">The whole system on one chart</h2>
{chart(SYS, "Public data comes in at the top, the conditions engine scores it, and people see it in the app, beach pages, partner Dashboards, kiosks and AI assistants. Money comes from bookings, shop sales and partner plans.")}

<h2 id="who">Who it serves</h2>
{chart(WHO, "Partners and creators bring visitors in. Visitors get the reading for free. OceanSafe earns when a visitor books or buys, or when a partner chooses a paid plan.")}

<h2 id="parts">The parts</h2>
<div class="grid">
<div class="tile"><b>Guest app <span class="pill live">Live</span></b><p>Map of beaches with live surf, wind, tide, rain and UV, the safety reading for each, hazards, trails, family spots, food, shops, stays and tours that fit today. Works as an installable web app.</p><a class="more" href="/">Open the app</a></div>
<div class="tile"><b>Beach pages <span class="pill live">Live</span></b><p>One page per beach and season, written for search and for AI assistants to cite.</p><a class="more" href="/today/">Beach pages</a></div>
<div class="tile"><b>Partner Dashboard <span class="pill live">Live</span></b><p>One Dashboard with five versions: hotel, timeshare, vacation rental, concierge and car fleet. Guest QR codes, activity, and the shop.</p><a class="more" href="/join">Partner sign up</a></div>
<div class="tile"><b>Partner shops <span class="pill live">Live</span></b><p>Partners sell their own products and rentals in the app, paid through their own Square account.</p><a class="more" href="/how-payments-work#shop">How shop sales work</a></div>
<div class="tile"><b>Creators <span class="pill live">Live</span></b><p>Hawaiʻi creators share their own tagged link and earn half the commission on tours their followers book.</p><a class="more" href="/creators">OceanSafe Creators</a></div>
<div class="tile"><b>AI assistant connector <span class="pill live">Live</span></b><p>Lets ChatGPT, Claude and other assistants pull beach facts and live readings, never a safety verdict.</p><a class="more" href="/kiosk-and-ai#assistant">How it answers</a></div>
<div class="tile"><b>Kiosks and widgets <span class="pill live">Live</span></b><p>The app on a lobby screen, a QR hand off to the phone, or a one line conditions widget.</p><a class="more" href="/kiosk-and-ai">Kiosks and AI</a></div>
<div class="tile"><b>Video guide <span class="pill live">Live</span></b><p>The seven checks before you swim, with chapters and a full transcript.</p><a class="more" href="/watch">Watch</a></div>
</div>

<h2 id="engine">How a reading is made, in one paragraph</h2>
<p>Every device asks OceanSafe's cached function for the latest weather, waves, tide and river flow. The app raises surf and wind slightly where the models read low, works out how hard the swell and wind hit each beach from the direction it faces, then checks for rip currents, brown water and box jellyfish days. A safety gate holds a beach back with a plain reason if the data is missing or a hazard is high. Beaches that pass get a score for each activity, which becomes a green or yellow pin. <a href="/how-it-works">See every step and formula</a>.</p>

<h2 id="money">How money moves, in one paragraph</h2>
<p>Visitors pay booking sites or a partner's own Square account, never OceanSafe. Booking sites pay OceanSafe a commission, shared with the partner or creator whose link sent the visitor. Square splits OceanSafe's fee off shop sales on plans that have one. Partners on paid plans pay a monthly invoice through OceanSafe's Square. <a href="/how-payments-work">See the payment flow charts</a>.</p>

<h2 id="stack">What it runs on</h2>
<div class="tscroll"><table>
<tr><th>Piece</th><th>Job</th></tr>
<tr><td>Netlify</td><td>Hosts the site and runs the small server functions, including the conditions cache</td></tr>
<tr><td>Cloudflare Worker</td><td>Partner settings, guest links and activity counts</td></tr>
<tr><td>Supabase</td><td>Partner accounts, shop products and orders</td></tr>
<tr><td>Square</td><td>Shop checkout on partners' own accounts, and partner plan billing</td></tr>
<tr><td>Open-Meteo, NOAA, USGS</td><td>Weather, waves, tides and river flow</td></tr>
<tr><td>PostHog and Sentry</td><td>Usage counts and error reports. Usage counts are off when a browser sends Do Not Track</td></tr>
</table></div>

<h2 id="rules">The rules OceanSafe keeps</h2>
<ul>
<li>It never calls a beach safe. Lifeguards and the National Weather Service are the authority.</li>
<li>It makes no claim about drownings or rescues prevented.</li>
<li>The safety reading comes first. Paid offers follow it, are always disclosed, and never appear on a safety card.</li>
<li>Visitors never need to sign in, and OceanSafe never holds their money.</li>
<li>Missing or old data shows as unavailable, never as calm.</li>
</ul>
"""

HTML = page("system-overview", "OceanSafe overview: how the whole system fits together",
            "One page overview of OceanSafe: the public data it reads, the conditions engine, the guest app, partner Dashboards, shops, creators, kiosks, AI assistants and how money moves.",
            body, h1="OceanSafe, the full overview", eyebrow="Overview", mermaid=True, noindex=True)
