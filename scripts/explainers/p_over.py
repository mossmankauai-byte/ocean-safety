from common import ASK, page, photo, strip

body = f"""
<p class="lede">OceanSafe is a free ocean safety guide for visitors to Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. It turns public weather, wave, tide and river data into a plain reading for each beach, then helps visitors plan the rest of their day. Partners put it in front of their guests and earn from it. This page ties the whole system together.</p>

<h2 id="day">A visitor's day with OceanSafe</h2>
{strip([("qr","Scan at the hotel","A QR code in the room or lobby opens the app. No sign in.","you"),
        ("map","Pick a beach","Every pin is colored for today's waves, wind and rain.",""),
        ("check","Read the answer","Calm conditions, use caution, or calmer water elsewhere, with the reason.",""),
        ("sun","Plan the rest","Tours, food and shops that fit today, after the safety reading.","you")], "A visitor's day with OceanSafe")}
{photo("hazard-screens.jpg", "Three OceanSafe screens: lifeguard hours on a beach card, known rip channels on the map, and a brown water notice", "Real OceanSafe screens: lifeguard hours, known rip channels and a brown water notice.")}

<h2 id="behind">Behind the screen</h2>
{strip([("data","Public data","Open-Meteo, NOAA tides and USGS rivers.",""),
        ("waves","The conditions engine","Fits the readings to each beach and checks hazards.",""),
        ("phone","Where people see it","The app, beach pages, lobby screens and AI assistants.",""),
        ("coins","How it pays its way","Booking commissions, shop fees and business plans.","money")], "Behind the screen")}
<p class="strip-cap">Visitors never pay OceanSafe. Hotels, shops and creators bring visitors in and share in what they book. <a href="/how-it-works">How a reading is made</a> and <a href="/how-payments-work">how payments work</a> each have their own page.</p>

{ASK}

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
<p>Visitors pay booking sites or a partner's own Square account, never OceanSafe. Booking sites pay OceanSafe a commission, shared with the partner or creator whose link sent the visitor. Square splits OceanSafe's fee off shop sales on plans that have one. Partners on paid plans pay a monthly invoice through OceanSafe's Square. <a href="/how-payments-work">See how payments work</a>.</p>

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
            body, h1="OceanSafe, the full overview", eyebrow="Overview", noindex=True)
