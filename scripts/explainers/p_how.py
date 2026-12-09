from common import ASK, formula, page, step, strip

SWELL = """<svg viewBox="0 0 400 280" role="img" aria-label="A swell from the north hits the north facing beach hard and barely reaches the south facing beach">
<rect width="400" height="280" fill="#d9eef0"/>
<g fill="none" stroke="#0f5f75" stroke-width="3" stroke-linecap="round" opacity=".55">
<path d="M40 30c25-12 45-12 70 0s45 12 70 0 45-12 70 0 45 12 70 0"/>
<path d="M40 58c25-12 45-12 70 0s45 12 70 0 45-12 70 0 45 12 70 0"/>
</g>
<g fill="#0b485b"><path d="M120 22l8 0 0 34 10 0-14 18-14-18 10 0z"/><path d="M270 22l8 0 0 34 10 0-14 18-14-18 10 0z"/></g>
<text x="200" y="20" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="13" font-weight="700" fill="#0b485b">Swell from the north</text>
<path d="M110 150c0-40 40-62 92-62s96 20 96 60-36 74-96 74-92-30-92-72z" fill="#c8b98a" stroke="#a8956a" stroke-width="2"/>
<path d="M128 140c4-24 34-40 74-40s70 14 76 38c-14 20-44 30-76 30s-62-10-74-28z" fill="#6f9a57"/>
<path d="M160 92c12-6 26-8 42-8s32 2 44 8" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
<path d="M160 92c12-6 26-8 42-8s32 2 44 8" fill="none" stroke="#e2a332" stroke-width="3" stroke-linecap="round"/>
<path d="M170 218c10 4 20 5 32 5s22-1 32-5" fill="none" stroke="#e2a332" stroke-width="3" stroke-linecap="round"/>
<rect x="250" y="70" width="140" height="44" rx="10" fill="#fff" stroke="#b91c1c" stroke-width="1.5"/>
<text x="320" y="89" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="13" font-weight="700" fill="#7f1d1d">North facing beach</text>
<text x="320" y="106" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="12.5" fill="#7f1d1d">takes the full swell</text>
<rect x="250" y="222" width="140" height="44" rx="10" fill="#fff" stroke="#16a34a" stroke-width="1.5"/>
<text x="320" y="241" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="13" font-weight="700" fill="#14532d">South facing beach</text>
<text x="320" y="258" text-anchor="middle" font-family="DM Sans,sans-serif" font-size="12.5" fill="#14532d">gets a small part of it</text>
<path d="M248 96l-14 -2" stroke="#b91c1c" stroke-width="1.5"/><path d="M248 240l-14 -12" stroke="#16a34a" stroke-width="1.5"/>
</svg>"""

body = f"""
<p class="lede">This is what happens in the few seconds between opening OceanSafe and seeing a color on a beach. The short version is first, with pictures. The exact math is at the bottom for anyone who wants it.</p>

{strip([("phone","You open the app","Pick an island and a beach. No sign in.","you"),
        ("waves","We read the ocean","Live waves, wind, rain and tide.",""),
        ("beach","We fit it to your beach","Which way it faces, any reef.",""),
        ("check","You get one answer","A color and a plain reason.","you")], "What happens when you open OceanSafe")}

<div class="steps">
{step(1, "You pick a beach", "<p>Open oceansafety.app, choose Kauaʻi, Maui, Oʻahu or Hawaiʻi Island, and tap a beach on the map. There is nothing to install and no account. Each pin is already colored for today.</p>", "pick-beach.jpg", "The OceanSafe map of Kauaʻi with colored beach pins and surf heights for each side of the island", "The real app, Kauaʻi map", "tall")}
{step(2, "OceanSafe reads the ocean right now", "<p>It pulls today's waves, wind, rain, UV and tide from public sources anyone can check: Open-Meteo weather and marine models, NOAA tide stations, and on Kauaʻi the USGS river gauges.</p><p>Readings refresh about every 10 minutes. If the wave reading is more than 90 minutes old, the app says the data is unavailable. It never fills the gap with a guess.</p>", "read-ocean.jpg", "Aerial view of a green Kauaʻi valley meeting a sandy bay")}
{step(3, "It works out what reaches your beach", "<p>One swell hits every beach differently. A north swell pounds a beach that faces north and barely reaches one that faces south. A reef in front of a beach breaks up much of the wave before it gets to shore.</p><p>OceanSafe knows which way each beach faces and whether a reef shelters it, so every beach gets its own wave height, not one number for the whole island.</p>", SWELL, cap="Same swell, two very different beaches")}
<section class="step wide"><div><div class="step-head"><span class="step-n">4</span><h3>It checks the big hazards</h3></div>
<p>Three hazards get their own check, because they can make calm looking water risky.</p>
<div class="trio">
<figure><img src="/assets/explainers/rip.jpg" alt="Illustration of a rip current pulling out through a gap in the waves, with the escape route along the shore" loading="lazy"><figcaption><b>Rip currents</b>Beaches with channels and long, powerful swell rate higher. A falling tide adds to it.</figcaption></figure>
<figure><img src="/assets/explainers/brown-water.jpg" alt="Illustration of a brown stream running into the ocean after rain" loading="lazy"><figcaption><b>Brown water</b>After heavy rain, streams carry runoff that can hold germs. Beaches near a stream mouth get flagged.</figcaption></figure>
<figure><img class="fit" src="/assets/explainers/jellyfish.jpg" alt="Calendar showing box jellyfish days 8 to 10 after a full moon" loading="lazy"><figcaption><b>Box jellyfish</b>About 8 to 10 days after a full moon, on south and west shores. A caution note only.</figcaption></figure>
</div></div></section>
{step(5, "You see one simple answer", '<p>If the data is fresh and no big hazard is high, the beach gets a score for swimming, snorkeling and the other things it is good for. A lifeguard tower counts in its favor. The best score becomes one of three labels:</p><div class="chips"><div class="chip g"><i></i><span><b>Calm conditions today</b></span></div><div class="chip y"><i></i><span><b>Use caution</b></span></div><div class="chip r"><i></i><span><b>Calmer water elsewhere today</b></span></div></div><p>If a hazard is high, the beach shows the reason instead, such as Strong Currents or Brown water likely.</p>', "answer.jpg", "An OceanSafe beach card for ʻAnini Beach reading Calm conditions today, with wind, tide, swell and rip risk below", "A real beach card", "tall")}
</div>

{ASK}

<h2 id="after">Then the rest of the day</h2>
<p>Below the safety reading, the app suggests tours, food and things to do that fit today's weather. A snorkel boat shows a note like "moderate swell, expect a bumpy ride" when the numbers call for it. Tours always come after the safety reading and are labeled as paid links. Nothing paid ever appears on a safety card.</p>

<details class="math" id="math"><summary>For the curious: the exact data and math</summary>
<p>Every step above, with the source of each number and the formula the app runs. You can follow a number from the source to the color on the map.</p>
<h2 id="sources">Where each number comes from</h2>
<div class="tscroll"><table>
<tr><th>Reading</th><th>Source</th><th>Detail</th></tr>
<tr><td>Wind speed and direction, rain, cloud, UV, air temperature</td><td><a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a> forecast</td><td>Current values plus hourly, including the last 3 days of rain</td></tr>
<tr><td>Wave height, direction and period, plus separate swell and wind wave parts</td><td><a href="https://open-meteo.com/en/docs/marine-weather-api" rel="noopener">Open-Meteo Marine</a></td><td>Current and hourly</td></tr>
<tr><td>Tide height and whether it is rising or falling</td><td><a href="https://tidesandcurrents.noaa.gov/" rel="noopener">NOAA Tides and Currents</a></td><td>Nāwiliwili 1611400 (Kauaʻi), Kahului 1615680 (Maui), Honolulu 1612340 (Oʻahu), Kawaihae 1617433 (Hawaiʻi Island)</td></tr>
<tr><td>River flow, for brown water</td><td><a href="https://waterdata.usgs.gov/" rel="noopener">USGS</a> stream gauges</td><td>Kauaʻi only: Hanalei 16103000 and Wainiha 16108000 for the North Shore, South Fork Wailua 16060000 for the East Side. Highest reading in the past 2 days.</td></tr>
<tr><td>Box jellyfish window</td><td>Moon calendar, computed in the app</td><td>No feed needed. Days since the last full moon.</td></tr>
<tr><td>Facing direction, reef, beach shape, lifeguard staffing, shorebreak, stream mouth</td><td>OceanSafe beach records</td><td>Researched per beach, stored in the app</td></tr>
</table></div>
<p>Official advisories, such as high surf warnings and brown water advisories, belong to the <a href="https://www.weather.gov/hfo/" rel="noopener">National Weather Service</a> and the <a href="https://eha-cloud.doh.hawaii.gov/cwb" rel="noopener">State Department of Health</a>. OceanSafe points to them and does not replace them.</p>

<h2 id="proxy">How the data is fetched</h2>
<p>A busy hotel lobby can put many visitors behind one internet address. If every phone called the free weather services directly, the services could slow that address down and the readings would go blank. So every device asks OceanSafe's own small server function, <code>/api/wx</code>, which fetches all four feeds at once and caches the answer.</p>
<ol><li>A phone, lobby screen or kiosk asks <code>/api/wx</code> for conditions. Its location is rounded to about 1 km, so neighbors ask the same question.</li><li>If a fresh copy is in the cache, it is served at once. A copy is fresh for 10 minutes, and a stale one can be served for up to an hour while a new one is fetched.</li><li>If not, the function fetches weather, marine, tides and river gauges all at once, then caches the answer.</li></ol>

<h2 id="calibrate">Step 1: calibrate the feeds</h2>
<p>OceanSafe checked the model feeds against measured records in June 2026, including airport weather stations for wind. Two came out low, so the app raises them. Each correction can only hold a number or raise it, never lower it.</p>
{formula(r"H = \max\big(H_{raw},\ 1.12\times H_{raw}\big)", "Surf: the marine model ran low against measured surf, so wave height is raised by 12 percent. In the check, this was the smallest raise that caught every big surf day (6 ft and up).")}
{formula(r"W = W_{raw} + 4\ \text{mph}", "Wind: the model gives a smoothed average, and real gusty trade winds ran about 4 mph higher. A flat 4 mph is added instead of a percentage, so strong wind days are not blown up into false alarms.")}

<h2 id="per-beach">Step 2: adjust for each beach</h2>
<p>An island has one swell but many beaches. A north swell hits a north facing beach head on and barely reaches a south facing one. So each beach gets its own effective surf, based on the direction it faces.</p>
{formula(r"E(\theta) = \max\big(0.30,\ \cos(\theta - \theta_{facing})\big)\times k_{reef}", "Exposure: how squarely a swell from direction θ hits the beach. Head on gives 1. The floor of 0.30 means a beach is never treated as fully sheltered, because swell direction can be off. A reef in front of the beach multiplies by 0.4; with no reef it stays at 1.")}
{formula(r"S_{eff} = \max\Big(H\,E(\theta_{wave}),\ \ H^{cal}_{swell}\,\max\big(0.30,\cos\Delta_{swell}\big)\,R,\ \ H^{cal}_{wind}\,E(\theta_{wind\,wave})\Big)", "Effective surf: start with the total wave height times exposure, then check the swell part and the wind wave part on their own, and keep whichever is biggest. This stops a head on south swell from hiding behind a sideways trade wind chop. The swell and wind wave parts get the same 12 percent raise.")}
{formula(r"R = 0.4 + 0.6\times\text{clamp}\Big(\frac{T - 8}{14 - 8}\Big)", "Reef relaxation: a long period south swell wraps onto south facing reefs harder than the flat 0.4 allows. When the swell comes from 140° to 235°, the beach faces 135° to 225°, and the swell is coming onshore, the reef factor rises from 0.4 toward 1.0 as the period T goes from 8 to 14 seconds. Otherwise a reef beach stays at 0.4. It never goes below 0.4.")}
{formula(r"W_{on} = W\cos(\theta_{wind} - \theta_{facing})", "Onshore wind: wind blowing straight in from the ocean counts fully. A positive number is onshore, which chops up the water. A negative number is offshore.")}

<h2 id="hazards">Step 3: hazard checks</h2>
<h3>Rip current score</h3>
{formula(r"P_{rip} = \text{clamp}\Big(m_{shape}\times\min\big(1.5,\ \tfrac{T}{12}\big)\times f_{tide}\times 0.6\Big)", "Rip current: the beach's shape sets the base, longer period swell pushes it up, and a falling tide adds 20 percent. Clamp keeps the result between 0 and 1.")}
<div class="tscroll"><table>
<tr><th>Beach shape</th><th>m<sub>shape</sub></th></tr>
<tr><td>Lagoon</td><td>0.15</td></tr><tr><td>Reef shielded</td><td>0.30</td></tr><tr><td>Open beach</td><td>0.70</td></tr><tr><td>Pocket beach</td><td>0.85</td></tr><tr><td>Reef with a channel</td><td>1.00</td></tr>
</table></div>
<p>f<sub>tide</sub> is 1.2 on a falling tide and 1.0 otherwise. If the period is missing, 10 seconds is used.</p>

<h3>Brown water</h3>
<p>Heavy rain washes runoff out of streams, and that water can carry bacteria. Only beaches with a stream mouth can get this flag. Any one of three signals is enough.</p>
<ul><li>The beach has no stream mouth: no flag.</li><li>The beach has a stream mouth, and any one of these is true: rain this hour is over the beach's own threshold, a river gauge reads over 1,000 cfs on the North Shore or over 800 cfs on the East Side, or the last 72 hours brought 10 mm of rain or more. Then: <b>Brown water likely</b>.</li></ul><p>Each signal can only add a flag; a missing river gauge never clears one. Maui, Oʻahu and Hawaiʻi Island use the two rain signals, because only Kauaʻi has gauges wired in so far.</p>
<p>Each beach carries its own rain threshold for the current hour, set by how big its stream is. Beaches without one use 3 mm in the hour.</p>

<h3>Box jellyfish</h3>
{formula(r"d = \text{days since the last full moon},\quad \text{window: } 7.25 \le d \le 12.75,\quad \text{peak: } 7.25 \le d \le 10.75", "Box jellyfish come near shore about 8 to 12 days after a full moon, peaking at days 8 to 10, on south and leeward shores. The app widens the window by 0.75 days on each side so it errs early. This is a caution note only. It never changes a pin color and never makes a beach look calmer.")}
<p>The jellyfish note shows on south and leeward shores on every island: Kauaʻi's south and west shores, Oʻahu's south shore, Honolulu and Leeward coast, South and West Maui, and Kona, Kohala and Kaʻū on Hawaiʻi Island.</p>

<h2 id="gate">Step 4: the safety gate</h2>
<p>Before any activity is scored, each beach goes through a short list of questions in order. The first yes stops it, and the visitor sees the reason.</p>
<ol><li>Surf reading missing or over 90 minutes old? Shows <b>Conditions Unavailable</b>.</li><li>Brown water likely? Shows <b>Brown water likely after heavy rain</b>.</li><li>Rip current score over 0.7? Shows <b>Strong Currents</b>.</li><li>Effective surf over 6 ft? Shows <b>Surf Too High</b>.</li><li>A no swim beach with no listed activities? Shows <b>No Safe Activities</b>.</li><li>Otherwise the beach passes and goes on to activity scores.</li></ol><p>Hazard only beaches, like the ones marked no swimming, always show their warning.</p>

<h2 id="scores">Step 5: activity scores</h2>
<p>A beach that passes the gate gets a score from 0 to 1 for each activity it suits. Each score adds up weighted parts. The two in water scores are shown here. Sunset, tide pools, photography and walking follow the same pattern with their own parts.</p>
<p>Two helper curves do most of the work:</p>
{formula(r"\text{ws}(s, c) = \max\Big(0,\ 1 - \big(\tfrac{s}{c}\big)^2\Big) \qquad \text{gs}(x, m, \sigma) = e^{-\frac{(x-m)^2}{2\sigma^2}}", "ws drops from 1 to 0 as surf s climbs to the ceiling c. gs is a bell curve that is highest when the tide x is near the ideal m.")}
<h3>Swimming</h3>
{formula(r"\text{swim} = 0.8\,\Big[0.25\,\text{ws}(S,3) + 0.15\max\big(0,1-\tfrac{|W_{on}|}{20}\big) + 0.10\,\text{gs}(\text{tide},2,1.8) + 0.25\,(1-P_{rip}^2) + 0.20\,L + 0.05\max\big(0,1-\tfrac{\text{sb}\cdot S}{30}\big)\Big]", "S is effective surf in feet, L is the lifeguard factor, sb is the beach's shorebreak index. The score is zero if brown water is flagged. Swimming is dropped entirely once effective surf is over 3 ft.")}
<h3>Snorkeling</h3>
{formula(r"\text{snorkel} = 0.8\,\tfrac{\text{sq}}{10}\Big[0.20\,\text{ws}(S,2) + 0.25\max\big(0,1-\tfrac{\max(0,W_{on})}{15}\big)^{1.5} + 0.15\,\text{gs}(\text{tide},2.5,1.5) + 0.20\,(1-P_{rip}^2) + 0.15\,L + 0.05\,D\Big]", "sq is the beach's snorkel quality out of 10, D is a depth factor (1, 0.8 or 0.5). Snorkeling is dropped once effective surf is over 2 ft.")}
<div class="tscroll"><table>
<tr><th>Lifeguard staffing</th><th>L</th></tr>
<tr><td>Full time tower</td><td>1.00</td></tr><tr><td>Seasonal, in season</td><td>0.85</td></tr><tr><td>Seasonal, off season</td><td>0.60</td></tr><tr><td>Rescue tube only</td><td>0.45</td></tr><tr><td>None</td><td>0.25</td></tr>
</table></div>
<h3>From score to label</h3>
<div class="tscroll"><table>
<tr><th>Best activity score</th><th>Pin and label</th></tr>
<tr><td>0.60 or more</td><td>Green: Calm conditions today</td></tr>
<tr><td>0.35 to 0.59</td><td>Yellow: Use caution</td></tr>
<tr><td>Under 0.35, or held at the gate</td><td>Not shown as a pick: Calmer water elsewhere today</td></tr>
</table></div>

<h2 id="example">A worked example</h2>
<div class="card">
<p><b>The beach:</b> an open, sandy, south facing beach (facing 180°) with a full time lifeguard, shorebreak index 5, no stream.</p>
<p><b>The feeds:</b> the marine model says 1.8 ft from 200°, period 12 s. The weather model says 11 mph wind from 60°. Tide 1.5 ft and rising.</p>
<ol>
<li>Calibrate: surf 1.8 × 1.12 = 2.0 ft. Wind 11 + 4 = 15 mph.</li>
<li>Exposure: the swell is 20° off head on, cos 20° = 0.94, so effective surf is 2.0 × 0.94 = <b>1.88 ft</b>.</li>
<li>Onshore wind: the wind is 120° off the beach's facing, cos 120° = −0.5, so 15 × −0.5 = <b>−7.5 mph</b>, which is offshore.</li>
<li>Rip: 0.70 × min(1.5, 12/12) × 1.0 × 0.6 = <b>0.42</b>.</li>
<li>Gate: data is fresh, no stream, rip 0.42 is under 0.7, surf 1.88 ft is under 6 ft. <b>Passes.</b></li>
<li>Swim parts: wave 0.152, wind 0.094, tide 0.096, rip 0.206, lifeguard 0.200, shorebreak 0.034. Sum 0.782, times 0.8 = <b>0.626</b>.</li>
<li>0.626 is 0.60 or more, so the pin is green: <b>Calm conditions today</b>.</li>
</ol>
<p><b>Same beach, swell up to 3.4 ft:</b> effective surf is 3.4 × 1.12 × 0.94 = 3.19 ft. That still passes the gate, but it is over swimming's 3 ft ceiling, so swimming is dropped and the beach shows <b>Calmer water elsewhere today</b>.</p>
<p><b>Same beach, tide falling:</b> rip rises to 0.504, the swim score drops a little, and it stays green.</p>
<p style="font-size:14px;color:var(--mute)">These numbers were produced by running the app's own scoring code on these inputs.</p>
</div>

<h2 id="kids">The kid friendly tag</h2>
<p>A beach gets the kid friendly tag only when every one of these is true right now. Any one miss removes it.</p>
<ul>
<li>The beach is marked as a family beach, with a sandy bottom and a shorebreak index of 3 or less.</li>
<li>Effective surf is 1.5 ft or less, wind is 10 mph or less, and the tide is at least 1 ft.</li>
<li>No brown water, no missing data, and no box jellyfish peak.</li>
<li>It is not marked no swimming, and it is not a beach with a recorded drowning and no lifeguard (unless that drowning was out in a reef channel, past the swimming area). From November through March, north facing beaches with a recorded drowning and no full time lifeguard also lose the tag, and lose their swim and snorkel picks.</li>
</ul>

<h2 id="tours">How tours get a note</h2>
<p>Each tour carries a short list of rules, such as "surf over 7 ft: the boat will likely reroute or cancel". The app checks them from the top, and the first one that matches sets the tour's note. If none match, the tour shows its usual note. Tour offers always come after the safety reading and are labeled as paid links. Nothing paid appears on a safety card.</p>
<p>First match wins. Rules use readings like wind over a limit, surf over a limit, rain now, rain likely, cloud cover, brown water, and time of day.</p>

<h2 id="failsafe">Fail safes</h2>
<ul>
<li><b>No data, no green.</b> If the surf reading is missing or more than 90 minutes old, every beach shows Conditions Unavailable instead of a score.</li>
<li><b>Corrections only push toward caution.</b> Every calibration and every extra signal can raise a reading or add a flag. None can lower a reading or clear a flag.</li>
<li><b>A dead gauge never clears a flag.</b> If a river gauge or the proxy is down, that signal adds nothing and the rain signals carry on.</li>
<li><b>Warnings are never hidden.</b> Hazard only beaches always show their warning, whatever the numbers say.</li>
</ul>

<h2 id="others">What we learned from others</h2>
<p>We looked at how the big forecasters explain themselves and kept what makes a rating easy to trust.</p>
<div class="grid">
<div class="tile"><b>NWS rip current forecast</b><p>The National Weather Service rates rip current risk as low, moderate or high rather than a yes or no, and explains each level in plain words. We do the same: a score, then a short label.</p><a class="more" href="https://www.weather.gov/safety/ripcurrent" rel="noopener">weather.gov rip currents</a></div>
<div class="tile"><b>NWS surf zone forecasts</b><p>Surf zone forecasts list each input, such as surf height, rip risk and wind, before any summary. We show the inputs on every beach card for the same reason.</p><a class="more" href="https://www.weather.gov/hfo/" rel="noopener">NWS Honolulu</a></div>
<div class="tile"><b>Surf forecasters</b><p>Surf forecast sites turn one offshore swell into a per spot number using the direction each break faces. Our exposure step does that for swimmers instead of surfers.</p></div>
<div class="tile"><b>Open source formulas</b><p>The formulas are typeset with <a href="https://github.com/KaTeX/KaTeX" rel="noopener">KaTeX</a>, open source on GitHub, and written next to the code they describe so they stay in step with it.</p></div>
</div>
<p>For the short version in plain words, see <a href="/today/how-we-score">how we score beaches</a>.</p>
</details>
"""

HTML = page("how-it-works", "How OceanSafe works: from the ocean to your beach",
            "Follow a Hawaiʻi beach rating from NOAA, USGS and Open-Meteo data through each OceanSafe step, in five pictured steps, with the exact formulas for anyone who wants them.",
            body, h1="What happens when you open OceanSafe", eyebrow="How it works", katex=True)
